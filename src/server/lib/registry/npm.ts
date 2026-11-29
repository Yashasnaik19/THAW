import semver from 'semver';
import type { PackageIntelligenceItem, VersionDriftLevel } from '../../../types/diagnostic.ts';
import type { DependencyEntry } from '../../../types/repository.ts';

interface NpmInstallManifest {
  name?: string;
  'dist-tags'?: { latest?: string };
  modified?: string;
  versions?: Record<
    string,
    {
      version?: string;
      deprecated?: string;
      dist?: unknown;
    }
  >;
}

interface NpmLatestDoc {
  version?: string;
  deprecated?: string;
  homepage?: string;
  repository?: string | { url?: string };
  description?: string;
}

export function extractGitHubRepoFromPackageUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl) return null;
  const match = /github\.com[:/]([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+?)(?:\.git|\/|$|#)/i.exec(rawUrl);
  if (!match) return null;
  return `${match[1]}/${match[2].replace(/\.git$/i, '')}`;
}

export function classifySemverDrift(params: {
  declared: string;
  resolved: string | null;
  latest: string | null;
  deprecatedNotice: string | null;
}): VersionDriftLevel {
  if (params.deprecatedNotice) {
    return 'DEPRECATED';
  }
  if (!params.latest || !semver.valid(params.latest)) {
    return 'UNKNOWN';
  }

  const baseVersion =
    (params.resolved && semver.valid(params.resolved)) ||
    semver.minVersion(params.declared)?.version ||
    null;

  if (!baseVersion) {
    return 'UNKNOWN';
  }

  if (!semver.gt(params.latest, baseVersion)) {
    return 'CURRENT';
  }

  const diff = semver.diff(baseVersion, params.latest);
  if (diff === 'major' || diff === 'premajor') {
    return 'MAJOR_BEHIND';
  }
  return 'PATCH_MINOR';
}

export async function inspectNpmDependency(
  dep: DependencyEntry,
): Promise<PackageIntelligenceItem> {
  const encodedPkg = dep.name.startsWith('@')
    ? `@${encodeURIComponent(dep.name.slice(1))}`
    : encodeURIComponent(dep.name);
  const registryUrl = `https://www.npmjs.com/package/${dep.name}`;
  const apiBase = `https://registry.npmjs.org/${encodedPkg}`;

  try {
    // Use abbreviated install-v1 metadata to minimize payload size
    const res = await fetch(apiBase, {
      headers: {
        Accept: 'application/vnd.npm.install-v1+json, application/json;q=0.8',
        'User-Agent': 'THAW-Repository-Forensics/1.0',
      },
      signal: AbortSignal.timeout(7_000),
    });

    if (!res.ok) {
      throw new Error(`npm registry HTTP ${res.status}`);
    }

    const doc = (await res.json()) as NpmInstallManifest;
    const latestPublished = doc['dist-tags']?.latest ?? null;
    const allVersions = Object.keys(doc.versions ?? {}).filter((v) => semver.valid(v) !== null);
    const validRange = semver.validRange(dep.declared_version);
    const latestSatisfying =
      validRange && allVersions.length > 0
        ? semver.maxSatisfying(allVersions, validRange)
        : null;

    const latestMeta = latestPublished ? doc.versions?.[latestPublished] : undefined;
    const resolvedMeta = dep.resolved_version ? doc.versions?.[dep.resolved_version] : undefined;

    let deprecatedNotice =
      resolvedMeta?.deprecated || latestMeta?.deprecated || null;
    let repositoryUrl: string | null = null;
    let releaseDate: string | null = doc.modified ?? null;

    // Fetch tiny `/latest` endpoint only for repository URL & description if available
    if (latestPublished) {
      try {
        const latestRes = await fetch(`${apiBase}/${encodeURIComponent(latestPublished)}`, {
          headers: { 'User-Agent': 'THAW-Repository-Forensics/1.0' },
          signal: AbortSignal.timeout(5_000),
        });
        if (latestRes.ok) {
          const latestDoc = (await latestRes.json()) as NpmLatestDoc;
          if (!deprecatedNotice && latestDoc.deprecated) {
            deprecatedNotice = latestDoc.deprecated;
          }
          const repoRaw =
            typeof latestDoc.repository === 'string'
              ? latestDoc.repository
              : latestDoc.repository?.url;
          const ghSlug = extractGitHubRepoFromPackageUrl(repoRaw || latestDoc.homepage);
          repositoryUrl = ghSlug ? `https://github.com/${ghSlug}` : latestDoc.homepage ?? null;
        }
      } catch {
        // Optional metadata enrichment failure never fails inspection
      }
    }

    const drift = classifySemverDrift({
      declared: dep.declared_version,
      resolved: dep.resolved_version,
      latest: latestPublished,
      deprecatedNotice,
    });

    const compatibilityStatement = deprecatedNotice
      ? `Deprecated upstream on npm: ${deprecatedNotice}`
      : drift === 'CURRENT'
        ? 'Resolved/declared version aligns with the current latest npm release.'
        : drift === 'MAJOR_BEHIND'
          ? 'Newer major version detected on npm; breaking changes may apply and compatibility impact is not verified.'
          : drift === 'PATCH_MINOR'
            ? 'Newer version detected; specific compatibility impact not verified.'
            : 'Unable to determine semver comparison from declared range.';

    return {
      ecosystem: 'npm',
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
      ecosystem: 'npm',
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
      compatibility_statement: 'npm registry lookup unavailable offline or timed out.',
    };
  }
}
