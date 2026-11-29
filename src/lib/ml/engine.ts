import type {
  CauseCategory,
  MlEngineStatus,
  MlExecutionBackend,
  PackageIntelligenceItem,
  SemanticClassificationResult,
} from '../../types/diagnostic.ts';
import type { CompressedForensicsPayload } from '../../types/repository.ts';
import {
  LOCAL_ML_MODEL_ID,
  classifyRepositoryRuleBased,
  extractRepositoryEvidenceSignals,
  rankCategoriesFromEmbeddings,
} from './taxonomy.ts';

interface WorkerStatusMessage {
  type: 'STATUS';
  state: MlEngineStatus['state'];
  backend: MlExecutionBackend;
  progress: number | null;
  detail: string;
  error?: string;
}

interface WorkerEmbedResultMessage {
  type: 'EMBED_RESULT';
  requestId: string;
  backend: MlExecutionBackend;
  evidenceEmbedding: number[];
  categoryEmbeddings: Array<{ category: CauseCategory; vectors: number[][] }>;
}

interface WorkerEmbedErrorMessage {
  type: 'EMBED_ERROR';
  requestId: string;
  error: string;
}

type WorkerOutboundMessage =
  | WorkerStatusMessage
  | WorkerEmbedResultMessage
  | WorkerEmbedErrorMessage;

type StatusListener = (status: MlEngineStatus) => void;

const INITIAL_STATUS: MlEngineStatus = {
  state: 'IDLE',
  backend: 'wasm',
  modelId: LOCAL_ML_MODEL_ID,
  progress: null,
  detail: 'Local ML ready to initialize on demand',
  error: null,
};

class LocalMlCoordinator {
  private status: MlEngineStatus = INITIAL_STATUS;
  private listeners = new Set<StatusListener>();
  private worker: Worker | null = null;
  private pending = new Map<
    string,
    {
      resolve: (val: WorkerEmbedResultMessage) => void;
      reject: (err: Error) => void;
    }
  >();
  private requestCounter = 0;

  getStatus(): MlEngineStatus {
    return this.status;
  }

  subscribe(listener: StatusListener): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(next: Partial<MlEngineStatus>): void {
    this.status = {
      ...this.status,
      ...next,
    };
    for (const listener of this.listeners) {
      listener(this.status);
    }
  }

  private ensureWorker(): Worker | null {
    if (typeof window === 'undefined' || typeof Worker === 'undefined') {
      return null;
    }
    if (this.worker) {
      return this.worker;
    }

    try {
      const worker = new Worker(new URL('./worker.ts', import.meta.url), {
        type: 'module',
      });

      worker.addEventListener('message', (event: MessageEvent<WorkerOutboundMessage>) => {
        const msg = event.data;
        if (msg.type === 'STATUS') {
          this.setStatus({
            state: msg.state,
            backend: msg.backend,
            progress: msg.progress,
            detail: msg.detail,
            error: msg.error ?? null,
          });
          return;
        }

        if (msg.type === 'EMBED_RESULT') {
          const entry = this.pending.get(msg.requestId);
          if (entry) {
            this.pending.delete(msg.requestId);
            entry.resolve(msg);
          }
          return;
        }

        if (msg.type === 'EMBED_ERROR') {
          const entry = this.pending.get(msg.requestId);
          if (entry) {
            this.pending.delete(msg.requestId);
            entry.reject(new Error(msg.error));
          }
        }
      });

      worker.addEventListener('error', (err) => {
        this.setStatus({
          state: 'FAILED',
          backend: 'rule-based',
          progress: null,
          detail: 'Rule-based forensic fallback active (local ML worker unavailable)',
          error: err.message || 'ML worker error',
        });
        for (const [, entry] of this.pending) {
          entry.reject(new Error(err.message || 'ML worker crashed'));
        }
        this.pending.clear();
        this.worker = null;
      });

      this.worker = worker;
      return worker;
    } catch (err) {
      this.setStatus({
        state: 'FAILED',
        backend: 'rule-based',
        progress: null,
        detail: 'Rule-based forensic fallback active (Web Worker unavailable)',
        error: err instanceof Error ? err.message : 'Unable to start ML worker',
      });
      return null;
    }
  }

  preload(): void {
    const worker = this.ensureWorker();
    if (!worker) return;
    if (this.status.state === 'IDLE') {
      this.setStatus({
        state: 'LOADING',
        progress: null,
        detail: 'Loading local intelligence model...',
        error: null,
      });
      worker.postMessage({ type: 'INIT' });
    }
  }

  retry(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.setStatus({
      state: 'IDLE',
      backend: 'wasm',
      progress: null,
      detail: 'Reinitializing local intelligence model...',
      error: null,
    });
    this.preload();
  }

  async classifyRepository(
    forensics: CompressedForensicsPayload,
    packageIntel: PackageIntelligenceItem[],
    timeoutMs = 15000,
  ): Promise<SemanticClassificationResult> {
    const signals = extractRepositoryEvidenceSignals(forensics, packageIntel);
    if (!signals.hasSubstantiveEvidence || this.status.state === 'FAILED') {
      return classifyRepositoryRuleBased(forensics, packageIntel);
    }

    const worker = this.ensureWorker();
    if (!worker) {
      return classifyRepositoryRuleBased(forensics, packageIntel);
    }

    if (this.status.state === 'IDLE') {
      this.setStatus({
        state: 'LOADING',
        progress: null,
        detail: 'Loading local intelligence model...',
        error: null,
      });
    }

    const requestId = `ml-${++this.requestCounter}`;

    try {
      const result = await new Promise<WorkerEmbedResultMessage>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          this.pending.delete(requestId);
          reject(new Error('Local ML inference timed out; falling back to rule-based analysis.'));
        }, timeoutMs);

        this.pending.set(requestId, {
          resolve: (val) => {
            window.clearTimeout(timer);
            resolve(val);
          },
          reject: (err) => {
            window.clearTimeout(timer);
            reject(err);
          },
        });

        worker.postMessage({
          type: 'EMBED_AND_CLASSIFY',
          requestId,
          text: signals.combinedText,
        });
      });

      return rankCategoriesFromEmbeddings({
        evidenceEmbedding: result.evidenceEmbedding,
        categoryEmbeddings: result.categoryEmbeddings,
        signals,
        packageIntel,
        backend: result.backend,
      });
    } catch (err) {
      // Never block or crash user workflow if ONNX download/WASM fails
      if (this.status.state === 'LOADING') {
        this.setStatus({
          state: 'FAILED',
          backend: 'rule-based',
          progress: null,
          detail: 'Rule-based forensic fallback active (model download timed out)',
          error: err instanceof Error ? err.message : 'ML unavailable',
        });
      }
      return classifyRepositoryRuleBased(forensics, packageIntel);
    }
  }
}

export const mlEngine = new LocalMlCoordinator();
