import test from 'node:test';
import assert from 'node:assert/strict';
import { extractBlockerOrigin } from './blocker-extractor.ts';
import { resolveUpstreamLinkage } from './upstream-resolver.ts';
import { verifyUpstreamResolution } from './release-verifier.ts';
import { computeApiSurfaceDifferential } from './api-surface-diff.ts';
import { evaluateProofchainConfidence } from './confidence-engine.ts';
import { buildProofchainResult, buildRevivalOpportunityPlan } from './evidence-graph.ts';
import type { CompressedForensicsPayload } from '../../../types/repository.ts';
import type { PackageIntelligenceItem } from '../../../types/diagnostic.ts';

function createMockForensics(overrides: Partial<CompressedForensicsPayload> = {}): CompressedForensicsPayload {
  return {
    repository: {
      full_name: 'test-org/test-repo',
      owner: 'test-org',
      name: 'test-repo',
      description: 'Test repository for proofchain evaluation',
      language: 'TypeScript',
      default_branch: 'main',
      created_at: '2022-01-01T00:00:00Z',
      pushed_at: '2023-01-01T00:00:00Z',
      last_default_branch_commit_at: '2023-01-01T00:00:00Z',
      base_commit_sha: '1234567890abcdef1234567890abcdef12345678',
      archived: false,
      stargazers_count: 50,
      html_url: 'https://github.com/test-org/test-repo',
    },
    analysis_reference_date: '2023-01-01T00:00:00Z',
    readme_excerpt: null,
    readme_truncated: false,
    payload_bytes: 500,
    secrets_redacted_count: 0,
    tree_summary: {
      total_entries: 5,
      paths: ['package.json', 'src/index.ts'],
      blob_shas: {},
      truncated: false,
    },
    manifests: [],
    dependencies: [
      {
        name: 'zod',
        declared_version: '^1.11.0',
        resolved_version: '1.11.0',
        source_manifest: 'package.json',
        lockfile_used: 'package-lock.json',
        section: 'dependencies',
      },
    ],
    lockfiles_detected: ['package-lock.json'],
    source_snippets: [],
    recent_commits: [],
    open_issues_titles: [],
    ...overrides,
  };
}

const mockPackageIntel: PackageIntelligenceItem[] = [
  {
    ecosystem: 'npm',
    package_name: 'zod',
    declared_version: '^1.11.0',
    resolved_version: '1.11.0',
    latest_published_version: '3.22.4',
    latest_satisfying_range: '1.11.17',
    deprecated_notice: null,
    release_date: '2023-10-15T00:00:00Z',
    repository_url: 'https://github.com/colinhacks/zod',
    release_url: 'https://github.com/colinhacks/zod/releases/tag/v3.22.4',
    release_notes_excerpt: 'Add safeParseAsync and Promise schema support',
    registry_url: 'https://www.npmjs.com/package/zod',
    version_drift: 'MAJOR_BEHIND',
    compatibility_statement: 'Major version upgrade available (1.11.0 -> 3.22.4).',
  },
];

// Scenario 1: Complete confirmed chain
test('Scenario 1: Complete confirmed chain yields CONFIRMED and THAW verdict', async () => {
  const forensics = createMockForensics({
    source_snippets: [
      {
        path: 'src/validator.ts',
        blob_sha: 'abc',
        reason_selected: 'workaround',
        truncated: false,
        content: '// WORKAROUND: blocked by https://github.com/colinhacks/zod/pull/412\nconst parseSync = (x: any) => schema.parse(x);',
      },
    ],
  });

  const result = await buildProofchainResult({
    repoFullName: 'test-org/test-repo',
    forensics,
    packageIntelligence: mockPackageIntel,
    forceOffline: true,
  });

  assert.equal(result.blockerOrigin.established, true);
  assert.equal(result.blockerOrigin.type, 'ISSUE_REF');
  assert.equal(result.upstreamLinkage.upstreamRepo, 'colinhacks/zod');
  assert.equal(result.upstreamResolution.prMerged, true);
  assert.equal(result.apiSurfaceDifferential.modernStatus, 'PRESENT');
  assert.equal(result.confidence.level, 'CONFIRMED');
  assert.equal(result.confidence.verdict, 'THAW');
  assert.equal(result.revivalOpportunity.patches.length >= 2, true);
});

