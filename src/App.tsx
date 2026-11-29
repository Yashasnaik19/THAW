import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AnalyzeResponse,
  MlEngineStatus,
  RepoCardPhase,
  RepositoryEvidenceBundle,
} from './types/diagnostic.ts';
import type { PatchGenerationResponse } from './types/patch.ts';
import type { AnalysisMode, RepositoryCardData, ScanResponse } from './types/repository.ts';
import {
  getCachedAnalysis,
  hydrateIndexedDbCache,
  listCachedAnalyses,
  setCachedAnalysis,
} from './lib/cache/analysis-cache.ts';
import { mlEngine } from './lib/ml/engine.ts';
import { THAW_ENGINE_VERSION } from './lib/ml/taxonomy.ts';
import { buildDeterministicDiagnostic } from './lib/forensic/scoring.ts';
import { TopBar, type WorkspaceSection } from './components/layout/TopBar.tsx';
import { LandingHero } from './components/search/LandingHero.tsx';
import { ColdStorageDashboard } from './components/cold-storage/ColdStorageDashboard.tsx';
import { InvestigationView } from './components/investigation/InvestigationView.tsx';
import { RemixStudio } from './components/remix/RemixStudio.tsx';

const MAX_CONCURRENT_ANALYSES = 1;
const BATCH_CANDIDATE_COUNT = 3;

interface SavedLiveSnapshot {
  scan: ScanResponse;
  cardPhases: Record<string, RepoCardPhase>;
  analyses: Record<string, AnalyzeResponse>;
  cardErrors: Record<string, string>;
}

function phaseForAnalysis(payload: AnalyzeResponse): RepoCardPhase {
  if (payload.diagnostic.patch_status === 'PATCH_READY') {
    return 'PATCH_AVAILABLE';
  }
  if (
    payload.diagnostic.stall_forensics.cause_category === 'UNCERTAIN' ||
    payload.diagnostic.stall_forensics.semantic_band === 'INSUFFICIENT EVIDENCE'
  ) {
    return 'INSUFFICIENT_EVIDENCE';
  }
  return 'REPORT_READY';
}

