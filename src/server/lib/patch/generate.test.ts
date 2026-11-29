import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { assembleDeterministicPatch } from './generate.ts';
import { createRevivalZipBuffer } from './package.ts';
import type { CompressedForensicsPayload } from '../../../types/repository.ts';
import type { ThawDiagnosticResult } from '../../../types/diagnostic.ts';
import { OPPORTUNITY_SCORE_DISCLAIMER } from '../../../lib/forensic/scoring.ts';

const baseForensics: CompressedForensicsPayload = {
  repository: {
    full_name: 'demo/vision-stream',
    owner: 'demo',
    name: 'vision-stream',
    description: 'Realtime video tracker',
    language: 'TypeScript',
    default_branch: 'main',
    created_at: '2023-06-01T00:00:00Z',
    pushed_at: '2024-03-10T00:00:00Z',
    last_default_branch_commit_at: '2024-03-10T00:00:00Z',
    base_commit_sha: 'deadbeef1234567890abcdef',
    archived: false,
    stargazers_count: 14,
    html_url: 'https://github.com/demo/vision-stream',
  },
  analysis_reference_date: '2026-11-28T00:00:00Z',
  readme_excerpt: 'Uses package.json',
  readme_truncated: false,
  recent_commits: [],
  tree_summary: {
    total_entries: 2,
    truncated: false,
    paths: ['package.json', 'src/index.ts'],
    blob_shas: { 'package.json': 'sha-pkg-1', 'src/index.ts': 'sha-idx-1' },
  },
  manifests: [],
  dependencies: [],
  lockfiles_detected: [],
  source_snippets: [],
  open_issues_titles: [],
  payload_bytes: 512,
  secrets_redacted_count: 0,
};

const baseDiagnostic: ThawDiagnosticResult = {
  verdict: 'THAW',
  opportunity_score: 88,
  opportunity_breakdown: {
    evidence_quality: { score: 20, max: 25, reason: 'Manifest present' },
    dependency_maintenance: { score: 18, max: 20, reason: 'Minor drift' },
    configuration_health: { score: 18, max: 20, reason: 'Build scripts configured' },
    upgrade_path: { score: 18, max: 20, reason: 'Registry release matched' },
    reusable_structure: { score: 14, max: 15, reason: 'Modular structure' },
    total: 88,
    disclaimer: OPPORTUNITY_SCORE_DISCLAIMER,
  },
  blocker_headline: 'Outdated API client',
  breakthrough_headline: 'Streaming JSON mode shipped',
  research_verification_status: 'REGISTRY_VERIFIED',
  then_vs_now: {
    then_state: 'SDK lacked feature X',
    now_state: 'SDK v2 added feature X',
    proof_summary: 'Official registry changelog',
    next_action: 'Upgrade SDK',
  },
  stall_forensics: {
    suspected_root_cause: 'Legacy SDK limitation',
    cause_category: 'DEPENDENCY_VERSION_DRIFT',
    forensic_status: 'EVIDENCE_CONFIRMED',
    supporting_evidence: ['package.json pinned to 1.0.0'],
    conflicting_evidence: [],
    semantic_band: 'STRONG SEMANTIC MATCH',
    classification_method: 'RULE_BASED_FALLBACK',
    explanation: 'API endpoint was unsupported at time of last commit.',
  },
  ecosystem_delta: [],
  package_intelligence: [],
  blocker_vs_fix_diff: [
    {
      path: 'package.json',
      operation: 'UPDATE',
      base_blob_sha: 'sha-pkg-1',
      change_reason: 'Upgrade package',
      old_content_reference: '"sdk": "^1.0.0"',
      proposed_new_content: '{\n  "name": "vision-stream",\n  "dependencies": {\n    "sdk": "^2.4.0"\n  }\n}\n',
      supporting_evidence: 'Release v2.4.0',
      validation_steps: ['npm install', 'npm run build'],
    },
  ],
  first_executable_step: {
    command: 'npm install sdk@^2.4.0',
    working_directory: '.',
    prerequisites: ['Node 20+'],
    expected_result: 'Installs sdk 2.4.0',
    validation_command: 'npm run build',
  },
  patch_status: 'PATCH_READY',
  patch_unavailable_reason: null,
  grounding_citations: [],
};

test('assembleDeterministicPatch generates verified unified diff and ZIP archive with dependency-audit.json', async () => {
  const originalFiles = new Map([
    [
      'package.json',
      {
        content: '{\n  "name": "vision-stream",\n  "dependencies": {\n    "sdk": "^1.0.0"\n  }\n}\n',
        sha: 'sha-pkg-1',
      },
    ],
  ]);

  const result = assembleDeterministicPatch({
    forensics: baseForensics,
    diagnostic: baseDiagnostic,
    originalFiles,
    inspectedTreePaths: new Set(['package.json', 'src/index.ts']),
  });

  assert.equal(result.patch_available, true);
  assert.equal(result.validated_diffs.length, 1);
  assert.equal(result.validated_diffs[0].sha_verified, true);
  assert.equal(result.combined_patch.includes('--- a/package.json'), true);
  assert.equal(result.combined_patch.includes('+++ b/package.json'), true);
  assert.equal(result.combined_patch.includes('"sdk": "^2.4.0"'), true);
  assert.equal(result.metadata.tests_executed, false);
  assert.equal(result.metadata.base_commit_sha, 'deadbeef1234567890abcdef');
  assert.equal(result.dependency_audit.repository, 'demo/vision-stream');

  const zipBuf = await createRevivalZipBuffer(result);
  assert.equal(zipBuf.byteLength > 200, true);

  const zip = await JSZip.loadAsync(zipBuf);
  assert.ok(zip.file('REVIVE.md'));
  assert.ok(zip.file('patch-metadata.json'));
  assert.ok(zip.file('dependency-audit.json'));
  assert.ok(zip.file('revive.patch'));
});

test('assembleDeterministicPatch rejects base blob SHA mismatch and invalid JSON', () => {
  const originalFiles = new Map([
    [
      'package.json',
      {
        content: '{"name":"vision-stream"}',
        sha: 'actual-different-sha',
      },
    ],
  ]);

  const mismatchRes = assembleDeterministicPatch({
    forensics: baseForensics,
    diagnostic: baseDiagnostic,
    originalFiles,
    inspectedTreePaths: new Set(['package.json']),
  });

  assert.equal(mismatchRes.patch_available, false);
  assert.equal(mismatchRes.rejected_changes.length, 1);
  assert.equal(mismatchRes.rejected_changes[0].reason.includes('Base blob SHA mismatch'), true);

  const badJsonRes = assembleDeterministicPatch({
    forensics: baseForensics,
    diagnostic: {
      ...baseDiagnostic,
      blocker_vs_fix_diff: [
        {
          ...baseDiagnostic.blocker_vs_fix_diff[0],
          base_blob_sha: 'actual-different-sha',
          proposed_new_content: '{ invalid json',
        },
      ],
    },
    originalFiles,
    inspectedTreePaths: new Set(['package.json']),
  });

  assert.equal(badJsonRes.patch_available, false);
  assert.equal(badJsonRes.rejected_changes[0].reason.includes('Invalid JSON'), true);
});
