import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileArchive,
  Loader2,
  ShieldCheck,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { AnalyzeResponse } from '../../types/diagnostic.ts';
import type { PatchGenerationResponse } from '../../types/patch.ts';
import { downloadTextFile } from '../../lib/utils.ts';
import { computeWebCryptoSha256 } from '../../lib/crypto/sha256.ts';
import { DiffViewer } from '../diff-viewer/DiffViewer.tsx';

interface PatchPanelProps {
  analysis: AnalyzeResponse;
  patchData: PatchGenerationResponse | null;
  isGenerating: boolean;
  patchError: string | null;
  onGeneratePatch: () => void;
  onDownloadZip: () => Promise<void>;
}

export function PatchPanel({
  analysis,
  patchData,
  isGenerating,
  patchError,
  onGeneratePatch,
  onDownloadZip,
}: PatchPanelProps) {
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [webCryptoVerified, setWebCryptoVerified] = useState(false);

  const { diagnostic, forensics } = analysis;
  const step = diagnostic.first_executable_step;
  const baseSha = forensics.repository.base_commit_sha || forensics.repository.default_branch;

  useEffect(() => {
    let cancelled = false;
    async function verifyChecksums() {
      if (!patchData || !patchData.patch_available || patchData.validated_diffs.length === 0) {
        setWebCryptoVerified(false);
        return;
      }
      const results = await Promise.all(
        patchData.validated_diffs.map(async (diff) => {
          const clientHash = await computeWebCryptoSha256(diff.proposed_content);
          return Boolean(clientHash && clientHash === diff.sha256_after);
        }),
      );
      if (!cancelled) {
        setWebCryptoVerified(results.every(Boolean));
      }
    }
    void verifyChecksums();
    return () => {
      cancelled = true;
    };
  }, [patchData]);

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS context
    }
  };

  const handleZipClick = async () => {
    setIsDownloadingZip(true);
    try {
      await onDownloadZip();
    } finally {
      setIsDownloadingZip(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* First Executable Step */}
      <div className="frost-surface rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Terminal aria-hidden="true" className="h-4 w-4 text-sky-300" />
            <h3 className="font-display text-base font-semibold text-slate-100">
              First Executable Step
            </h3>
          </div>
          <span className="font-mono text-xs text-slate-400">
            Base SHA: {baseSha.slice(0, 10)}
          </span>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#070B12] px-4 py-3">
          <code className="overflow-x-auto font-mono text-xs text-sky-200">
            {step.command}
          </code>
          <button
            type="button"
            onClick={() => handleCopyCommand(step.command)}
            aria-label="Copy terminal command"
            className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-500 hover:text-slate-100 shrink-0"
          >
            {copiedCmd ? (
              <>
                <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-300" />
                Copied
              </>
            ) : (
              <>
                <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
        </div>

        <div className="mt-3 grid gap-3 text-xs text-slate-400 sm:grid-cols-2">
          <div>
            <span className="font-medium text-slate-300">Expected result: </span>
            {step.expected_result}
          </div>
          <div>
            <span className="font-medium text-slate-300">Validation command: </span>
            <code className="font-mono text-slate-200">{step.validation_command}</code>
          </div>
        </div>
      </div>

      {/* Generate Revival Patch Action Bar */}
      <div className="frost-surface rounded-xl p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              Deterministic Revival Artifacts
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Assembles deterministic unified diffs verified against GitHub blob SHAs and Web Crypto SHA-256, bundled with REVIVE.md and dependency-audit.json.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isGenerating}
              onClick={onGeneratePatch}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-400 px-4 py-2.5 text-xs font-bold tracking-wide text-slate-950 transition-colors hover:bg-sky-300 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {isGenerating ? (
                <>
                  <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                  ASSEMBLING ARTIFACTS...
                </>
              ) : (
                <>
                  <Wrench aria-hidden="true" className="h-3.5 w-3.5" />
                  GENERATE REVIVAL PATCH
                </>
              )}
            </button>

            {patchData && (
              <button
                type="button"
                disabled={isDownloadingZip}
                onClick={handleZipClick}
                className="inline-flex items-center gap-2 rounded-lg border border-sky-400/40 bg-sky-400/10 px-4 py-2.5 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-400/20 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <FileArchive aria-hidden="true" className="h-3.5 w-3.5" />
                {isDownloadingZip ? 'Packaging ZIP...' : 'Download ZIP Package'}
              </button>
            )}
          </div>
        </div>

        {patchError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-500/30 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
          >
            {patchError}
          </div>
        )}

        {patchData && !patchData.patch_available && (
          <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-950/25 p-4 text-xs text-amber-200 space-y-3">
            <div className="flex items-start gap-2">
              <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Automatic patch unavailable: insufficient verified source context.
                </p>
                <p className="mt-1 text-amber-200/80">
                  {diagnostic.patch_unavailable_reason ||
                    'THAW refuses to fabricate unverified code edits. Download REVIVE.md and dependency-audit.json for guided steps.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => downloadTextFile('REVIVE.md', patchData.revive_markdown)}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/40 px-3 py-1.5 font-medium text-amber-100 hover:bg-amber-400/10"
              >
                <Download aria-hidden="true" className="h-3.5 w-3.5" />
                Download REVIVE.md
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    'dependency-audit.json',
                    JSON.stringify(patchData.dependency_audit, null, 2),
                    'application/json;charset=utf-8',
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/40 px-3 py-1.5 font-medium text-amber-100 hover:bg-amber-400/10"
              >
                <Download aria-hidden="true" className="h-3.5 w-3.5" />
                Download dependency-audit.json
              </button>
            </div>
          </div>
        )}

        {patchData && patchData.patch_available && (
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border border-slate-800 bg-[#070B12] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-slate-300">
                  <span>
                    Safe Application Commands ({patchData.default_branch} @{' '}
                    {patchData.base_commit_sha.slice(0, 7)})
                  </span>
                  {webCryptoVerified && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-300">
                      <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
                      Web Crypto SHA-256 verified
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'revive.patch',
                        patchData.combined_patch,
                        'text/plain;charset=utf-8',
                      )
                    }
                    className="text-sky-300 hover:underline"
                  >
                    revive.patch
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTextFile('REVIVE.md', patchData.revive_markdown)}
                    className="text-sky-300 hover:underline"
                  >
                    REVIVE.md
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'dependency-audit.json',
                        JSON.stringify(patchData.dependency_audit, null, 2),
                        'application/json;charset=utf-8',
                      )
                    }
                    className="text-sky-300 hover:underline"
                  >
                    dependency-audit.json
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'patch-metadata.json',
                        JSON.stringify(patchData.metadata, null, 2),
                        'application/json;charset=utf-8',
                      )
                    }
                    className="text-sky-300 hover:underline"
                  >
                    patch-metadata.json
                  </button>
                </div>
              </div>
              <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-slate-300">
                {patchData.metadata.apply_commands.join('\n')}
              </pre>
            </div>

            <DiffViewer
              diffs={patchData.validated_diffs}
              rejectedChanges={patchData.rejected_changes}
            />
          </div>
        )}
      </div>
    </div>
  );
}
