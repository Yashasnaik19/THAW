export interface ParsedPep440 {
  raw: string;
  epoch: number;
  release: number[];
  pre: { tag: string; num: number } | null;
  post: number | null;
  dev: number | null;
}

const PEP440_RE =
  /^v?(?:(\d+)!)?(\d+(?:\.\d+)*)(?:[-._]?(a|alpha|b|beta|c|rc|pre|preview)[-_.]?(\d*))?(?:[-._]?(post|rev|r)[-_.]?(\d*))?(?:[-._]?dev[-_.]?(\d*))?(?:\+[a-z0-9._-]+)?$/i;

function normalizePreTag(tag: string): string {
  const lower = tag.toLowerCase();
  if (lower === 'a' || lower === 'alpha') return 'a';
  if (lower === 'b' || lower === 'beta') return 'b';
  return 'rc';
}

export function parsePep440(version: string): ParsedPep440 | null {
  const trimmed = version.trim();
  const match = PEP440_RE.exec(trimmed);
  if (!match) {
    return null;
  }

  const epoch = match[1] ? Number(match[1]) : 0;
  const release = match[2].split('.').map((n) => Number(n));
  const pre = match[3]
    ? { tag: normalizePreTag(match[3]), num: match[4] ? Number(match[4]) : 0 }
    : null;
  const post = match[5] ? (match[6] ? Number(match[6]) : 0) : null;
  const dev = match[7] !== undefined && match[0].toLowerCase().includes('dev')
    ? (match[7] ? Number(match[7]) : 0)
    : null;

  return { raw: trimmed, epoch, release, pre, post, dev };
}

function compareArrays(a: number[], b: number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    if (va !== vb) return va < vb ? -1 : 1;
  }
  return 0;
}

function preTagOrder(tag: string): number {
  if (tag === 'a') return 0;
  if (tag === 'b') return 1;
  return 2; // rc
}

/**
 * PEP 440 version comparison: returns -1 if a < b, 0 if equal, 1 if a > b.
 */
export function comparePep440(aStr: string, bStr: string): number {
  const a = parsePep440(aStr);
  const b = parsePep440(bStr);
  if (!a || !b) {
    return aStr.localeCompare(bStr);
  }

  if (a.epoch !== b.epoch) return a.epoch < b.epoch ? -1 : 1;
  const relCmp = compareArrays(a.release, b.release);
  if (relCmp !== 0) return relCmp;

  // dev-only without pre is older than pre and final; post > final > pre > dev
  const rank = (v: ParsedPep440): number => {
    if (v.dev !== null && v.pre === null && v.post === null) return 0;
    if (v.pre !== null) return 1;
    if (v.post !== null) return 3;
    return 2; // final release
  };

  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra < rb ? -1 : 1;

  if (a.pre && b.pre) {
    const pa = preTagOrder(a.pre.tag);
    const pb = preTagOrder(b.pre.tag);
    if (pa !== pb) return pa < pb ? -1 : 1;
    if (a.pre.num !== b.pre.num) return a.pre.num < b.pre.num ? -1 : 1;
  }

  if (a.post !== null && b.post !== null && a.post !== b.post) {
    return a.post < b.post ? -1 : 1;
  }

  if (a.dev !== null && b.dev !== null && a.dev !== b.dev) {
    return a.dev < b.dev ? -1 : 1;
  }
  if ((a.dev !== null) !== (b.dev !== null)) {
    return a.dev !== null ? -1 : 1;
  }

  return 0;
}

export function isPrereleasePep440(version: string): boolean {
  const p = parsePep440(version);
  return Boolean(p && (p.pre !== null || p.dev !== null));
}

export function satisfiesPep440Specifier(version: string, specSet: string): boolean {
  const candidate = parsePep440(version);
  if (!candidate) return false;

  const trimmed = specSet.trim();
  if (!trimmed || trimmed === '*') return true;

  const clauses = trimmed
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const clause of clauses) {
    const m = /^(===|==|~=|!=|<=|>=|<|>)\s*(.+)$/.exec(clause);
    if (!m) {
      // Bare version in requirements treated as exact pin
      if (parsePep440(clause) && comparePep440(version, clause) !== 0) {
        return false;
      }
      continue;
    }

    const op = m[1];
    const targetRaw = m[2].trim();

    if (op === '===') {
      if (version.trim() !== targetRaw) return false;
      continue;
    }

    if (targetRaw.endsWith('.*')) {
      const prefix = targetRaw.slice(0, -2);
      const parsedTarget = parsePep440(prefix);
      if (!parsedTarget) return false;
      const matchesPrefix = parsedTarget.release.every(
        (val, idx) => (candidate.release[idx] ?? 0) === val,
      );
      if (op === '==' && !matchesPrefix) return false;
      if (op === '!=' && matchesPrefix) return false;
      continue;
    }

    if (op === '~=') {
      const parsedTarget = parsePep440(targetRaw);
      if (!parsedTarget || parsedTarget.release.length < 2) return false;
      if (comparePep440(version, targetRaw) < 0) return false;
      const upperRelease = parsedTarget.release.slice(0, -1);
      upperRelease[upperRelease.length - 1] += 1;
      const upperBound = upperRelease.join('.');
      if (comparePep440(version, upperBound) >= 0) return false;
      continue;
    }

    const cmp = comparePep440(version, targetRaw);
    if (op === '==' && cmp !== 0) return false;
    if (op === '!=' && cmp === 0) return false;
    if (op === '>=' && cmp < 0) return false;
    if (op === '<=' && cmp > 0) return false;
    if (op === '>' && cmp <= 0) return false;
    if (op === '<' && cmp >= 0) return false;
  }

  return true;
}

export function maxSatisfyingPep440(versions: string[], specSet: string): string | null {
  const allowPre = /[a-z]/i.test(specSet);
  const matching = versions.filter((v) => {
    if (!parsePep440(v)) return false;
    if (!allowPre && isPrereleasePep440(v)) return false;
    return satisfiesPep440Specifier(v, specSet);
  });
  if (matching.length === 0) return null;
  matching.sort((a, b) => comparePep440(b, a));
  return matching[0];
}
