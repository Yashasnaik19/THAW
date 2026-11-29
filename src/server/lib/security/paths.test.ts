import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePatchFilePath } from './paths.ts';
import { redactSecrets, validateGitHubUsername, sanitizeExternalUrl } from './sanitize.ts';

test('validatePatchFilePath rejects traversal, absolute, secret, workflow, and lockfile paths', () => {
  const tree = new Set(['package.json', 'src/index.ts', 'README.md']);

  assert.equal(validatePatchFilePath('/etc/passwd', 'UPDATE', tree).safe, false);
  assert.equal(validatePatchFilePath('C:\\Windows\\system.ini', 'UPDATE', tree).safe, false);
  assert.equal(validatePatchFilePath('../outside.ts', 'ADD', tree).safe, false);
  assert.equal(validatePatchFilePath('src/../../secret.ts', 'UPDATE', tree).safe, false);
  assert.equal(validatePatchFilePath('.env', 'ADD', tree).safe, false);
  assert.equal(validatePatchFilePath('.env.production', 'ADD', tree).safe, false);
  assert.equal(validatePatchFilePath('.github/workflows/deploy.yml', 'ADD', tree).safe, false);
  assert.equal(validatePatchFilePath('assets/logo.png', 'ADD', tree).safe, false);
  assert.equal(validatePatchFilePath('package-lock.json', 'UPDATE', new Set(['package-lock.json'])).safe, false);
  assert.equal(validatePatchFilePath('src/nonexistent.ts', 'UPDATE', tree).safe, false);

  assert.equal(validatePatchFilePath('package.json', 'UPDATE', tree).safe, true);
  assert.equal(validatePatchFilePath('src/index.ts', 'UPDATE', tree).safe, true);
  assert.equal(validatePatchFilePath('src/revival-adapter.ts', 'ADD', tree).safe, true);
});

test('redactSecrets redacts API keys, GitHub tokens, and DB passwords without false positives on env lookups', () => {
  const raw = 'GITHUB_TOKEN=ghp_1234567890abcdefghij1234567890\nGEMINI=AIzaSyDummyKey1234567890123456789012345\nDB=postgres://admin:supersecretpw@db.example.com:5432/app';
  const res = redactSecrets(raw);
  assert.equal(res.redactedCount >= 3, true);
  assert.equal(res.text.includes('ghp_'), false);
  assert.equal(res.text.includes('AIzaSy'), false);
  assert.equal(res.text.includes('supersecretpw'), false);

  const safeEnvCode = 'const apiKey = process.env.EXAMPLE_API_KEY;\nconst token = import.meta.env.VITE_TOKEN;';
  assert.equal(redactSecrets(safeEnvCode).redactedCount, 0);
});

test('validateGitHubUsername and sanitizeExternalUrl enforce strict formats', () => {
  assert.equal(validateGitHubUsername('yashasnaik19').valid, true);
  assert.equal(validateGitHubUsername('@octocat').normalized, 'octocat');
  assert.equal(validateGitHubUsername('-bad').valid, false);
  assert.equal(validateGitHubUsername('bad/path').valid, false);

  assert.equal(sanitizeExternalUrl('https://docs.github.com/en/rest')?.startsWith('https://'), true);
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('http://127.0.0.1:3000/secret'), null);
  assert.equal(sanitizeExternalUrl('http://169.254.169.254/latest/meta-data/'), null);
});
