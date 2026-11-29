import test from 'node:test';
import assert from 'node:assert/strict';
import {
  comparePep440,
  maxSatisfyingPep440,
  parsePep440,
  satisfiesPep440Specifier,
} from './pep440.ts';

test('parsePep440 and comparePep440 order Python versions accurately', () => {
  assert.ok(parsePep440('2.31.0'));
  assert.ok(parsePep440('1!2.0.0rc1'));
  assert.equal(comparePep440('2.32.3', '2.31.0') > 0, true);
  assert.equal(comparePep440('1.0.0rc1', '1.0.0') < 0, true);
  assert.equal(comparePep440('1.0.0', '1.0.0.post1') < 0, true);
});

test('satisfiesPep440Specifier evaluates ~=, >=, <, and == clauses', () => {
  assert.equal(satisfiesPep440Specifier('2.32.3', '>=2.28,<3.0'), true);
  assert.equal(satisfiesPep440Specifier('3.0.0', '>=2.28,<3.0'), false);
  assert.equal(satisfiesPep440Specifier('1.4.8', '~=1.4.2'), true);
  assert.equal(satisfiesPep440Specifier('1.5.0', '~=1.4.2'), false);
});

test('maxSatisfyingPep440 picks highest stable version matching specifier', () => {
  const versions = ['1.4.0', '1.4.2', '1.4.9', '1.5.0', '1.5.1rc1', '2.0.0'];
  assert.equal(maxSatisfyingPep440(versions, '~=1.4.2'), '1.4.9');
  assert.equal(maxSatisfyingPep440(versions, '>=1.0,<2.0'), '1.5.0');
});
