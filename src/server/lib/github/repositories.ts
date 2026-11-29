import type { GitHubProfile, RateLimitInfo, RepositoryCardData, ScanResponse } from '../../../types/repository.ts';
import { GitHubApiError, githubFetchJson, mapWithConcurrency } from './client.ts';
import { computeMonthsSince, isDateBeforeCutoff, sixMonthCutoff } from '../forensic/classify.ts';

interface RawGitHubUser {
  login: string;
  name: string | null;
  avatar_url: string;
  html_url: string;
  type: 'User' | 'Organization';
  public_repos: number;
  bio: string | null;
}

interface RawGitHubRepo {
  id: number;
  name: string;
  full_name: string;
  owner: { login: string };
  description: string | null;
  language: string | null;
  default_branch: string;
  created_at: string;
  updated_at: string;
  pushed_at: string;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  archived: boolean;
  disabled?: boolean;
  fork: boolean;
  html_url: string;
  topics?: string[];
  size?: number;
}

interface RawCommitResponse {
  sha: string;
  commit: {
    message: string;
    committer?: { date?: string } | null;
    author?: { date?: string } | null;
  };
}

function formatInactivityLabel(months: number): string {
  if (months < 1) {
    return 'Active (< 1 mo)';
  }
  if (months === 1) {
    return '1 month inactive';
  }
  if (months < 12) {
    return `${months} months inactive`;
  }
  const years = Math.floor(months / 12);
  const rem = months % 12;
  if (rem === 0) {
    return `${years} yr${years > 1 ? 's' : ''} inactive`;
  }
  return `${years}y ${rem}m inactive`;
}

