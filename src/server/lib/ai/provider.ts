import { analyzeRepositoryWithCoarena } from './analyzeRepository.ts';
import { callCoarenaChat } from './coarena.ts';
import { buildDeterministicDiagnostic } from '../../../lib/forensic/scoring.ts';
import { classifyRepositoryRuleBased, THAW_ENGINE_VERSION } from '../../../lib/ml/taxonomy.ts';
import { buildProofchainResult } from '../proofchain/evidence-graph.ts';
import type { CompressedForensicsPayload } from '../../../types/repository.ts';
import type { AnalyzeResponse, PackageIntelligenceItem } from '../../../types/diagnostic.ts';

export function getAiProviderConfig() {
  const provider = (process.env.AI_PROVIDER || 'coarena').toLowerCase();
  const apiKey = process.env.COARENA_API_KEY;
  const model = process.env.COARENA_MODEL || 'deepseek-v4-1-flash-1017';
  const hasKey = Boolean(apiKey && apiKey.trim() && apiKey !== 'your-coarena-api-key-here');

  return {
    provider,
    model,
    hasKey,
    keyMasked: hasKey ? `${apiKey!.slice(0, 4)}...${apiKey!.slice(-4)}` : null,
  };
}

export async function processRepositoryAnalysis(params: {
  fullName: string;
  mode: 'LIVE' | 'DEMO';
  forensics: CompressedForensicsPayload;
  packageIntelligence: PackageIntelligenceItem[];
  forceLocal?: boolean;
}): Promise<AnalyzeResponse> {
  const { fullName, mode, forensics, packageIntelligence, forceLocal } = params;
  const config = getAiProviderConfig();

  if (mode === 'DEMO' || fullName.startsWith('thaw-showcase/')) {
    throw new Error('Demo analysis should be handled by demo engine.');
  }

  if (config.provider === 'local' || forceLocal) {
    const classification = classifyRepositoryRuleBased(forensics, packageIntelligence);
    const diagnostic = buildDeterministicDiagnostic({
      forensics,
      packageIntelligence,
      registryCitations: [],
      classification,
    });
    const proofchain = await buildProofchainResult({
      repoFullName: forensics.repository.full_name,
      forensics,
      packageIntelligence,
    });
    diagnostic.proofchain = proofchain;
    return {
      full_name: forensics.repository.full_name,
      mode: 'LIVE',
      analyzed_at: new Date().toISOString(),
      forensics,
      diagnostic,
      proofchain,
      rate_limit: null,
      analysis_source: 'RULE_BASED_AND_REGISTRY',
      engine_version: THAW_ENGINE_VERSION,
      ml_backend: classification.backend,
    };
  }

  if (!config.hasKey) {
    throw new Error('COARENA_API_KEY is missing or unconfigured in server environment. Configure COARENA_API_KEY or switch AI_PROVIDER=local.');
  }

  try {
    const coarenaResult = await analyzeRepositoryWithCoarena({
      forensics,
      packageIntelligence,
    });

    const proofchain = await buildProofchainResult({
      repoFullName: forensics.repository.full_name,
      forensics,
      packageIntelligence,
    });
    coarenaResult.diagnostic.proofchain = proofchain;

    return {
      full_name: forensics.repository.full_name,
      mode: 'LIVE',
      analyzed_at: coarenaResult.analysisTimestamp,
      forensics,
      diagnostic: coarenaResult.diagnostic,
      proofchain,
      rate_limit: null,
      analysis_source: 'COARENA_AI',
      engine_version: THAW_ENGINE_VERSION,
      ml_backend: config.model as any,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Coarena AI analysis failed.';
    throw new Error(message);
  }
}

export async function testCoarenaConnection(): Promise<{
  connected: boolean;
  provider: string;
  model: string;
  latencyMs?: number;
  testedAt: string;
  errorCode?: string;
  safeErrorMessage?: string;
}> {
  const config = getAiProviderConfig();
  const testedAt = new Date().toISOString();

  if (!config.hasKey) {
    return {
      connected: false,
      provider: 'coarena',
      model: config.model,
      testedAt,
      errorCode: 'MISSING_API_KEY',
      safeErrorMessage: 'COARENA_API_KEY is not configured in server environment.',
    };
  }

  const start = Date.now();
  try {
    const res = await callCoarenaChat({
      messages: [
        { role: 'system', content: 'You are a connection test agent. Reply in valid JSON.' },
        { role: 'user', content: '{"status":"ping"}' },
      ],
      maxTokens: 50,
      temperature: 0.1,
    });

    const latencyMs = Date.now() - start;

    if (!res.success) {
      return {
        connected: false,
        provider: 'coarena',
        model: config.model,
        latencyMs,
        testedAt,
        errorCode: String(res.statusCode || 500),
        safeErrorMessage: res.error || 'Coarena API connection test failed.',
      };
    }

    return {
      connected: true,
      provider: 'coarena',
      model: config.model,
      latencyMs,
      testedAt,
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    return {
      connected: false,
      provider: 'coarena',
      model: config.model,
      latencyMs,
      testedAt,
      errorCode: 'NETWORK_ERROR',
      safeErrorMessage: err instanceof Error ? err.message : 'Failed to reach Coarena API endpoint.',
    };
  }
}