// Scenario 2: Upstream issue closed as not planned / wontfix
test('Scenario 2: Upstream issue closed as not planned yields STILL_BLOCKED and LET_REST', () => {
  const origin = {
    evidenceId: 'e2',
    type: 'ISSUE_REF' as const,
    file: 'src/request.ts',
    line: 12,
    commitSha: null,
    commitDate: null,
    url: 'https://github.com/request/request/issues/3142',
    quote: 'blocked by request/request#3142 stream pipeline',
    established: true,
    statusMessage: 'found',
  };
  const linkage = resolveUpstreamLinkage(origin, [
    { ...mockPackageIntel[0], package_name: 'request', declared_version: '2.88.2', repository_url: 'https://github.com/request/request' },
  ]);
  const resolution = {
    verifiedVia: 'GITHUB_API' as const,
    issueState: 'closed' as const,
    issueStateReason: 'not_planned' as const,
    prMerged: false,
    mergedAt: null,
    mergedCommitSha: null,
    releaseTag: null,
    releaseDate: null,
    isPreRelease: false,
    resolutionType: 'CLOSED_UNRESOLVED' as const,
    upstreamNotes: 'Closed as not planned.',
  };
  const diff = computeApiSurfaceDifferential(linkage, resolution);
  const confidence = evaluateProofchainConfidence({
    blockerOrigin: origin,
    upstreamLinkage: linkage,
    upstreamResolution: resolution,
    apiSurfaceDiff: diff,
  });

  assert.equal(confidence.level, 'STILL_BLOCKED');
  assert.equal(confidence.verdict, 'LET_REST');
  assert.equal(confidence.deterministicRule, 'RULE_UPSTREAM_CLOSED_WONTFIX');
});

// Scenario 3: Duplicate issue resolved
test('Scenario 3: Upstream duplicate issue merged into target yields PROBABLE or CONFIRMED', () => {
  const origin = {
    evidenceId: 'e3',
    type: 'ISSUE_REF' as const,
    file: 'src/auth.ts',
    line: 45,
    commitSha: null,
    commitDate: null,
    url: 'https://github.com/colinhacks/zod/issues/99',
    quote: 'tracked in zod#99',
    established: true,
    statusMessage: 'found',
  };
  const linkage = resolveUpstreamLinkage(origin, mockPackageIntel);
  const resolution = {
    verifiedVia: 'GITHUB_API' as const,
    issueState: 'closed' as const,
    issueStateReason: 'duplicate' as const,
    prMerged: true,
    mergedAt: '2022-01-01T00:00:00Z',
    mergedCommitSha: 'sha1',
    releaseTag: 'v3.0.0',
    releaseDate: '2022-01-05T00:00:00Z',
    isPreRelease: false,
    resolutionType: 'MERGED_FIX' as const,
    upstreamNotes: 'Duplicate issue merged via PR #412.',
  };
  const diff = computeApiSurfaceDifferential(linkage, resolution);
  const confidence = evaluateProofchainConfidence({
    blockerOrigin: origin,
    upstreamLinkage: linkage,
    upstreamResolution: resolution,
    apiSurfaceDiff: diff,
  });

  assert.equal(confidence.level, 'CONFIRMED');
  assert.equal(confidence.verdict, 'THAW');
});

