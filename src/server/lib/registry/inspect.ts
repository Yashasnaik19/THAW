import type {
  GroundingCitation,
  PackageEcosystem,
  PackageIntelligenceItem,
} from '../../../types/diagnostic.ts';
import type { DependencyEntry, RateLimitInfo } from '../../../types/repository.ts';
import { githubFetchJson, mapWithConcurrency } from '../github/client.ts';
import { extractGitHubRepoFromPackageUrl, inspectNpmDependency } from './npm.ts';
import { inspectPyPiDependency } from './pypi.ts';
import { inspectCargoDependency } from './cargo.ts';

interface RawGitHubRelease {
  tag_name?: string;
  name?: string | null;
  published_at?: string | null;
  html_url?: string;
  body?: string | null;
  draft?: boolean;
  prerelease?: boolean;
}

interface RawGitHubTag {
  name?: string;
}

const registryCache = new Map<string, { item: PackageIntelligenceItem; expiresAt: number }>();
const CACHE_TTL_MS = 15 * 60 * 1000;

export function inferEcosystem(dep: DependencyEntry): PackageEcosystem {
  if (dep.section === 'runtime' || dep.name.startsWith('runtime:')) {
    return 'runtime';
  }
  const manifest = dep.source_manifest.toLowerCase();
  if (manifest.endsWith('requirements.txt') || manifest.endsWith('pyproject.toml')) {
    return 'pypi';
  }
  if (manifest.endsWith('cargo.toml')) {
    return 'cargo';
  }
  return 'npm';
}

async function enrichWithGitHubRelease(
  item: PackageIntelligenceItem,
  allowGitHubEnrich: boolean,
): Promise<PackageIntelligenceItem> {
  if (!allowGitHubEnrich || !item.repository_url) {
    return item;
  }
  const slug = extractGitHubRepoFromPackageUrl(item.repository_url);
  if (!slug) {
    return item;
  }

  try {
    const [owner, repo] = slug.split('/');
    const releasesRes = await githubFetchJson<RawGitHubRelease[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?per_page=3`,
      { allowNotFound: true, retries: 0 },
    );

    const stable = (releasesRes.data ?? []).find((r) => !r.draft && !r.prerelease) ?? releasesRes.data?.[0];
    if (stable) {
      const notes = (stable.body || '')
        .replace(/[#>*_`]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 260);
      return {
        ...item,
        release_date: stable.published_at || item.release_date,
        release_url: stable.html_url ?? null,
        release_notes_excerpt: notes || null,
        compatibility_statement: notes
          ? `Latest GitHub release ${stable.tag_name || stable.name || ''}: ${notes}`
          : item.compatibility_statement,
      };
    }

    const tagsRes = await githubFetchJson<RawGitHubTag[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/tags?per_page=3`,
      { allowNotFound: true, retries: 0 },
    );
    const firstTag = tagsRes.data?.[0]?.name;
    if (firstTag) {
      return {
        ...item,
        release_url: `https://github.com/${slug}/releases/tag/${encodeURIComponent(firstTag)}`,
      };
    }
  } catch {
    // Public GitHub release enrichment is best-effort and never blocks analysis
  }
  return item;
}

export async function inspectRepositoryDependencies(
  dependencies: DependencyEntry[],
  rateLimit: RateLimitInfo | null,
): Promise<{
  items: PackageIntelligenceItem[];
  citations: GroundingCitation[];
}> {
  const candidates = dependencies
    .filter((d) => inferEcosystem(d) !== 'runtime')
    .sort((a, b) => {
      // Prioritize runtime dependencies over devDependencies
      if (a.section === 'dependencies' && b.section !== 'dependencies') return -1;
      if (a.section !== 'dependencies' && b.section === 'dependencies') return 1;
      return 0;
    })
    .slice(0, 10);

  const hasComfortableGitHubQuota = !rateLimit || rateLimit.remaining > 18;
  let releaseCallsUsed = 0;

  const items = await mapWithConcurrency(candidates, 3, async (dep) => {
    const ecosystem = inferEcosystem(dep);
    const cacheKey = `${ecosystem}:${dep.name}:${dep.declared_version}:${dep.resolved_version ?? ''}`;
    const cached = registryCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.item;
    }

    let item: PackageIntelligenceItem;
    if (ecosystem === 'pypi') {
      item = await inspectPyPiDependency(dep);
    } else if (ecosystem === 'cargo') {
      item = await inspectCargoDependency(dep);
    } else {
      item = await inspectNpmDependency(dep);
    }

    // Enrich top 2 drifted/deprecated dependencies with public GitHub release notes when quota allows
    if (
      hasComfortableGitHubQuota &&
      releaseCallsUsed < 2 &&
      (item.version_drift === 'MAJOR_BEHIND' || item.version_drift === 'DEPRECATED')
    ) {
      releaseCallsUsed += 1;
      item = await enrichWithGitHubRelease(item, true);
    }

    registryCache.set(cacheKey, { item, expiresAt: Date.now() + CACHE_TTL_MS });
    return item;
  });

  const citationMap = new Map<string, GroundingCitation>();
  for (const item of items) {
    if (item.registry_url) {
      try {
        const parsed = new URL(item.registry_url);
        citationMap.set(item.registry_url, {
          url: item.registry_url,
          title: `${item.package_name} (${item.ecosystem}) registry metadata`,
          domain: parsed.hostname,
          verified: item.latest_published_version !== null,
        });
      } catch {
        // ignore invalid URL
      }
    }
    if (item.release_url) {
      try {
        const parsed = new URL(item.release_url);
        citationMap.set(item.release_url, {
          url: item.release_url,
          title: `${item.package_name} upstream release notes`,
          domain: parsed.hostname,
          verified: true,
        });
      } catch {
        // ignore invalid URL
      }
    }
  }

  return {
    items,
    citations: Array.from(citationMap.values()),
  };
}
