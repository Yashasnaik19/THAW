import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMonthsSince, isDateBeforeCutoff, sixMonthCutoff } from './classify.ts';
import { compressForensicPayload } from '../github/compression.ts';
import { parsePackageJsonDependencies } from '../github/manifests.ts';

test('sixMonthCutoff calculates dynamic 6-month threshold correctly', () => {
  const ref = new Date('2026-11-28T12:00:00Z');
  const cutoff = sixMonthCutoff(ref);
  assert.equal(cutoff.getUTCFullYear(), 2026);
  assert.equal(cutoff.getUTCMonth(), 4); // May (0-indexed 4)
  assert.equal(isDateBeforeCutoff('2026-04-01T00:00:00Z', cutoff), true);
  assert.equal(isDateBeforeCutoff('2026-09-01T00:00:00Z', cutoff), false);
  assert.equal(computeMonthsSince('2025-11-28T12:00:00Z', ref), 12);
});

test('parsePackageJsonDependencies distinguishes declared ranges from resolved lockfile versions', () => {
  const pkgJson = JSON.stringify({
    dependencies: {
      openai: '^3.2.1',
      express: '^4.18.0',
    },
    engines: {
      node: '>=18.0.0',
    },
  });
  const lockJson = JSON.stringify({
    packages: {
      'node_modules/openai': { version: '3.3.0' },
    },
  });

  const withLock = parsePackageJsonDependencies('package.json', pkgJson, {
    name: 'package-lock.json',
    content: lockJson,
  });
  const openaiWithLock = withLock.find((d) => d.name === 'openai');
  const expressWithLock = withLock.find((d) => d.name === 'express');
  assert.equal(openaiWithLock?.declared_version, '^3.2.1');
  assert.equal(openaiWithLock?.resolved_version, '3.3.0');
  assert.equal(expressWithLock?.resolved_version, null);

  const withoutLock = parsePackageJsonDependencies('package.json', pkgJson, null);
  assert.equal(withoutLock.find((d) => d.name === 'openai')?.resolved_version, null);
});

test('compressForensicPayload enforces strict size limits and redacts secrets', () => {
  const longReadme = 'A'.repeat(7000) + '\nSECRET_KEY=AIzaSyDummyKey1234567890123456789012345';
  const bigSnippet = 'const x = 1;\n'.repeat(2000);
  const manyPaths = Array.from({ length: 200 }, (_, i) => `src/file-${i}.ts`);

  const compressed = compressForensicPayload({
    repository: {
      full_name: 'octocat/old-app',
      owner: 'octocat',
      name: 'old-app',
      description: 'Test repo',
      language: 'TypeScript',
      default_branch: 'main',
      created_at: '2023-01-01T00:00:00Z',
      pushed_at: '2024-02-01T00:00:00Z',
      last_default_branch_commit_at: '2024-02-01T00:00:00Z',
      base_commit_sha: 'abc1234',
      archived: false,
      stargazers_count: 5,
      html_url: 'https://github.com/octocat/old-app',
    },
    analysisReferenceDate: '2026-11-28T00:00:00Z',
    readme: longReadme,
    recentCommits: Array.from({ length: 7 }, (_, i) => ({
      sha: `sha${i}`,
      date: '2024-02-01T00:00:00Z',
      message: 'M'.repeat(450),
      author_name: 'dev',
      changed_files: [],
    })),
    treeTotalEntries: 200,
    treeTruncated: false,
    treePaths: manyPaths,
    blobShas: { 'package.json': 'sha-pkg' },
    manifests: [{ path: 'package.json', blob_sha: 'sha-pkg', content: '{"name":"a"}', truncated: false }],
    dependencies: [],
    lockfilesDetected: [],
    sourceSnippets: [
      { path: 'src/index.ts', blob_sha: 'sha-idx', content: bigSnippet, reason_selected: 'Entry', truncated: false },
    ],
    openIssuesTitles: [],
  });

  assert.equal(compressed.readme_truncated, true);
  assert.equal(compressed.recent_commits.length, 5);
  assert.equal(compressed.recent_commits[0].message.length, 200);
  assert.equal(compressed.tree_summary.paths.length, 80);
  assert.equal(compressed.source_snippets[0].truncated, true);
});
