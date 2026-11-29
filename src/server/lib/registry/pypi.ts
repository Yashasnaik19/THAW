import type { PackageIntelligenceItem, VersionDriftLevel } from '../../../types/diagnostic.ts';
import type { DependencyEntry } from '../../../types/repository.ts';
import { extractGitHubRepoFromPackageUrl } from './npm.ts';
import { comparePep440, maxSatisfyingPep440, parsePep440 } from './pep440.ts';

interface PyPiJsonResponse {
  info?: {
    name?: string;
    version?: string;
    home_page?: string;
    project_urls?: Record<string, string> | null;
    yanked?: boolean;
    yanked_reason?: string | null;
    classifiers?: string[];
  };
  releases?: Record<
    string,
    Array<{
      upload_time_iso_8601?: string;
      yanked?: boolean;
    }>
  >;
}

export function classifyPep440Drift(params: {
  declared: string;
  resolved: string | null;
  latest: string | null;
  yankedReason: string | null;
}): VersionDriftLevel {
  if (params.yankedReason) {
    return 'DEPRECATED';
  }
  if (!params.latest || !parsePep440(params.latest)) {
    return 'UNKNOWN';
  }

  let base = params.resolved;
  if (!base) {
    const firstNum = /(\d+(?:\.\d+)*)/.exec(params.declared);
    base = firstNum ? firstNum[1] : null;
  }

  if (!base || !parsePep440(base)) {
    return 'UNKNOWN';
  }

  const cmp = comparePep440(params.latest, base);
  if (cmp <= 0) {
    return 'CURRENT';
  }

  const baseParsed = parsePep440(base);
  const latestParsed = parsePep440(params.latest);
  if (baseParsed && latestParsed && latestParsed.release[0] > baseParsed.release[0]) {
    return 'MAJOR_BEHIND';
  }
  return 'PATCH_MINOR';
}

export async function inspectPyPiDependency(
  dep: DependencyEntry,
): Promise<PackageIntelligenceItem> {
  const pkgSlug = dep.name.split('[')[0].trim();
  const registryUrl = `https://pypi.org/project/${encodeURIComponent(pkgSlug)}/`;
  const apiUrl = `https://pypi.org/pypi/${encodeURIComponent(pkgSlug)}/json`;

  try {
    const res = await fetch(apiUrl, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'THAW-Repository-Forensics/1.0',
      },
      signal: AbortSignal.timeout(7_000),
    });

    if (!res.ok) {
      throw new Error(`PyPI HTTP ${res.status}`);
    }

    const data = (await res.json()) as PyPiJsonResponse;
    const latestPublished = data.info?.version ?? null;
    const releaseVersions = Object.keys(data.releases ?? {});
    const latestSatisfying =
      releaseVersions.length > 0
        ? maxSatisfyingPep440(releaseVersions, dep.declared_version)
        : null;

    const latestFiles = latestPublished ? data.releases?.[latestPublished] : undefined;
    const releaseDate = latestFiles?.[0]?.upload_time_iso_8601 ?? null;
    const isInactiveClassifier = (data.info?.classifiers ?? []).some((c) =>
      c.toLowerCase().includes('development status :: 7 - inactive'),
    );
    const deprecatedNotice = data.info?.yanked
      ? data.info.yanked_reason || 'Release yanked on PyPI'
      : isInactiveClassifier
        ? 'Marked Development Status :: 7 - Inactive on PyPI'
        : null;

    const candidateUrls = [
      ...(data.info?.project_urls ? Object.values(data.info.project_urls) : []),
      data.info?.home_page ?? '',
    ];
    let repositoryUrl: string | null = null;
    for (const candidate of candidateUrls) {
      const ghSlug = extractGitHubRepoFromPackageUrl(candidate);
      if (ghSlug) {
        repositoryUrl = `https://github.com/${ghSlug}`;
        break;
      }
    }
    if (!repositoryUrl && data.info?.home_page) {
      repositoryUrl = data.info.home_page;
    }

    const drift = classifyPep440Drift({
      declared: dep.declared_version,
      resolved: dep.resolved_version,
      latest: latestPublished,
      yankedReason: deprecatedNotice,
    });

    const compatibilityStatement = deprecatedNotice
      ? `Package status notice on PyPI: ${deprecatedNotice}`
      : drift === 'CURRENT'
        ? 'Version aligns with current PyPI release.'
        : drift === 'MAJOR_BEHIND'
          ? 'Newer major PyPI release detected; breaking changes may apply and compatibility impact is not verified.'
          : drift === 'PATCH_MINOR'
            ? 'Newer version detected; specific compatibility impact not verified.'
            : 'PEP 440 range comparison inconclusive from declared specifier.';

    return {
      ecosystem: 'pypi',
      package_name: dep.name,
      declared_version: dep.declared_version,
      resolved_version: dep.resolved_version,
      latest_published_version: latestPublished,
      latest_satisfying_range: latestSatisfying,
      deprecated_notice: deprecatedNotice,
      release_date: releaseDate,
      repository_url: repositoryUrl,
      release_url: null,
      release_notes_excerpt: null,
      registry_url: registryUrl,
      version_drift: drift,
      compatibility_statement: compatibilityStatement,
    };
  } catch {
    return {
      ecosystem: 'pypi',
      package_name: dep.name,
      declared_version: dep.declared_version,
      resolved_version: dep.resolved_version,
      latest_published_version: null,
      latest_satisfying_range: null,
      deprecated_notice: null,
      release_date: null,
      repository_url: null,
      release_url: null,
      release_notes_excerpt: null,
      registry_url: registryUrl,
      version_drift: 'UNKNOWN',
      compatibility_statement: 'PyPI registry lookup unavailable offline or timed out.',
    };
  }
}
