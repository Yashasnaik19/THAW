import type {
  ApiSurfaceDifferential,
  BlockerOriginEvidence,
  ProofchainConfidence,
  ResolutionConfidenceLevel,
  UpstreamLinkage,
  UpstreamResolution,
} from '../../../types/proofchain.ts';
import type { Verdict } from '../../../types/diagnostic.ts';

export function evaluateProofchainConfidence(params: {
  blockerOrigin: BlockerOriginEvidence;
  upstreamLinkage: UpstreamLinkage;
  upstreamResolution: UpstreamResolution;
  apiSurfaceDiff: ApiSurfaceDifferential;
}): ProofchainConfidence {
  const { blockerOrigin, upstreamLinkage, upstreamResolution, apiSurfaceDiff } = params;

  const caveats: string[] = [];

  // Case 1: Blocker origin not established
  if (!blockerOrigin.established || blockerOrigin.type === 'NOT_ESTABLISHED') {
    return {
      level: 'UNVERIFIED',
      verdict: 'LET_REST',
      score: 15,
      deterministicRule: 'RULE_NO_BLOCKER_ESTABLISHED',
      explanation: 'No explicit technical blocker or upstream dependency failure was established in repository evidence. Repository went cold without documented blocker signals.',
      caveats: ['Repository may have been abandoned for non-technical reasons (e.g. project completion, lost interest, or superseded).'],
    };
  }

  // Case 2: Upstream issue closed as not planned / wontfix or PR closed unmerged
  if (
    upstreamResolution.resolutionType === 'CLOSED_UNRESOLVED' ||
    upstreamResolution.issueStateReason === 'not_planned' ||
    (upstreamResolution.issueState === 'closed' && !upstreamResolution.prMerged && upstreamResolution.issueStateReason !== 'completed')
  ) {
    return {
      level: 'STILL_BLOCKED',
      verdict: 'LET_REST',
      score: 10,
      deterministicRule: 'RULE_UPSTREAM_CLOSED_WONTFIX',
      explanation: `Upstream issue in ${upstreamLinkage.upstreamRepo || upstreamLinkage.packageName} was closed as NOT PLANNED or wontfix without a merged fix. The blocker persists upstream.`,
      caveats: ['Upstream maintainers explicitly declined to implement this capability.', 'Do not attempt automated thaw without alternative architecture.'],
    };
  }

  // Case 3: Upstream PR or issue is still open
  if (upstreamResolution.resolutionType === 'STILL_OPEN' || upstreamResolution.issueState === 'open') {
    return {
      level: 'STILL_BLOCKED',
      verdict: 'LET_REST',
      score: 25,
      deterministicRule: 'RULE_UPSTREAM_STILL_OPEN',
      explanation: `Upstream issue in ${upstreamLinkage.upstreamRepo || upstreamLinkage.packageName} remains open or unreleased. The required capability is not yet available in a stable release.`,
      caveats: ['Upstream fix is pending or awaiting merge/release.', 'Repository cannot be revived until upstream releases the fix.'],
    };
  }

  // Case 4: Upstream PR merged, but NO release tag contains it
  if (upstreamResolution.prMerged && !upstreamResolution.releaseTag) {
    return {
      level: 'STILL_BLOCKED',
      verdict: 'LET_REST',
      score: 35,
      deterministicRule: 'RULE_MERGED_BUT_UNRELEASED',
      explanation: `Upstream PR in ${upstreamLinkage.upstreamRepo} was merged into main branch, but no public release tag contains it yet.`,
      caveats: ['Fix exists in upstream source repository but is not published to npm/registry.', 'Pinning git commits directly introduces production fragility.'],
    };
  }

  // Case 5: API symbol is still absent despite claimed resolution
  if (apiSurfaceDiff.modernStatus === 'ABSENT') {
    return {
      level: 'STILL_BLOCKED',
      verdict: 'LET_REST',
      score: 20,
      deterministicRule: 'RULE_API_SURFACE_STILL_ABSENT',
      explanation: `API surface comparison indicates that symbol "${apiSurfaceDiff.apiSymbol}" is STILL ABSENT in modern releases of ${apiSurfaceDiff.packageName}.`,
      caveats: ['Declaration diff proves the claimed capability was not exposed in the public API surface.'],
    };
  }

  // Case 6: Upstream repo deleted or 404 / rate-limited
  if (upstreamResolution.issueState === 'not_found' || upstreamResolution.resolutionType === 'UNVERIFIED') {
    return {
      level: 'UNVERIFIED',
      verdict: 'REMIX',
      score: 40,
      deterministicRule: 'RULE_UPSTREAM_UNVERIFIED_OR_404',
      explanation: `Upstream reference could not be verified directly (${upstreamResolution.upstreamNotes}). Evidence is unconfirmed.`,
      caveats: ['Upstream repository may be deleted, renamed, private, or GitHub API rate-limited.'],
    };
  }

  // Case 7: Comment workaround without upstream PR/issue link
  if (
    blockerOrigin.type === 'COMMENT_WORKAROUND' &&
    !upstreamLinkage.issueNumber &&
    !upstreamLinkage.prNumber &&
    upstreamResolution.verifiedVia !== 'OFFLINE_PROOF_FIXTURE'
  ) {
    return {
      level: 'PROBABLE',
      verdict: 'THAW',
      score: 72,
      deterministicRule: 'RULE_INFERRED_WORKAROUND_RESOLUTION',
      explanation: `Workaround comment documented in code without specific upstream issue number. Modern package ${upstreamLinkage.packageName}@${apiSurfaceDiff.targetVersion} introduces native API.`,
      caveats: ['Resolution inferred from general package capability upgrade rather than direct issue commit chain.'],
    };
  }

  // Case 8: Upstream fix in pre-release (alpha/beta/rc)
  if (upstreamResolution.isPreRelease) {
    caveats.push(`Fix is currently published in pre-release tag ${upstreamResolution.releaseTag} (not yet stable).`);
    return {
      level: 'PROBABLE',
      verdict: 'THAW',
      score: 78,
      deterministicRule: 'RULE_PRE_RELEASE_RESOLUTION',
      explanation: `Upstream fix merged and published in pre-release version ${upstreamResolution.releaseTag}. Public testing recommended before production.`,
      caveats,
    };
  }

  // Case 9: Breaking API change / modified signature
  if (apiSurfaceDiff.historicalStatus === 'BUGGY_SIGNATURE' || apiSurfaceDiff.proofType === 'REGISTRY_EXPORT') {
    return {
      level: 'PROBABLE',
      verdict: 'THAW',
      score: 85,
      deterministicRule: 'RULE_PROBABLE_SIGNATURE_DIFF',
      explanation: `Upstream issue merged and released. API surface differential shows symbol "${apiSurfaceDiff.apiSymbol}" available in ${apiSurfaceDiff.packageName}@${apiSurfaceDiff.targetVersion}.`,
      caveats: ['API signature modified; requires Tier 2 migration patch.'],
    };
  }

  // Case 10: Complete confirmed proof chain!
  if (
    upstreamResolution.prMerged &&
    upstreamResolution.releaseTag &&
    (apiSurfaceDiff.modernStatus === 'PRESENT' || apiSurfaceDiff.modernStatus === 'NATIVE_SUPPORT')
  ) {
    return {
      level: 'CONFIRMED',
      verdict: 'THAW',
      score: 95,
      deterministicRule: 'RULE_PROOFCHAIN_COMPLETE_CONFIRMED',
      explanation: `Complete deterministic Proofchain established: Documented blocker in ${blockerOrigin.file}:${blockerOrigin.line} resolved by upstream PR in ${upstreamLinkage.upstreamRepo}, verified in release ${upstreamResolution.releaseTag}, and confirmed by API surface declaration diff.`,
      caveats: ['All evidence links verified against authoritative repository and package declarations.'],
    };
  }

  // Default fallback
  return {
    level: 'PROBABLE',
    verdict: 'THAW',
    score: 65,
    deterministicRule: 'RULE_DEFAULT_HEURISTIC',
    explanation: 'Evidence indicates plausible resolution path based on modern package releases.',
    caveats: ['Full API declaration comparison was not conclusive.'],
  };
}