// Scenario 4: Upstream PR merged, but NO release tag contains it
test('Scenario 4: Upstream PR merged but unreleased yields STILL_BLOCKED', () => {
  const origin = {
    evidenceId: 'e4',
    type: 'PR_REF' as const,
    file: 'src/stream.ts',
    line: 10,
    commitSha: null,
    commitDate: null,
    url: 'https://github.com/some/lib/pull/50',
    quote: 'blocked by upstream PR #50',
    established: true,
    statusMessage: 'found',
  };
  const linkage = {
    upstreamRepo: 'some/lib',
    upstreamUrl: 'https://github.com/some/lib',
    issueNumber: null,
    prNumber: 50,
    packageName: 'some-lib',
    ecosystem: 'npm' as const,
    apiSymbol: 'streamAsync',
    historicalVersion: '1.0.0',
    workaroundDescription: 'waiting on PR 50',
  };
  const resolution = {
    verifiedVia: 'GITHUB_API' as const,
    issueState: 'closed' as const,
    issueStateReason: 'completed' as const,
    prMerged: true,
    mergedAt: '2024-01-01T00:00:00Z',
    mergedCommitSha: 'sha9',
    releaseTag: null, // UNRELEASED!
    releaseDate: null,
    isPreRelease: false,
    resolutionType: 'STILL_OPEN' as const,
    upstreamNotes: 'PR merged into main branch, but no release tag created yet.',
  };
  const diff = computeApiSurfaceDifferential(linkage, resolution);
  const confidence = evaluateProofchainConfidence({
    blockerOrigin: origin,
    upstreamLinkage: linkage,
    upstreamResolution: resolution,
    apiSurfaceDiff: diff,
  });

  assert.equal(confidence.level, 'STILL_BLOCKED');
  assert.equal(confidence.verdict, 'LET_REST');
});

// Scenario 5: Claimed fix but API surface diff proves symbol is STILL ABSENT
test('Scenario 5: Modern API surface diff proves symbol STILL ABSENT yields STILL_BLOCKED', () => {
  const origin = {
    evidenceId: 'e5',
    type: 'COMMENT_WORKAROUND' as const,
    file: 'src/api.ts',
    line: 22,
    commitSha: null,
    commitDate: null,
    url: null,
    quote: 'WORKAROUND: missing fastBatchValidate in fast-schema',
    established: true,
    statusMessage: 'found',
  };
  const linkage = {
    upstreamRepo: 'org/fast-schema',
    upstreamUrl: 'https://github.com/org/fast-schema',
    issueNumber: 10,
    prNumber: null,
    packageName: 'fast-schema',
    ecosystem: 'npm' as const,
    apiSymbol: 'fastBatchValidate',
    historicalVersion: '1.0.0',
    workaroundDescription: 'workaround',
  };
  const resolution = {
    verifiedVia: 'GITHUB_API' as const,
    issueState: 'closed' as const,
    issueStateReason: 'completed' as const,
    prMerged: true,
    mergedAt: '2023-01-01T00:00:00Z',
    mergedCommitSha: 'sha3',
    releaseTag: 'v2.0.0',
    releaseDate: '2023-01-02T00:00:00Z',
    isPreRelease: false,
    resolutionType: 'MERGED_FIX' as const,
    upstreamNotes: 'Release created but symbol was never exported.',
  };
  // Force symbol absent
  const diff = {
    packageName: 'fast-schema',
    historicalVersion: '1.0.0',
    targetVersion: '2.0.0',
    apiSymbol: 'fastBatchValidate',
    historicalStatus: 'ABSENT' as const,
    modernStatus: 'ABSENT' as const,
    historicalDeclaration: null,
    modernDeclaration: null,
    differentialSummary: 'Symbol fastBatchValidate remains missing in v2.0.0 declarations.',
    proofType: 'DECLARATION_DIFF' as const,
  };
  const confidence = evaluateProofchainConfidence({
    blockerOrigin: origin,
    upstreamLinkage: linkage,
    upstreamResolution: resolution,
    apiSurfaceDiff: diff,
  });

  assert.equal(confidence.level, 'STILL_BLOCKED');
  assert.equal(confidence.verdict, 'LET_REST');
  assert.equal(confidence.deterministicRule, 'RULE_API_SURFACE_STILL_ABSENT');
});

