import { motion } from 'motion/react';
import {
  Archive,
  CheckCircle2,
  ChevronRight,
  Layers,
  Loader2,
  RefreshCw,
  Snowflake,
  Wrench,
} from 'lucide-react';
import type { AnalyzeResponse, RepoCardPhase } from '../../types/diagnostic.ts';
import type { RepositoryCardData } from '../../types/repository.ts';
import { cn, formatShortDate } from '../../lib/utils.ts';

interface RepoCardProps {
  repo: RepositoryCardData;
  phase: RepoCardPhase;
  analysis?: AnalyzeResponse;
  error?: string | null;
  isSelectedForRemix: boolean;
  onAnalyze: (repo: RepositoryCardData) => void;
  onInspect: (repo: RepositoryCardData) => void;
  onToggleRemixSelect: (fullName: string) => void;
}

const PHASE_LABELS: Record<RepoCardPhase, string> = {
  DISCOVERED: 'Discovered',
  READING_REPOSITORY: 'COARENA IS ANALYSING YOUR REPOSITORY',
  ANALYSING_DEPENDENCIES: 'COARENA IS ANALYSING YOUR REPOSITORY',
  RUNNING_LOCAL_ML: 'COARENA IS ANALYSING YOUR REPOSITORY',
  CHECKING_RELEASES: 'COARENA IS ANALYSING YOUR REPOSITORY',
  REPORT_READY: 'LIVE COARENA ANALYSIS COMPLETE',
  PATCH_AVAILABLE: 'LIVE COARENA ANALYSIS COMPLETE',
  INSUFFICIENT_EVIDENCE: 'Insufficient evidence',
};

