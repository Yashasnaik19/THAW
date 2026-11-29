import type { RemixConcept } from '../../types/diagnostic.ts';
import type { CompressedForensicsPayload } from '../../types/repository.ts';

export function buildRemixMarkdown(
  repoA: string,
  repoB: string,
  concept: Omit<RemixConcept, 'remix_markdown' | 'analysis_source'>,
): string {
  const lines: string[] = [
    `# REMIX.md — ${concept.proposed_application_name}`,
    '',
    `> Unified MVP Blueprint synthesized by **THAW** from \`${repoA}\` + \`${repoB}\``,
    '',
    '## Combined Problem Statement',
    concept.combined_problem_statement,
    '',
    `## Reusable Modules from \`${repoA}\``,
    ...concept.reusable_modules_project_a.map((m) => `- ${m}`),
    '',
    `## Reusable Modules from \`${repoB}\``,
    ...concept.reusable_modules_project_b.map((m) => `- ${m}`),
    '',
    '## Features to Discard',
    ...concept.features_to_discard.map((f) => `- ${f}`),
    '',
    '## New Functionality Required',
    ...concept.new_functionality_required.map((n) => `- ${n}`),
    '',
    '## Suggested Architecture',
    concept.suggested_architecture,
    '',
    '## Recommended Stack',
    ...concept.recommended_stack.map((s) => `- ${s}`),
    '',
    '## 12-Hour Implementation Plan',
    ...concept.twelve_hour_implementation_plan.map(
      (step) => `- **${step.hours} — ${step.milestone}**: ${step.deliverable}`,
    ),
    '',
    '## Dependency Compatibility Notes',
    concept.dependency_compatibility_notes,
    '',
  ];

  return lines.join('\n');
}

function summarizeModules(repo: CompressedForensicsPayload): string[] {
  const files = repo.tree_summary.paths
    .filter((p) => /\.(ts|tsx|js|jsx|py|rs|go)$/i.test(p))
    .slice(0, 4);

  if (files.length > 0) {
    return files.map((file) => `${file} — Reusable source module from ${repo.repository.name}`);
  }
  return [`Core ${repo.repository.language || 'application'} logic from ${repo.repository.name}`];
}

export function buildDeterministicRemixConcept(
  repoA: CompressedForensicsPayload,
  repoB: CompressedForensicsPayload,
): RemixConcept {
  const nameA = repoA.repository.name;
  const nameB = repoB.repository.name;
  const depsA = repoA.dependencies.slice(0, 4).map((d) => `${d.name} (${d.declared_version})`);
  const depsB = repoB.dependencies.slice(0, 4).map((d) => `${d.name} (${d.declared_version})`);

  const langs = Array.from(
    new Set([repoA.repository.language, repoB.repository.language].filter((l): l is string => Boolean(l))),
  );

  const core: Omit<RemixConcept, 'remix_markdown' | 'analysis_source'> = {
    proposed_application_name: `${nameA}-${nameB}-studio`,
    combined_problem_statement: `Combines ${nameA} (${repoA.repository.description || 'core module A'}) with ${nameB} (${repoB.repository.description || 'core module B'}) into one focused, single-workspace MVP without rebuilding solved primitives.`,
    reusable_modules_project_a: summarizeModules(repoA),
    reusable_modules_project_b: summarizeModules(repoB),
    features_to_discard: [
      `Duplicate scaffolding and unused boilerplate from ${nameA} & ${nameB}`,
      'Manual CSV/CLI glue code replaced by a single direct integration contract',
    ],
    new_functionality_required: [
      `Thin adapter layer connecting ${nameA} outputs to ${nameB} inputs`,
      'Unified dependency manifest and smoke-test entry point',
    ],
    suggested_architecture: `Consolidate ${nameA} and ${nameB} into a single workspace sharing one entry point, wiring data models directly across modules while removing abandoned experimental branches.`,
    recommended_stack: [
      langs.length > 0 ? langs.join(' + ') : 'TypeScript + Node.js',
      ...depsA.slice(0, 2),
      ...depsB.slice(0, 2),
    ],
    twelve_hour_implementation_plan: [
      {
        hours: 'Hours 0–3',
        milestone: 'Workspace Consolidation',
        deliverable: `Merge reusable files from ${nameA} and ${nameB} into one clean project tree.`,
      },
      {
        hours: 'Hours 3–6',
        milestone: 'Interface & Adapter Bridge',
        deliverable: `Connect ${nameA} core outputs directly into ${nameB} consumers.`,
      },
      {
        hours: 'Hours 6–9',
        milestone: 'Dependency Alignment',
        deliverable: 'Reconcile manifest pins and run clean install + type/syntax verification.',
      },
      {
        hours: 'Hours 9–12',
        milestone: 'End-to-End Verification',
        deliverable: 'Verify core happy path with deterministic smoke tests and updated README.',
      },
    ],
    dependency_compatibility_notes:
      depsA.length > 0 || depsB.length > 0
        ? `Align dependencies across manifests (${[...depsA, ...depsB].join(', ')}) and run a fresh lockfile install before combining builds.`
        : 'Verify compiler/runtime compatibility across both projects before merging.',
  };

  return {
    ...core,
    remix_markdown: buildRemixMarkdown(repoA.repository.full_name, repoB.repository.full_name, core),
    analysis_source: 'DETERMINISTIC_SYNTHESIS',
  };
}