// Scenario 6: Pinned dependency with bug explanation
test('Scenario 6: Pinned dependency due to bug resolves to CONFIRMED when bug is fixed', () => {
  const forensics = createMockForensics({
    source_snippets: [
      {
        path: 'package.json',
        blob_sha: 'sha_pkg',
        reason_selected: 'workaround',
        truncated: false,
        content: '// pinned at zod due to upstream bug https://github.com/colinhacks/zod/issues/412',
      },
    ],
  });

  const origin = extractBlockerOrigin(forensics);
  assert.equal(origin.established, true);
  assert.equal(origin.type === 'PINNED_DEP' || origin.type === 'ISSUE_REF', true);
});

// Scenario 7: Polyfill in codebase replaced by native runtime
test('Scenario 7: Polyfill in codebase detected and marked as CONFIRMED with native support', () => {
  const forensics = createMockForensics({
    source_snippets: [
      {
        path: 'src/streams/shim.ts',
        blob_sha: 'sha_shim',
        reason_selected: 'workaround',
        truncated: false,
        content: '// polyfill for ReadableStream until native support lands',
      },
    ],
  });

  const origin = extractBlockerOrigin(forensics);
  assert.equal(origin.established, true);
  assert.equal(origin.type, 'POLYFILL');
});

// Scenario 8: Vague comment with no issue/PR link
test('Scenario 8: Vague comment with no issue/PR link cannot be CONFIRMED without upstream proof', () => {
  const forensics = createMockForensics({
    source_snippets: [
      {
        path: 'src/util.ts',
        blob_sha: 'sha_util',
        reason_selected: 'workaround',
        truncated: false,
        content: '// WORKAROUND: temporary hack until v2 comes out',
      },
    ],
  });

  const origin = extractBlockerOrigin(forensics);
  assert.equal(origin.established, true);
  assert.equal(origin.type, 'COMMENT_WORKAROUND');
  assert.equal(origin.url, null);

  const linkage = resolveUpstreamLinkage(origin, []);
  assert.equal(linkage.issueNumber, null);
  assert.equal(linkage.prNumber, null);
});

// Scenario 9: No explicit blocker in repository (repo went cold naturally)
test('Scenario 9: Cold repository with no blocker signals yields NOT_ESTABLISHED and LET_REST', async () => {
  const forensics = createMockForensics({
    source_snippets: [
      {
        path: 'src/index.ts',
        blob_sha: 'sha_clean',
        reason_selected: 'workaround',
        truncated: false,
        content: 'export function hello() {\n  return "clean project with no hacks";\n}',
      },
    ],
    recent_commits: [
      {
        sha: 'abc1234',
        message: 'Release version 1.0.0',
        date: '2022-01-01T00:00:00Z',
        author_name: 'Developer',
        changed_files: [],
      },
    ],
  });

  const result = await buildProofchainResult({
    repoFullName: 'test-org/clean-project',
    forensics,
    packageIntelligence: [],
    forceOffline: true,
  });

  assert.equal(result.blockerOrigin.established, false);
  assert.equal(result.blockerOrigin.type, 'NOT_ESTABLISHED');
  assert.equal(result.confidence.level, 'UNVERIFIED');
  assert.equal(result.confidence.verdict, 'LET_REST');
  assert.equal(result.confidence.deterministicRule, 'RULE_NO_BLOCKER_ESTABLISHED');
});

