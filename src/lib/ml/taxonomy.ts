import type {
  CauseCategory,
  MlExecutionBackend,
  PackageIntelligenceItem,
  SemanticCategoryScore,
  SemanticClassificationResult,
  SemanticMatchBand,
} from '../../types/diagnostic.ts';
import type { CompressedForensicsPayload } from '../../types/repository.ts';

export const LOCAL_ML_MODEL_ID = 'onnx-community/all-MiniLM-L6-v2-ONNX';
export const THAW_ENGINE_VERSION = 'v3-local-ml';

export interface CategoryPrototypeDefinition {
  category: CauseCategory;
  label: string;
  descriptions: string[];
}

export const CAUSE_TAXONOMY: CategoryPrototypeDefinition[] = [
  {
    category: 'DEPRECATED_DEPENDENCY',
    label: 'Deprecated Dependency',
    descriptions: [
      'A core package or SDK dependency has been officially deprecated, sunset, or marked unmaintained in the package registry.',
      'Project relies on retired library versions such as request, tslint, node-sass, or deprecated cloud client packages requiring migration.',
      'Package registry metadata contains an explicit deprecation warning or archived upstream repository notice.',
    ],
  },
  {
    category: 'OUTDATED_FRAMEWORK',
    label: 'Outdated Framework',
    descriptions: [
      'Application framework major version is several releases behind current stable ecosystem standards such as React, Next.js, Vue, Angular, Django, or Express.',
      'Project uses legacy framework APIs, lifecycle hooks, or routing conventions superseded in newer major framework versions.',
      'Core web or server framework lags multiple major versions behind maintained releases.',
    ],
  },
  {
    category: 'DEPENDENCY_VERSION_DRIFT',
    label: 'Dependency Version Drift',
    descriptions: [
      'Declared manifest versions and resolved lockfile versions have drifted significantly behind latest published registry releases.',
      'Multiple libraries exhibit major or minor version drift creating cumulative upgrade friction and missing security patches.',
      'Out-of-date npm, PyPI, or Cargo dependency pins lag behind active upstream releases.',
    ],
  },
  {
    category: 'RUNTIME_COMPATIBILITY',
    label: 'Runtime Compatibility',
    descriptions: [
      'Codebase targets end-of-life Node.js, Python, or Rust runtime versions, legacy OpenSSL behavior, or deprecated browser APIs like WebGL1.',
      'Native addon, C++ wasm bridge, or runtime engine constraint fails on modern operating systems, Apple Silicon, or current Node/Python runtimes.',
      'Runtime incompatibility error involving Node engines, Python version specifiers, Safari context loss, or WASM alignment.',
    ],
  },
  {
    category: 'BUILD_CONFIGURATION',
    label: 'Build Configuration',
    descriptions: [
      'Project build fails due to broken TypeScript tsconfig, bundler configuration, CMakeLists, missing environment scripts, or incompatible module resolution.',
      'Missing or misconfigured build step, Vite or Webpack config mismatch, or ESM versus CommonJS packaging conflict.',
      'Repository lacks runnable build configuration or fails compilation during bundler or compiler setup.',
    ],
  },
  {
    category: 'MISSING_IMPLEMENTATION',
    label: 'Missing Implementation',
    descriptions: [
      'Work in progress repository with unfinished core modules, placeholder TODO handlers, or incomplete backend-frontend integration.',
      'Last commits and open issues describe unimplemented features, stubbed endpoints, or manual CSV workarounds waiting for live integration.',
      'Prototype stops mid-feature with incomplete UI views, missing ingestion routes, or WIP commit messages.',
    ],
  },
  {
    category: 'OBSOLETE_TOOLING',
    label: 'Obsolete Tooling',
    descriptions: [
      'Repository depends on superseded developer tooling such as create-react-app react-scripts, Gulp, Grunt, Bower, Webpack 3, or TSLint.',
      'Legacy test runner, linter, or task runner configuration prevents smooth installation on modern toolchains.',
      'Build and lint pipeline uses retired devDependencies replaced by Vite, ESLint flat config, or modern native tooling.',
    ],
  },
  {
    category: 'API_INTEGRATION',
    label: 'API Integration',
    descriptions: [
      'Code integrates with an external REST, GraphQL, webhook, or third-party service endpoint whose contract, schema, or authentication changed.',
      'Error handling, JSON response parsing, or MIME payload formatting breaks against third-party HTTP APIs.',
      'Fragile regex response parsing, rate limit handling, or upstream service endpoint failure.',
    ],
  },
  {
    category: 'TECHNICAL_DEBT',
    label: 'Technical Debt',
    descriptions: [
      'Missing lockfile, absent automated tests, fragile error handling, or accumulated refactoring backlog slows down maintenance.',
      'Undocumented setup steps, absent README instructions, or tightly coupled spaghetti code increases revival effort.',
      'Project suffers from missing dependency lockfiles, weak validation, and undocumented runtime assumptions.',
    ],
  },
  {
    category: 'UNCERTAIN',
    label: 'Uncertain / Insufficient Evidence',
    descriptions: [
      'Repository contains minimal source code, empty manifests, or no commit and issue evidence pointing to a clear technical blocker.',
      'Insufficient documentation and code context to determine why development paused.',
    ],
  },
];

