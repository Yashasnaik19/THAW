import { useState } from 'react';
import { ArrowLeft, Download, Layers, Loader2 } from 'lucide-react';
import type { AnalyzeResponse, RemixConcept } from '../../types/diagnostic.ts';
import type { RepositoryCardData } from '../../types/repository.ts';
import { downloadTextFile } from '../../lib/utils.ts';

interface RemixStudioProps {
  repositories: RepositoryCardData[];
  analyses: Record<string, AnalyzeResponse>;
  initialSelection: string[];
  mode: 'LIVE' | 'DEMO';
  onBack: () => void;
  onAnalyzeNeeded: (repo: RepositoryCardData) => Promise<AnalyzeResponse | null>;
}

export function RemixStudio({
  repositories,
  analyses,
  initialSelection,
  mode,
  onBack,
  onAnalyzeNeeded,
}: RemixStudioProps) {
  const defaultA =
    initialSelection[0] ||
    repositories.find((r) => {
      const v = analyses[r.full_name]?.diagnostic.verdict;
      return v === 'REMIX' || v === 'LET_REST';
    })?.full_name ||
    repositories[0]?.full_name ||
    '';
  const defaultB =
    initialSelection[1] ||
    repositories.find((r) => {
      const v = analyses[r.full_name]?.diagnostic.verdict;
      return r.full_name !== defaultA && (v === 'REMIX' || v === 'LET_REST');
    })?.full_name ||
    repositories.find((r) => r.full_name !== defaultA)?.full_name ||
    '';

  const [repoAName, setRepoAName] = useState(defaultA);
  const [repoBName, setRepoBName] = useState(defaultB);
  const [concept, setConcept] = useState<RemixConcept | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSynthesize = async () => {
    if (!repoAName || !repoBName || repoAName === repoBName) {
      setError('Select two distinct repositories to synthesize a Remix MVP.');
      return;
    }

    setError(null);
    setIsGenerating(true);

    try {
      let analysisA = analyses[repoAName];
      let analysisB = analyses[repoBName];

      if (!analysisA) {
        const repoObj = repositories.find((r) => r.full_name === repoAName);
        if (repoObj) {
          const res = await onAnalyzeNeeded(repoObj);
          if (res) analysisA = res;
        }
      }
      if (!analysisB) {
        const repoObj = repositories.find((r) => r.full_name === repoBName);
        if (repoObj) {
          const res = await onAnalyzeNeeded(repoObj);
          if (res) analysisB = res;
        }
      }

      if (!analysisA || !analysisB) {
        throw new Error('Both repositories must finish forensic inspection before remixing.');
      }

      const resp = await fetch('/api/remix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoA: analysisA.forensics,
          repoB: analysisB.forensics,
          mode,
        }),
      });

      const payload = (await resp.json()) as RemixConcept & { error?: string };
      if (!resp.ok) {
        throw new Error(payload.error || 'Failed to generate Remix concept.');
      }

      setConcept(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Remix generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-sky-300 transition-colors"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Back to Cold Storage
        </button>
        <span className="font-mono text-xs text-slate-400">
          {mode === 'DEMO' ? 'PREPARED DEMONSTRATION SCENARIO' : 'DETERMINISTIC REMIX SYNTHESIS'}
        </span>
      </div>

      <div className="frost-surface rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-300">
              <Layers aria-hidden="true" className="h-4 w-4" />
              <h1 className="font-display text-xl font-bold text-slate-100">
                Remix Mode — Two Dormant Projects, One Unified MVP
              </h1>
            </div>
            <p className="mt-1.5 text-sm text-slate-400">
              Pair two REMIX or single-purpose repositories to extract complementary modules into a focused 12-hour build plan.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="remix-project-a" className="block text-xs font-medium text-slate-300 mb-1.5">
              Project A
            </label>
            <select
              id="remix-project-a"
              value={repoAName}
              onChange={(e) => setRepoAName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#090D16] px-3 py-2.5 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-400"
            >
              {repositories.map((r) => {
                const verdict = analyses[r.full_name]?.diagnostic.verdict;
                return (
                  <option key={r.full_name} value={r.full_name}>
                    {r.name} ({verdict || 'Unanalyzed'})
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label htmlFor="remix-project-b" className="block text-xs font-medium text-slate-300 mb-1.5">
              Project B
            </label>
            <select
              id="remix-project-b"
              value={repoBName}
              onChange={(e) => setRepoBName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#090D16] px-3 py-2.5 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-400"
            >
              {repositories.map((r) => {
                const verdict = analyses[r.full_name]?.diagnostic.verdict;
                return (
                  <option key={r.full_name} value={r.full_name}>
                    {r.name} ({verdict || 'Unanalyzed'})
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={isGenerating}
            onClick={handleSynthesize}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-400 px-5 py-2.5 text-xs font-bold tracking-wide text-slate-950 transition-colors hover:bg-indigo-300 disabled:opacity-60"
          >
            {isGenerating ? (
              <>
                <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                SYNTHESIZING REMIX...
              </>
            ) : (
              <>
                <Layers aria-hidden="true" className="h-3.5 w-3.5" />
                GENERATE REMIX CONCEPT
              </>
            )}
          </button>

          {concept && (
            <button
              type="button"
              onClick={() => downloadTextFile('REMIX.md', concept.remix_markdown)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-indigo-400/50 hover:text-indigo-200"
            >
              <Download aria-hidden="true" className="h-3.5 w-3.5" />
              Download REMIX.md
            </button>
          )}
        </div>
      </div>

      {concept && (
        <div className="frost-surface rounded-xl p-6 space-y-6">
          <div className="border-b border-slate-800/80 pb-4">
            <div className="font-mono text-xs text-indigo-300">
              {concept.analysis_source === 'DEMO_FIXTURE' || mode === 'DEMO'
                ? 'PREPARED DEMONSTRATION SCENARIO · INTEGRATED MVP'
                : 'DETERMINISTIC SYNTHESIS · INTEGRATED MVP'}
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-100">
              {concept.proposed_application_name}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {concept.combined_problem_statement}
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-slate-800/80 bg-[#090D16]/60 p-4">
              <h3 className="text-xs font-semibold text-sky-300">
                Reusable Modules from {repoAName.split('/').pop()}
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs text-slate-300">
                {concept.reusable_modules_project_a.map((m, i) => (
                  <li key={i}>• {m}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#090D16]/60 p-4">
              <h3 className="text-xs font-semibold text-indigo-300">
                Reusable Modules from {repoBName.split('/').pop()}
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs text-slate-300">
                {concept.reusable_modules_project_b.map((m, i) => (
                  <li key={i}>• {m}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#090D16]/60 p-4">
              <h3 className="text-xs font-semibold text-amber-300">Features to Discard</h3>
              <ul className="mt-2.5 space-y-1.5 text-xs text-slate-400">
                {concept.features_to_discard.map((m, i) => (
                  <li key={i}>• {m}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#090D16]/60 p-4">
              <h3 className="text-xs font-semibold text-emerald-300">New Functionality Required</h3>
              <ul className="mt-2.5 space-y-1.5 text-xs text-slate-300">
                {concept.new_functionality_required.map((m, i) => (
                  <li key={i}>• {m}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-300">Suggested Architecture</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                {concept.suggested_architecture}
              </p>
              <p className="mt-2 text-xs text-slate-400">
                <span className="font-medium text-slate-300">Compatibility: </span>
                {concept.dependency_compatibility_notes}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-300">Recommended Stack</h3>
              <ul className="mt-1.5 space-y-1 font-mono text-xs text-slate-300">
                {concept.recommended_stack.map((s, i) => (
                  <li key={i}>• {s}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="border-t border-slate-800/80 pt-4">
            <h3 className="text-xs font-semibold text-slate-200 mb-3">
              12-Hour Implementation Plan
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {concept.twelve_hour_implementation_plan.map((step, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-slate-800/80 bg-[#090D16]/60 p-3.5"
                >
                  <div className="font-mono text-xs font-semibold text-indigo-300">
                    {step.hours}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-100">{step.milestone}</div>
                  <p className="mt-1 text-xs text-slate-400">{step.deliverable}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