export function RepoCard({
  repo,
  phase,
  analysis,
  error,
  isSelectedForRemix,
  onAnalyze,
  onInspect,
  onToggleRemixSelect,
}: RepoCardProps) {
  const isAnalyzing =
    phase === 'READING_REPOSITORY' ||
    phase === 'ANALYSING_DEPENDENCIES' ||
    phase === 'RUNNING_LOCAL_ML' ||
    phase === 'CHECKING_RELEASES';

  const diagnostic = analysis?.diagnostic;
  const isThawed =
    diagnostic?.verdict === 'THAW' || phase === 'PATCH_AVAILABLE';

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        'rounded-xl p-5 transition-colors duration-200 flex flex-col justify-between gap-4',
        isThawed ? 'frost-surface-thawed' : 'frost-surface',
      )}
    >
      <div>
        {/* Top unboxed metadata row */}
        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex items-center gap-1.5 min-w-0">
            {isThawed ? (
              <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-sky-300" />
            ) : (
              <Snowflake aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-indigo-300/80" />
            )}
            <span className="truncate font-mono text-[11px] font-medium text-slate-300">
              {repo.stale_label || 'Active Repository'}
            </span>
          </div>

          <span
            className={cn(
              'font-mono text-[11px] tabular-nums whitespace-nowrap shrink-0',
              isAnalyzing
                ? 'text-sky-300'
                : phase === 'INSUFFICIENT_EVIDENCE'
                  ? 'text-amber-300'
                  : phase === 'PATCH_AVAILABLE'
                    ? 'text-emerald-300'
                    : 'text-slate-400',
            )}
          >
            {isAnalyzing && (
              <Loader2 aria-hidden="true" className="mr-1 inline h-3 w-3 animate-spin" />
            )}
            {PHASE_LABELS[phase]}
          </span>
        </div>

        {/* Repository Title & Description */}
        <div className="mt-3">
          <h3 className="font-display text-lg font-semibold tracking-tight text-slate-100">
            {repo.name}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-400">
            {repo.description || 'No repository description provided.'}
          </p>
        </div>

        {/* Unboxed inline technical metadata */}
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 tabular-nums">
          <span>{repo.language || 'Mixed'}</span>
          <span aria-hidden="true">·</span>
          <span>{repo.stargazers_count} stars</span>
          {repo.archived && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Archive aria-hidden="true" className="h-3 w-3" />
                Archived
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>Last commit {formatShortDate(repo.last_default_branch_commit_at)}</span>
          <span aria-hidden="true">·</span>
          <span className="text-slate-300">{repo.inactivity_label}</span>
        </div>

        {/* Post-analysis summary */}
        {diagnostic && (
          <div className="mt-4 border-t border-slate-800/80 pt-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              {analysis?.analysis_source === 'CACHED' ? (
                <span className="text-sky-300 font-semibold">
                  CACHED ANALYSIS · {formatShortDate(analysis.cached_at || analysis.analyzed_at)}
                </span>
              ) : analysis?.mode === 'DEMO' || analysis?.analysis_source === 'DEMO_FIXTURE' ? (
                <span className="text-indigo-300 font-semibold">
                  PREPARED DEMONSTRATION SCENARIO
                </span>
              ) : analysis?.analysis_source === 'COARENA_AI' ? (
                <span className="text-cyan-300 font-semibold">
                  LIVE AI: COARENA
                </span>
              ) : analysis?.analysis_source === 'LOCAL_ML_AND_REGISTRY' ? (
                <span className="text-emerald-300 font-semibold">
                  LOCAL ML ({analysis.ml_backend.toUpperCase()})
                </span>
              ) : (
                <span className="text-amber-300 font-semibold">
                  RULE-BASED + REGISTRY
                </span>
              )}
              {analysis?.forensics.repository.base_commit_sha && (
                <span className="text-slate-500">
                  SHA {analysis.forensics.repository.base_commit_sha.slice(0, 7)}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span
                className={cn(
                  'font-mono font-semibold tracking-wide',
                  diagnostic.verdict === 'THAW'
                    ? 'text-sky-300'
                    : diagnostic.verdict === 'REMIX'
                      ? 'text-indigo-300'
                      : 'text-slate-300',
                )}
              >
                VERDICT: {diagnostic.verdict}
              </span>
              <span className="font-mono text-slate-300 tabular-nums">
                Score {diagnostic.opportunity_score}/100
              </span>
            </div>

            <p className="text-sm font-medium text-slate-200 leading-snug">
              {diagnostic.blocker_headline}
            </p>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
              <span className="font-mono text-[11px]">{diagnostic.stall_forensics.cause_category}</span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-300 font-mono text-[11px]">
                {diagnostic.stall_forensics.semantic_band}
              </span>
              {diagnostic.grounding_citations.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {diagnostic.grounding_citations.length} registry source
                    {diagnostic.grounding_citations.length === 1 ? '' : 's'}
                  </span>
                </>
              )}
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-200"
          >
            {error}
          </div>
        )}
      </div>

      {/* Card actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
        {diagnostic ? (
          <>
            <button
              type="button"
              onClick={() => onInspect(repo)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-400/15 px-3.5 py-2 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-400/25 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              Inspect Forensics
              <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onToggleRemixSelect(repo.full_name)}
              aria-pressed={isSelectedForRemix}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300',
                isSelectedForRemix
                  ? 'border-indigo-400/60 bg-indigo-400/15 text-indigo-200'
                  : 'border-slate-700/80 text-slate-300 hover:border-slate-600 hover:text-slate-100',
              )}
            >
              <Layers aria-hidden="true" className="h-3.5 w-3.5" />
              {isSelectedForRemix ? 'Selected for Remix' : 'Select for Remix'}
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={() => onAnalyze(repo)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-sky-400/50 hover:text-sky-200 disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            {error ? (
              <>
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                Retry Forensic Analysis
              </>
            ) : isAnalyzing ? (
              <>
                <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                {PHASE_LABELS[phase]}...
              </>
            ) : (
              <>
                <Wrench aria-hidden="true" className="h-3.5 w-3.5" />
                Run Forensic Analysis
              </>
            )}
          </button>
        )}
      </div>
    </motion.article>
  );
}
