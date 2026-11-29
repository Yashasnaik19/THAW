import type { ForensicCommit, RateLimitInfo } from '../../../types/repository.ts';
import { githubFetchJson, mapWithConcurrency } from './client.ts';

interface RawCommitListItem {
  sha: string;
  commit: {
    message: string;
    committer?: { date?: string; name?: string } | null;
    author?: { date?: string; name?: string } | null;
  };
}

interface RawCommitDetail {
  sha: string;
  files?: Array<{ filename: string }>;
}

export async function fetchRecentCommits(
  owner: string,
  repo: string,
  defaultBranch: string,
): Promise<{ commits: ForensicCommit[]; rateLimit: RateLimitInfo | null }> {
  const listRes = await githubFetchJson<RawCommitListItem[]>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?sha=${encodeURIComponent(defaultBranch)}&per_page=5`,
    { allowNotFound: true },
  );

  const items = listRes.data ?? [];
  let latestRateLimit = listRes.rateLimit;

  // Fetch changed filenames for the top 3 commits to trace development progression
  const detailResults = await mapWithConcurrency(items.slice(0, 3), 3, async (item) => {
    try {
      const detail = await githubFetchJson<RawCommitDetail>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(item.sha)}`,
        { allowNotFound: true },
      );
      if (detail.rateLimit) {
        latestRateLimit = detail.rateLimit;
      }
      return detail.data?.files?.slice(0, 12).map((f) => f.filename) ?? [];
    } catch {
      return [];
    }
  });

  const commits: ForensicCommit[] = items.map((item, idx) => ({
    sha: item.sha,
    date: item.commit.committer?.date || item.commit.author?.date || '',
    message: item.commit.message.slice(0, 300),
    author_name: item.commit.author?.name ?? item.commit.committer?.name ?? null,
    changed_files: idx < detailResults.length ? detailResults[idx] : [],
  }));

  return { commits, rateLimit: latestRateLimit };
}
