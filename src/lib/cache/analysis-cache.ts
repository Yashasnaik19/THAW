import type { AnalyzeResponse } from '../../types/diagnostic.ts';
import { THAW_ENGINE_VERSION } from '../ml/taxonomy.ts';

export const ANALYSIS_CACHE_SCHEMA_VERSION = 'v3';
export const DEFAULT_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const CACHE_KEY_PREFIX = 'thaw:v3:';
const IDB_NAME = 'thaw_forensics_db';
const IDB_STORE = 'analyses';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key?(index: number): string | null;
  readonly length?: number;
}

export interface CachedAnalysisRecord {
  key: string;
  owner: string;
  repo: string;
  fullName: string;
  commitSha: string;
  engineVersion: string;
  cachedAt: string;
  expiresAt: string;
  data: AnalyzeResponse;
}

export function buildAnalysisCacheKey(params: {
  owner: string;
  repo: string;
  commitSha: string;
  engineVersion?: string;
}): string {
  const engine = (params.engineVersion || THAW_ENGINE_VERSION).trim().toLowerCase();
  const owner = params.owner.trim().toLowerCase();
  const repo = params.repo.trim().toLowerCase();
  const sha = (params.commitSha || 'unknown').trim().toLowerCase();
  return `${CACHE_KEY_PREFIX}${owner}/${repo}:${sha}:${engine}`;
}

function getBrowserStorage(override?: StorageLike | null): StorageLike | null {
  if (override !== undefined) {
    return override;
  }
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  return window.localStorage;
}

function listAllKeys(storage: StorageLike): string[] {
  const keys: string[] = [];
  if (typeof storage.length === 'number' && typeof storage.key === 'function') {
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && k.startsWith(CACHE_KEY_PREFIX)) {
        keys.push(k);
      }
    }
  }
  return keys;
}

function openForensicsDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeRecordToIndexedDb(record: CachedAnalysisRecord): Promise<void> {
  const db = await openForensicsDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function hydrateIndexedDbCache(): Promise<CachedAnalysisRecord[]> {
  const db = await openForensicsDb();
  if (!db) return listCachedAnalyses();

  const records = await new Promise<CachedAnalysisRecord[]>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve((req.result as CachedAnalysisRecord[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });

  const storage = getBrowserStorage();
  const now = Date.now();
  const valid: CachedAnalysisRecord[] = [];
  for (const record of records) {
    if (!record || !record.expiresAt || new Date(record.expiresAt).getTime() <= now) {
      continue;
    }
    valid.push(record);
    if (storage && !storage.getItem(record.key)) {
      try {
        storage.setItem(record.key, JSON.stringify(record));
      } catch {
        // Ignore storage quota errors
      }
    }
  }
  return valid;
}

export function getCachedAnalysis(
  params: {
    owner: string;
    repo: string;
    commitSha: string | null | undefined;
    engineVersion?: string;
  },
  options: { storage?: StorageLike | null; nowMs?: number } = {},
): CachedAnalysisRecord | null {
  if (!params.commitSha) {
    return null;
  }
  const storage = getBrowserStorage(options.storage);
  if (!storage) {
    return null;
  }

  const engineVersion = params.engineVersion || THAW_ENGINE_VERSION;
  const key = buildAnalysisCacheKey({
    owner: params.owner,
    repo: params.repo,
    commitSha: params.commitSha,
    engineVersion,
  });

  try {
    const raw = storage.getItem(key);
    if (!raw) {
      return null;
    }
    const record = JSON.parse(raw) as CachedAnalysisRecord;
    const now = options.nowMs ?? Date.now();
    if (!record || !record.expiresAt || new Date(record.expiresAt).getTime() <= now) {
      storage.removeItem(key);
      return null;
    }
    if (
      record.commitSha.toLowerCase() !== params.commitSha.trim().toLowerCase() ||
      record.engineVersion.toLowerCase() !== engineVersion.trim().toLowerCase()
    ) {
      storage.removeItem(key);
      return null;
    }

    return {
      ...record,
      data: {
        ...record.data,
        analysis_source: 'CACHED',
        cache_hit: true,
        cached_at: record.cachedAt,
      },
    };
  } catch {
    return null;
  }
}

export function setCachedAnalysis(
  params: {
    owner: string;
    repo: string;
    commitSha: string | null | undefined;
    engineVersion?: string;
    data: AnalyzeResponse;
  },
  options: { storage?: StorageLike | null; ttlMs?: number; nowMs?: number } = {},
): CachedAnalysisRecord | null {
  if (!params.commitSha || params.data.analysis_source === 'DEMO_FIXTURE' || params.data.mode === 'DEMO') {
    return null;
  }

  const storage = getBrowserStorage(options.storage);
  if (!storage) {
    return null;
  }

  const engineVersion = params.engineVersion || THAW_ENGINE_VERSION;
  const key = buildAnalysisCacheKey({
    owner: params.owner,
    repo: params.repo,
    commitSha: params.commitSha,
    engineVersion,
  });

  const now = options.nowMs ?? Date.now();
  const ttlMs = options.ttlMs ?? DEFAULT_CACHE_TTL_MS;

  const repoFragment = `:${params.owner.trim().toLowerCase()}/${params.repo.trim().toLowerCase()}:`;
  for (const existingKey of listAllKeys(storage)) {
    if (existingKey !== key && existingKey.includes(repoFragment)) {
      storage.removeItem(existingKey);
    }
  }

  const record: CachedAnalysisRecord = {
    key,
    owner: params.owner,
    repo: params.repo,
    fullName: `${params.owner}/${params.repo}`,
    commitSha: params.commitSha,
    engineVersion,
    cachedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttlMs).toISOString(),
    data: {
      ...params.data,
      engine_version: engineVersion,
    },
  };

  try {
    storage.setItem(key, JSON.stringify(record));
    void writeRecordToIndexedDb(record);
    return record;
  } catch {
    return null;
  }
}

export function listCachedAnalyses(
  options: { storage?: StorageLike | null; nowMs?: number } = {},
): CachedAnalysisRecord[] {
  const storage = getBrowserStorage(options.storage);
  if (!storage) {
    return [];
  }

  const now = options.nowMs ?? Date.now();
  const results: CachedAnalysisRecord[] = [];

  for (const key of listAllKeys(storage)) {
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const record = JSON.parse(raw) as CachedAnalysisRecord;
      if (!record || new Date(record.expiresAt).getTime() <= now) {
        storage.removeItem(key);
        continue;
      }
      results.push({
        ...record,
        data: {
          ...record.data,
          analysis_source: 'CACHED',
          cache_hit: true,
          cached_at: record.cachedAt,
        },
      });
    } catch {
      storage.removeItem(key);
    }
  }

  results.sort(
    (a, b) => new Date(b.cachedAt).getTime() - new Date(a.cachedAt).getTime(),
  );
  return results;
}
