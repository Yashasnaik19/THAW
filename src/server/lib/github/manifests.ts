import type {
  DependencyEntry,
  ManifestSnapshot,
  RateLimitInfo,
  SourceSnippet,
} from '../../../types/repository.ts';
import { githubFetchJson, mapWithConcurrency } from './client.ts';
import type { RepositoryTreeData } from './tree.ts';

interface RawContentFile {
  type: 'file' | 'dir' | 'symlink' | 'submodule';
  encoding?: string;
  content?: string;
  sha: string;
  size: number;
  path: string;
}

interface RawIssue {
  title: string;
  pull_request?: unknown;
}

const PRIMARY_MANIFEST_NAMES = new Set([
  'package.json',
  'requirements.txt',
  'pyproject.toml',
  'cargo.toml',
  'go.mod',
  'pom.xml',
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

export async function fetchRawGitHubFile(
  owner: string,
  repo: string,
  filePath: string,
  ref = 'main',
): Promise<string | null> {
  const encodedPath = filePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const url = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(ref)}/${encodedPath}`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'THAW-Repository-Forensics/1.0' },
      signal: AbortSignal.timeout(7_000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

export async function fetchGitHubFileContent(
  owner: string,
  repo: string,
  filePath: string,
  ref?: string,
  knownBlobSha?: string,
): Promise<{ content: string; sha: string; size: number; rateLimit: RateLimitInfo | null } | null> {
  // Prefer raw.githubusercontent.com when the blob SHA was already obtained from Git Trees API
  if (knownBlobSha && ref) {
    const raw = await fetchRawGitHubFile(owner, repo, filePath, ref);
    if (raw !== null) {
      return {
        content: raw,
        sha: knownBlobSha,
        size: Buffer.byteLength(raw, 'utf8'),
        rateLimit: null,
      };
    }
  }

  const encodedPath = filePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const refQuery = ref ? `?ref=${encodeURIComponent(ref)}` : '';
  const res = await githubFetchJson<RawContentFile>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}${refQuery}`,
    { allowNotFound: true },
  );

  if (!res.data || res.data.type !== 'file' || !res.data.content) {
    return null;
  }

  const decoded =
    res.data.encoding === 'base64'
      ? Buffer.from(res.data.content.replace(/\n/g, ''), 'base64').toString('utf8')
      : res.data.content;

  return {
    content: decoded,
    sha: res.data.sha,
    size: res.data.size,
    rateLimit: res.rateLimit,
  };
}

export async function fetchReadmeExcerpt(
  owner: string,
  repo: string,
  ref = 'main',
  treePaths: string[] = [],
): Promise<{ content: string | null; rateLimit: RateLimitInfo | null }> {
  const readmePath = treePaths.find((p) => /^readme(\.(md|mdx|txt|rst))?$/i.test(p));
  if (readmePath) {
    const raw = await fetchRawGitHubFile(owner, repo, readmePath, ref);
    if (raw !== null) {
      return { content: raw, rateLimit: null };
    }
  }

  const refQuery = ref ? `?ref=${encodeURIComponent(ref)}` : '';
  const res = await githubFetchJson<RawContentFile>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme${refQuery}`,
    { allowNotFound: true },
  );

  if (!res.data || !res.data.content) {
    return { content: null, rateLimit: res.rateLimit };
  }

  const decoded =
    res.data.encoding === 'base64'
      ? Buffer.from(res.data.content.replace(/\n/g, ''), 'base64').toString('utf8')
      : res.data.content;

  return { content: decoded, rateLimit: res.rateLimit };
}

export async function fetchOpenIssueTitles(
  owner: string,
  repo: string,
): Promise<{ titles: string[]; rateLimit: RateLimitInfo | null }> {
  const res = await githubFetchJson<RawIssue[]>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?state=open&per_page=8`,
    { allowNotFound: true },
  );

  const titles = (res.data ?? [])
    .filter((issue) => !issue.pull_request && issue.title)
    .slice(0, 5)
    .map((issue) => issue.title.slice(0, 180));

  return { titles, rateLimit: res.rateLimit };
}

