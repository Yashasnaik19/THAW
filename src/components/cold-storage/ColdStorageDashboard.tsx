import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ExternalLink, Layers, Play, Square, Snowflake } from 'lucide-react';
import type {
  AnalyzeResponse,
  MlEngineStatus,
  RepoCardPhase,
} from '../../types/diagnostic.ts';
import type { AnalysisMode, RepositoryCardData, ScanResponse } from '../../types/repository.ts';
import { cn, formatShortDate } from '../../lib/utils.ts';
import { MlStatusBar } from '../layout/MlStatusBar.tsx';
import { RepoCard } from './RepoCard.tsx';

interface ColdStorageDashboardProps {
  scan: ScanResponse;
  cardPhases: Record<string, RepoCardPhase>;
  analyses: Record<string, AnalyzeResponse>;
  cardErrors: Record<string, string>;
  mlStatus: MlEngineStatus;
  cachedTotalCount: number;
  isBatchRunning: boolean;
  isLoadingMore: boolean;
  remixSelection: string[];
  onAnalyzeSingle: (repo: RepositoryCardData) => void;
  onAnalyzeColdBatch: () => void;
  onCancelBatch: () => void;
  onLoadMore: () => void;
  onInspectRepo: (repo: RepositoryCardData) => void;
  onToggleRemixSelect: (fullName: string) => void;
  onOpenRemixStudio: () => void;
  onSwitchMode: (mode: AnalysisMode) => void;
  onViewCached: () => void;
  onExploreDemo: () => void;
  onRetryMl: () => void;
}

type FilterMode = 'ALL' | 'COLD' | 'THAW' | 'REMIX_REST' | 'CACHED';

