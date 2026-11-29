import type { RateLimitInfo } from '../../../types/repository.ts';
import { githubFetchJson } from './client.ts';

interface RawGitTreeResponse {
  sha: string;
  truncated?: boolean;
  tree?: Array<{
    path: string;
    mode: string;
    type: 'blob' | 'tree' | 'commit';
    sha: string;
    size?: number;
  }>;
}

export interface RepositoryTreeData {
  totalEntries: number;
  truncated: boolean;
  paths: string[];
  blobShas: Record<string, string>;
  blobSizes: Record<string, number>;
  rateLimit: RateLimitInfo | null;
}

const IGNORED_PATH_PREFIXES = [
  'node_modules/',
  '.git/',
  'dist/',
  'build/',
  '.next/',
  '.nuxt/',
  'out/',
  'target/',
  '__pycache__/',
  '.venv/',
  'venv/',
  'vendor/',
  '.cache/',
  'coverage/',
];

const BINARY_EXT_RE = /\.(png|jpe?g|gif|webp|ico|svg|pdf|zip|tar|gz|7z|woff2?|ttf|eot|mp4|mp3|wav|exe|dll|so|dylib|wasm|pyc|class)$/i;

export function isRelevantTreePath(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  if (IGNORED_PATH_PREFIXES.some((prefix) => lower.startsWith(prefix) || lower.includes(`/${prefix}`))) {
    return false;
  }
  if (BINARY_EXT_RE.test(lower)) {
    return false;
  }
  return true;
}

export async function fetchRepositoryTree(
  owner: string,
  repo: string,
  defaultBranch: string,
): Promise<RepositoryTreeData> {
  const res = await githubFetchJson<RawGitTreeResponse>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
    { allowNotFound: true },
  );

  const entries = res.data?.tree ?? [];
  const truncated = Boolean(res.data?.truncated);

  const blobShas: Record<string, string> = {};
  const blobSizes: Record<string, number> = {};
  const relevantPaths: string[] = [];

  for (const entry of entries) {
    if (entry.type !== 'blob') {
      continue;
    }
    blobShas[entry.path] = entry.sha;
    if (typeof entry.size === 'number') {
      blobSizes[entry.path] = entry.size;
    }
    if (isRelevantTreePath(entry.path)) {
      relevantPaths.push(entry.path);
    }
  }

  return {
    totalEntries: entries.length,
    truncated,
    paths: relevantPaths.slice(0, 120),
    blobShas,
    blobSizes,
    rateLimit: res.rateLimit,
  };
}
