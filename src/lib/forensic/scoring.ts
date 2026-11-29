import type {
  CauseCategory,
  EcosystemDeltaItem,
  FirstExecutableStep,
  ForensicStatus,
  GroundingCitation,
  OpportunityBreakdown,
  PackageIntelligenceItem,
  PatchStatus,
  ProposedFileChange,
  SemanticClassificationResult,
  StallForensics,
  ThawDiagnosticResult,
  Verdict,
} from '../../types/diagnostic.ts';
import type { CompressedForensicsPayload } from '../../types/repository.ts';

export const OPPORTUNITY_SCORE_DISCLAIMER =
  'Deterministic structural readiness rubric (0–100) derived from verified repository signals — not a statistical probability of revival success.';

const CATEGORY_TITLES: Record<CauseCategory, string> = {
  DEPRECATED_DEPENDENCY: 'Deprecated or sunset package dependency',
  OUTDATED_FRAMEWORK: 'Outdated core application framework',
  DEPENDENCY_VERSION_DRIFT: 'Significant dependency version drift',
  RUNTIME_COMPATIBILITY: 'Runtime or platform compatibility mismatch',
  BUILD_CONFIGURATION: 'Build or toolchain configuration friction',
  MISSING_IMPLEMENTATION: 'Incomplete implementation or missing integration',
  OBSOLETE_TOOLING: 'Obsolete developer tooling or bundler',
  API_INTEGRATION: 'External API integration or contract drift',
  TECHNICAL_DEBT: 'Missing lockfiles, docs, or maintenance debt',
  UNCERTAIN: 'Insufficient verified technical evidence',
};