export function ColdStorageDashboard({
  scan,
  cardPhases,
  analyses,
  cardErrors,
  mlStatus,
  cachedTotalCount,
  isBatchRunning,
  isLoadingMore,
  remixSelection,
  onAnalyzeSingle,
  onAnalyzeColdBatch,
  onCancelBatch,
  onLoadMore,
  onInspectRepo,
  onToggleRemixSelect,
  onOpenRemixStudio,
  onSwitchMode,
  onViewCached,
  onExploreDemo,
  onRetryMl,
}: ColdStorageDashboardProps) {
  const [filter, setFilter] = useState<FilterMode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const coldCount = useMemo(
    () => scan.repositories.filter((r) => r.stale_candidate).length,
    [scan.repositories],
  );

  const thawCount = useMemo(
    () =>
      Object.values(analyses).filter((a) => a.diagnostic.verdict === 'THAW').length,
    [analyses],
  );

  const patchReadyCount = useMemo(
    () =>
      Object.values(analyses).filter((a) => a.diagnostic.patch_status === 'PATCH_READY')
        .length,
    [analyses],
  );

  const cachedInScanCount = useMemo(
    () =>
      Object.values(analyses).filter(
        (a) => a.analysis_source === 'CACHED' || a.cache_hit,
      ).length,
    [analyses],
  );

  const filteredRepos = useMemo(() => {
    return scan.repositories.filter((repo) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          repo.name.toLowerCase().includes(q) ||
          (repo.description || '').toLowerCase().includes(q) ||
          (repo.language || '').toLowerCase().includes(q);
        if (!matches) return false;
      }

      if (filter === 'COLD') return repo.stale_candidate;
      if (filter === 'THAW') return analyses[repo.full_name]?.diagnostic.verdict === 'THAW';
      if (filter === 'REMIX_REST') {
        const v = analyses[repo.full_name]?.diagnostic.verdict;
        return v === 'LET_REST' || v === 'REMIX';
      }
      if (filter === 'CACHED') {
        const a = analyses[repo.full_name];
        return Boolean(a && (a.analysis_source === 'CACHED' || a.cache_hit));
      }
      return true;
    });
  }, [scan.repositories, filter, searchQuery, analyses]);

  const chartData = useMemo(() => {
    return scan.repositories.slice(0, 10).map((repo) => {
      const verdict = analyses[repo.full_name]?.diagnostic.verdict;
      const status: string = verdict ?? (repo.stale_candidate ? 'COLD' : 'ACTIVE');
      return {
        name: repo.name.length > 16 ? `${repo.name.slice(0, 15)}…` : repo.name,
        months: repo.inactivity_months,
        verdict: status,
      };
    });
  }, [scan.repositories, analyses]);

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <MlStatusBar
        mlStatus={mlStatus}
        currentMode={scan.mode}
        cachedCount={Math.max(cachedTotalCount, cachedInScanCount)}
        onSwitchMode={onSwitchMode}
        onViewCached={() => {
          if (cachedInScanCount > 0) {
            setFilter('CACHED');
          }
          onViewCached();
        }}
        onExploreDemo={onExploreDemo}
        onRetryMl={onRetryMl}
      />

      {/* Mode Banner: Visually differentiates PREPARED DEMONSTRATION SCENARIO vs LIVE ANALYSIS */}
      <div
        className={cn(
          'rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs',
          scan.mode === 'DEMO'
            ? 'border-indigo-400/35 bg-indigo-950/30 text-indigo-200'
            : 'border-sky-400/30 bg-sky-950/25 text-sky-200',
        )}
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-mono font-semibold">
            {scan.mode === 'DEMO' ? 'PREPARED DEMONSTRATION SCENARIO' : 'LIVE GITHUB + LOCAL ML MODE'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {scan.mode === 'DEMO'
              ? 'Offline curated fixtures active: Case A (THAW), Case B (REMIX), and Case C (LET REST).'
              : 'Unauthenticated public GitHub REST discovery paired with local browser ONNX classification & live registry checks.'}
          </span>
        </div>
        <span className="font-mono text-slate-300 tabular-nums">
          Reference date: {formatShortDate(scan.analysis_date)} · Cutoff:{' '}
          {formatShortDate(scan.cutoff_date)}
        </span>
      </div>

      {/* Profile & Inspection Summary */}
      <div className="frost-surface rounded-xl p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
              <span>{scan.profile.type}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {scan.repos_inspected} of {scan.total_public_repos_reported} public repos inspected
              </span>
              {scan.page_limit_reached && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">
                    Pagination capped at {scan.pages_fetched} page(s)
                  </span>
                </>
              )}
              {scan.rate_limit && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    GitHub quota {scan.rate_limit.remaining}/{scan.rate_limit.limit}
                  </span>
                </>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-3">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-100">
                {scan.profile.name || scan.profile.login}
              </h2>
              <a
                href={scan.profile.html_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-xs text-sky-300 hover:underline"
              >
                @{scan.profile.login}
                <ExternalLink aria-hidden="true" className="h-3 w-3" />
              </a>
            </div>
            {scan.profile.bio && (
              <p className="mt-1.5 max-w-2xl text-sm text-slate-400">{scan.profile.bio}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:shrink-0">
            <div className="border-l border-slate-800 pl-4">
              <div className="text-xs text-slate-400">Owned Public</div>
              <div className="mt-1 font-mono text-xl font-semibold text-slate-100 tabular-nums">
                {scan.repositories.length}
              </div>
            </div>
            <div className="border-l border-slate-800 pl-4">
              <div className="text-xs text-slate-400">Cold Candidates</div>
              <div className="mt-1 font-mono text-xl font-semibold text-indigo-300 tabular-nums">
                {coldCount}
              </div>
            </div>
            <div className="border-l border-slate-800 pl-4">
              <div className="text-xs text-slate-400">Thaw Verdicts</div>
              <div className="mt-1 font-mono text-xl font-semibold text-sky-300 tabular-nums">
                {thawCount}
              </div>
            </div>
            <div className="border-l border-slate-800 pl-4">
              <div className="text-xs text-slate-400">Patches Ready</div>
              <div className="mt-1 font-mono text-xl font-semibold text-emerald-300 tabular-nums">
                {patchReadyCount}
              </div>
            </div>
          </div>
        </div>

        {/* Inactivity Bar Chart */}
        {chartData.length > 0 && (
          <div className="mt-6 border-t border-slate-800/80 pt-5">
            <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
              <span>Default-Branch Inactivity Horizon (Months since last commit)</span>
              <span>6-month cold threshold</span>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 4, right: 8, left: -16, bottom: 4 }}>
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={{ stroke: '#1e293b' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid rgba(148, 163, 184, 0.25)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#f1f5f9',
                    }}
                    itemStyle={{ color: '#e2e8f0' }}
                    labelStyle={{ color: '#38bdf8', fontWeight: 600, marginBottom: '2px' }}
                  />
                  <Bar dataKey="months" name="Months Inactive" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry, idx) => (
                      <Cell
                        key={`cell-${idx}`}
                        fill={
                          entry.verdict === 'THAW'
                            ? '#38BDF8'
                            : entry.verdict === 'COLD'
                              ? '#818CF8'
                              : '#475569'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* Filter & Batch Action Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center min-w-0">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#0D1320] p-1 max-w-full">
            {(
              [
                { id: 'ALL', label: `All (${scan.repositories.length})` },
                { id: 'COLD', label: `Cold (${coldCount})` },
                { id: 'THAW', label: `Thaw (${thawCount})` },
                { id: 'REMIX_REST', label: 'Remix / Let Rest' },
                ...(cachedInScanCount > 0
                  ? [{ id: 'CACHED', label: `Cached (${cachedInScanCount})` }]
                  : []),
              ] as Array<{ id: FilterMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                  filter === tab.id
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <label htmlFor="repo-filter-input" className="sr-only">
            Filter repositories
          </label>
          <input
            id="repo-filter-input"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by name or language..."
            className="w-full sm:w-56 rounded-lg border border-slate-800 bg-[#0D1320] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {remixSelection.length === 2 && (
            <button
              type="button"
              onClick={onOpenRemixStudio}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-400 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-indigo-300 whitespace-nowrap shrink-0"
            >
              <Layers aria-hidden="true" className="h-3.5 w-3.5" />
              Open Remix ({remixSelection.length}/2)
            </button>
          )}

          {isBatchRunning ? (
            <button
              type="button"
              onClick={onCancelBatch}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-2 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-950/50 whitespace-nowrap shrink-0"
            >
              <Square aria-hidden="true" className="h-3 w-3" />
              Stop Queue
            </button>
          ) : (
            coldCount > 0 && scan.mode === 'LIVE' && (
              <button
                type="button"
                onClick={onAnalyzeColdBatch}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-400 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-300 whitespace-nowrap shrink-0"
              >
                <Play aria-hidden="true" className="h-3 w-3" />
                Analyze Top {Math.min(3, coldCount)} Cold Candidates
              </button>
            )
          )}
        </div>
      </div>

      {/* Empty State */}
      {filteredRepos.length === 0 ? (
        <div className="frost-surface rounded-xl p-10 text-center">
          <Snowflake aria-hidden="true" className="mx-auto h-8 w-8 text-slate-500" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-200">
            No matching public repositories found
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-400">
            {scan.repositories.length === 0
              ? 'This GitHub profile has zero non-forked public repositories.'
              : 'No repositories match the current filter criteria. Switch to All to view every discovered repository.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredRepos.map((repo) => (
            <RepoCard
              key={repo.full_name}
              repo={repo}
              phase={cardPhases[repo.full_name] ?? 'DISCOVERED'}
              analysis={analyses[repo.full_name]}
              error={cardErrors[repo.full_name]}
              isSelectedForRemix={remixSelection.includes(repo.full_name)}
              onAnalyze={onAnalyzeSingle}
              onInspect={onInspectRepo}
              onToggleRemixSelect={onToggleRemixSelect}
            />
          ))}
        </div>
      )}

      {/* Explicit Load More pagination control */}
      {scan.has_more_pages && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={isLoadingMore}
            onClick={onLoadMore}
            className="rounded-lg border border-slate-700 bg-slate-900/70 px-5 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-400/50 hover:text-sky-200 disabled:opacity-60"
          >
            {isLoadingMore
              ? 'Loading additional repositories...'
              : `Load More Repositories (Inspected ${scan.repos_inspected} so far)`}
          </button>
        </div>
      )}
    </section>
  );
}
