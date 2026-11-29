import type {
  ApiSurfaceDifferential,
  BlockerOriginEvidence,
  ProofchainConfidence,
  ProofchainResult,
  ProofGraphEdge,
  ProofGraphNode,
  RevivalOpportunityPlan,
  RevivalPatchItem,
  UpstreamLinkage,
  UpstreamResolution,
} from '../../../types/proofchain.ts';
import type { CompressedForensicsPayload } from '../../../types/repository.ts';
import type { PackageIntelligenceItem } from '../../../types/diagnostic.ts';
import { extractBlockerOrigin } from './blocker-extractor.ts';
import { resolveUpstreamLinkage } from './upstream-resolver.ts';
import { verifyUpstreamResolution } from './release-verifier.ts';
import { computeApiSurfaceDifferential } from './api-surface-diff.ts';
import { evaluateProofchainConfidence } from './confidence-engine.ts';

export function buildRevivalOpportunityPlan(params: {
  blockerOrigin: BlockerOriginEvidence;
  upstreamLinkage: UpstreamLinkage;
  upstreamResolution: UpstreamResolution;
  apiSurfaceDiff: ApiSurfaceDifferential;
  confidence: ProofchainConfidence;
}): RevivalOpportunityPlan {
  const { blockerOrigin, upstreamLinkage, upstreamResolution, apiSurfaceDiff, confidence } = params;

  const pkg = upstreamLinkage.packageName;
  const targetVer = apiSurfaceDiff.targetVersion;
  const symbol = apiSurfaceDiff.apiSymbol;

  const patches: RevivalPatchItem[] = [];

  // Tier 1: Manifest Patch (Safe deterministic package.json bump)
  if (pkg !== 'unknown-package') {
    patches.push({
      tier: 'TIER_1_MANIFEST',
      title: `Bump ${pkg} dependency`,
      filePath: 'package.json',
      description: `Upgrade ${pkg} from ${upstreamLinkage.historicalVersion} to ^${targetVer} to receive the upstream capability fix.`,
      requiresReview: false,
      oldSnippet: `"${pkg}": "^${upstreamLinkage.historicalVersion}"`,
      newSnippet: `"${pkg}": "^${targetVer}"`,
      unifiedDiff: `--- a/package.json\n+++ b/package.json\n@@ -15,1 +15,1 @@\n-    "${pkg}": "^${upstreamLinkage.historicalVersion}"\n+    "${pkg}": "^${targetVer}"`,
    });
  }

  // Tier 2: API Migration Patch (Remove workaround / polyfill, use native symbol)
  if (blockerOrigin.established && blockerOrigin.file && blockerOrigin.file !== 'COMMIT_HISTORY' && blockerOrigin.file !== 'OPEN_ISSUES') {
    patches.push({
      tier: 'TIER_2_API_MIGRATION',
      title: `Migrate workaround to native ${symbol}`,
      filePath: blockerOrigin.file,
      description: `Remove the historical workaround at line ${blockerOrigin.line} and call ${pkg}.${symbol}() directly.`,
      requiresReview: false,
      oldSnippet: blockerOrigin.quote,
      newSnippet: `// Upstream resolved via ${upstreamResolution.releaseTag || targetVer}\nconst result = await ${pkg}.${symbol}(data);`,
      unifiedDiff: `--- a/${blockerOrigin.file}\n+++ b/${blockerOrigin.file}\n@@ -${blockerOrigin.line},1 +${blockerOrigin.line},2 @@\n-${blockerOrigin.quote}\n+// Upstream resolved via ${upstreamResolution.releaseTag || targetVer}\n+const result = await ${pkg}.${symbol}(data);`,
    });
  }

  // Tier 3: AI-Suggested Patch (Complex semantic refactor)
  patches.push({
    tier: 'TIER_3_SUGGESTED',
    title: `Modernize error handling and types for ${symbol}`,
    filePath: blockerOrigin.file || 'src/index.ts',
    description: `Refactor caller functions to use async/await and strict TypeScript schema inference enabled by ${pkg}@${targetVer}.`,
    requiresReview: true,
    oldSnippet: `// Legacy callback or synchronous promise workaround`,
    newSnippet: `// REQUIRES DEVELOPER REVIEW: Verify input types and error boundary\ntry {\n  const parsed = await schema.${symbol}(payload);\n} catch (err) {\n  logger.error('Validation failed', err);\n}`,
  });

  const primaryAction =
    confidence.verdict === 'THAW'
      ? `Apply Tier 1 & 2 patches, upgrade ${pkg} to ${targetVer}, and verify test suite.`
      : confidence.verdict === 'REMIX'
        ? 'Extract core domain logic into a new modern starter scaffold; blocker resolution is incomplete.'
        : 'Do not attempt automated revival. Upstream blocker remains unresolved.';

  return {
    opportunitySummary: `${confidence.verdict === 'THAW' ? 'Verified Thaw Candidate' : confidence.verdict === 'REMIX' ? 'Modular Remix Candidate' : 'Cold Storage / Let Rest'}: ${confidence.explanation}`,
    primaryAction,
    estimatedEffortHours: confidence.verdict === 'THAW' ? 1.5 : 4.0,
    patches,
    firstExecutableStep: {
      command: `npm install ${pkg}@^${targetVer}`,
      working_directory: '.',
      expected_result: `Updated ${pkg} in package.json to ^${targetVer} without peer dependency conflicts.`,
      validation_command: 'npm test',
    },
  };
}

