import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDeterministicDiagnostic, computeOpportunityBreakdown } from './scoring.ts';
import { buildDeterministicRemixConcept } from './remix.ts';
import { classifyRepositoryRuleBased } from '../ml/taxonomy.ts';
import { runDemoAnalysis, runDemoRemix, runDemoScan } from '../../server/lib/demo/demo-engine.ts';
import type { CompressedForensicsPayload } from '../../types/repository.ts';
import type { PackageIntelligenceItem } from '../../types/diagnostic.ts';

const baseForensics: CompressedForensicsPayload = {
  repository: {
    full_name: 'octo/test-cli',
    owner: 'octo',
    name: 'test-cli',
    description: 'CLI utility',
    language: 'TypeScript',
    default_branch: 'main',
    created_at: '2022-01-01T00:00:00Z',
    pushed_at: '2023-05-01T00:00:00Z',
    last_default_branch_commit_at: '2023-05-01T00:00:00Z',
    base_commit_sha: '1234567890abcdef',
    archived: false,
    stargazers_count: 10,
    html_url: 'https://github.com/octo/test-cli',
  },
  analysis_reference_date: '2026-11-28T00:00:00Z',
  readme_excerpt: '# Test CLI\n\nParses feeds.',
  readme_truncated: false,
  recent_commits: [
    {
      sha: '1234567890abcdef',
      date: '2023-05-01T00:00:00Z',
      message: 'Initial release',
      author_name: 'Octo',
      changed_files: ['package.json'],
    },
  ],
  tree_summary: {
    total_entries: 4,
    truncated: false,
    paths: ['package.json', 'tsconfig.json', 'README.md', 'src/cli.ts'],
    blob_shas: { 'package.json': 'blob1' },
  },
  manifests: [
    {
      path: 'package.json',
      blob_sha: 'blob1',
      content: JSON.stringify({
        name: 'test-cli',
        engines: { node: '>=20' },
        scripts: { build: 'tsc' },
        dependencies: { axios: '^0.27.2' },
      }),
      truncated: false,
    },
  ],
  dependencies: [
    {
      name: 'axios',
      declared_version: '^0.27.2',
      resolved_version: null,
      source_manifest: 'package.json',
      lockfile_used: null,
      section: 'dependencies',
    },
  ],
  lockfiles_detected: [],
  source_snippets: [],
  open_issues_titles: [],
  payload_bytes: 600,
  secrets_redacted_count: 0,
};

const pkgIntel: PackageIntelligenceItem[] = [
  {
    ecosystem: 'npm',
    package_name: 'axios',
    declared_version: '^0.27.2',
    resolved_version: null,
    latest_published_version: '1.7.9',
    latest_satisfying_range: '0.27.2',
    deprecated_notice: null,
    release_date: '2024-12-01T00:00:00Z',
    repository_url: 'https://github.com/axios/axios',
    release_url: 'https://github.com/axios/axios/releases',
    release_notes_excerpt: null,
    registry_url: 'https://registry.npmjs.org/axios',
    version_drift: 'MAJOR_BEHIND',
    compatibility_statement: 'Newer version detected; specific compatibility impact not verified.',
  },
];

test('computeOpportunityBreakdown sums factors transparently out of 100 with non-probability disclaimer', () => {
  const classification = classifyRepositoryRuleBased(baseForensics, pkgIntel);
  const breakdown = computeOpportunityBreakdown({
    forensics: baseForensics,
    packageIntel: pkgIntel,
    classification,
  });

  const sum =
    breakdown.evidence_quality.score +
    breakdown.dependency_maintenance.score +
    breakdown.configuration_health.score +
    breakdown.upgrade_path.score +
    breakdown.reusable_structure.score;

  assert.equal(breakdown.total, sum);
  assert.equal(breakdown.total >= 0 && breakdown.total <= 100, true);
  assert.equal(breakdown.disclaimer.includes('not a statistical probability'), true);
});

test('buildDeterministicDiagnostic avoids fabricating compatibility claims and avoids blind major bumps', () => {
  const classification = classifyRepositoryRuleBased(baseForensics, pkgIntel);
  const diag = buildDeterministicDiagnostic({
    forensics: baseForensics,
    packageIntelligence: pkgIntel,
    registryCitations: [
      {
        url: 'https://registry.npmjs.org/axios',
        title: 'axios (npm)',
        domain: 'registry.npmjs.org',
        verified: true,
      },
    ],
    classification,
  });

  assert.equal(diag.ecosystem_delta.length, 1);
  assert.equal(
    diag.ecosystem_delta[0].compatibility_notes,
    'Newer version detected; specific compatibility impact not verified.',
  );
  // Safe rule adds .nvmrc matching engines.node without blindly bumping axios 0.27 -> 1.7 in package.json
  assert.equal(diag.blocker_vs_fix_diff.some((c) => c.path === 'package.json'), false);
  assert.equal(diag.blocker_vs_fix_diff.some((c) => c.path === '.nvmrc' && c.operation === 'ADD'), true);
});

test('deterministic remix and demo engine produce complete zero-API-key outputs', () => {
  const remix = buildDeterministicRemixConcept(baseForensics, {
    ...baseForensics,
    repository: { ...baseForensics.repository, name: 'web-ui', full_name: 'octo/web-ui' },
  });
  assert.equal(remix.analysis_source, 'DETERMINISTIC_SYNTHESIS');
  assert.equal(remix.twelve_hour_implementation_plan.length, 4);

  const demoScan = runDemoScan();
  assert.equal(demoScan.repositories.length, 4);

  const caseA = runDemoAnalysis('thaw-showcase/podcast-feed-harvester');
  assert.ok(caseA);
  assert.equal(caseA.diagnostic.verdict, 'THAW');
  assert.equal(caseA.analysis_source, 'DEMO_FIXTURE');

  const demoRemix = runDemoRemix('thaw-showcase/campus-qr-checkin', 'thaw-showcase/cohort-pulse-analytics');
  assert.equal(demoRemix.analysis_source, 'DEMO_FIXTURE');
});
