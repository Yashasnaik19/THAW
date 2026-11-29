import semver from 'semver';
import type { PackageIntelligenceItem } from '../../../types/diagnostic.ts';
import type { DependencyEntry } from '../../../types/repository.ts';
import { classifySemverDrift, extractGitHubRepoFromPackageUrl } from './npm.ts';

interface CratesIoResponse {
  crate?: {
    id?: string;
    newest_version?: string;
    max_stable_version?: string;
    updated_at?: string;
    repository?: string | null;
    homepage?: string | null;
  };
  versions?: Array<{
    num?: string;
    yanked?: boolean;
    created_at?: string;
  }>;
}

export async function inspectCargoDependency(
  dep: DependencyEntry,
): Promise<PackageIntelligenceItem> {
  const registryUrl = `https://crates.io/crates/${encodeURIComponent(dep.name)}`;
  const apiUrl = `https://crates.io/api/v1/crates/${encodeURIComponent(dep.name)}`;

  try {
    const res = await fetch(apiUrl, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'THAW-Repository-Forensics/1.0',
      },
      signal: AbortSignal.timeout(7_000),
    });

    if (!res.ok) {
      throw new Error(`crates.io HTTP ${res.status}`);
    }

    const data = (await res.json()) as CratesIoResponse;
    const latestPublished = data.crate?.max_stable_version || data.crate?.newest_version || null;
    const unyanked = (data.versions ?? [])
      .filter((v) => !v.yanked && v.num && semver.valid(v.num))
      .map((v) => v.num as string);

    // Cargo bare version specifiers default to caret (^) ranges
    const cargoRange = /^[0-9]/.test(dep.declared_version.trim())
      ? `^${dep.declared_version.trim()}`
      : dep.declared_version.trim();

    const validRange = semver.validRange(cargoRange);
    const latestSatisfying =
      validRange && unyanked.length > 0 ? semver.maxSatisfying(unyanked, validRange) : null;

    const ghSlug = extractGitHubRepoFromPackageUrl(data.crate?.repository || data.crate?.homepage);
    const repositoryUrl = ghSlug
      ? `https://github.com/${ghSlug}`
      : data.crate?.repository || data.crate?.homepage || null;

    const drift = classifySemverDrift({
      declared: cargoRange,
      resolved: dep.resolved_version,
      latest: latestPublished,
      deprecatedNotice: null,
    });

    return {
      ecosystem: 'cargo',
      package_name: dep.name,
      declared_version: dep.declared_version,
      resolved_version: dep.resolved_version,
      latest_published_version: latestPublished,
      latest_satisfying_range: latestSatisfying,
      deprecated_notice: null,
      release_date: data.crate?.updated_at ?? null,
      repository_url: repositoryUrl,
      release_url: null,
      release_notes_excerpt: null,
      registry_url: registryUrl,
      version_drift: drift,
      compatibility_statement:
        drift === 'CURRENT'
          ? 'Matches latest stable crate on crates.io.'
          : 'Newer version detected; specific compatibility impact not verified.',
    };
  } catch {
    return {
      ecosystem: 'cargo',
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
      compatibility_statement: 'crates.io registry lookup unavailable offline or timed out.',
    };
  }
}