export function parsePackageJsonDependencies(
  manifestPath: string,
  content: string,
  lockfileContent?: { name: string; content: string } | null,
): DependencyEntry[] {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(content) as Record<string, unknown>;
  } catch {
    return [];
  }

  const resolvedMap = new Map<string, string>();
  if (lockfileContent && lockfileContent.name === 'package-lock.json') {
    try {
      const lock = JSON.parse(lockfileContent.content) as {
        packages?: Record<string, { version?: string }>;
        dependencies?: Record<string, { version?: string }>;
      };
      if (lock.packages) {
        for (const [pkgPath, meta] of Object.entries(lock.packages)) {
          if (pkgPath.startsWith('node_modules/') && meta.version) {
            const pkgName = pkgPath.slice('node_modules/'.length);
            if (!pkgName.includes('node_modules/')) {
              resolvedMap.set(pkgName, meta.version);
            }
          }
        }
      }
      if (lock.dependencies) {
        for (const [pkgName, meta] of Object.entries(lock.dependencies)) {
          if (meta.version && !resolvedMap.has(pkgName)) {
            resolvedMap.set(pkgName, meta.version);
          }
        }
      }
    } catch {
      // Malformed lockfile ignored cleanly
    }
  } else if (lockfileContent && lockfileContent.name === 'yarn.lock') {
    const yarnBlockRe = /^"?(@?[^@\s"]+)@[^":\n]+"?:\n\s+version\s+"([^"]+)"/gm;
    let match: RegExpExecArray | null;
    while ((match = yarnBlockRe.exec(lockfileContent.content)) !== null) {
      resolvedMap.set(match[1], match[2]);
    }
  } else if (lockfileContent && lockfileContent.name === 'pnpm-lock.yaml') {
    const pnpmDepRe = /^\s{2,4}['"]?(@?[a-zA-Z0-9._/-]+)['"]?:\s*(?:\n\s+specifier:[^\n]*\n\s+version:\s*([^\s(]+)|([^\s]+))/gm;
    let match: RegExpExecArray | null;
    while ((match = pnpmDepRe.exec(lockfileContent.content)) !== null) {
      const ver = match[2] || match[3];
      if (ver && /^\d+\./.test(ver)) {
        resolvedMap.set(match[1], ver);
      }
    }
  }

  const entries: DependencyEntry[] = [];
  const sections: Array<'dependencies' | 'devDependencies' | 'peerDependencies'> = [
    'dependencies',
    'devDependencies',
    'peerDependencies',
  ];

  for (const section of sections) {
    const group = parsed[section];
    if (!group || typeof group !== 'object') {
      continue;
    }
    for (const [name, ver] of Object.entries(group as Record<string, unknown>)) {
      if (typeof ver !== 'string') {
        continue;
      }
      entries.push({
        name,
        declared_version: ver,
        resolved_version: resolvedMap.get(name) ?? null,
        source_manifest: manifestPath,
        lockfile_used: resolvedMap.has(name) && lockfileContent ? lockfileContent.name : null,
        section,
      });
    }
  }

  if (parsed.engines && typeof parsed.engines === 'object') {
    for (const [runtime, ver] of Object.entries(parsed.engines as Record<string, unknown>)) {
      if (typeof ver === 'string') {
        entries.push({
          name: `runtime:${runtime}`,
          declared_version: ver,
          resolved_version: null,
          source_manifest: manifestPath,
          lockfile_used: null,
          section: 'runtime',
        });
      }
    }
  }

  return entries;
}

export function parseRequirementsTxt(
  manifestPath: string,
  content: string,
): DependencyEntry[] {
  const entries: DependencyEntry[] = [];
  for (const rawLine of content.split('\n')) {
    const line = rawLine.split('#')[0].trim();
    if (!line || line.startsWith('-')) {
      continue;
    }
    const match = /^([a-zA-Z0-9_.\-[\]]+)\s*([=<>!~]=?.*)?$/.exec(line);
    if (match) {
      const declared = match[2]?.trim() || '*';
      const exactPin = declared.startsWith('==') ? declared.slice(2).trim() : null;
      entries.push({
        name: match[1],
        declared_version: declared,
        resolved_version: exactPin,
        source_manifest: manifestPath,
        lockfile_used: exactPin ? manifestPath : null,
        section: 'dependencies',
      });
    }
  }
  return entries;
}

