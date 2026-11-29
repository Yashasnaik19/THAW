import type { AnalyzeResponse, RemixConcept } from '../../../types/diagnostic.ts';
import type { ScanResponse } from '../../../types/repository.ts';
import type { OriginalFileSnapshot } from '../patch/generate.ts';
import {
  getDemoAnalyzeResponse,
  getDemoOriginalFiles,
  getDemoRemixConcept,
  getDemoScanResponse,
} from './fixtures.ts';

import { getDemoProofchain } from './demo-proofchains.ts';

export const PREPARED_DEMO_LABEL = 'PREPARED DEMONSTRATION SCENARIO';

export function runDemoScan(): ScanResponse {
  return getDemoScanResponse();
}

export function runDemoAnalysis(fullName: string): AnalyzeResponse | null {
  const response = getDemoAnalyzeResponse(fullName);
  if (!response) {
    return null;
  }
  const proofchain = getDemoProofchain(fullName);
  const diagnostic = {
    ...response.diagnostic,
    ...(proofchain ? { proofchain } : {}),
  };
  return {
    ...response,
    diagnostic,
    ...(proofchain ? { proofchain } : {}),
    analysis_source: 'DEMO_FIXTURE',
    engine_version: 'demo-fixture-v3',
    ml_backend: 'rule-based',
    cache_hit: false,
  };
}

export function runDemoRemix(repoA: string, repoB: string): RemixConcept {
  const concept = getDemoRemixConcept(repoA, repoB);
  return {
    ...concept,
    analysis_source: 'DEMO_FIXTURE',
  };
}

export function getDemoPatchSourceSnapshots(
  fullName: string,
): Map<string, OriginalFileSnapshot> | null {
  return getDemoOriginalFiles(fullName);
}