export async function discoverColdRepositories(
  username: string,
  options: { startPage?: number; maxPages?: number; referenceDate?: Date } = {},
): Promise<ScanResponse> {
  const now = options.referenceDate ?? new Date();
  const cutoffDate = sixMonthCutoff(now);
  const startPage = Math.max(1, options.startPage ?? 1);
  const maxPages = Math.min(3, Math.max(1, options.maxPages ?? 3));

  const profileRes = await githubFetchJson<RawGitHubUser>(`/users/${encodeURIComponent(username)}`);
  if (!profileRes.data) {
    throw new GitHubApiError(`GitHub user or organisation "${username}" was not found.`, 404, profileRes.rateLimit);
  }

  const rawProfile = profileRes.data;
  const profile: GitHubProfile = {
    login: rawProfile.login,
    name: rawProfile.name,
    avatar_url: rawProfile.avatar_url,
    html_url: rawProfile.html_url,
    type: rawProfile.type === 'Organization' ? 'Organization' : 'User',
    public_repos: rawProfile.public_repos ?? 0,
    bio: rawProfile.bio,
  };

  let latestRateLimit: RateLimitInfo | null = profileRes.rateLimit;
  const rawRepos: RawGitHubRepo[] = [];
  let pagesFetched = 0;
  let hasMorePages = false;

  for (let i = 0; i < maxPages; i += 1) {
    const page = startPage + i;
    const endpoint =
      profile.type === 'Organization'
        ? `/orgs/${encodeURIComponent(profile.login)}/repos?type=public&sort=pushed&direction=desc&per_page=100&page=${page}`
        : `/users/${encodeURIComponent(profile.login)}/repos?type=owner&sort=pushed&direction=desc&per_page=100&page=${page}`;

    const pageRes = await githubFetchJson<RawGitHubRepo[]>(endpoint);
    if (pageRes.rateLimit) {
      latestRateLimit = pageRes.rateLimit;
    }

    const batch = pageRes.data ?? [];
    pagesFetched += 1;
    rawRepos.push(...batch);

    if (batch.length < 100) {
      hasMorePages = false;
      break;
    }
    if (i === maxPages - 1) {
      hasMorePages = true;
    }
  }

  const ownedPublic = rawRepos.filter(
    (repo) => !repo.fork && !repo.disabled && (repo.size === undefined || repo.size > 0),
  );

  // Use pushed_at ONLY as a preliminary candidate filter, then verify actual default-branch latest commit.
  // Keep request volume gentle against the 60 req/hr unauthenticated GitHub IP quota.
  const preliminaryCandidates = ownedPublic.filter((repo) => {
    const pushedDate = new Date(repo.pushed_at);
    return pushedDate <= cutoffDate || repo.archived;
  });

  const verificationTargets = new Set(preliminaryCandidates.slice(0, 10).map((r) => r.full_name));

  const verifiedCommits = new Map<
    string,
    { date: string; sha: string | null; message: string | null }
  >();

  const toVerify = ownedPublic.filter((r) => verificationTargets.has(r.full_name));

  await mapWithConcurrency(toVerify, 2, async (repo) => {
    try {
      const branch = encodeURIComponent(repo.default_branch || 'main');
      const commitRes = await githubFetchJson<RawCommitResponse>(
        `/repos/${encodeURIComponent(repo.owner.login)}/${encodeURIComponent(repo.name)}/commits/${branch}`,
        { allowNotFound: true },
      );
      if (commitRes.rateLimit) {
        latestRateLimit = commitRes.rateLimit;
      }
      if (commitRes.data) {
        const verifiedDate =
          commitRes.data.commit.committer?.date ||
          commitRes.data.commit.author?.date ||
          repo.pushed_at;
        verifiedCommits.set(repo.full_name, {
          date: verifiedDate,
          sha: commitRes.data.sha,
          message: commitRes.data.commit.message.split('\n')[0].slice(0, 140),
        });
      }
    } catch (err) {
      if (err instanceof GitHubApiError && err.isRateLimit) {
        throw err;
      }
      // Empty repo or missing default branch: keep fallback pushed_at cleanly
    }
  });

  const repositories: RepositoryCardData[] = ownedPublic.map((repo) => {
    const verified = verifiedCommits.get(repo.full_name);
    const lastDefaultCommitAt = verified?.date ?? repo.pushed_at;
    const isStale = isDateBeforeCutoff(lastDefaultCommitAt, cutoffDate);
    const inactivityMonths = computeMonthsSince(lastDefaultCommitAt, now);

    return {
      id: repo.id,
      name: repo.name,
      full_name: repo.full_name,
      owner: repo.owner.login,
      description: repo.description,
      language: repo.language,
      default_branch: repo.default_branch || 'main',
      created_at: repo.created_at,
      updated_at: repo.updated_at,
      pushed_at: repo.pushed_at,
      last_default_branch_commit_at: lastDefaultCommitAt,
      last_commit_sha: verified?.sha ?? null,
      last_commit_message: verified?.message ?? null,
      stargazers_count: repo.stargazers_count,
      forks_count: repo.forks_count,
      open_issues_count: repo.open_issues_count,
      archived: repo.archived,
      disabled: Boolean(repo.disabled),
      fork: repo.fork,
      html_url: repo.html_url,
      topics: repo.topics ?? [],
      stale_candidate: isStale,
      stale_label: isStale ? 'Potential Cold Repository' : null,
      inactivity_months: inactivityMonths,
      inactivity_label: formatInactivityLabel(inactivityMonths),
      mode: 'LIVE',
    };
  });

  // Sort stale candidates first (most recently active among stale, or longest/interesting), then active repos
  repositories.sort((a, b) => {
    if (a.stale_candidate !== b.stale_candidate) {
      return a.stale_candidate ? -1 : 1;
    }
    return new Date(b.last_default_branch_commit_at).getTime() - new Date(a.last_default_branch_commit_at).getTime();
  });

  return {
    profile,
    analysis_date: now.toISOString(),
    cutoff_date: cutoffDate.toISOString(),
    total_public_repos_reported: profile.public_repos,
    repos_inspected: rawRepos.length,
    pages_fetched: pagesFetched,
    page_limit_reached: pagesFetched >= maxPages && hasMorePages,
    has_more_pages: hasMorePages,
    next_page: hasMorePages ? startPage + pagesFetched : null,
    repositories,
    rate_limit: latestRateLimit,
    mode: 'LIVE',
  };
}