export function computeOpportunityBreakdown(params: {
  forensics: CompressedForensicsPayload;
  packageIntel: PackageIntelligenceItem[];
  classification: SemanticClassificationResult;
}): OpportunityBreakdown {
  const { forensics, packageIntel, classification } = params;
  const paths = forensics.tree_summary.paths;
  const archived = forensics.repository.archived;

  // 1. Evidence quality (0-25)
  let evidencePts = 4;
  if (forensics.readme_excerpt) evidencePts += 6;
  if (forensics.recent_commits.length > 0) evidencePts += 5;
  if (forensics.manifests.length > 0) evidencePts += 5;
  if (forensics.source_snippets.length > 0) evidencePts += 3;
  if (forensics.open_issues_titles.length > 0) evidencePts += 2;
  evidencePts = Math.min(25, evidencePts);

  const evidenceReason = [
    forensics.readme_excerpt ? 'README present' : 'no README',
    `${forensics.recent_commits.length} recent commit(s)`,
    `${forensics.manifests.length} manifest(s)`,
    `${forensics.source_snippets.length} source snippet(s)`,
  ].join(', ');

  // 2. Dependency maintenance (0-20)
  let depPts = 6;
  if (forensics.lockfiles_detected.length > 0) depPts += 6;
  const knownDeps = packageIntel.filter((p) => p.latest_published_version !== null);
  const deprecatedCount = packageIntel.filter((p) => p.version_drift === 'DEPRECATED').length;
  const currentOrMinorCount = packageIntel.filter(
    (p) => p.version_drift === 'CURRENT' || p.version_drift === 'PATCH_MINOR',
  ).length;

  if (knownDeps.length > 0) {
    depPts += Math.round((currentOrMinorCount / knownDeps.length) * 6);
    depPts -= Math.min(4, deprecatedCount * 2);
  } else if (forensics.dependencies.length === 0) {
    depPts = archived ? 4 : 8;
  }
  depPts = Math.max(0, Math.min(20, depPts));

  const depReason =
    forensics.dependencies.length === 0
      ? 'No supported dependency manifest inspected'
      : `${forensics.lockfiles_detected.length > 0 ? 'Lockfile present' : 'No lockfile'}; ${deprecatedCount} deprecated, ${currentOrMinorCount}/${knownDeps.length || forensics.dependencies.length} current/minor`;

  // 3. Configuration health (0-20)
  let configPts = 4;
  const hasTsConfig = paths.some((p) => p.endsWith('tsconfig.json'));
  const hasBuildScript = forensics.manifests.some((m) => m.content.includes('"build"') || m.content.includes('[build-system]'));
  const hasEnvExample = paths.some((p) => p.includes('.env.example'));
  const hasNodePin = paths.some((p) => p === '.nvmrc' || p === '.node-version') ||
    forensics.manifests.some((m) => m.content.includes('"engines"'));

  if (hasBuildScript) configPts += 6;
  if (hasTsConfig) configPts += 4;
  if (hasNodePin) configPts += 3;
  if (hasEnvExample) configPts += 3;
  if (archived) configPts = Math.max(2, configPts - 4);
  configPts = Math.min(20, configPts);

  const configReason = [
    hasBuildScript ? 'build config detected' : 'no build script detected',
    hasTsConfig ? 'tsconfig.json' : null,
    hasNodePin ? 'runtime pin' : 'no runtime pin',
  ]
    .filter(Boolean)
    .join(', ');

  // 4. Documented upgrade path (0-20)
  let upgradePts = 4;
  const withReleaseUrls = packageIntel.filter((p) => p.release_url || p.registry_url).length;
  if (withReleaseUrls > 0) upgradePts += Math.min(8, withReleaseUrls * 2);
  if (classification.band === 'STRONG SEMANTIC MATCH') upgradePts += 6;
  else if (classification.band === 'POSSIBLE MATCH') upgradePts += 4;
  else if (classification.band === 'LOW CONFIDENCE') upgradePts += 2;
  if (packageIntel.some((p) => p.release_notes_excerpt)) upgradePts += 2;
  if (classification.top_category === 'UNCERTAIN') upgradePts = Math.min(6, upgradePts);
  upgradePts = Math.max(0, Math.min(20, upgradePts));

  const upgradeReason =
    withReleaseUrls > 0
      ? `${withReleaseUrls} registry/release citation(s) verified; semantic band: ${classification.band}`
      : `Classification band: ${classification.band}`;

  // 5. Reusable structure (0-15)
  let structPts = 4;
  const hasSrcDir = paths.some((p) => p.startsWith('src/') || p.startsWith('app/') || p.startsWith('lib/'));
  const hasTests = paths.some((p) => /\.test\.|\.spec\.|tests\//i.test(p));
  if (hasSrcDir) structPts += 5;
  if (hasTests) structPts += 4;
  if (!archived) structPts += 2;
  structPts = Math.min(15, structPts);

  const structReason = [
    hasSrcDir ? 'modular source directory' : 'flat layout',
    hasTests ? 'tests detected' : 'no test suite detected',
    archived ? 'archived repo' : 'non-archived',
  ].join(', ');

  const total = Math.max(
    0,
    Math.min(100, evidencePts + depPts + configPts + upgradePts + structPts),
  );

  return {
    evidence_quality: { score: evidencePts, max: 25, reason: evidenceReason },
    dependency_maintenance: { score: depPts, max: 20, reason: depReason },
    configuration_health: { score: configPts, max: 20, reason: configReason },
    upgrade_path: { score: upgradePts, max: 20, reason: upgradeReason },
    reusable_structure: { score: structPts, max: 15, reason: structReason },
    total,
    disclaimer: OPPORTUNITY_SCORE_DISCLAIMER,
  };
}

function chooseVerdict(params: {
  forensics: CompressedForensicsPayload;
  classification: SemanticClassificationResult;
  breakdown: OpportunityBreakdown;
  packageIntel: PackageIntelligenceItem[];
}): Verdict {
  const { forensics, classification, breakdown, packageIntel } = params;

  if (
    classification.top_category === 'UNCERTAIN' ||
    classification.band === 'INSUFFICIENT EVIDENCE' ||
    breakdown.total < 38 ||
    (forensics.repository.archived && forensics.manifests.length === 0)
  ) {
    return 'LET_REST';
  }

  if (classification.top_category === 'MISSING_IMPLEMENTATION') {
    const hasNoDeprecated = !packageIntel.some((p) => p.version_drift === 'DEPRECATED');
    if (hasNoDeprecated) {
      return 'REMIX';
    }
  }

  if (breakdown.total >= 52 || packageIntel.some((p) => p.version_drift === 'MAJOR_BEHIND' || p.version_drift === 'DEPRECATED')) {
    return 'THAW';
  }

  return 'LET_REST';
}

function buildEcosystemDelta(packageIntel: PackageIntelligenceItem[]): EcosystemDeltaItem[] {
  return packageIntel
    .filter((p) => p.version_drift !== 'UNKNOWN')
    .slice(0, 6)
    .map((pkg) => {
      const latest = pkg.latest_published_version || 'unknown';
      const sources = [pkg.registry_url, pkg.release_url].filter((u): u is string => Boolean(u));

      let changeDescription = `Registry reports latest published version ${latest}.`;
      if (pkg.version_drift === 'DEPRECATED') {
        changeDescription = `Package is marked deprecated in ${pkg.ecosystem}: ${pkg.deprecated_notice || 'upstream maintenance ended'}.`;
      } else if (pkg.version_drift === 'MAJOR_BEHIND') {
        changeDescription = `Declared version ${pkg.declared_version} trails current ${pkg.ecosystem} major release ${latest}.`;
      } else if (pkg.version_drift === 'PATCH_MINOR') {
        changeDescription = `Newer minor/patch release (${latest}) exists relative to resolved/declared ${pkg.resolved_version || pkg.declared_version}.`;
      } else {
        changeDescription = `Declared version ${pkg.declared_version} matches current published release ${latest}.`;
      }

      const compatibilityNotes = pkg.release_notes_excerpt
        ? pkg.compatibility_statement
        : pkg.version_drift === 'CURRENT'
          ? 'No breaking version gap observed against latest published release.'
          : 'Newer version detected; specific compatibility impact not verified.';

      return {
        technology_name: `${pkg.package_name} (${pkg.ecosystem})`,
        ecosystem: pkg.ecosystem,
        original_declared_version: pkg.declared_version,
        resolved_version_if_known: pkg.resolved_version,
        latest_satisfying_range: pkg.latest_satisfying_range,
        current_relevant_version: latest,
        change_description: changeDescription,
        original_limitation: pkg.deprecated_notice
          ? pkg.deprecated_notice
          : `Pinned/declared at ${pkg.declared_version}${pkg.resolved_version ? ` (resolved ${pkg.resolved_version})` : ''}.`,
        modern_capability: pkg.release_notes_excerpt
          ? `Latest release (${latest}): ${pkg.release_notes_excerpt}`
          : `Latest published ${pkg.ecosystem} release is ${latest}${pkg.latest_satisfying_range ? ` (latest satisfying declared range: ${pkg.latest_satisfying_range})` : ''}.`,
        release_date: pkg.release_date,
        compatibility_notes: compatibilityNotes,
        source_urls: sources,
        evidence_strength: pkg.release_notes_excerpt
          ? 'HIGH'
          : pkg.latest_published_version
            ? 'MODERATE'
            : 'LOW',
      };
    });
}

function buildSafeDeterministicDiffs(params: {
  forensics: CompressedForensicsPayload;
  packageIntel: PackageIntelligenceItem[];
}): {
  changes: ProposedFileChange[];
  patchStatus: PatchStatus;
  unavailableReason: string | null;
} {
  const { forensics, packageIntel } = params;
  const changes: ProposedFileChange[] = [];
  const treePaths = new Set(forensics.tree_summary.paths);

  // Safe Rule 1: If package.json exists with `engines.node` and `.nvmrc` is absent, generate `.nvmrc`
  const pkgManifest = forensics.manifests.find((m) => m.path === 'package.json');
  if (pkgManifest && !treePaths.has('.nvmrc') && !treePaths.has('.node-version')) {
    try {
      const parsedPkg = JSON.parse(pkgManifest.content) as {
        engines?: { node?: string };
      };
      const nodeSpec = parsedPkg.engines?.node;
      if (nodeSpec) {
        const match = nodeSpec.match(/(\d{2})/);
        if (match) {
          changes.push({
            path: '.nvmrc',
            operation: 'ADD',
            base_blob_sha: null,
            change_reason: `Pin Node.js v${match[1]} matching package.json engines.node ("${nodeSpec}") for reproducible setup.`,
            old_content_reference: '(new file)',
            proposed_new_content: `${match[1]}\n`,
            supporting_evidence: `package.json declares engines.node="${nodeSpec}" without an .nvmrc file.`,
            validation_steps: ['nvm use || node -v', 'npm install'],
          });
        }
      }
    } catch {
      // Ignore malformed package.json
    }
  }

  // Safe Rule 2: Only apply non-breaking same-range updates OR conservative metadata updates on verified package.json
  // NEVER blindly bump major dependency versions.
  if (pkgManifest && pkgManifest.blob_sha) {
    try {
      const parsedPkg = JSON.parse(pkgManifest.content) as Record<string, unknown>;
      const safeMinorUpdates = packageIntel.filter(
        (p) =>
          p.ecosystem === 'npm' &&
          p.version_drift === 'PATCH_MINOR' &&
          p.latest_satisfying_range &&
          p.resolved_version &&
          p.latest_satisfying_range !== p.resolved_version,
      );

      if (safeMinorUpdates.length > 0 && changes.length === 0) {
        // Non-invasive REVIVE checklist note or safe non-major range refresh instruction only if package.json needs no destructive edit:
        // Wait: if declared range already satisfies latest_satisfying_range, modifying package.json isn't even needed unless outdated exact pin!
        const exactPins = safeMinorUpdates.filter(
          (u) => /^\d+\.\d+\.\d+$/.test(u.declared_version.trim()),
        );
        if (exactPins.length > 0 && parsedPkg.dependencies && typeof parsedPkg.dependencies === 'object') {
          const deps = { ...(parsedPkg.dependencies as Record<string, string>) };
          let modified = false;
          for (const pin of exactPins) {
            if (deps[pin.package_name] && pin.latest_satisfying_range) {
              deps[pin.package_name] = `^${pin.latest_satisfying_range}`;
              modified = true;
            }
          }
          if (modified) {
            const nextPkg = { ...parsedPkg, dependencies: deps };
            changes.push({
              path: 'package.json',
              operation: 'UPDATE',
              base_blob_sha: pkgManifest.blob_sha,
              change_reason: `Widen exact patch/minor npm pin(s) (${exactPins.map((e) => e.package_name).join(', ')}) within compatible minor range. Re-run npm install to refresh lockfile.`,
              old_content_reference: exactPins.map((e) => `"${e.package_name}": "${e.declared_version}"`).join(', '),
              proposed_new_content: `${JSON.stringify(nextPkg, null, 2)}\n`,
              supporting_evidence: 'Verified via npm Registry API (non-breaking minor/patch update only).',
              validation_steps: ['npm install', 'npm run build'],
            });
          }
        }
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  if (changes.length > 0) {
    return {
      changes,
      patchStatus: 'PATCH_READY',
      unavailableReason: null,
    };
  }

  return {
    changes: [],
    patchStatus: 'NO_SAFE_PATCH',
    unavailableReason:
      'Automatic patch unavailable: major dependency upgrades or custom source changes require manual verification and lockfile regeneration. Download REVIVE.md and dependency-audit.json for guided steps.',
  };
}

function buildFirstExecutableStep(
  forensics: CompressedForensicsPayload,
  packageIntel: PackageIntelligenceItem[],
): FirstExecutableStep {
  const manifests = forensics.manifests.map((m) => m.path.toLowerCase());
  const hasNpm = manifests.some((m) => m.endsWith('package.json'));
  const hasPython = manifests.some((m) => m.endsWith('requirements.txt') || m.endsWith('pyproject.toml'));
  const hasCargo = manifests.some((m) => m.endsWith('cargo.toml'));

  if (hasNpm) {
    const outdated = packageIntel.filter((p) => p.version_drift === 'MAJOR_BEHIND' || p.version_drift === 'DEPRECATED');
    return {
      command: forensics.lockfiles_detected.length > 0 ? 'npm ci && npm outdated' : 'npm install && npm outdated',
      working_directory: '.',
      prerequisites: ['Node.js LTS (>=20)', 'npm'],
      expected_result:
        outdated.length > 0
          ? `Installs dependencies and confirms upgrade targets (${outdated.slice(0, 3).map((d) => d.package_name).join(', ')}).`
          : 'Installs declared npm packages cleanly and reports any minor updates.',
      validation_command: 'npm run build',
    };
  }

  if (hasPython) {
    return {
      command: 'python -m venv .venv && .venv/bin/pip install -r requirements.txt',
      working_directory: '.',
      prerequisites: ['Python 3.10+', 'pip'],
      expected_result: 'Creates an isolated virtual environment and validates PyPI package resolution.',
      validation_command: 'pytest || python -m compileall .',
    };
  }

  if (hasCargo) {
    return {
      command: 'cargo check',
      working_directory: '.',
      prerequisites: ['Rust toolchain (rustup / cargo)'],
      expected_result: 'Verifies crate dependency resolution and compiler compatibility without building full artifacts.',
      validation_command: 'cargo test',
    };
  }

  return {
    command: 'git status && ls -la',
    working_directory: '.',
    prerequisites: ['Local Git clone of repository'],
    expected_result: 'Inspects repository layout before choosing a manual revival or rewrite path.',
    validation_command: 'git log -n 5 --oneline',
  };
}

export function buildDeterministicDiagnostic(params: {
  forensics: CompressedForensicsPayload;
  packageIntelligence: PackageIntelligenceItem[];
  registryCitations: GroundingCitation[];
  classification: SemanticClassificationResult;
}): ThawDiagnosticResult {
  const { forensics, packageIntelligence, registryCitations, classification } = params;
  const breakdown = computeOpportunityBreakdown({
    forensics,
    packageIntel: packageIntelligence,
    classification,
  });

  const verdict = chooseVerdict({
    forensics,
    classification,
    breakdown,
    packageIntel: packageIntelligence,
  });

  const ecosystemDelta = buildEcosystemDelta(packageIntelligence);
  const { changes, patchStatus, unavailableReason } = buildSafeDeterministicDiffs({
    forensics,
    packageIntel: packageIntelligence,
  });

  const deprecatedPkgs = packageIntelligence.filter((p) => p.version_drift === 'DEPRECATED');
  const majorBehindPkgs = packageIntelligence.filter((p) => p.version_drift === 'MAJOR_BEHIND');

  const categoryTitle = CATEGORY_TITLES[classification.top_category];
  let blockerHeadline = `${categoryTitle} detected in ${forensics.repository.name}`;
  if (deprecatedPkgs.length > 0) {
    blockerHeadline = `Deprecated dependency ${deprecatedPkgs[0].package_name} (${deprecatedPkgs[0].declared_version}) blocks maintenance`;
  } else if (majorBehindPkgs.length > 0) {
    blockerHeadline = `${majorBehindPkgs[0].package_name} (${majorBehindPkgs[0].declared_version}) trails latest ${majorBehindPkgs[0].latest_published_version} (${majorBehindPkgs.length} major drift item${majorBehindPkgs.length > 1 ? 's' : ''})`;
  } else if (classification.top_category === 'UNCERTAIN') {
    blockerHeadline = 'Insufficient verified repository evidence to pinpoint technical blocker';
  }

  let breakthroughHeadline = 'Registry telemetry and deterministic audit clarify safe next steps';
  if (verdict === 'REMIX') {
    breakthroughHeadline = 'Modular prototype ready to pair with a complementary repository in Remix Studio';
  } else if (verdict === 'LET_REST') {
    breakthroughHeadline =
      classification.top_category === 'UNCERTAIN'
        ? 'Insufficient evidence for automated upgrade; preserve repository as archival reference'
        : 'Manual architectural review recommended before upgrading core dependencies';
  } else if (majorBehindPkgs.length > 0 || deprecatedPkgs.length > 0) {
    breakthroughHeadline = `${ecosystemDelta.length} registry-verified dependency drift path${ecosystemDelta.length === 1 ? '' : 's'} ready for review`;
  }

  const forensicStatus: ForensicStatus =
    deprecatedPkgs.length > 0 || majorBehindPkgs.length > 0 || classification.band === 'STRONG SEMANTIC MATCH'
      ? 'EVIDENCE_CONFIRMED'
      : classification.band === 'INSUFFICIENT EVIDENCE' || classification.top_category === 'UNCERTAIN'
        ? 'NOT_DETERMINABLE'
        : 'SUPPORTED_HYPOTHESIS';

  const conflictingEvidence: string[] = [];
  if (forensics.lockfiles_detected.length === 0 && forensics.dependencies.length > 0) {
    conflictingEvidence.push('No lockfile present; resolved dependency versions cannot be verified from GitHub alone.');
  }
  if (!forensics.readme_excerpt) {
    conflictingEvidence.push('No README found in repository root to document original setup goals.');
  }
  if (classification.band === 'LOW CONFIDENCE' || classification.band === 'INSUFFICIENT EVIDENCE') {
    conflictingEvidence.push(
      `Semantic embedding match is ${classification.band}; avoid treating category assignment as definitive.`,
    );
  }

  const explanation =
    classification.method === 'LOCAL_ML_EMBEDDING'
      ? `Local semantic embeddings (all-MiniLM-L6-v2-ONNX via ${classification.backend.toUpperCase()}) matched repository evidence to ${classification.top_category} (${classification.band}). Combined deterministically with ${packageIntelligence.length} public registry lookup(s).`
      : `Deterministic rule-based inspection classified repository evidence under ${classification.top_category} (${classification.band}) using ${packageIntelligence.length} public registry lookup(s).`;

  const stallForensics: StallForensics = {
    suspected_root_cause: blockerHeadline,
    cause_category: classification.top_category,
    forensic_status: forensicStatus,
    supporting_evidence:
      classification.supporting_evidence.length > 0
        ? classification.supporting_evidence
        : ['Public repository metadata inspected without fabricating missing code signals.'],
    conflicting_evidence: conflictingEvidence,
    semantic_band: classification.band,
    semantic_rankings: classification.ranked_categories,
    classification_method: classification.method,
    explanation,
  };

  const firstStep = buildFirstExecutableStep(forensics, packageIntelligence);

  const thenState = `Last default-branch commit was ${forensics.repository.last_default_branch_commit_at.slice(0, 10)}${
    forensics.dependencies.length > 0
      ? ` with ${forensics.dependencies.length} declared dependencies (${forensics.lockfiles_detected.length > 0 ? forensics.lockfiles_detected.join(', ') : 'no lockfile'}).`
      : ' with no supported package manifest detected.'
  }`;

  const nowState =
    ecosystemDelta.length > 0
      ? `Public registries report updates across ${ecosystemDelta.length} inspected package(s), including ${ecosystemDelta[0].technology_name} at ${ecosystemDelta[0].current_relevant_version}.`
      : 'Public registry lookups found no verified breaking upgrade delta or no supported dependencies to inspect.';

  const proofSummary =
    registryCitations.length > 0
      ? `Verified against ${registryCitations.length} live registry/release endpoint(s) without LLM hallucination.`
      : 'Grounded strictly in inspected GitHub repository commits, manifests, and tree entries.';

  const nextAction =
    verdict === 'REMIX'
      ? 'Pair this repository with a complementary repo in Remix Mode to assemble a unified 12-hour MVP.'
      : patchStatus === 'PATCH_READY'
        ? `Review the ${changes.length} deterministic file change(s) and run "${firstStep.command}".`
        : `Run "${firstStep.command}" locally and inspect REVIVE.md + dependency-audit.json before upgrading.`;

  const verificationStatus =
    registryCitations.some((c) => c.verified)
      ? registryCitations.every((c) => c.verified)
        ? 'REGISTRY_VERIFIED'
        : 'PARTIALLY_VERIFIED'
      : 'LOCAL_EVIDENCE_ONLY';

  return {
    verdict,
    opportunity_score: breakdown.total,
    opportunity_breakdown: breakdown,
    blocker_headline: blockerHeadline,
    breakthrough_headline: breakthroughHeadline,
    research_verification_status: verificationStatus,
    then_vs_now: {
      then_state: thenState,
      now_state: nowState,
      proof_summary: proofSummary,
      next_action: nextAction,
    },
    stall_forensics: stallForensics,
    ecosystem_delta: ecosystemDelta,
    package_intelligence: packageIntelligence,
    blocker_vs_fix_diff: changes,
    first_executable_step: firstStep,
    patch_status: patchStatus,
    patch_unavailable_reason: unavailableReason,
    grounding_citations: registryCitations,
  };
}
