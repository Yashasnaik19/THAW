import type { RateLimitInfo } from '../../../types/repository.ts';

export class GitHubApiError extends Error {
  status: number;
  rateLimit: RateLimitInfo | null;
  isRateLimit: boolean;

  constructor(message: string, status: number, rateLimit: RateLimitInfo | null, isRateLimit = false) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.rateLimit = rateLimit;
    this.isRateLimit = isRateLimit;
  }
}

interface CachedEntry {
  etag: string | null;
  data: unknown;
  expiresAt: number;
}

const etagCache = new Map<string, CachedEntry>();
const inFlightRequests = new Map<string, Promise<{ data: unknown; rateLimit: RateLimitInfo | null; headers: Headers }>>();

const CACHE_TTL_MS = 90_000;
const REQUEST_TIMEOUT_MS = 12_000;

export function parseRateLimitHeaders(headers: Headers): RateLimitInfo | null {
  const limitRaw = headers.get('x-ratelimit-limit');
  const remainingRaw = headers.get('x-ratelimit-remaining');
  const resetRaw = headers.get('x-ratelimit-reset');
  if (!limitRaw || !remainingRaw || !resetRaw) {
    return null;
  }
  const limit = Number(limitRaw);
  const remaining = Number(remainingRaw);
  const resetEpoch = Number(resetRaw);
  if (Number.isNaN(limit) || Number.isNaN(remaining) || Number.isNaN(resetEpoch)) {
    return null;
  }
  const authenticated = Boolean(process.env.GITHUB_TOKEN && process.env.GITHUB_TOKEN.trim());
  return {
    limit,
    remaining,
    reset_at: new Date(resetEpoch * 1000).toISOString(),
    authenticated,
  };
}

export async function githubFetchJson<T>(
  pathOrUrl: string,
  options: { allowNotFound?: boolean; retries?: number } = {},
): Promise<{ data: T | null; rateLimit: RateLimitInfo | null; headers: Headers }> {
  const url = pathOrUrl.startsWith('https://api.github.com/')
    ? pathOrUrl
    : `https://api.github.com${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;

  const cached = etagCache.get(url);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      data: cached.data as T,
      rateLimit: null,
      headers: new Headers(),
    };
  }

  const existingInFlight = inFlightRequests.get(url);
  if (existingInFlight) {
    const res = await existingInFlight;
    return res as { data: T | null; rateLimit: RateLimitInfo | null; headers: Headers };
  }

  const execute = async (): Promise<{ data: unknown; rateLimit: RateLimitInfo | null; headers: Headers }> => {
    const maxRetries = options.retries ?? 1;
    let attempt = 0;

    while (true) {
      const token = process.env.GITHUB_TOKEN;
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'THAW-Repository-Forensics/1.0',
      };
      if (token && token.trim()) {
        headers['Authorization'] = `Bearer ${token.trim()}`;
      }
      if (cached?.etag) {
        headers['If-None-Match'] = cached.etag;
      }

      const response = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      const rateLimit = parseRateLimitHeaders(response.headers);

      if (response.status === 304 && cached) {
        etagCache.set(url, {
          ...cached,
          expiresAt: Date.now() + CACHE_TTL_MS,
        });
        return { data: cached.data, rateLimit, headers: response.headers };
      }

      if (response.status === 404 && options.allowNotFound) {
        return { data: null, rateLimit, headers: response.headers };
      }

      if (response.status === 403 || response.status === 429) {
        const bodyText = await response.text().catch(() => '');
        const isSecondaryLimit =
          response.status === 429 ||
          response.headers.has('retry-after') ||
          bodyText.toLowerCase().includes('secondary rate limit') ||
          bodyText.toLowerCase().includes('rate limit');

        if (isSecondaryLimit || (rateLimit && rateLimit.remaining === 0)) {
          const resetLabel = rateLimit?.reset_at
            ? ` Resets at ${new Date(rateLimit.reset_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}.`
            : '';
          const quotaMsg = token && token.trim()
            ? `Authenticated GitHub API rate limit reached (5,000 requests/hour).${resetLabel}`
            : `GitHub public API rate limit reached (60 requests/hour per IP).${resetLabel} Configure GITHUB_TOKEN for 5,000 req/hr.`;
          throw new GitHubApiError(
            quotaMsg,
            response.status,
            rateLimit,
            true,
          );
        }
      }

      if (response.status >= 500 && attempt < maxRetries) {
        attempt += 1;
        await new Promise((resolve) => setTimeout(resolve, 350 * attempt));
        continue;
      }

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new GitHubApiError(
          errPayload?.message || `GitHub API returned status ${response.status}`,
          response.status,
          rateLimit,
          false,
        );
      }

      const data = await response.json();
      const etag = response.headers.get('etag');
      etagCache.set(url, {
        etag,
        data,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });

      return { data, rateLimit, headers: response.headers };
    }
  };

  const promise = execute().finally(() => {
    inFlightRequests.delete(url);
  });
  inFlightRequests.set(url, promise);

  const result = await promise;
  return result as { data: T | null; rateLimit: RateLimitInfo | null; headers: Headers };
}

export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const idx = nextIndex;
      nextIndex += 1;
      if (idx >= items.length) {
        return;
      }
      results[idx] = await worker(items[idx], idx);
    }
  });

  await Promise.all(runners);
  return results;
}
