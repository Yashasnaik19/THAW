import { Cpu, Database, RefreshCw, Sparkles, CheckCircle2, XCircle, Loader2, Github } from 'lucide-react';
import { useState, useEffect } from 'react';
import type { MlEngineStatus } from '../../types/diagnostic.ts';
import type { AnalysisMode } from '../../types/repository.ts';
import { cn } from '../../lib/utils.ts';

interface MlStatusBarProps {
  mlStatus: MlEngineStatus;
  currentMode: AnalysisMode;
  cachedCount: number;
  onSwitchMode: (mode: AnalysisMode) => void;
  onViewCached: () => void;
  onExploreDemo: () => void;
  onRetryMl: () => void;
}

export function MlStatusBar({
  mlStatus,
  currentMode,
  cachedCount,
  onSwitchMode,
  onViewCached,
  onExploreDemo,
  onRetryMl,
}: MlStatusBarProps) {
  const [testState, setTestState] = useState<{
    status: 'idle' | 'testing' | 'success' | 'failed';
    message?: string;
    latencyMs?: number;
  }>({ status: 'idle' });

  const [aiStatus, setAiStatus] = useState<{ provider?: string; hasKey?: boolean; model?: string }>({});
  const [ghStatus, setGhStatus] = useState<{ authenticated?: boolean; limit?: number; remaining?: number; used?: number; reset?: number } | null>(null);
  const [testingGh, setTestingGh] = useState(false);

  useEffect(() => {
    fetch('/api/ai/status')
      .then((res) => res.json())
      .then((data) => setAiStatus(data))
      .catch(() => {});

    fetch('/api/github/rate-limit')
      .then((res) => res.json())
      .then((data) => setGhStatus(data))
      .catch(() => {});
  }, []);

  const handleTestConnection = async () => {
    setTestState({ status: 'testing' });
    try {
      const res = await fetch('/api/ai/test', { method: 'POST' });
      const data = await res.json();
      if (data.connected) {
        setTestState({
          status: 'success',
          message: `Connected (${data.latencyMs || 0}ms)`,
          latencyMs: data.latencyMs,
        });
      } else {
        setTestState({
          status: 'failed',
          message: data.safeErrorMessage || data.errorCode || 'Connection failed',
        });
      }
    } catch (err) {
      setTestState({
        status: 'failed',
        message: err instanceof Error ? err.message : 'Network error testing AI connection',
      });
    }
  };

  const handleTestGithub = async () => {
    setTestingGh(true);
    try {
      const res = await fetch('/api/github/rate-limit');
      const data = await res.json();
      setGhStatus(data);
    } catch {
      // ignore
    } finally {
      setTestingGh(false);
    }
  };

  const isConnected = aiStatus.hasKey;

  return (
    <div className="frost-surface rounded-xl px-4 py-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <span className="inline-flex items-center gap-2 font-mono font-semibold text-slate-100">
          <span
            aria-hidden="true"
            className={cn(
              'h-2.5 w-2.5 rounded-full',
              isConnected ? 'bg-cyan-400 animate-pulse' : 'bg-amber-400',
            )}
          />
          {isConnected ? 'LIVE AI: COARENA' : 'COARENA: DISCONNECTED'}
        </span>

        <span aria-hidden="true" className="hidden sm:inline text-slate-600">
          |
        </span>

        <button
          type="button"
          onClick={handleTestConnection}
          disabled={testState.status === 'testing'}
          className="inline-flex items-center gap-1.5 rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200 hover:border-cyan-400 hover:bg-cyan-500/20 transition-colors disabled:opacity-50"
        >
          {testState.status === 'testing' ? (
            <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" />
          ) : testState.status === 'success' ? (
            <CheckCircle2 aria-hidden="true" className="h-3 w-3 text-emerald-400" />
          ) : testState.status === 'failed' ? (
            <XCircle aria-hidden="true" className="h-3 w-3 text-rose-400" />
          ) : (
            <Sparkles aria-hidden="true" className="h-3 w-3 text-cyan-300" />
          )}
          {testState.status === 'testing'
            ? 'Testing Coarena...'
            : testState.status === 'success'
              ? testState.message || 'Connected'
              : testState.status === 'failed'
                ? testState.message || 'Test Failed'
                : 'Test AI Connection'}
        </button>

        <button
          type="button"
          onClick={handleTestGithub}
          disabled={testingGh}
          className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-400 hover:text-sky-200 transition-colors disabled:opacity-50 font-mono"
        >
          {testingGh ? (
            <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin text-sky-400" />
          ) : ghStatus?.authenticated ? (
            <CheckCircle2 aria-hidden="true" className="h-3 w-3 text-emerald-400" />
          ) : (
            <XCircle aria-hidden="true" className="h-3 w-3 text-amber-400" />
          )}
          <Github aria-hidden="true" className="h-3 w-3" />
          {ghStatus?.authenticated ? 'GITHUB API: AUTHENTICATED' : 'GITHUB TOKEN NOT CONFIGURED'}
          {ghStatus?.limit !== undefined && ` (${ghStatus.remaining}/${ghStatus.limit} req/hr)`}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {cachedCount > 0 && (
          <button
            type="button"
            onClick={onViewCached}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-400/10 px-3 py-1.5 text-xs font-medium text-sky-200 transition-colors hover:bg-sky-400/20 whitespace-nowrap"
          >
            <Database aria-hidden="true" className="h-3.5 w-3.5" />
            View Cached ({cachedCount})
          </button>
        )}

        <div
          role="group"
          aria-label="Analysis Mode"
          className="inline-flex items-center rounded-lg border border-slate-800 bg-[#090D16] p-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => onSwitchMode('LIVE')}
            className={cn(
              'rounded-md px-3 py-1 font-medium transition-colors',
              currentMode === 'LIVE'
                ? 'bg-cyan-500/20 text-cyan-200 shadow-sm'
                : 'text-slate-400 hover:text-slate-200',
            )}
          >
            Live AI Mode
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('DEMO')}
            className={cn(
              'rounded-md px-3 py-1 font-medium transition-colors',
              currentMode === 'DEMO'
                ? 'bg-indigo-500/20 text-indigo-200 shadow-sm'
                : 'text-slate-400 hover:text-slate-200',
            )}
          >
            Explore Demo
          </button>
        </div>
      </div>
    </div>
  );
}