export function parsePyprojectToml(manifestPath: string, content: string): DependencyEntry[] {
  const entries: DependencyEntry[] = [];
  const reqPython = /requires-python\s*=\s*["']([^"']+)["']/.exec(content);
  if (reqPython) {
    entries.push({
      name: 'runtime:python',
      declared_version: reqPython[1],
      resolved_version: null,
      source_manifest: manifestPath,
      lockfile_used: null,
      section: 'runtime',
    });
  }

  const depMatches = content.matchAll(/["']([a-zA-Z0-9_.\-[\]]+)\s*([=<>!~][^"']*)?["']/g);
  const seen = new Set<string>();
  for (const m of depMatches) {
    const name = m[1];
    if (seen.has(name) || name === 'requires-python' || name.length < 2) {
      continue;
    }
    if (m[2]) {
      seen.add(name);
      entries.push({
        name,
        declared_version: m[2].trim(),
        resolved_version: null,
        source_manifest: manifestPath,
        lockfile_used: null,
        section: 'dependencies',
      });
    }
  }
  return entries.slice(0, 40);
}

export function parseCargoToml(manifestPath: string, content: string): DependencyEntry[] {
  const entries: DependencyEntry[] = [];
  let inDeps = false;
  let section: DependencyEntry['section'] = 'dependencies';

  for (const rawLine of content.split('\n')) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;

    if (line.startsWith('[')) {
      const lowerHeader = line.toLowerCase();
      inDeps = lowerHeader === '[dependencies]' || lowerHeader === '[dev-dependencies]';
      section = lowerHeader === '[dev-dependencies]' ? 'devDependencies' : 'dependencies';
      continue;
    }

    if (!inDeps) continue;

    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const name = line.slice(0, eqIdx).trim();
    const rhs = line.slice(eqIdx + 1).trim();

    const simpleVer = /^["']([^"']+)["']$/.exec(rhs);
    const tableVer = /version\s*=\s*["']([^"']+)["']/.exec(rhs);
    const declared = simpleVer?.[1] ?? tableVer?.[1];
    if (name && declared) {
      entries.push({
        name,
        declared_version: declared,
        resolved_version: null,
        source_manifest: manifestPath,
        lockfile_used: null,
        section,
      });
    }
  }

  return entries.slice(0, 40);
}