export function buildProofGraph(params: {
  blockerOrigin: BlockerOriginEvidence;
  upstreamLinkage: UpstreamLinkage;
  upstreamResolution: UpstreamResolution;
  apiSurfaceDiff: ApiSurfaceDifferential;
  confidence: ProofchainConfidence;
  revivalOpportunity: RevivalOpportunityPlan;
}): { nodes: ProofGraphNode[]; edges: ProofGraphEdge[] } {
  const { blockerOrigin, upstreamLinkage, upstreamResolution, apiSurfaceDiff, confidence, revivalOpportunity } = params;

  const isBlocked = confidence.level === 'STILL_BLOCKED';
  const isUnverified = confidence.level === 'UNVERIFIED';

  const nodes: ProofGraphNode[] = [
    {
      id: 'node-stage-1',
      stage: 1,
      stageName: 'Stage 1: Blocker Origin',
      title: blockerOrigin.established ? blockerOrigin.file : 'No Blocker Signal',
      subtitle: blockerOrigin.established
        ? `Line ${blockerOrigin.line}: ${blockerOrigin.type}`
        : 'NOT ESTABLISHED in code or commits',
      status: blockerOrigin.established ? 'VERIFIED' : 'FAILED',
      badge: blockerOrigin.type,
      details: {
        file: blockerOrigin.file,
        line: blockerOrigin.line,
        quote: blockerOrigin.quote,
        commitSha: blockerOrigin.commitSha,
        url: blockerOrigin.url,
      },
    },
    {
      id: 'node-stage-2',
      stage: 2,
      stageName: 'Stage 2: Upstream Linkage',
      title: upstreamLinkage.packageName,
      subtitle: upstreamLinkage.upstreamRepo
        ? `${upstreamLinkage.upstreamRepo} (v${upstreamLinkage.historicalVersion})`
        : 'Ecosystem package',
      status: upstreamLinkage.upstreamRepo ? 'VERIFIED' : 'WARNING',
      badge: upstreamLinkage.ecosystem.toUpperCase(),
      details: {
        upstreamRepo: upstreamLinkage.upstreamRepo,
        apiSymbol: upstreamLinkage.apiSymbol,
        historicalVersion: upstreamLinkage.historicalVersion,
        issueNumber: upstreamLinkage.issueNumber,
        prNumber: upstreamLinkage.prNumber,
      },
    },
    {
      id: 'node-stage-3',
      stage: 3,
      stageName: 'Stage 3: Upstream Resolution',
      title: upstreamResolution.releaseTag || 'Resolution Check',
      subtitle: upstreamResolution.prMerged
        ? `PR Merged · Released in ${upstreamResolution.releaseTag || 'trunk'}`
        : upstreamResolution.resolutionType === 'CLOSED_UNRESOLVED'
          ? 'Closed without merge (WontFix)'
          : upstreamResolution.resolutionType === 'STILL_OPEN'
            ? 'Issue/PR Still Open'
            : 'Unverified Upstream',
      status:
        upstreamResolution.resolutionType === 'MERGED_FIX'
          ? 'VERIFIED'
          : upstreamResolution.resolutionType === 'CLOSED_UNRESOLVED' || upstreamResolution.resolutionType === 'STILL_OPEN'
            ? 'FAILED'
            : 'WARNING',
      badge: upstreamResolution.resolutionType,
      details: {
        verifiedVia: upstreamResolution.verifiedVia,
        issueState: upstreamResolution.issueState,
        issueStateReason: upstreamResolution.issueStateReason,
        prMerged: upstreamResolution.prMerged,
        releaseTag: upstreamResolution.releaseTag,
        releaseDate: upstreamResolution.releaseDate,
        isPreRelease: upstreamResolution.isPreRelease,
      },
    },
    {
      id: 'node-stage-4',
      stage: 4,
      stageName: 'Stage 4: API-Surface Diff',
      title: apiSurfaceDiff.apiSymbol,
      subtitle: `THEN: ${apiSurfaceDiff.historicalStatus} → NOW: ${apiSurfaceDiff.modernStatus}`,
      status:
        apiSurfaceDiff.modernStatus === 'PRESENT' || apiSurfaceDiff.modernStatus === 'NATIVE_SUPPORT'
          ? 'VERIFIED'
          : apiSurfaceDiff.modernStatus === 'ABSENT'
            ? 'FAILED'
            : 'WARNING',
      badge: apiSurfaceDiff.proofType,
      details: {
        symbol: apiSurfaceDiff.apiSymbol,
        historicalStatus: apiSurfaceDiff.historicalStatus,
        modernStatus: apiSurfaceDiff.modernStatus,
        targetVersion: apiSurfaceDiff.targetVersion,
        differentialSummary: apiSurfaceDiff.differentialSummary,
        modernDeclaration: apiSurfaceDiff.modernDeclaration,
      },
    },
    {
      id: 'node-stage-5',
      stage: 5,
      stageName: 'Stage 5: Confidence Verdict',
      title: `${confidence.level}: ${confidence.verdict}`,
      subtitle: `Rule: ${confidence.deterministicRule} (${confidence.score}/100)`,
      status: confidence.level === 'CONFIRMED' ? 'VERIFIED' : confidence.level === 'PROBABLE' ? 'INFO' : 'FAILED',
      badge: `${confidence.score} PTS`,
      details: {
        level: confidence.level,
        verdict: confidence.verdict,
        rule: confidence.deterministicRule,
        explanation: confidence.explanation,
        caveats: confidence.caveats,
      },
    },
    {
      id: 'node-stage-6',
      stage: 6,
      stageName: 'Stage 6: Revival Opportunity',
      title: `${revivalOpportunity.patches.length} Patch Tiers Ready`,
      subtitle: revivalOpportunity.primaryAction,
      status: confidence.verdict === 'THAW' ? 'VERIFIED' : 'INFO',
      badge: `${revivalOpportunity.estimatedEffortHours}H ESTIMATE`,
      details: {
        summary: revivalOpportunity.opportunitySummary,
        patchCount: revivalOpportunity.patches.length,
        firstStep: revivalOpportunity.firstExecutableStep,
      },
    },
  ];

  const edges: ProofGraphEdge[] = [
    {
      from: 'node-stage-1',
      to: 'node-stage-2',
      label: blockerOrigin.established ? 'References Upstream' : 'Broken Chain',
      status: blockerOrigin.established ? 'SOLID' : 'BROKEN',
    },
    {
      from: 'node-stage-2',
      to: 'node-stage-3',
      label: upstreamLinkage.upstreamRepo ? 'Tracked in Git' : 'No Upstream Repo',
      status: upstreamLinkage.upstreamRepo ? 'SOLID' : 'DASHED',
    },
    {
      from: 'node-stage-3',
      to: 'node-stage-4',
      label: upstreamResolution.prMerged ? 'Fix Merged' : 'Unresolved',
      status: upstreamResolution.prMerged ? 'SOLID' : 'BROKEN',
    },
    {
      from: 'node-stage-4',
      to: 'node-stage-5',
      label: apiSurfaceDiff.modernStatus === 'PRESENT' ? 'Declaration Proved' : 'Symbol Missing',
      status: apiSurfaceDiff.modernStatus === 'PRESENT' || apiSurfaceDiff.modernStatus === 'NATIVE_SUPPORT' ? 'SOLID' : 'BROKEN',
    },
    {
      from: 'node-stage-5',
      to: 'node-stage-6',
      label: confidence.verdict === 'THAW' ? 'Thaw Patches' : 'Alternative Flow',
      status: confidence.verdict === 'THAW' ? 'SOLID' : 'DASHED',
    },
  ];

  return { nodes, edges };
}