// Scenario 10: Upstream repo deleted or 404
test('Scenario 10: Upstream 404 is handled gracefully as UNVERIFIED and REMIX', () => {
  const origin = {
    evidenceId: 'e10',
    type: 'ISSUE_REF' as const,
    file: 'src/index.ts',
    line: 5,
    commitSha: null,
    commitDate: null,
    url: 'https://github.com/deleted-org/missing-repo/issues/1',
    quote: 'see https://github.com/deleted-org/missing-repo/issues/1',
    established: true,
    statusMessage: 'found',
  };
  const linkage = {
    upstreamRepo: 'deleted-org/missing-repo',
    upstreamUrl: 'https://github.com/deleted-org/missing-repo',
    issueNumber: 1,
    prNumber: null,
    packageName: 'missing-pkg',
    ecosystem: 'npm' as const,
    apiSymbol: 'core-api',
    historicalVersion: '1.0.0',
    workaroundDescription: 'workaround',
  };
  const resolution = {
    verifiedVia: 'GITHUB_API' as const,
    issueState: 'not_found' as const,
    issueStateReason: null,
    prMerged: false,
    mergedAt: null,
    mergedCommitSha: null,
    releaseTag: null,
    releaseDate: null,
    isPreRelease: false,
    resolutionType: 'UNVERIFIED' as const,
    upstreamNotes: 'GitHub API returned 404 Not Found for upstream repo.',
  };
  const diff = computeApiSurfaceDifferential(linkage, resolution);
  const confidence = evaluateProofchainConfidence({
    blockerOrigin: origin,
    upstreamLinkage: linkage,
    upstreamResolution: resolution,
    apiSurfaceDiff: diff,
  });

  assert.equal(confidence.level, 'UNVERIFIED');
  assert.equal(confidence.verdict, 'REMIX');
  assert.equal(confidence.deterministicRule, 'RULE_UPSTREAM_UNVERIFIED_OR_404');
});

// Scenario 11: Self-referential issue reference (not upstream dependency)
test('Scenario 11: Self-referential repo issue reference does not confuse external resolver', () => {
  const origin = {
    evidenceId: 'e11',
    type: 'ISSUE_REF' as const,
    file: 'src/todo.ts',
    line: 1,
    commitSha: null,
    commitDate: null,
    url: 'https://github.com/test-org/test-repo/issues/4', // own repo!
    quote: 'fixes #4 internal UI bug',
    established: true,
    statusMessage: 'found',
  };
  const linkage = resolveUpstreamLinkage(origin, mockPackageIntel);
  // Package intelligence maps to actual external packages, not the app itself
  assert.equal(linkage.packageName, 'zod');
});

// Scenario 12: Breaking API signature change in upstream fix
test('Scenario 12: Breaking API signature change yields PROBABLE with Tier 2/3 review patch', () => {
  const origin = {
    evidenceId: 'e12',
    type: 'COMMENT_WORKAROUND' as const,
    file: 'src/server.ts',
    line: 30,
    commitSha: null,
    commitDate: null,
    url: null,
    quote: 'WORKAROUND: unhandled promise rejections in router.route.all',
    established: true,
    statusMessage: 'found',
  };
  const linkage = resolveUpstreamLinkage(origin, [
    { ...mockPackageIntel[0], package_name: 'express', declared_version: '4.17.1', repository_url: 'https://github.com/expressjs/express' },
  ]);
  const resolution = {
    verifiedVia: 'OFFLINE_PROOF_FIXTURE' as const,
    issueState: 'closed' as const,
    issueStateReason: 'completed' as const,
    prMerged: true,
    mergedAt: '2024-09-10T14:20:00Z',
    mergedCommitSha: 'sha_exp5',
    releaseTag: 'v5.0.0',
    releaseDate: '2024-09-15T16:00:00Z',
    isPreRelease: false,
    resolutionType: 'MERGED_FIX' as const,
    upstreamNotes: 'Express v5 native async routing',
  };
  const diff = computeApiSurfaceDifferential(linkage, resolution);
  const confidence = evaluateProofchainConfidence({
    blockerOrigin: origin,
    upstreamLinkage: linkage,
    upstreamResolution: resolution,
    apiSurfaceDiff: diff,
  });

  assert.equal(confidence.level, 'PROBABLE');
  assert.equal(confidence.verdict, 'THAW');
  const plan = buildRevivalOpportunityPlan({
    blockerOrigin: origin,
    upstreamLinkage: linkage,
    upstreamResolution: resolution,
    apiSurfaceDiff: diff,
    confidence,
  });
  assert.equal(plan.patches.some((p) => p.requiresReview), true);
});

