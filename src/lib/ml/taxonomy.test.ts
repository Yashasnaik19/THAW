import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAUSE_TAXONOMY,
  classifyRepositoryRuleBased,
  cosineSimilarity,
  extractRepositoryEvidenceSignals,
  mapSimilarityToBand,
  rankCategoriesFromEmbeddings,
} from './taxonomy.ts';
import type { CompressedForensicsPayload } from '../../types/repository.ts';

const sampleForensics: CompressedForensicsPayload = {
  repository: {
    full_name: 'demo/legacy-pkg',
    owner: 'demo',
    name: 'legacy-pkg',
    description: 'Uses deprecated request library',
    language: 'TypeScript',
    default_branch: 'main',
    created_at: '2022-01-01T00:00:00Z',
    pushed_at: '2023-01-01T00:00:00Z',
    last_default_branch_commit_at: '2023-01-01T00:00:00Z',
    base_commit_sha: 'abc1234',
    archived: false,
    stargazers_count: 5,
    html_url: 'https://github.com/demo/legacy-pkg',
  },
  analysis_reference_date: '2026-11-28T00:00:00Z',
  readme_excerpt: 'Uses deprecated request library for RSS downloads.',
  readme_truncated: false,
  recent_commits: [
    {
      sha: 'abc1234567',
      date: '2023-01-01T00:00:00Z',
      message: 'WIP: request TLS handshake fails on Node 20',
      author_name: 'Dev',
      changed_files: ['package.json'],
    },
  ],
  tree_summary: {
    total_entries: 3,
    truncated: false,
    paths: ['package.json', 'README.md', 'src/index.ts'],
    blob_shas: { 'package.json': 'sha1' },
  },
  manifests: [
    {
      path: 'package.json',
      blob_sha: 'sha1',
      content: '{"name":"legacy-pkg","dependencies":{"request":"^2.88.2"}}',
      truncated: false,
    },
  ],
  dependencies: [
    {
      name: 'request',
      declared_version: '^2.88.2',
      resolved_version: null,
      source_manifest: 'package.json',
      lockfile_used: null,
      section: 'dependencies',
    },
  ],
  lockfiles_detected: [],
  source_snippets: [],
  open_issues_titles: ['request deprecated'],
  payload_bytes: 400,
  secrets_redacted_count: 0,
};

test('taxonomy covers all 10 required categories and maps qualitative similarity bands', () => {
  assert.equal(CAUSE_TAXONOMY.length, 10);
  assert.equal(cosineSimilarity([1, 0, 0], [1, 0, 0]), 1);
  assert.equal(cosineSimilarity([1, 0, 0], [0, 1, 0]), 0);
  assert.equal(mapSimilarityToBand(0.65), 'STRONG SEMANTIC MATCH');
  assert.equal(mapSimilarityToBand(0.42), 'POSSIBLE MATCH');
  assert.equal(mapSimilarityToBand(0.28), 'LOW CONFIDENCE');
  assert.equal(mapSimilarityToBand(0.15), 'INSUFFICIENT EVIDENCE');
});

test('rankCategoriesFromEmbeddings returns UNCERTAIN when evidence is sparse or similarity low', () => {
  const emptyForensics: CompressedForensicsPayload = {
    ...sampleForensics,
    repository: { ...sampleForensics.repository, description: null },
    readme_excerpt: null,
    recent_commits: [],
    manifests: [],
    dependencies: [],
    open_issues_titles: [],
  };

  const emptySignals = extractRepositoryEvidenceSignals(emptyForensics, []);
  const res = rankCategoriesFromEmbeddings({
    evidenceEmbedding: [0.1, 0.2],
    categoryEmbeddings: [{ category: 'DEPRECATED_DEPENDENCY', vectors: [[0.9, 0.1]] }],
    signals: emptySignals,
    packageIntel: [],
    backend: 'wasm',
  });

  assert.equal(res.top_category, 'UNCERTAIN');
  assert.equal(res.band, 'INSUFFICIENT EVIDENCE');
});

test('classifyRepositoryRuleBased detects deprecated dependencies deterministically', () => {
  const res = classifyRepositoryRuleBased(sampleForensics, [
    {
      ecosystem: 'npm',
      package_name: 'request',
      declared_version: '^2.88.2',
      resolved_version: null,
      latest_published_version: '2.88.2',
      latest_satisfying_range: '2.88.2',
      deprecated_notice: 'request has been deprecated',
      release_date: null,
      repository_url: null,
      release_url: null,
      release_notes_excerpt: null,
      registry_url: 'https://registry.npmjs.org/request',
      version_drift: 'DEPRECATED',
      compatibility_statement: 'Deprecated on npm.',
    },
  ]);

  assert.equal(res.top_category, 'DEPRECATED_DEPENDENCY');
  assert.equal(res.method, 'RULE_BASED_FALLBACK');
  assert.notEqual(res.band, 'INSUFFICIENT EVIDENCE');
});