export async function buildProofchainResult(params: {
  repoFullName: string;
  forensics: CompressedForensicsPayload;
  packageIntelligence: PackageIntelligenceItem[];
  forceOffline?: boolean;
}): Promise<ProofchainResult> {
  const { repoFullName, forensics, packageIntelligence, forceOffline } = params;

  // Stage 1
  const blockerOrigin = extractBlockerOrigin(forensics);

  // Stage 2
  const upstreamLinkage = resolveUpstreamLinkage(blockerOrigin, packageIntelligence);

  // Stage 3
  const upstreamResolution = await verifyUpstreamResolution(upstreamLinkage, forceOffline);

  // Stage 4
  const apiSurfaceDifferential = computeApiSurfaceDifferential(upstreamLinkage, upstreamResolution);

  // Stage 5
  const confidence = evaluateProofchainConfidence({
    blockerOrigin,
    upstreamLinkage,
    upstreamResolution,
    apiSurfaceDiff: apiSurfaceDifferential,
  });

  // Stage 6
  const revivalOpportunity = buildRevivalOpportunityPlan({
    blockerOrigin,
    upstreamLinkage,
    upstreamResolution,
    apiSurfaceDiff: apiSurfaceDifferential,
    confidence,
  });

  // Graph assembly
  const graph = buildProofGraph({
    blockerOrigin,
    upstreamLinkage,
    upstreamResolution,
    apiSurfaceDiff: apiSurfaceDifferential,
    confidence,
    revivalOpportunity,
  });

  return {
    id: `pc-${repoFullName.replace(/[^a-zA-Z0-9]/g, '_')}-${Date.now()}`,
    repoFullName,
    analyzedAt: new Date().toISOString(),
    blockerOrigin,
    upstreamLinkage,
    upstreamResolution,
    apiSurfaceDifferential,
    confidence,
    revivalOpportunity,
    graph,
  };
}