export function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function mapSimilarityToBand(similarity: number): SemanticMatchBand {
  if (similarity >= 0.54) return 'STRONG SEMANTIC MATCH';
  if (similarity >= 0.36) return 'POSSIBLE MATCH';
  if (similarity >= 0.24) return 'LOW CONFIDENCE';
  return 'INSUFFICIENT EVIDENCE';
}

export interface ExtractedRepositorySignals {
  combinedText: string;
  evidenceSnippets: string[];
  hasSubstantiveEvidence: boolean;
}

export function extractRepositoryEvidenceSignals(
  forensics: CompressedForensicsPayload,
  packageIntel: PackageIntelligenceItem[],
): ExtractedRepositorySignals {
  const snippets: string[] = [];

  if (forensics.repository.description) {
    snippets.push(`Description: ${forensics.repository.description}`);
  }

  for (const commit of forensics.recent_commits.slice(0, 6)) {
    const msg = commit.message.trim();
    if (msg) {
      snippets.push(`Commit ${commit.sha.slice(0, 7)}: ${msg}`);
    }
  }

  for (const issue of forensics.open_issues_titles.slice(0, 6)) {
    snippets.push(`Open issue: ${issue}`);
  }

  for (const pkg of packageIntel) {
    if (pkg.deprecated_notice) {
      snippets.push(
        `Deprecated ${pkg.ecosystem} package ${pkg.package_name} (${pkg.declared_version}): ${pkg.deprecated_notice}`,
      );
    } else if (pkg.version_drift === 'MAJOR_BEHIND' && pkg.latest_published_version) {
      snippets.push(
        `${pkg.ecosystem} dependency ${pkg.package_name} declared ${pkg.declared_version} (resolved ${pkg.resolved_version ?? 'unpinned'}) lags behind latest ${pkg.latest_published_version}.`,
      );
    }
  }

  if (forensics.readme_excerpt) {
    const cleanReadme = forensics.readme_excerpt
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 800);
    if (cleanReadme.length > 0) {
      snippets.push(`README excerpt: ${cleanReadme}`);
    }
  }

  for (const snippet of forensics.source_snippets.slice(0, 3)) {
    const interestingLines = snippet.content
      .split('\n')
      .filter((line) =>
        /TODO|FIXME|WIP|deprecated|throw new Error|match\(|context|webgl|fallback|fetch\(/i.test(line),
      )
      .slice(0, 4)
      .map((line) => line.trim());

    if (interestingLines.length > 0) {
      snippets.push(`Code in ${snippet.path}: ${interestingLines.join(' | ').slice(0, 260)}`);
    } else {
      snippets.push(`Source file ${snippet.path} (${snippet.reason_selected})`);
    }
  }

  if (forensics.lockfiles_detected.length === 0 && forensics.dependencies.length > 0) {
    snippets.push('Manifest declares dependencies without a repository lockfile.');
  }

  const hasSubstantiveEvidence =
    forensics.recent_commits.length > 0 ||
    forensics.dependencies.length > 0 ||
    Boolean(forensics.readme_excerpt) ||
    forensics.open_issues_titles.length > 0 ||
    forensics.source_snippets.length > 0;

  return {
    combinedText: snippets.join('\n').slice(0, 2400),
    evidenceSnippets: snippets,
    hasSubstantiveEvidence,
  };
}

export function rankCategoriesFromEmbeddings(params: {
  evidenceEmbedding: number[];
  categoryEmbeddings: Array<{ category: CauseCategory; vectors: number[][] }>;
  signals: ExtractedRepositorySignals;
  packageIntel: PackageIntelligenceItem[];
  backend: MlExecutionBackend;
}): SemanticClassificationResult {
  const { evidenceEmbedding, categoryEmbeddings, signals, packageIntel, backend } = params;

  if (!signals.hasSubstantiveEvidence || signals.evidenceSnippets.length === 0) {
    return {
      top_category: 'UNCERTAIN',
      band: 'INSUFFICIENT EVIDENCE',
      method: 'LOCAL_ML_EMBEDDING',
      backend,
      ranked_categories: [
        {
          category: 'UNCERTAIN',
          similarity: 0,
          band: 'INSUFFICIENT EVIDENCE',
          matched_evidence: ['Insufficient repository text, manifest, or commit history for semantic classification.'],
        },
      ],
      supporting_evidence: ['No manifest, README, commit clues, or source snippets available.'],
    };
  }

  const scored: SemanticCategoryScore[] = categoryEmbeddings
    .filter((entry) => entry.category !== 'UNCERTAIN')
    .map((entry) => {
      const sims = entry.vectors
        .map((vec) => cosineSimilarity(evidenceEmbedding, vec))
        .sort((a, b) => b - a);
      const topScore = sims[0] ?? 0;
      const secondScore = sims[1] ?? topScore;
      // Blend top prototype match and second-best match for stability
      const blended = Math.max(0, Math.min(1, topScore * 0.7 + secondScore * 0.3));

      // Slight deterministic tie-breaker boost ONLY when concrete registry proof matches category
      let groundedBoost = 0;
      if (
        entry.category === 'DEPRECATED_DEPENDENCY' &&
        packageIntel.some((p) => p.version_drift === 'DEPRECATED')
      ) {
        groundedBoost = 0.08;
      } else if (
        entry.category === 'DEPENDENCY_VERSION_DRIFT' &&
        packageIntel.some((p) => p.version_drift === 'MAJOR_BEHIND')
      ) {
        groundedBoost = 0.06;
      }

      const finalSim = Math.min(0.99, blended + groundedBoost);

      return {
        category: entry.category,
        similarity: Number(finalSim.toFixed(4)),
        band: mapSimilarityToBand(finalSim),
        matched_evidence: signals.evidenceSnippets.slice(0, 4),
      };
    })
    .sort((a, b) => b.similarity - a.similarity);

  const top = scored[0];
  if (!top || top.similarity < 0.24) {
    return {
      top_category: 'UNCERTAIN',
      band: 'INSUFFICIENT EVIDENCE',
      method: 'LOCAL_ML_EMBEDDING',
      backend,
      ranked_categories: [
        {
          category: 'UNCERTAIN',
          similarity: top?.similarity ?? 0,
          band: 'INSUFFICIENT EVIDENCE',
          matched_evidence: signals.evidenceSnippets.slice(0, 3),
        },
        ...scored.slice(0, 3),
      ],
      supporting_evidence: signals.evidenceSnippets.slice(0, 5),
    };
  }

  return {
    top_category: top.category,
    band: top.band,
    method: 'LOCAL_ML_EMBEDDING',
    backend,
    ranked_categories: scored.slice(0, 4),
    supporting_evidence: signals.evidenceSnippets.slice(0, 5),
  };
}

const OBSOLETE_TOOL_NAMES = new Set([
  'react-scripts',
  'tslint',
  'gulp',
  'grunt',
  'bower',
  'webpack',
  'node-sass',
  'request',
  'request-promise',
]);

const FRAMEWORK_NAMES = new Set([
  'react',
  'next',
  'vue',
  'nuxt',
  '@angular/core',
  'express',
  'fastify',
  'django',
  'flask',
  'fastapi',
  'actix-web',
  'axum',
  'svelte',
]);

export function classifyRepositoryRuleBased(
  forensics: CompressedForensicsPayload,
  packageIntel: PackageIntelligenceItem[],
): SemanticClassificationResult {
  const signals = extractRepositoryEvidenceSignals(forensics, packageIntel);

  if (!signals.hasSubstantiveEvidence) {
    return {
      top_category: 'UNCERTAIN',
      band: 'INSUFFICIENT EVIDENCE',
      method: 'RULE_BASED_FALLBACK',
      backend: 'rule-based',
      ranked_categories: [
        {
          category: 'UNCERTAIN',
          similarity: 0,
          band: 'INSUFFICIENT EVIDENCE',
          matched_evidence: ['Insufficient verified evidence in repository manifests, commits, or README.'],
        },
      ],
      supporting_evidence: [],
    };
  }

  const corpus = signals.combinedText.toLowerCase();
  const scores = new Map<CauseCategory, number>();
  const addScore = (cat: CauseCategory, delta: number) => {
    scores.set(cat, (scores.get(cat) ?? 0) + delta);
  };

  for (const pkg of packageIntel) {
    if (pkg.version_drift === 'DEPRECATED' || pkg.deprecated_notice) {
      addScore('DEPRECATED_DEPENDENCY', 0.45);
    }
    if (pkg.version_drift === 'MAJOR_BEHIND') {
      if (FRAMEWORK_NAMES.has(pkg.package_name.toLowerCase())) {
        addScore('OUTDATED_FRAMEWORK', 0.36);
      } else {
        addScore('DEPENDENCY_VERSION_DRIFT', 0.32);
      }
    }
    if (OBSOLETE_TOOL_NAMES.has(pkg.package_name.toLowerCase())) {
      addScore('OBSOLETE_TOOLING', 0.34);
    }
  }

  if (/webgl1|wasm|alignment|openssl|node\s*1[0246]|python\s*3\.[6789]|safari|apple silicon/.test(corpus)) {
    addScore('RUNTIME_COMPATIBILITY', 0.35);
  }
  if (/cmakelists|tsconfig|webpack|vite\.config|build fail|cannot find module|esm|commonjs/.test(corpus)) {
    addScore('BUILD_CONFIGURATION', 0.3);
  }
  if (/wip|todo|fixme|waiting on|placeholder|stub|csv upload|not implemented|missing/.test(corpus)) {
    addScore('MISSING_IMPLEMENTATION', 0.34);
  }
  if (/api|endpoint|rate limit|oauth|webhook|regex|json|mime|http\s*4\d\d/.test(corpus)) {
    addScore('API_INTEGRATION', 0.28);
  }
  if (forensics.lockfiles_detected.length === 0 && forensics.dependencies.length > 0) {
    addScore('TECHNICAL_DEBT', 0.24);
  }
  if (!forensics.readme_excerpt) {
    addScore('TECHNICAL_DEBT', 0.14);
  }

  const ranked: SemanticCategoryScore[] = Array.from(scores.entries())
    .map(([category, raw]) => {
      const similarity = Number(Math.min(0.82, Math.max(0.18, raw + 0.18)).toFixed(4));
      return {
        category,
        similarity,
        band: mapSimilarityToBand(similarity),
        matched_evidence: signals.evidenceSnippets.slice(0, 4),
      };
    })
    .sort((a, b) => b.similarity - a.similarity);

  const top = ranked[0];
  if (!top || top.similarity < 0.24) {
    return {
      top_category: 'UNCERTAIN',
      band: 'INSUFFICIENT EVIDENCE',
      method: 'RULE_BASED_FALLBACK',
      backend: 'rule-based',
      ranked_categories: [
        {
          category: 'UNCERTAIN',
          similarity: top?.similarity ?? 0,
          band: 'INSUFFICIENT EVIDENCE',
          matched_evidence: signals.evidenceSnippets.slice(0, 3),
        },
      ],
      supporting_evidence: signals.evidenceSnippets.slice(0, 5),
    };
  }

  return {
    top_category: top.category,
    band: top.band,
    method: 'RULE_BASED_FALLBACK',
    backend: 'rule-based',
    ranked_categories: ranked.slice(0, 4),
    supporting_evidence: signals.evidenceSnippets.slice(0, 5),
  };
}
