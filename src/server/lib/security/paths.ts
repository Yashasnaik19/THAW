import path from 'node:path';

const FORBIDDEN_EXACT_NAMES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  '.env.test',
  '.npmrc',
  '.pypirc',
  'id_rsa',
  'id_ed25519',
  'credentials.json',
  'service-account.json',
]);

const FORBIDDEN_EXTENSIONS = new Set([
  '.pem',
  '.key',
  '.p12',
  '.pfx',
  '.jks',
  '.crt',
  '.cer',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.pdf',
  '.zip',
  '.tar',
  '.gz',
  '.7z',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.wasm',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.mp4',
  '.mp3',
  '.wav',
  '.sqlite',
  '.db',
  '.lockb',
]);

const LOCKFILE_NAMES = new Set([
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'poetry.lock',
  'uv.lock',
  'cargo.lock',
  'pipfile.lock',
]);

export interface PathSafetyCheck {
  safe: boolean;
  normalizedPath: string;
  reason?: string;
}

export function validatePatchFilePath(
  rawPath: string,
  operation: 'UPDATE' | 'ADD',
  inspectedTreePaths?: Set<string>,
): PathSafetyCheck {
  if (!rawPath || typeof rawPath !== 'string') {
    return { safe: false, normalizedPath: '', reason: 'File path is empty.' };
  }

  const trimmed = rawPath.trim();
  if (trimmed.includes('\0')) {
    return { safe: false, normalizedPath: '', reason: 'Path contains null bytes.' };
  }

  if (trimmed.startsWith('/') || trimmed.startsWith('\\') || /^[a-zA-Z]:/.test(trimmed)) {
    return { safe: false, normalizedPath: '', reason: 'Absolute paths are forbidden in revival patches.' };
  }

  // Normalize POSIX separators
  const posixNormalized = path.posix.normalize(trimmed.replace(/\\/g, '/'));
  if (
    posixNormalized === '.' ||
    posixNormalized === '..' ||
    posixNormalized.startsWith('../') ||
    posixNormalized.includes('/../')
  ) {
    return { safe: false, normalizedPath: '', reason: 'Directory traversal (..) is forbidden.' };
  }

  const lower = posixNormalized.toLowerCase();
  const baseName = path.posix.basename(lower);
  const ext = path.posix.extname(lower);

  if (
    FORBIDDEN_EXACT_NAMES.has(baseName) ||
    baseName.startsWith('.env.') ||
    lower.includes('secret') ||
    lower.includes('credential')
  ) {
    return { safe: false, normalizedPath: posixNormalized, reason: `Security-sensitive file "${posixNormalized}" cannot be patched automatically.` };
  }

  if (FORBIDDEN_EXTENSIONS.has(ext)) {
    return { safe: false, normalizedPath: posixNormalized, reason: `Binary or key extension "${ext}" cannot be patched.` };
  }

  if (lower.startsWith('.github/workflows/') || lower === '.github/workflows' || lower.startsWith('.git/')) {
    return { safe: false, normalizedPath: posixNormalized, reason: 'GitHub workflow and repository metadata directories are protected.' };
  }

  if (LOCKFILE_NAMES.has(baseName)) {
    return {
      safe: false,
      normalizedPath: posixNormalized,
      reason: `Lockfile "${posixNormalized}" is not modified directly; run the package manager install command in REVIVE.md instead.`,
    };
  }

  if (operation === 'UPDATE' && inspectedTreePaths && inspectedTreePaths.size > 0 && !inspectedTreePaths.has(posixNormalized)) {
    return {
      safe: false,
      normalizedPath: posixNormalized,
      reason: `Target file "${posixNormalized}" was not found in the inspected repository tree.`,
    };
  }

  return { safe: true, normalizedPath: posixNormalized };
}