export default function App() {
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('discovery');
  const [scan, setScan] = useState<ScanResponse | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const [mlStatus, setMlStatus] = useState<MlEngineStatus>(() => mlEngine.getStatus());
  const [cachedTotalCount, setCachedTotalCount] = useState<number>(0);

  const [cardPhases, setCardPhases] = useState<Record<string, RepoCardPhase>>({});
  const [analyses, setAnalyses] = useState<Record<string, AnalyzeResponse>>({});
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({});
  const [isBatchRunning, setIsBatchRunning] = useState(false);

  const [activeRepoFullName, setActiveRepoFullName] = useState<string | null>(null);
  const [patches, setPatches] = useState<Record<string, PatchGenerationResponse>>({});
  const [isGeneratingPatch, setIsGeneratingPatch] = useState(false);
  const [patchError, setPatchError] = useState<string | null>(null);

  const [remixSelection, setRemixSelection] = useState<string[]>([]);

  const scanAbortRef = useRef<AbortController | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);
  const analysesRef = useRef<Record<string, AnalyzeResponse>>({});
  const inFlightRequestsRef = useRef<Map<string, Promise<AnalyzeResponse | null>>>(new Map());
  const lastLiveSnapshotRef = useRef<SavedLiveSnapshot | null>(null);

  useEffect(() => {
    analysesRef.current = analyses;
  }, [analyses]);

  const refreshCachedCount = useCallback(() => {
    setCachedTotalCount(listCachedAnalyses().length);
  }, []);

  const cancelInFlightWork = useCallback(() => {
    scanAbortRef.current?.abort();
    batchAbortRef.current?.abort();
    scanAbortRef.current = null;
    batchAbortRef.current = null;
    inFlightRequestsRef.current.clear();
    setIsBatchRunning(false);
  }, []);

  useEffect(() => {
    const unsubscribe = mlEngine.subscribe(setMlStatus);
    void hydrateIndexedDbCache().then(() => {
      refreshCachedCount();
    });

    return () => {
      unsubscribe();
      cancelInFlightWork();
    };
  }, [cancelInFlightWork, refreshCachedCount]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeSection]);

  const analyzeRepository = useCallback(
    async (
      repo: RepositoryCardData,
      options: { signal?: AbortSignal; forceRefresh?: boolean } = {},
    ): Promise<AnalyzeResponse | null> => {
      const key = repo.full_name;
      const forceRefresh = Boolean(options.forceRefresh);

      const existing = analysesRef.current[key];
      if (existing && !forceRefresh) {
        return existing;
      }

      const inFlight = inFlightRequestsRef.current.get(key);
      if (inFlight && !forceRefresh) {
        return inFlight;
      }

      if (repo.mode === 'LIVE' && !forceRefresh) {
        const cached = getCachedAnalysis({
          owner: repo.owner,
          repo: repo.name,
          commitSha: repo.last_commit_sha,
          engineVersion: THAW_ENGINE_VERSION,
        });
        if (cached) {
          const cachedPayload = cached.data;
          setAnalyses((prev) => ({ ...prev, [key]: cachedPayload }));
          setCardPhases((prev) => ({ ...prev, [key]: phaseForAnalysis(cachedPayload) }));
          return cachedPayload;
        }
      }

      const requestPromise = (async (): Promise<AnalyzeResponse | null> => {
        setCardErrors((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });

        setCardPhases((prev) => ({ ...prev, [key]: 'READING_REPOSITORY' }));

        const timerDeps = window.setTimeout(() => {
          setCardPhases((prev) =>
            prev[key] === 'READING_REPOSITORY' ? { ...prev, [key]: 'ANALYSING_DEPENDENCIES' } : prev,
          );
        }, 280);

        try {
          if (repo.mode === 'DEMO' || repo.full_name.startsWith('thaw-showcase/')) {
            const response = await fetch('/api/analyze', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: options.signal,
              body: JSON.stringify({
                fullName: repo.full_name,
                mode: 'DEMO',
              }),
            });

            const demoPayload = (await response.json()) as AnalyzeResponse & { error?: string };
            if (!response.ok) {
              throw new Error(demoPayload.error || `Demo analysis failed (${response.status})`);
            }

            setAnalyses((prev) => ({ ...prev, [key]: demoPayload }));
            setCardPhases((prev) => ({ ...prev, [key]: phaseForAnalysis(demoPayload) }));
            return demoPayload;
          }

          // LIVE path: call server-side /api/analyze (which triggers DeepSeek AI if DEEPSEEK_API_KEY is configured, with rule-based fallback)
          setCardPhases((prev) => ({ ...prev, [key]: 'RUNNING_LOCAL_ML' }));
          await new Promise((r) => setTimeout(r, 250));
          setCardPhases((prev) => ({ ...prev, [key]: 'CHECKING_RELEASES' }));

          const response = await fetch('/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: options.signal,
            body: JSON.stringify({
              fullName: repo.full_name,
              mode: 'LIVE',
              repository: {
                description: repo.description,
                language: repo.language,
                default_branch: repo.default_branch,
                created_at: repo.created_at,
                pushed_at: repo.pushed_at,
                last_default_branch_commit_at: repo.last_default_branch_commit_at,
                last_commit_sha: repo.last_commit_sha,
                archived: repo.archived,
                stargazers_count: repo.stargazers_count,
                html_url: repo.html_url,
              },
            }),
          });

          const payload = (await response.json()) as AnalyzeResponse & { error?: string };
          if (!response.ok) {
            throw new Error(payload.error || `Analysis failed (${response.status})`);
          }

          const resolvedSha =
            payload.forensics.repository.base_commit_sha || repo.last_commit_sha;
          setCachedAnalysis({
            owner: repo.owner,
            repo: repo.name,
            commitSha: resolvedSha,
            engineVersion: THAW_ENGINE_VERSION,
            data: payload,
          });
          refreshCachedCount();

          setAnalyses((prev) => ({ ...prev, [key]: payload }));
          setCardPhases((prev) => ({ ...prev, [key]: phaseForAnalysis(payload) }));
          return payload;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            setCardPhases((prev) => ({ ...prev, [key]: 'DISCOVERED' }));
            return null;
          }
          const message = err instanceof Error ? err.message : 'Repository analysis failed.';
          setCardErrors((prev) => ({ ...prev, [key]: message }));
          setCardPhases((prev) => ({ ...prev, [key]: 'DISCOVERED' }));
          return null;
        } finally {
          window.clearTimeout(timerDeps);
          inFlightRequestsRef.current.delete(key);
        }
      })();

      inFlightRequestsRef.current.set(key, requestPromise);
      return requestPromise;
    },
    [refreshCachedCount],
  );

  const runQueuedAnalysis = useCallback(
    async (reposToAnalyze: RepositoryCardData[], existingAnalyses: Record<string, AnalyzeResponse>) => {
      batchAbortRef.current?.abort();
      const controller = new AbortController();
      batchAbortRef.current = controller;

      const queue = reposToAnalyze.filter((r) => !existingAnalyses[r.full_name]);
      if (queue.length === 0) {
        return;
      }

      setIsBatchRunning(true);
      let cursor = 0;

      const workers = Array.from(
        { length: Math.min(MAX_CONCURRENT_ANALYSES, queue.length) },
        async () => {
          while (!controller.signal.aborted) {
            const idx = cursor;
            cursor += 1;
            if (idx >= queue.length) {
              return;
            }
            await analyzeRepository(queue[idx], { signal: controller.signal });
          }
        },
      );

      try {
        await Promise.all(workers);
      } finally {
        if (batchAbortRef.current === controller) {
          setIsBatchRunning(false);
        }
      }
    },
    [analyzeRepository],
  );

  const handleScanUsername = useCallback(
    async (username: string) => {
      cancelInFlightWork();
      mlEngine.preload();
      const controller = new AbortController();
      scanAbortRef.current = controller;

      setIsScanning(true);
      setScanError(null);
      setAnalyses({});
      setPatches({});
      setCardErrors({});
      setRemixSelection([]);
      setActiveRepoFullName(null);

      try {
        const res = await fetch('/api/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ username, mode: 'LIVE', startPage: 1, maxPages: 3 }),
        });

        const payload = (await res.json()) as ScanResponse & { error?: string };
        if (!res.ok) {
          throw new Error(payload.error || 'Failed to scan GitHub profile.');
        }

        const initialPhases: Record<string, RepoCardPhase> = {};
        const hydratedCached: Record<string, AnalyzeResponse> = {};

        for (const r of payload.repositories) {
          const cached = getCachedAnalysis({
            owner: r.owner,
            repo: r.name,
            commitSha: r.last_commit_sha,
            engineVersion: THAW_ENGINE_VERSION,
          });
          if (cached) {
            hydratedCached[r.full_name] = cached.data;
            initialPhases[r.full_name] = phaseForAnalysis(cached.data);
          } else {
            initialPhases[r.full_name] = 'DISCOVERED';
          }
        }

        setAnalyses(hydratedCached);
        setCardPhases(initialPhases);
        setScan(payload);
        lastLiveSnapshotRef.current = {
          scan: payload,
          cardPhases: initialPhases,
          analyses: hydratedCached,
          cardErrors: {},
        };
        refreshCachedCount();
        setActiveSection('cold-storage');
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setScanError(err instanceof Error ? err.message : 'Unable to scan GitHub profile.');
      } finally {
        setIsScanning(false);
      }
    },
    [cancelInFlightWork, refreshCachedCount],
  );

  const handleExploreDemo = useCallback(async () => {
    if (scan && scan.mode === 'LIVE') {
      lastLiveSnapshotRef.current = {
        scan,
        cardPhases,
        analyses,
        cardErrors,
      };
    }

    cancelInFlightWork();
    const controller = new AbortController();
    scanAbortRef.current = controller;

    setIsScanning(true);
    setScanError(null);
    setAnalyses({});
    setPatches({});
    setCardErrors({});
    setActiveRepoFullName(null);

    try {
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ mode: 'DEMO' }),
      });

      const payload = (await res.json()) as ScanResponse & { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to load Demo Fixtures.');
      }

      const initialPhases: Record<string, RepoCardPhase> = {};
      for (const r of payload.repositories) {
        initialPhases[r.full_name] = 'DISCOVERED';
      }
      setCardPhases(initialPhases);
      setScan(payload);
      setRemixSelection([
        'thaw-showcase/campus-qr-checkin',
        'thaw-showcase/cohort-pulse-analytics',
      ]);
      setActiveSection('cold-storage');

      void runQueuedAnalysis(payload.repositories, {});
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setScanError(err instanceof Error ? err.message : 'Unable to load demo fixtures.');
    } finally {
      setIsScanning(false);
    }
  }, [
    analyses,
    cancelInFlightWork,
    cardErrors,
    cardPhases,
    runQueuedAnalysis,
    scan,
  ]);

  useEffect(() => {
    if (scan && scan.mode === 'LIVE') {
      lastLiveSnapshotRef.current = {
        scan,
        cardPhases,
        analyses,
        cardErrors,
      };
    }
  }, [analyses, cardErrors, cardPhases, scan]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' || params.get('demo') === '1') {
      void handleExploreDemo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwitchMode = useCallback(
    (targetMode: AnalysisMode) => {
      if (targetMode === 'DEMO') {
        void handleExploreDemo();
        return;
      }

      cancelInFlightWork();
      setActiveRepoFullName(null);
      if (lastLiveSnapshotRef.current) {
        const snap = lastLiveSnapshotRef.current;
        setScan(snap.scan);
        setCardPhases(snap.cardPhases);
        setAnalyses(snap.analyses);
        setCardErrors(snap.cardErrors);
        setRemixSelection([]);
        setActiveSection('cold-storage');
      } else {
        setScan(null);
        setAnalyses({});
        setCardPhases({});
        setCardErrors({});
        setActiveSection('discovery');
      }
    },
    [cancelInFlightWork, handleExploreDemo],
  );

  const handleViewCached = useCallback(() => {
    const cachedRecords = listCachedAnalyses();
    if (cachedRecords.length === 0) {
      return;
    }

    const matchInScan = scan?.repositories.find(
      (r) =>
        analyses[r.full_name]?.analysis_source === 'CACHED' ||
        cachedRecords.some((c) => c.fullName.toLowerCase() === r.full_name.toLowerCase()),
    );

    if (matchInScan) {
      const record = cachedRecords.find(
        (c) => c.fullName.toLowerCase() === matchInScan.full_name.toLowerCase(),
      );
      if (record && !analyses[matchInScan.full_name]) {
        setAnalyses((prev) => ({ ...prev, [matchInScan.full_name]: record.data }));
        setCardPhases((prev) => ({
          ...prev,
          [matchInScan.full_name]: phaseForAnalysis(record.data),
        }));
      }
      setActiveRepoFullName(matchInScan.full_name);
      setActiveSection('investigation');
      return;
    }

    const newest = cachedRecords[0];
    setAnalyses((prev) => ({ ...prev, [newest.fullName]: newest.data }));
    setActiveRepoFullName(newest.fullName);
    setActiveSection('investigation');
  }, [analyses, scan]);

  const handleLoadMore = async () => {
    if (!scan || !scan.has_more_pages || !scan.next_page) {
      return;
    }
    setIsLoadingMore(true);
    try {
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: scan.profile.login,
          mode: 'LIVE',
          startPage: scan.next_page,
          maxPages: 3,
        }),
      });
      const payload = (await res.json()) as ScanResponse & { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to load more repositories.');
      }

      setScan((prev) => {
        if (!prev) return payload;
        const existingNames = new Set(prev.repositories.map((r) => r.full_name));
        const merged = [
          ...prev.repositories,
          ...payload.repositories.filter((r) => !existingNames.has(r.full_name)),
        ];
        return {
          ...prev,
          repos_inspected: prev.repos_inspected + payload.repos_inspected,
          pages_fetched: prev.pages_fetched + payload.pages_fetched,
          has_more_pages: payload.has_more_pages,
          page_limit_reached: payload.page_limit_reached,
          next_page: payload.next_page,
          rate_limit: payload.rate_limit ?? prev.rate_limit,
          repositories: merged,
        };
      });

      setCardPhases((prev) => {
        const next = { ...prev };
        for (const r of payload.repositories) {
          if (!next[r.full_name]) next[r.full_name] = 'DISCOVERED';
        }
        return next;
      });
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to fetch additional pages.');
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleInspectRepo = async (repo: RepositoryCardData) => {
    setActiveRepoFullName(repo.full_name);
    setPatchError(null);
    setActiveSection('investigation');
    if (!analyses[repo.full_name]) {
      await analyzeRepository(repo);
    }
  };

  const handleGeneratePatch = async () => {
    if (!activeRepoFullName) return;
    const analysis = analyses[activeRepoFullName];
    if (!analysis) return;

    setIsGeneratingPatch(true);
    setPatchError(null);

    try {
      const res = await fetch('/api/patch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          forensics: analysis.forensics,
          diagnostic: analysis.diagnostic,
          mode: analysis.mode,
          format: 'json',
        }),
      });
      const payload = (await res.json()) as PatchGenerationResponse & { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to assemble revival patch.');
      }
      setPatches((prev) => ({ ...prev, [activeRepoFullName]: payload }));
    } catch (err) {
      setPatchError(err instanceof Error ? err.message : 'Patch generation failed.');
    } finally {
      setIsGeneratingPatch(false);
    }
  };

  const handleDownloadZip = async () => {
    if (!activeRepoFullName) return;
    const analysis = analyses[activeRepoFullName];
    if (!analysis) return;

    const res = await fetch('/api/patch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        forensics: analysis.forensics,
        diagnostic: analysis.diagnostic,
        mode: analysis.mode,
        format: 'zip',
      }),
    });

    if (!res.ok) {
      const err = (await res.json().catch(() => null)) as { error?: string } | null;
      setPatchError(err?.error || 'Failed to download revival ZIP package.');
      return;
    }

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `thaw-revival-${analysis.forensics.repository.name}.zip`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const handleToggleRemixSelect = (fullName: string) => {
    setRemixSelection((prev) => {
      if (prev.includes(fullName)) {
        return prev.filter((item) => item !== fullName);
      }
      if (prev.length >= 2) {
        return [prev[1], fullName];
      }
      return [...prev, fullName];
    });
  };

  const activeAnalysis = activeRepoFullName ? analyses[activeRepoFullName] : undefined;

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-[#090D16] text-slate-100">
      <TopBar
        activeSection={activeSection}
        hasScanResults={Boolean(scan)}
        hasActiveInvestigation={Boolean(activeAnalysis)}
        onNavigate={(section) => setActiveSection(section)}
        onStartDemo={() => void handleExploreDemo()}
      />

      <main className="flex-1">
        {activeSection === 'discovery' && (
          <LandingHero
            isScanning={isScanning}
            scanError={scanError}
            mlStatus={mlStatus}
            onScanUsername={(u) => void handleScanUsername(u)}
            onExploreDemo={() => void handleExploreDemo()}
          />
        )}

        {activeSection === 'cold-storage' && scan && (
          <ColdStorageDashboard
            scan={scan}
            cardPhases={cardPhases}
            analyses={analyses}
            cardErrors={cardErrors}
            mlStatus={mlStatus}
            cachedTotalCount={cachedTotalCount}
            isBatchRunning={isBatchRunning}
            isLoadingMore={isLoadingMore}
            remixSelection={remixSelection}
            onAnalyzeSingle={(repo) => void analyzeRepository(repo)}
            onAnalyzeColdBatch={() => {
              const cold = scan.repositories
                .filter((r) => r.stale_candidate)
                .slice(0, BATCH_CANDIDATE_COUNT);
              const targets =
                cold.length > 0
                  ? cold
                  : scan.repositories.slice(0, BATCH_CANDIDATE_COUNT);
              void runQueuedAnalysis(targets, analyses);
            }}
            onCancelBatch={() => {
              batchAbortRef.current?.abort();
              setIsBatchRunning(false);
            }}
            onLoadMore={() => void handleLoadMore()}
            onInspectRepo={(repo) => void handleInspectRepo(repo)}
            onToggleRemixSelect={handleToggleRemixSelect}
            onOpenRemixStudio={() => setActiveSection('remix')}
            onSwitchMode={handleSwitchMode}
            onViewCached={handleViewCached}
            onExploreDemo={() => void handleExploreDemo()}
            onRetryMl={() => mlEngine.retry()}
          />
        )}

        {activeSection === 'investigation' && activeAnalysis && (
          <InvestigationView
            analysis={activeAnalysis}
            patchData={patches[activeAnalysis.full_name] ?? null}
            isGeneratingPatch={isGeneratingPatch}
            patchError={patchError}
            onBack={() =>
              setActiveSection(scan ? 'cold-storage' : 'discovery')
            }
            onGeneratePatch={() => void handleGeneratePatch()}
            onDownloadZip={handleDownloadZip}
          />
        )}

        {activeSection === 'investigation' && !activeAnalysis && activeRepoFullName && (
          <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
            <div className="rounded-xl border border-slate-800 bg-[#0F1623] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <div className="font-mono text-xs uppercase tracking-wider text-sky-400">
                    Forensic Investigation
                  </div>
                  <h2 className="mt-1 text-lg font-semibold text-white">{activeRepoFullName}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection(scan ? 'cold-storage' : 'discovery')}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
                >
                  Back to Cold Storage
                </button>
              </div>

              {cardErrors[activeRepoFullName] ? (
                <div className="mt-5 space-y-4">
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
                    {cardErrors[activeRepoFullName]}
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {scan?.repositories.find((r) => r.full_name === activeRepoFullName) && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = scan.repositories.find((r) => r.full_name === activeRepoFullName);
                          if (target) void analyzeRepository(target, { forceRefresh: true });
                        }}
                        className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                      >
                        Retry Analysis
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleExploreDemo()}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-sky-500/40"
                    >
                      Explore Demo Fixtures
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-5 flex items-center gap-3 text-sm text-slate-300">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-cyan-400" />
                  <span>COARENA IS ANALYSING YOUR REPOSITORY</span>
                </div>
              )}
            </div>
          </div>
        )}

        {activeSection === 'remix' && scan && (
          <RemixStudio
            repositories={scan.repositories}
            analyses={analyses}
            initialSelection={remixSelection}
            mode={scan.mode}
            onBack={() => setActiveSection('cold-storage')}
            onAnalyzeNeeded={(repo) => analyzeRepository(repo)}
          />
        )}
      </main>

      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2">
          <span>THAW — Zero-Cost Local ML Repository Forensics</span>
          <span>Read-only GitHub discovery · Browser ONNX · Deterministic patches</span>
        </div>
      </footer>
    </div>
  );
}