export function selectIntelligentSourcePaths(
  treePaths: string[],
  blobSizes: Record<string, number>,
): Array<{ path: string; reason: string }> {
  const candidates: Array<{ path: string; score: number; reason: string }> = [];

  for (const p of treePaths) {
    const lower = p.toLowerCase();
    const base = lower.split('/').pop() || '';
    const size = blobSizes[p] ?? 0;

    // Skip manifests/lockfiles (fetched separately) and oversized files (> 60KB)
    if (PRIMARY_MANIFEST_NAMES.has(base) || LOCKFILE_NAMES.has(base) || base.startsWith('readme')) {
      continue;
    }
    if (size > 60_000) {
      continue;
    }

    let score = 0;
    let reason = 'Repository source module';

    if (/^(src\/)?(index|main|app|server|cli|bot)\.(ts|tsx|js|jsx|py|rs|go)$/.test(lower)) {
      score = 100;
      reason = 'Primary application entry point';
    } else if (/^(app|pages|src\/app)\/(page|layout|route|api\/.*)\.(ts|tsx|js|jsx)$/.test(lower)) {
      score = 90;
      reason = 'Application route or API handler';
    } else if (/^(next\.config|vite\.config|tsconfig|dockerfile|docker-compose|vercel\.json)/.test(base)) {
      score = 80;
      reason = 'Build or runtime configuration';
    } else if (/(api|client|sdk|gemini|openai|auth|config|schema)\.(ts|tsx|js|py|go|rs)$/.test(lower)) {
      score = 70;
      reason = 'Integration or core configuration module';
    } else if (/\.(ts|tsx|js|jsx|py|rs|go)$/.test(lower) && p.split('/').length <= 3) {
      score = 50;
      reason = 'Top-level source file';
    }

    if (score > 0) {
      candidates.push({ path: p, score, reason });
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.path.length - b.path.length);
  return candidates.slice(0, 3).map(({ path, reason }) => ({ path, reason }));
}

export async function collectManifestsAndSnippets(
  owner: string,
  repo: string,
  defaultBranch: string,
  tree: RepositoryTreeData,
): Promise<{
  manifests: ManifestSnapshot[];
  dependencies: DependencyEntry[];
  lockfilesDetected: string[];
  sourceSnippets: SourceSnippet[];
  rateLimit: RateLimitInfo | null;
}> {
  const allBlobPaths = Object.keys(tree.blobShas);
  const manifestPaths = allBlobPaths
    .filter((p) => {
      const lower = p.toLowerCase();
      const base = lower.split('/').pop() || '';
      return PRIMARY_MANIFEST_NAMES.has(base) && p.split('/').length <= 2;
    })
    .slice(0, 4);

  const lockfilePaths = allBlobPaths
    .filter((p) => {
      const lower = p.toLowerCase();
      const base = lower.split('/').pop() || '';
      return LOCKFILE_NAMES.has(base) && p.split('/').length <= 2;
    })
    .slice(0, 2);

  let latestRateLimit = tree.rateLimit;

  const manifestFiles = await mapWithConcurrency(manifestPaths, 3, async (p) => {
    const file = await fetchGitHubFileContent(owner, repo, p, defaultBranch, tree.blobShas[p]);
    if (file?.rateLimit) {
      latestRateLimit = file.rateLimit;
    }
    return file ? { path: p, ...file } : null;
  });

  // Only download lockfile if size <= 450 KB so we don't choke on huge multi-MB lockfiles
  const lockfileFiles = await mapWithConcurrency(lockfilePaths, 2, async (p) => {
    const size = tree.blobSizes[p] ?? 0;
    if (size > 450_000) {
      return { path: p, content: '', name: p.split('/').pop()!.toLowerCase(), skippedLarge: true };
    }
    const file = await fetchGitHubFileContent(owner, repo, p, defaultBranch, tree.blobShas[p]);
    if (file?.rateLimit) {
      latestRateLimit = file.rateLimit;
    }
    return file
      ? { path: p, content: file.content, name: p.split('/').pop()!.toLowerCase(), skippedLarge: false }
      : null;
  });

  const lockfilesDetected = lockfilePaths;
  const primaryLockfile = lockfileFiles.find((l) => l && !l.skippedLarge) ?? null;

  const manifests: ManifestSnapshot[] = [];
  const dependencies: DependencyEntry[] = [];

  for (const m of manifestFiles) {
    if (!m) {
      continue;
    }
    const base = m.path.split('/').pop()?.toLowerCase() || '';
    manifests.push({
      path: m.path,
      blob_sha: m.sha,
      content: m.content,
      truncated: false,
    });

    if (base === 'package.json') {
      const nodeLock =
        primaryLockfile && ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml'].includes(primaryLockfile.name)
          ? { name: primaryLockfile.name, content: primaryLockfile.content }
          : null;
      dependencies.push(...parsePackageJsonDependencies(m.path, m.content, nodeLock));
    } else if (base === 'requirements.txt') {
      dependencies.push(...parseRequirementsTxt(m.path, m.content));
    } else if (base === 'pyproject.toml') {
      dependencies.push(...parsePyprojectToml(m.path, m.content));
    } else if (base === 'cargo.toml') {
      dependencies.push(...parseCargoToml(m.path, m.content));
    }
  }

  const selectedSources = selectIntelligentSourcePaths(tree.paths, tree.blobSizes);
  const sourceSnippetsRaw = await mapWithConcurrency<
    { path: string; reason: string },
    SourceSnippet | null
  >(selectedSources, 2, async (item) => {
    const file = await fetchGitHubFileContent(
      owner,
      repo,
      item.path,
      defaultBranch,
      tree.blobShas[item.path],
    );
    if (file?.rateLimit) {
      latestRateLimit = file.rateLimit;
    }
    if (!file) {
      return null;
    }
    return {
      path: item.path,
      blob_sha: file.sha,
      content: file.content,
      reason_selected: item.reason,
      truncated: false,
    };
  });

  const sourceSnippets = sourceSnippetsRaw.filter((s): s is SourceSnippet => s !== null);

  return {
    manifests,
    dependencies: dependencies.slice(0, 60),
    lockfilesDetected,
    sourceSnippets,
    rateLimit: latestRateLimit,
  };
}
