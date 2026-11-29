import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileText,
  GitCommit,
  Globe,
  Package,
  ShieldCheck,
} from 'lucide-react';
import type { AnalyzeResponse } from '../../types/diagnostic.ts';
import type { PatchGenerationResponse } from '../../types/patch.ts';
import { cn, formatShortDate } from '../../lib/utils.ts';
import { ThenVsNowPanel } from './ThenVsNowPanel.tsx';
import { ProofGraphView } from './ProofGraphView.tsx';
import { PatchPanel } from '../patch/PatchPanel.tsx';

interface InvestigationViewProps {
  analysis: AnalyzeResponse;
  patchData: PatchGenerationResponse | null;
  isGeneratingPatch: boolean;
  patchError: string | null;
  onBack: () => void;
  onGeneratePatch: () => void;
  onDownloadZip: () => Promise<void>;
}

export function InvestigationView({
  analysis,
  patchData,
  isGeneratingPatch,
  patchError,
  onBack,
  onGeneratePatch,
  onDownloadZip,
}: InvestigationViewProps) {
  const { forensics, diagnostic, mode } = analysis;
  const repo = forensics.repository;
  const breakdown = diagnostic.opportunity_breakdown;

  const scoringRows = [
    { label: 'Evidence Quality', factor: breakdown.evidence_quality },
    { label: 'Dependency Maintenance', factor: breakdown.dependency_maintenance },
    { label: 'Configuration Health', factor: breakdown.configuration_health },
    { label: 'Documented Upgrade Path', factor: breakdown.upgrade_path },
    { label: 'Reusable Structure', factor: breakdown.reusable_structure },
  ];

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      {/* Breadcrumb & Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-sky-300 transition-colors"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Back to Cold Storage
        </button>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
          <span
            className={cn(
              'font-mono font-semibold',
              analysis.analysis_source === 'CACHED'
                ? 'text-sky-300'
                : mode === 'DEMO' || analysis.analysis_source === 'DEMO_FIXTURE'
                  ? 'text-indigo-300'
                  : analysis.analysis_source === 'DEEPSEEK_AI'
                    ? 'text-cyan-300'
                    : analysis.analysis_source === 'LOCAL_ML_AND_REGISTRY'
                      ? 'text-emerald-300'
                      : 'text-amber-300',
            )}
          >
            {analysis.analysis_source === 'CACHED'
              ? 'CACHED ANALYSIS'
              : mode === 'DEMO' || analysis.analysis_source === 'DEMO_FIXTURE'
                ? 'PREPARED DEMONSTRATION SCENARIO'
                : analysis.analysis_source === 'COARENA_AI'
                  ? 'LIVE AI: COARENA'
                  : analysis.analysis_source === 'LOCAL_ML_AND_REGISTRY'
                    ? `LOCAL ML (${analysis.ml_backend.toUpperCase()}) + REGISTRY`
                    : 'RULE-BASED ANALYSIS + REGISTRY'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            Analyzed {formatShortDate(analysis.cached_at || analysis.analyzed_at)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-slate-400">{analysis.engine_version}</span>
          <span aria-hidden="true">·</span>
          <a
            href={repo.html_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-sky-300 hover:underline"
          >
            View on GitHub
            <ExternalLink aria-hidden="true" className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* Repository Forensic Header */}
      <div className="frost-surface rounded-xl p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
              <span>{repo.language || 'Mixed'}</span>
              <span aria-hidden="true">·</span>
              <span>Branch {repo.default_branch}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Last default-branch commit {formatShortDate(repo.last_default_branch_commit_at)}
              </span>
              {repo.base_commit_sha && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-300">
                    SHA {repo.base_commit_sha.slice(0, 7)}
                  </span>
                </>
              )}
            </div>

            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
              {repo.full_name}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-slate-300">
              {diagnostic.blocker_headline}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 lg:shrink-0">
            <div>
              <div className="text-xs text-slate-400">Verdict</div>
              <div
                className={cn(
                  'mt-0.5 font-mono text-lg font-bold',
                  diagnostic.verdict === 'THAW'
                    ? 'text-sky-300'
                    : diagnostic.verdict === 'REMIX'
                      ? 'text-indigo-300'
                      : 'text-slate-300',
                )}
              >
                {diagnostic.verdict}
              </div>
            </div>
            <div className="border-l border-slate-800 pl-6">
              <div className="text-xs text-slate-400">Readiness Rubric</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                {diagnostic.opportunity_score}/100
              </div>
            </div>
            <div className="border-l border-slate-800 pl-6">
              <div className="text-xs text-slate-400">Registry Verification</div>
              <div
                className={cn(
                  'mt-0.5 font-mono text-xs font-semibold',
                  diagnostic.research_verification_status === 'REGISTRY_VERIFIED'
                    ? 'text-emerald-300'
                    : diagnostic.research_verification_status === 'PARTIALLY_VERIFIED'
                      ? 'text-amber-300'
                      : 'text-slate-300',
                )}
              >
                {diagnostic.research_verification_status}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Transparent 100-Point Opportunity Breakdown */}
      <div className="frost-surface rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Transparent Revival Readiness Score ({breakdown.total}/100)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">{breakdown.disclaimer}</p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-5">
          {scoringRows.map((row) => {
            const pct = Math.round((row.factor.score / row.factor.max) * 100);
            return (
              <div
                key={row.label}
                className="rounded-lg border border-slate-800/80 bg-[#090D16]/60 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-200">{row.label}</span>
                  <span className="font-mono font-semibold text-sky-300 tabular-nums">
                    {row.factor.score}/{row.factor.max}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-[11px] leading-snug text-slate-400">{row.factor.reason}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* THAW Proofchain & 6-Stage Temporal Evidence Graph */}
      {(analysis.proofchain || diagnostic.proofchain) && (
        <ProofGraphView proofchain={(analysis.proofchain || diagnostic.proofchain)!} />
      )}

      {/* Central Visual Element: THEN vs NOW Comparison */}
      <ThenVsNowPanel diagnostic={diagnostic} />

      {/* Stall Forensics & Verified Registry Sources */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Stall Forensics */}
        <div className="frost-surface rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <Cpu aria-hidden="true" className="h-4 w-4 text-sky-300" />
              <h2 className="font-display text-base font-semibold text-slate-100">
                Semantic Stall Forensics
              </h2>
            </div>
            <span className="font-mono text-xs text-sky-300">
              {diagnostic.stall_forensics.semantic_band}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
            <span>
              Category:{' '}
              <span className="font-mono text-slate-200">
                {diagnostic.stall_forensics.cause_category}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Method:{' '}
              <span className="font-mono text-slate-300">
                {diagnostic.stall_forensics.classification_method}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-300">
              {diagnostic.stall_forensics.forensic_status}
            </span>
          </div>

          <p className="text-sm font-medium text-slate-100">
            {diagnostic.stall_forensics.suspected_root_cause}
          </p>
          <p className="text-sm leading-relaxed text-slate-400">
            {diagnostic.stall_forensics.explanation}
          </p>

          {diagnostic.stall_forensics.semantic_rankings &&
            diagnostic.stall_forensics.semantic_rankings.length > 0 && (
              <div className="border-t border-slate-800/80 pt-3 space-y-1.5">
                <div className="text-xs font-semibold text-slate-300">
                  Top Semantic Category Matches
                </div>
                {diagnostic.stall_forensics.semantic_rankings.slice(0, 3).map((rank) => (
                  <div
                    key={rank.category}
                    className="flex items-center justify-between gap-2 rounded bg-[#090D16]/60 px-2.5 py-1.5 font-mono text-[11px]"
                  >
                    <span className="text-slate-200">{rank.category}</span>
                    <span className="text-slate-400 tabular-nums">
                      sim {rank.similarity.toFixed(2)} ·{' '}
                      <span className="text-sky-300">{rank.band}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}

          <div className="space-y-2 pt-2">
            <h3 className="text-xs font-semibold text-slate-300">Supporting Repository Evidence</h3>
            {diagnostic.stall_forensics.supporting_evidence.length === 0 ? (
              <p className="text-xs text-slate-500">
                No direct repository evidence identified.
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs text-slate-300">
                {diagnostic.stall_forensics.supporting_evidence.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-sky-300 mt-0.5"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {diagnostic.stall_forensics.conflicting_evidence.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-800/80">
              <h3 className="text-xs font-semibold text-amber-300">
                Conflicting / Missing Evidence
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {diagnostic.stall_forensics.conflicting_evidence.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <AlertTriangle
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-amber-300 mt-0.5"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Registry & Release Citations */}
        <div className="frost-surface rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <Globe aria-hidden="true" className="h-4 w-4 text-sky-300" />
              <h2 className="font-display text-base font-semibold text-slate-100">
                Public Registry & Release Citations
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {diagnostic.grounding_citations.length} source(s)
            </span>
          </div>

          {diagnostic.grounding_citations.length === 0 ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-4 text-xs text-amber-200">
              No public npm, PyPI, Cargo, or GitHub release citations matched this repository&apos;s manifests.
            </div>
          ) : (
            <ul className="space-y-2.5">
              {diagnostic.grounding_citations.map((citation) => (
                <li
                  key={citation.url}
                  className="rounded-lg border border-slate-800/80 bg-[#090D16]/60 px-3.5 py-2.5"
                >
                  <a
                    href={citation.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start justify-between gap-2 text-xs font-medium text-sky-300 hover:underline"
                  >
                    <span>{citation.title}</span>
                    <ExternalLink aria-hidden="true" className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  </a>
                  <div className="mt-1 flex items-center gap-2 font-mono text-[11px] text-slate-500">
                    <span>{citation.domain}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <ShieldCheck aria-hidden="true" className="h-3 w-3" />
                      {citation.verified ? 'Public Registry Verified' : 'Registry Link'}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Dependency Intelligence & Ecosystem Drift Table */}
      {diagnostic.package_intelligence.length > 0 && (
        <div className="frost-surface rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <Package aria-hidden="true" className="h-4 w-4 text-sky-300" />
              <h2 className="font-display text-base font-semibold text-slate-100">
                Dependency Intelligence (npm / PyPI / Cargo)
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-400">
              {diagnostic.package_intelligence.length} inspected package(s)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 pr-3 font-medium">Package</th>
                  <th className="py-2 pr-3 font-medium">Declared</th>
                  <th className="py-2 pr-3 font-medium">Resolved</th>
                  <th className="py-2 pr-3 font-medium">Satisfying Range</th>
                  <th className="py-2 pr-3 font-medium">Latest Published</th>
                  <th className="py-2 font-medium">Status & Compatibility</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {diagnostic.package_intelligence.map((pkg) => (
                  <tr key={`${pkg.ecosystem}-${pkg.package_name}`}>
                    <td className="py-2.5 pr-3 font-mono text-slate-100">
                      {pkg.registry_url ? (
                        <a
                          href={pkg.registry_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-300 hover:underline"
                        >
                          {pkg.package_name}
                        </a>
                      ) : (
                        pkg.package_name
                      )}{' '}
                      <span className="text-[11px] text-slate-500">({pkg.ecosystem})</span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">{pkg.declared_version}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-400">
                      {pkg.resolved_version || 'Unpinned'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">
                      {pkg.latest_satisfying_range || '—'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-sky-300">
                      {pkg.latest_published_version || 'Unknown'}
                    </td>
                    <td className="py-2.5 text-slate-300">
                      <span
                        className={cn(
                          'font-mono text-[11px] font-semibold mr-2',
                          pkg.version_drift === 'DEPRECATED'
                            ? 'text-rose-300'
                            : pkg.version_drift === 'MAJOR_BEHIND'
                              ? 'text-amber-300'
                              : pkg.version_drift === 'CURRENT'
                                ? 'text-emerald-300'
                                : 'text-sky-300',
                        )}
                      >
                        {pkg.version_drift}
                      </span>
                      <span className="text-slate-400">{pkg.compatibility_statement}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Repository Forensic Evidence: Commits & Manifests */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="frost-surface rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <GitCommit aria-hidden="true" className="h-4 w-4 text-indigo-300" />
              <h2 className="font-display text-base font-semibold text-slate-100">
                Recent Default-Branch Commits
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              Payload {Math.round(forensics.payload_bytes / 1024)} KB
              {forensics.secrets_redacted_count > 0 &&
                ` · ${forensics.secrets_redacted_count} secret(s) redacted`}
            </span>
          </div>

          {forensics.recent_commits.length === 0 ? (
            <p className="text-xs text-slate-400">No default-branch commits found.</p>
          ) : (
            <ul className="space-y-3">
              {forensics.recent_commits.map((c) => (
                <li
                  key={c.sha}
                  className="border-b border-slate-800/60 pb-3 last:border-b-0 last:pb-0 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-slate-400 tabular-nums">
                    <span className="text-sky-300">{c.sha.slice(0, 7)}</span>
                    <span>{formatShortDate(c.date)}</span>
                  </div>
                  <p className="mt-1 text-slate-200">{c.message}</p>
                  {c.changed_files.length > 0 && (
                    <div className="mt-1 font-mono text-[11px] text-slate-500 truncate">
                      Files: {c.changed_files.join(', ')}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="frost-surface rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <Package aria-hidden="true" className="h-4 w-4 text-sky-300" />
              <h2 className="font-display text-base font-semibold text-slate-100">
                Declared vs Resolved Manifests
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-400">
              {forensics.lockfiles_detected.length > 0
                ? forensics.lockfiles_detected.join(', ')
                : 'No lockfile detected'}
            </span>
          </div>

          {forensics.dependencies.length === 0 ? (
            <p className="text-xs text-slate-400">
              No supported dependency manifest (package.json, requirements.txt, pyproject.toml, Cargo.toml) detected in repository root.
            </p>
          ) : (
            <div className="overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Package</th>
                    <th className="py-2 pr-3 font-medium">Declared</th>
                    <th className="py-2 font-medium">Resolved (Lockfile)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {forensics.dependencies.slice(0, 20).map((dep, idx) => (
                    <tr key={`${dep.name}-${idx}`}>
                      <td className="py-2 pr-3 text-slate-200">{dep.name}</td>
                      <td className="py-2 pr-3 text-slate-400">{dep.declared_version}</td>
                      <td className="py-2 text-slate-300">
                        {dep.resolved_version ? (
                          <span className="text-emerald-300">{dep.resolved_version}</span>
                        ) : (
                          <span className="text-slate-500">Unverified range</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="border-t border-slate-800/80 pt-3 flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <FileText aria-hidden="true" className="h-3.5 w-3.5" />
              {forensics.tree_summary.total_entries} tree entries (
              {forensics.tree_summary.paths.length} compressed paths)
            </span>
            {forensics.tree_summary.truncated && (
              <span className="text-amber-300">Git Tree truncated by API</span>
            )}
          </div>
        </div>
      </div>

      {/* Executable Revival Patch Panel & Diff Viewer */}
      <PatchPanel
        analysis={analysis}
        patchData={patchData}
        isGenerating={isGeneratingPatch}
        patchError={patchError}
        onGeneratePatch={onGeneratePatch}
        onDownloadZip={onDownloadZip}
      />
    </section>
  );
}
