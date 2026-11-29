import { env, pipeline, type FeatureExtractionPipeline, type ProgressInfo } from '@huggingface/transformers';
import { CAUSE_TAXONOMY, LOCAL_ML_MODEL_ID } from './taxonomy.ts';
import type { CauseCategory, MlExecutionBackend } from '../../types/diagnostic.ts';

// Ensure Transformers.js fetches open-source ONNX weights cleanly via Hugging Face CDN + Cache API
// rather than attempting to read /models/* from the local Vite server.
env.allowLocalModels = false;
env.useBrowserCache = true;

interface WorkerInitMessage {
  type: 'INIT';
}

interface WorkerEmbedMessage {
  type: 'EMBED_AND_CLASSIFY';
  requestId: string;
  text: string;
}

type WorkerInboundMessage = WorkerInitMessage | WorkerEmbedMessage;

let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;
let activeBackend: MlExecutionBackend = 'wasm';
let categoryVectorsCache: Array<{ category: CauseCategory; vectors: number[][] }> | null = null;

async function detectPreferredBackend(): Promise<'webgpu' | 'wasm'> {
  try {
    const nav = globalThis.navigator as Navigator & {
      gpu?: { requestAdapter?: () => Promise<unknown | null> };
    };
    if (nav?.gpu && typeof nav.gpu.requestAdapter === 'function') {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) {
        return 'webgpu';
      }
    }
  } catch {
    // WebGPU probe unavailable; fall back to WASM
  }
  return 'wasm';
}

function postStatus(payload: Record<string, unknown>): void {
  self.postMessage(payload);
}

async function computeEmbedding(
  extractor: FeatureExtractionPipeline,
  text: string,
): Promise<number[]> {
  const output = await extractor(text, {
    pooling: 'mean',
    normalize: true,
  });
  const data = output.data as Float32Array | number[];
  return Array.from(data);
}

async function loadModelAndCategories(): Promise<FeatureExtractionPipeline> {
  if (extractorPromise) {
    return extractorPromise;
  }

  extractorPromise = (async () => {
    const preferred = await detectPreferredBackend();
    activeBackend = preferred;

    const progressCallback = (info: ProgressInfo) => {
      if (info.status === 'progress' && typeof info.progress === 'number') {
        postStatus({
          type: 'STATUS',
          state: 'LOADING',
          backend: activeBackend,
          progress: Math.round(info.progress),
          detail: `Loading local intelligence model... (${Math.round(info.progress)}%)`,
        });
      } else if (info.status === 'initiate' || info.status === 'download') {
        postStatus({
          type: 'STATUS',
          state: 'LOADING',
          backend: activeBackend,
          progress: null,
          detail: 'Loading local intelligence model...',
        });
      }
    };

    let extractor: FeatureExtractionPipeline;
    try {
      extractor = await pipeline('feature-extraction', LOCAL_ML_MODEL_ID, {
        device: preferred,
        dtype: 'q8',
        progress_callback: progressCallback,
      });
    } catch {
      // Fallback cleanly to WASM CPU if WebGPU runtime or adapter fails
      activeBackend = 'wasm';
      extractor = await pipeline('feature-extraction', LOCAL_ML_MODEL_ID, {
        device: 'wasm',
        dtype: 'q8',
        progress_callback: progressCallback,
      });
    }

    if (!categoryVectorsCache) {
      const embeddedCategories: Array<{ category: CauseCategory; vectors: number[][] }> = [];
      for (const entry of CAUSE_TAXONOMY) {
        const vectors: number[][] = [];
        for (const desc of entry.descriptions) {
          vectors.push(await computeEmbedding(extractor, desc));
        }
        embeddedCategories.push({ category: entry.category, vectors });
      }
      categoryVectorsCache = embeddedCategories;
    }

    postStatus({
      type: 'STATUS',
      state: 'READY',
      backend: activeBackend,
      progress: 100,
      detail: 'LOCAL ML ENGINE READY',
    });

    return extractor;
  })();

  try {
    return await extractorPromise;
  } catch (err) {
    extractorPromise = null;
    throw err;
  }
}

self.addEventListener('message', async (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;

  if (msg.type === 'INIT') {
    try {
      await loadModelAndCategories();
    } catch (err) {
      postStatus({
        type: 'STATUS',
        state: 'FAILED',
        backend: 'rule-based',
        progress: null,
        detail: 'Rule-based forensic fallback active (local ML model unavailable)',
        error: err instanceof Error ? err.message : 'Failed to load ONNX model.',
      });
    }
    return;
  }

  if (msg.type === 'EMBED_AND_CLASSIFY') {
    try {
      const extractor = await loadModelAndCategories();
      postStatus({
        type: 'STATUS',
        state: 'INFERRING',
        backend: activeBackend,
        progress: 100,
        detail: `Running local semantic classification (${activeBackend.toUpperCase()})...`,
      });

      const evidenceEmbedding = await computeEmbedding(extractor, msg.text);

      postStatus({
        type: 'STATUS',
        state: 'READY',
        backend: activeBackend,
        progress: 100,
        detail: 'LOCAL ML ENGINE READY',
      });

      postStatus({
        type: 'EMBED_RESULT',
        requestId: msg.requestId,
        backend: activeBackend,
        evidenceEmbedding,
        categoryEmbeddings: categoryVectorsCache ?? [],
      });
    } catch (err) {
      postStatus({
        type: 'EMBED_ERROR',
        requestId: msg.requestId,
        error: err instanceof Error ? err.message : 'Inference failed',
      });
    }
  }
});
