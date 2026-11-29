import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Code2,
  Cpu,
  ExternalLink,
  GitBranch,
  GitCommit,
  GitMerge,
  Layers,
  Lock,
  Package,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import type {
  ProofchainResult,
  ProofGraphNode,
  RevivalPatchItem,
} from '../../types/proofchain.ts';
import { cn } from '../../lib/utils.ts';

interface ProofGraphViewProps {
  proofchain: ProofchainResult;
  onSelectPatchTier?: (tier: string) => void;
}

export function ProofGraphView({ proofchain, onSelectPatchTier }: ProofGraphViewProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('node-stage-1');
  const [activeDiffTab, setActiveDiffTab] = useState<'diff' | 'modern' | 'historical'>('diff');

  const {
    blockerOrigin,
    upstreamLinkage,
    upstreamResolution,
    apiSurfaceDifferential,
    confidence,
    revivalOpportunity,
    graph,
  } = proofchain;

  const selectedNode = graph.nodes.find((n) => n.id === selectedNodeId) || graph.nodes[0];

  const getStatusIcon = (status: ProofGraphNode['status']) => {
    switch (status) {
      case 'VERIFIED':
        return <CheckCircle2 className="h-4 w-4 text-emerald-400" />;
      case 'WARNING':
        return <AlertCircle className="h-4 w-4 text-amber-400" />;
      case 'FAILED':
        return <ShieldAlert className="h-4 w-4 text-rose-400" />;
      case 'INFO':
      default:
        return <Zap className="h-4 w-4 text-sky-400" />;
    }
  };

  const getStageHeaderIcon = (stage: number) => {
    switch (stage) {
      case 1:
        return <Code2 className="h-4 w-4 text-sky-400" />;
      case 2:
        return <Package className="h-4 w-4 text-indigo-400" />;
      case 3:
        return <GitMerge className="h-4 w-4 text-emerald-400" />;
      case 4:
        return <Layers className="h-4 w-4 text-cyan-400" />;
      case 5:
        return <ShieldCheck className="h-4 w-4 text-amber-400" />;
      case 6:
        return <Terminal className="h-4 w-4 text-purple-400" />;
      default:
        return <Cpu className="h-4 w-4 text-slate-400" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Proofchain Header & Confidence Bar */}
      <div className="frost-surface rounded-xl p-5 border border-slate-800/80 bg-gradient-to-r from-slate-900/90 via-[#0d1424]/90 to-slate-900/90">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-sky-400 animate-pulse" />
              <span className="font-mono text-xs font-semibold tracking-wider text-sky-300 uppercase">
                THAW Proofchain v9.0 · 6-Stage Temporal Evidence Graph
              </span>
            </div>
            <h2 className="font-display text-xl font-bold text-slate-100 sm:text-2xl">
              Forensic Blocker Resolution Graph
            </h2>
            <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
              Verifies whether historical blockers documented in code/issues were resolved by upstream releases and API declarations. AI cannot elevate confidence.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {/* Deterministic Confidence Badge */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-3 flex items-center gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-slate-400">Resolution Confidence</div>
                <div
                  className={cn(
                    'font-mono text-base font-bold',
                    confidence.level === 'CONFIRMED'
                      ? 'text-emerald-400'
                      : confidence.level === 'PROBABLE'
                        ? 'text-sky-300'
                        : confidence.level === 'STILL_BLOCKED'
                          ? 'text-rose-400'
                          : 'text-amber-400',
                  )}
                >
                  {confidence.level}
                </div>
              </div>
              <div className="border-l border-slate-800 pl-3 text-right">
                <div className="text-[10px] font-mono uppercase text-slate-400">Score</div>
                <div className="font-mono text-base font-semibold text-slate-100 tabular-nums">
                  {confidence.score}/100
                </div>
              </div>
            </div>

            {/* Verdict Badge */}
            <div
              className={cn(
                'rounded-lg px-4 py-3 border font-mono font-bold text-sm tracking-wide flex flex-col justify-center',
                confidence.verdict === 'THAW'
                  ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-300'
                  : confidence.verdict === 'REMIX'
                    ? 'border-indigo-500/30 bg-indigo-950/30 text-indigo-300'
                    : 'border-slate-700 bg-slate-900/50 text-slate-400',
              )}
            >
              <span className="text-[10px] uppercase font-normal tracking-normal text-slate-400">Verdict</span>
              <span>{confidence.verdict === 'THAW' ? 'THAW IT' : confidence.verdict === 'REMIX' ? 'REMIX IT' : 'LET IT REST'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 6-Stage Interactive Horizontal Pipeline Graph */}
      <div className="relative">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {graph.nodes.map((node, idx) => {
            const isSelected = selectedNodeId === node.id;
            const edge = graph.edges.find((e) => e.from === node.id);

            return (
              <div key={node.id} className="relative flex flex-col">
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(node.id)}
                  className={cn(
                    'relative w-full rounded-xl p-3.5 text-left transition-all border flex flex-col justify-between h-full group',
                    isSelected
                      ? 'border-sky-400/80 bg-sky-950/20 shadow-lg shadow-sky-500/10 ring-1 ring-sky-400/40'
                      : 'border-slate-800/80 bg-slate-900/50 hover:border-slate-700 hover:bg-slate-900/80',
                  )}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono">
                        {getStageHeaderIcon(node.stage)}
                        <span>S{node.stage}</span>
                      </div>
                      {getStatusIcon(node.status)}
                    </div>

                    <div>
                      <div className="font-mono text-[11px] font-semibold text-slate-300 truncate" title={node.stageName}>
                        {node.stageName.split(':')[1]?.trim() || node.stageName}
                      </div>
                      <div className="text-xs font-medium text-slate-100 truncate mt-0.5" title={node.title}>
                        {node.title}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-800/60 flex items-center justify-between text-[10px]">
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded font-mono font-medium',
                        node.status === 'VERIFIED'
                          ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/40'
                          : node.status === 'FAILED'
                            ? 'bg-rose-950/60 text-rose-300 border border-rose-800/40'
                            : 'bg-slate-800/80 text-slate-300',
                      )}
                    >
                      {node.badge}
                    </span>
                    <span className="text-slate-400 group-hover:text-sky-300 transition-colors">
                      {isSelected ? 'Viewing' : 'Inspect'}
                    </span>
                  </div>
                </button>

                {/* Connecting Edge Indicator for Desktop */}
                {edge && idx < 5 && (
                  <div className="hidden lg:block absolute -right-2 top-1/2 -translate-y-1/2 z-10 pointer-events-none">
                    <div
                      className={cn(
                        'h-4 w-4 rounded-full flex items-center justify-center text-[10px] font-bold shadow',
                        edge.status === 'SOLID'
                          ? 'bg-sky-500 text-slate-950'
                          : edge.status === 'DASHED'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-rose-500 text-slate-950',
                      )}
                    >
                      →
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Detailed Stage Evidence Inspector Panel */}
      <div className="frost-surface rounded-xl p-6 border border-slate-800/80 bg-slate-950/70 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
          <div className="flex items-center gap-2.5">
            {getStageHeaderIcon(selectedNode.stage)}
            <div>
              <h3 className="font-display text-base font-semibold text-slate-100">
                {selectedNode.stageName}: {selectedNode.title}
              </h3>
              <p className="text-xs text-slate-400">{selectedNode.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={cn(
                'px-2 py-0.5 rounded text-xs font-mono font-semibold',
                selectedNode.status === 'VERIFIED'
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : selectedNode.status === 'FAILED'
                    ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                    : 'bg-sky-500/10 text-sky-400 border border-sky-500/20',
              )}
            >
              STATUS: {selectedNode.status}
            </span>
          </div>
        </div>

        {/* Dynamic Stage Inspector Content */}
        {selectedNode.stage === 1 && (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-4 space-y-2">
                <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">Origin Location</div>
                <div className="font-mono text-sm text-sky-300 font-semibold">
                  {blockerOrigin.file || 'N/A'}:{blockerOrigin.line}
                </div>
                <div className="text-xs text-slate-400">
                  Signal Type: <span className="font-mono text-slate-200">{blockerOrigin.type}</span>
                </div>
                {blockerOrigin.commitSha && (
                  <div className="text-xs text-slate-400">
                    Commit:{' '}
                    <span className="font-mono text-slate-300">{blockerOrigin.commitSha.slice(0, 7)}</span>{' '}
                    ({new Date(blockerOrigin.commitDate || '').toLocaleDateString()})
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-4 space-y-2">
                <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">Authoritative Source Link</div>
                {blockerOrigin.url ? (
                  <a
                    href={blockerOrigin.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-mono text-sky-300 hover:underline break-all"
                  >
                    {blockerOrigin.url}
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                ) : (
                  <div className="text-sm font-mono text-slate-400">No direct external URL; extracted from inline repository comments.</div>
                )}
                <div className="text-xs text-slate-400">{blockerOrigin.statusMessage}</div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#070b14] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
                <span>Exact Extracted Evidence Quote</span>
                <span>Unedited Source String</span>
              </div>
              <pre className="font-mono text-xs text-emerald-300 overflow-x-auto p-3 bg-slate-950 rounded border border-slate-800">
                {blockerOrigin.quote}
              </pre>
            </div>
          </div>
        )}

        {selectedNode.stage === 2 && (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-4 space-y-1.5">
                <div className="text-xs font-mono text-slate-400 uppercase">Upstream Package</div>
                <div className="font-mono text-base font-bold text-indigo-300">{upstreamLinkage.packageName}</div>
                <div className="text-xs text-slate-400">Ecosystem: {upstreamLinkage.ecosystem.toUpperCase()}</div>
              </div>

              <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-4 space-y-1.5">
                <div className="text-xs font-mono text-slate-400 uppercase">Upstream Repository</div>
                {upstreamLinkage.upstreamRepo ? (
                  <a
                    href={upstreamLinkage.upstreamUrl || `https://github.com/${upstreamLinkage.upstreamRepo}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-base font-bold text-sky-300 hover:underline inline-flex items-center gap-1.5"
                  >
                    {upstreamLinkage.upstreamRepo}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <div className="font-mono text-sm text-slate-400">Unmapped Repository</div>
                )}
                <div className="text-xs text-slate-400">
                  Historical Version: <span className="font-mono text-slate-200">v{upstreamLinkage.historicalVersion}</span>
                </div>
              </div>

              <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-4 space-y-1.5">
                <div className="text-xs font-mono text-slate-400 uppercase">Blocked API Symbol</div>
                <div className="font-mono text-base font-bold text-cyan-300">{upstreamLinkage.apiSymbol || 'N/A'}</div>
                <div className="text-xs text-slate-400">
                  {upstreamLinkage.prNumber ? `PR #${upstreamLinkage.prNumber}` : upstreamLinkage.issueNumber ? `Issue #${upstreamLinkage.issueNumber}` : 'General API'}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-4">
              <div className="text-xs font-mono text-slate-400 uppercase mb-1">Workaround Diagnosis</div>
              <p className="text-xs text-slate-300 leading-relaxed">{upstreamLinkage.workaroundDescription}</p>
            </div>
          </div>
        )}

        {selectedNode.stage === 3 && (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-4 space-y-1.5">
                <div className="text-xs font-mono text-slate-400 uppercase">PR Merge State</div>
                <div className="flex items-center gap-2">
                  <GitMerge className={cn('h-4 w-4', upstreamResolution.prMerged ? 'text-emerald-400' : 'text-slate-400')} />
                  <span className="font-mono text-sm font-semibold text-slate-200">
                    {upstreamResolution.prMerged ? 'MERGED INTO UPSTREAM' : 'UNMERGED'}
                  </span>
                </div>
                {upstreamResolution.mergedAt && (
                  <div className="text-xs text-slate-400 font-mono">
                    Merged {new Date(upstreamResolution.mergedAt).toLocaleDateString()}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-4 space-y-1.5">
                <div className="text-xs font-mono text-slate-400 uppercase">Containing Release Tag</div>
                <div className="font-mono text-base font-bold text-emerald-300">
                  {upstreamResolution.releaseTag || 'None (Unreleased in trunk)'}
                </div>
                <div className="text-xs text-slate-400">
                  {upstreamResolution.isPreRelease ? 'Pre-release (Canary/RC)' : 'Public Stable Release'}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-4 space-y-1.5">
                <div className="text-xs font-mono text-slate-400 uppercase">Verification Engine</div>
                <div className="font-mono text-xs text-slate-200 font-semibold">{upstreamResolution.verifiedVia}</div>
                <div className="text-xs text-slate-400">Resolution: {upstreamResolution.resolutionType}</div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-4">
              <div className="text-xs font-mono text-slate-400 uppercase mb-1">Upstream Verification Notes</div>
              <p className="text-xs text-slate-300 leading-relaxed font-mono">{upstreamResolution.upstreamNotes}</p>
            </div>
          </div>
        )}

        {selectedNode.stage === 4 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
              <div className="text-xs font-mono text-slate-300">
                Comparing API Symbol:{' '}
                <span className="text-cyan-300 font-semibold">{apiSurfaceDifferential.apiSymbol}</span> (
                {apiSurfaceDifferential.packageName} v{apiSurfaceDifferential.historicalVersion} vs v
                {apiSurfaceDifferential.targetVersion})
              </div>
              <div className="flex items-center gap-1">
                {(['diff', 'modern', 'historical'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveDiffTab(tab)}
                    className={cn(
                      'px-2.5 py-1 rounded text-xs font-mono capitalize transition-colors',
                      activeDiffTab === tab
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30 font-semibold'
                        : 'text-slate-400 hover:text-slate-200',
                    )}
                  >
                    {tab} View
                  </button>
                ))}
              </div>
            </div>

            {/* Differential Declarations */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-[#090D16] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-rose-300">
                  <span>THEN (v{apiSurfaceDifferential.historicalVersion})</span>
                  <span>{apiSurfaceDifferential.historicalStatus}</span>
                </div>
                <pre className="font-mono text-xs text-slate-400 overflow-x-auto p-3 bg-slate-950 rounded border border-slate-800/60">
                  {apiSurfaceDifferential.historicalDeclaration || '// Symbol was absent in declared dependency version'}
                </pre>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#090D16] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-emerald-300">
                  <span>NOW (v{apiSurfaceDifferential.targetVersion})</span>
                  <span>{apiSurfaceDifferential.modernStatus}</span>
                </div>
                <pre className="font-mono text-xs text-emerald-300 overflow-x-auto p-3 bg-slate-950 rounded border border-slate-800/60">
                  {apiSurfaceDifferential.modernDeclaration || '// Modern declaration unavailable'}
                </pre>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-4">
              <div className="text-xs font-mono text-slate-400 uppercase mb-1">Declaration Proof Summary</div>
              <p className="text-xs text-slate-200 leading-relaxed">{apiSurfaceDifferential.differentialSummary}</p>
            </div>
          </div>
        )}

        {selectedNode.stage === 5 && (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-4 space-y-2">
                <div className="text-xs font-mono text-slate-400 uppercase">Deterministic Rule Applied</div>
                <div className="font-mono text-sm font-bold text-sky-300">{confidence.deterministicRule}</div>
                <p className="text-xs text-slate-300 leading-relaxed">{confidence.explanation}</p>
              </div>

              <div className="rounded-lg border border-slate-800/80 bg-slate-900/60 p-4 space-y-2">
                <div className="text-xs font-mono text-slate-400 uppercase">Evaluated Caveats & Bounds</div>
                {confidence.caveats.length > 0 ? (
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    {confidence.caveats.map((c, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="text-amber-400 font-mono">·</span>
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-xs text-slate-400">No unresolved caveats. All proof gates confirmed.</div>
                )}
              </div>
            </div>
          </div>
        )}

        {selectedNode.stage === 6 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
              <div>
                <h4 className="font-display text-sm font-semibold text-slate-100">
                  3-Tiered Deterministic Revival Patches
                </h4>
                <p className="text-xs text-slate-400">{revivalOpportunity.opportunitySummary}</p>
              </div>
              <div className="text-xs font-mono text-purple-300">
                Estimated Dev Effort: {revivalOpportunity.estimatedEffortHours}h
              </div>
            </div>

            {/* 3 Patch Tiers */}
            <div className="grid gap-3 md:grid-cols-3">
              {revivalOpportunity.patches.map((patch, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-800 bg-[#090D16] p-4 flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={cn(
                          'text-[10px] font-mono px-1.5 py-0.5 rounded font-semibold',
                          patch.tier === 'TIER_1_MANIFEST'
                            ? 'bg-sky-500/10 text-sky-300 border border-sky-500/20'
                            : patch.tier === 'TIER_2_API_MIGRATION'
                              ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                              : 'bg-amber-500/10 text-amber-300 border border-amber-500/20',
                        )}
                      >
                        {patch.tier.replace(/_/g, ' ')}
                      </span>
                      {patch.requiresReview && (
                        <span className="text-[9px] font-mono text-amber-400 bg-amber-950/60 px-1 rounded border border-amber-800/40">
                          REVIEW REQUIRED
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-slate-200">{patch.title}</div>
                    <div className="text-[11px] font-mono text-slate-400">{patch.filePath}</div>
                    <p className="text-[11px] text-slate-400 leading-snug">{patch.description}</p>
                  </div>

                  <div className="pt-2 border-t border-slate-800/60">
                    <pre className="font-mono text-[10px] text-slate-300 bg-slate-950 p-2 rounded border border-slate-800/80 overflow-x-auto max-h-24">
                      {patch.unifiedDiff || patch.newSnippet}
                    </pre>
                  </div>
                </div>
              ))}
            </div>

            {/* First Executable Step */}
            <div className="rounded-lg border border-purple-500/20 bg-purple-950/10 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-mono uppercase text-purple-300 font-semibold flex items-center gap-1.5">
                  <Terminal className="h-3.5 w-3.5" />
                  First Executable Step
                </div>
                <div className="font-mono text-xs text-slate-200 bg-slate-950 px-3 py-1.5 rounded border border-slate-800 inline-block">
                  {revivalOpportunity.firstExecutableStep.command}
                </div>
                <div className="text-xs text-slate-400">
                  Validation: <span className="font-mono text-slate-300">{revivalOpportunity.firstExecutableStep.validation_command}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
