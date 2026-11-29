import { useState } from 'react';
import { Check, FileCode2, ShieldAlert } from 'lucide-react';
import type { RejectedFileChange, ValidatedFileDiff } from '../../types/patch.ts';
import { cn } from '../../lib/utils.ts';

interface DiffViewerProps {
  diffs: ValidatedFileDiff[];
  rejectedChanges?: RejectedFileChange[];
}

export function DiffViewer({ diffs, rejectedChanges = [] }: DiffViewerProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);

  if (diffs.length === 0) {
    return (
      <div className="frost-surface rounded-xl p-6">
        <h3 className="font-display text-base font-semibold text-slate-100">
          Code Diff Preview
        </h3>
        <p className="mt-2 text-sm text-slate-400">
          No verified code diff was assembled for this repository. Review the forensic findings and first executable command below.
        </p>
        {rejectedChanges.length > 0 && (
          <div className="mt-4 space-y-2">
            {rejectedChanges.map((rej) => (
              <div
                key={rej.path}
                className="rounded-lg border border-amber-500/30 bg-amber-950/20 px-3.5 py-2.5 text-xs text-amber-200"
              >
                <ShieldAlert aria-hidden="true" className="mr-1.5 inline h-3.5 w-3.5" />
                <span className="font-mono">{rej.path}</span>: {rej.reason}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const active = diffs[Math.min(selectedIndex, diffs.length - 1)];
  const diffLines = active.unified_diff.split('\n');

  return (
    <div className="frost-surface rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-4">
        <div className="flex items-center gap-2">
          <FileCode2 aria-hidden="true" className="h-4 w-4 text-sky-300" />
          <h3 className="font-display text-base font-semibold text-slate-100">
            Deterministic Unified Diff
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {diffs.map((diff, idx) => (
            <button
              key={diff.path}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className={cn(
                'rounded-md px-3 py-1.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0',
                idx === selectedIndex
                  ? 'bg-sky-400/20 text-sky-200 border border-sky-400/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent',
              )}
            >
              {diff.path}
            </button>
          ))}
        </div>
      </div>

      {/* File verification metadata */}
      <div className="border-b border-slate-800/80 bg-[#0B101B] px-5 py-3 text-xs text-slate-400 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-slate-200">
            {active.operation}: {active.path}
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-emerald-300">
            <Check aria-hidden="true" className="h-3.5 w-3.5" />
            {active.sha_verified
              ? `Blob SHA verified (${(active.verified_blob_sha || 'NEW').slice(0, 8)})`
              : 'New file'}
          </span>
        </div>
        <p className="text-slate-300">{active.change_reason}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-slate-500">
          {active.sha256_before && <span>SHA-256 before: {active.sha256_before.slice(0, 12)}</span>}
          <span>SHA-256 after: {active.sha256_after.slice(0, 12)}</span>
        </div>
      </div>

      {/* Unified Diff Code Lines */}
      <div className="overflow-x-auto bg-[#070B12] p-4 font-mono text-xs leading-relaxed">
        {diffLines.map((line, i) => {
          const isAdd = line.startsWith('+') && !line.startsWith('+++');
          const isDel = line.startsWith('-') && !line.startsWith('---');
          const isHunk = line.startsWith('@@');
          return (
            <div
              key={i}
              className={cn(
                'px-2 py-0.5 whitespace-pre',
                isAdd && 'bg-emerald-500/12 text-emerald-200',
                isDel && 'bg-rose-500/12 text-rose-200',
                isHunk && 'bg-sky-500/10 text-sky-300 mt-1',
                !isAdd && !isDel && !isHunk && 'text-slate-400',
              )}
            >
              {line || ' '}
            </div>
          );
        })}
      </div>

      {rejectedChanges.length > 0 && (
        <div className="border-t border-slate-800/80 bg-amber-950/20 px-5 py-3 space-y-1">
          {rejectedChanges.map((rej) => (
            <div key={rej.path} className="text-xs text-amber-200">
              <span className="font-mono">{rej.path}</span> excluded by safety validator: {rej.reason}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