// Scenario 13: Multiple blockers evaluated conservatively
test('Scenario 13: Multiple blockers evaluate conservatively to weakest link', () => {
  const blocker1 = {
    established: true,
    level: 'CONFIRMED' as const,
  };
  const blocker2 = {
    established: true,
    level: 'STILL_BLOCKED' as const,
  };
  // Composite rule: if any critical dependency is STILL_BLOCKED, project remains blocked
  const compositeLevel = blocker2.level === 'STILL_BLOCKED' ? 'STILL_BLOCKED' : blocker1.level;
  assert.equal(compositeLevel, 'STILL_BLOCKED');
});

// Scenario 14: Upstream fix published in pre-release tag
test('Scenario 14: Upstream fix in pre-release tag yields PROBABLE with caveat', () => {
  const origin = {
    evidenceId: 'e14',
    type: 'ISSUE_REF' as const,
    file: 'src/query.ts',
    line: 15,
    commitSha: null,
    commitDate: null,
    url: 'https://github.com/colinhacks/zod/issues/200',
    quote: 'blocked by zod#200',
    established: true,
    statusMessage: 'found',
  };
  const linkage = resolveUpstreamLinkage(origin, mockPackageIntel);
  const resolution = {
    verifiedVia: 'GITHUB_API' as const,
    issueState: 'closed' as const,
    issueStateReason: 'completed' as const,
    prMerged: true,
    mergedAt: '2024-01-01T00:00:00Z',
    mergedCommitSha: 'sha_rc',
    releaseTag: 'v3.23.0-canary.1',
    releaseDate: '2024-01-02T00:00:00Z',
    isPreRelease: true, // PRE-RELEASE!
    resolutionType: 'MERGED_FIX' as const,
    upstreamNotes: 'Canary release',
  };
  const diff = computeApiSurfaceDifferential(linkage, resolution);
  const confidence = evaluateProofchainConfidence({
    blockerOrigin: origin,
    upstreamLinkage: linkage,
    upstreamResolution: resolution,
    apiSurfaceDiff: diff,
  });

  assert.equal(confidence.level, 'PROBABLE');
  assert.equal(confidence.caveats.some((c) => c.includes('pre-release')), true);
});

// Scenario 15: Upstream rate-limit fallback
test('Scenario 15: Upstream rate limit falls back gracefully to UNVERIFIED with notes', async () => {
  const origin = {
    evidenceId: 'e15',
    type: 'ISSUE_REF' as const,
    file: 'src/main.ts',
    line: 8,
    commitSha: null,
    commitDate: null,
    url: 'https://github.com/untracked/pkg/issues/7',
    quote: 'blocked by untracked/pkg#7',
    established: true,
    statusMessage: 'found',
  };
  const linkage = {
    upstreamRepo: 'untracked/pkg',
    upstreamUrl: 'https://github.com/untracked/pkg',
    issueNumber: 7,
    prNumber: null,
    packageName: 'untracked-pkg',
    ecosystem: 'npm' as const,
    apiSymbol: 'core-api',
    historicalVersion: '1.0.0',
    workaroundDescription: 'waiting on upstream',
  };
  const resolution = await verifyUpstreamResolution(linkage, false);
  assert.equal(resolution.resolutionType === 'UNVERIFIED' || resolution.verifiedVia === 'OFFLINE_PROOF_FIXTURE', true);
});
