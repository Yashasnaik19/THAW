import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, Cpu, GitBranch, Search, Snowflake, Terminal } from 'lucide-react';
import type { MlEngineStatus } from '../../types/diagnostic.ts';
import { cn } from '../../lib/utils.ts';

const UsernameFormSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, 'Enter a GitHub username or organisation handle.')
    .max(39, 'GitHub handles cannot exceed 39 characters.')
    .regex(
      /^@?[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/,
      'Use letters, numbers, and single hyphens only.',
    ),
});

type UsernameFormValues = z.infer<typeof UsernameFormSchema>;

interface LandingHeroProps {
  isScanning: boolean;
  scanError: string | null;
  mlStatus: MlEngineStatus;
  onScanUsername: (username: string) => void;
  onExploreDemo: () => void;
}

export function LandingHero({
  isScanning,
  scanError,
  mlStatus,
  onScanUsername,
  onExploreDemo,
}: LandingHeroProps) {
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<UsernameFormValues>({
    resolver: zodResolver(UsernameFormSchema),
    defaultValues: { username: '' },
  });

  const onSubmit = (values: UsernameFormValues) => {
    onScanUsername(values.username.replace(/^@/, '').trim());
  };

  const quickExamples = ['yashasnaik19', 'octocat', 'vercel'];

  return (
    <section className="mx-auto max-w-5xl px-4 pt-12 pb-16 sm:px-6 sm:pt-16">
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-sm font-medium tracking-wide text-sky-300">
          Zero-Cost GitHub Forensics · Local Browser ML
        </p>

        <h1
          className="mt-4 font-display text-4xl font-bold tracking-tight text-slate-100 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]"
          style={{ textWrap: 'balance' }}
        >
          Your old code deserves a second look.
        </h1>

        <p
          className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-400 sm:text-lg"
          style={{ textWrap: 'balance' }}
        >
          Find outdated dependencies, uncover technical opportunities, and bring forgotten projects back to life.
        </p>
      </div>

      <div className="mx-auto mt-10 max-w-2xl">
        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="frost-surface rounded-xl p-2.5 sm:p-3 shadow-lg shadow-slate-950/50"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <label htmlFor="github-username-input" className="sr-only">
                GitHub username or organisation handle
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                id="github-username-input"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="Enter GitHub username..."
                {...register('username')}
                className={cn(
                  'w-full rounded-lg border bg-[#090D16]/80 py-3 pl-10 pr-4 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400',
                  errors.username ? 'border-rose-400/70' : 'border-slate-700/80',
                )}
              />
            </div>

            <div className="flex items-center gap-2 sm:shrink-0">
              <button
                type="submit"
                disabled={isScanning}
                className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-lg bg-sky-400 px-5 py-3 text-xs font-bold tracking-wide text-slate-950 transition-colors hover:bg-sky-300 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                {isScanning ? 'SCANNING...' : 'SCAN GITHUB'}
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                disabled={isScanning}
                onClick={onExploreDemo}
                className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-3 text-xs font-semibold tracking-wide text-slate-200 transition-colors hover:border-indigo-300/50 hover:text-indigo-200 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
              >
                EXPLORE DEMO
              </button>
            </div>
          </div>

          {errors.username && (
            <p role="alert" className="mt-2 px-1 text-xs text-rose-300">
              {errors.username.message}
            </p>
          )}

          {scanError && (
            <div
              role="alert"
              className="mt-3 rounded-lg border border-rose-500/30 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {scanError}
            </div>
          )}
        </form>

        <div className="mt-3.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-400">
          <span>No API keys · No OAuth · Read-only GitHub + public registries</span>
          <span aria-hidden="true">·</span>
          <div className="flex items-center gap-2">
            <span>Examples:</span>
            {quickExamples.map((handle) => (
              <button
                key={handle}
                type="button"
                onClick={() => {
                  setValue('username', handle, { shouldValidate: true });
                  onScanUsername(handle);
                }}
                className="font-mono text-sky-300 underline decoration-sky-400/30 underline-offset-4 hover:text-sky-200 hover:decoration-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
              >
                {handle}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Cpu aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
          <span className="font-mono">
            {mlStatus.state === 'READY' || mlStatus.state === 'INFERRING'
              ? `LOCAL ML ENGINE READY (${mlStatus.backend.toUpperCase()})`
              : mlStatus.state === 'LOADING'
                ? mlStatus.progress !== null
                  ? `Loading local intelligence model... (${mlStatus.progress}%)`
                  : 'Loading local intelligence model...'
                : mlStatus.state === 'FAILED'
                  ? 'RULE-BASED ANALYSIS ACTIVE (Offline-safe fallback)'
                  : 'Browser ONNX MiniLM-L6-v2 initializes automatically'}
          </span>
        </div>
      </div>

      {/* Mechanism-to-Outcome 3-column summary */}
      <div className="mt-14 grid gap-5 sm:grid-cols-3">
        <div className="frost-surface rounded-xl p-6">
          <div className="flex items-center gap-2.5 text-sky-300">
            <Snowflake aria-hidden="true" className="h-4 w-4 shrink-0" />
            <h2 className="font-display text-sm font-semibold text-slate-100">
              01. Commit-Verified Discovery
            </h2>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
            Verifies default-branch commits against a six-month threshold, extracts lockfiles vs
            declared versions, and inspects raw source snippets.
          </p>
        </div>

        <div className="frost-surface rounded-xl p-6">
          <div className="flex items-center gap-2.5 text-indigo-300">
            <GitBranch aria-hidden="true" className="h-4 w-4 shrink-0" />
            <h2 className="font-display text-sm font-semibold text-slate-100">
              02. Local ML + Public Registries
            </h2>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
            Runs all-MiniLM-L6-v2 ONNX semantic matching in your browser alongside live npm,
            PyPI, Cargo, and GitHub Releases checks.
          </p>
        </div>

        <div className="frost-surface rounded-xl p-6">
          <div className="flex items-center gap-2.5 text-sky-300">
            <Terminal aria-hidden="true" className="h-4 w-4 shrink-0" />
            <h2 className="font-display text-sm font-semibold text-slate-100">
              03. Deterministic Revival Artifacts
            </h2>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
            Scores structural readiness transparently out of 100 and generates SHA-256 verified
            diffs, REVIVE.md, and dependency-audit.json.
          </p>
        </div>
      </div>
    </section>
  );
}
