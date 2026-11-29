import { callDeepSeek } from './client.ts';
import { buildDeterministicDiagnostic } from '../../../lib/forensic/scoring.ts';
import type { CompressedForensicsPayload } from '../../../types/repository.ts';
import type { ThawDiagnosticResult, PackageIntelligenceItem } from '../../../types/diagnostic.ts';

export async function analyzeRepositoryWithDeepSeek(params: {
  forensics: CompressedForensicsPayload;
  packageIntelligence: PackageIntelligenceItem[];
}): Promise<{
  diagnostic: ThawDiagnosticResult;
  analysisSource: 'DEEPSEEK_AI' | 'RULE_BASED_AND_REGISTRY';
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}> {
  const { forensics, packageIntelligence } = params;

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    const fallback = buildDeterministicDiagnostic({
      forensics,
      packageIntelligence,
      registryCitations: [],
      classification: {
        top_category: 'DEPRECATED_DEPENDENCY',
        band: 'STRONG SEMANTIC MATCH',
        method: 'RULE_BASED_FALLBACK',
        backend: 'rule-based',
        ranked_categories: [],
        supporting_evidence: [],
      },
    });
    return {
      diagnostic: fallback,
      analysisSource: 'RULE_BASED_AND_REGISTRY',
    };
  }

  const systemPrompt = `You are THAW, an elite AI-powered GitHub repository revival and blocker-to-breakthrough forensics engine.
Your task is to analyze an abandoned or stagnant GitHub repository and output a rigorous JSON diagnostic response matching the exact schema requested.

Evaluate:
1. What technical issue or dependency drift stopped development?
2. What evidence supports that diagnosis?
3. What has changed in the relevant technology ecosystem (ecosystem delta)?
4. Does the modern ecosystem change resolve the limitation?
5. What specific code modification (blocker vs fix diff) can revive the project?
6. Provide an opportunity score (0-100) and verdict ('THAW' | 'REMIX' | 'LET_REST').

Return ONLY a valid JSON object matching this schema:
{
  "verdict": "THAW" | "REMIX" | "LET_REST",
  "opportunity_score": number (0 to 100),
  "opportunity_breakdown": {
    "evidence_quality": { "score": number, "max": number, "reason": string },
    "dependency_maintenance": { "score": number, "max": number, "reason": string },
    "configuration_health": { "score": number, "max": number, "reason": string },
    "upgrade_path": { "score": number, "max": number, "reason": string },
    "reusable_structure": { "score": number, "max": number, "reason": string },
    "total": number,
    "disclaimer": string
  },
  "blocker_headline": string,
  "breakthrough_headline": string,
  "research_verification_status": "REGISTRY_VERIFIED" | "PARTIALLY_VERIFIED" | "LOCAL_EVIDENCE_ONLY",
  "then_vs_now": {
    "then_state": string,
    "now_state": string,
    "proof_summary": string,
    "next_action": string
  },
  "stall_forensics": {
    "suspected_root_cause": string,
    "cause_category": "DEPRECATED_DEPENDENCY" | "OUTDATED_FRAMEWORK" | "DEPENDENCY_VERSION_DRIFT" | "RUNTIME_COMPATIBILITY" | "BUILD_CONFIGURATION" | "MISSING_IMPLEMENTATION" | "OBSOLETE_TOOLING" | "API_INTEGRATION" | "TECHNICAL_DEBT" | "UNCERTAIN",
    "forensic_status": "EVIDENCE_CONFIRMED" | "SUPPORTED_HYPOTHESIS" | "NOT_DETERMINABLE",
    "supporting_evidence": string[],
    "conflicting_evidence": string[],
    "semantic_band": "STRONG SEMANTIC MATCH" | "POSSIBLE MATCH" | "LOW CONFIDENCE" | "INSUFFICIENT EVIDENCE",
    "classification_method": "LOCAL_ML_EMBEDDING" | "RULE_BASED_FALLBACK" | "DEMO_FIXTURE",
    "explanation": string
  },
  "ecosystem_delta": [
    {
      "technology_name": string,
      "ecosystem": "npm" | "pypi" | "cargo" | "runtime",
      "original_declared_version": string,
      "resolved_version_if_known": string | null,
      "latest_satisfying_range": string | null,
      "current_relevant_version": string,
      "change_description": string,
      "original_limitation": string,
      "modern_capability": string,
      "release_date": string | null,
      "compatibility_notes": string,
      "source_urls": string[],
      "evidence_strength": "HIGH" | "MODERATE" | "LOW" | "UNVERIFIED"
    }
  ],
  "blocker_vs_fix_diff": [
    {
      "path": string,
      "operation": "UPDATE" | "ADD",
      "base_blob_sha": string | null,
      "change_reason": string,
      "old_content_reference": string,
      "proposed_new_content": string,
      "supporting_evidence": string,
      "validation_steps": string[]
    }
  ],
  "first_executable_step": {
    "command": string,
    "working_directory": string,
    "prerequisites": string[],
    "expected_result": string,
    "validation_command": string
  },
  "patch_status": "PATCH_READY" | "PATCH_REQUIRES_REVIEW" | "NO_SAFE_PATCH",
  "patch_unavailable_reason": string | null,
  "grounding_citations": [
    {
      "url": string,
      "title": string,
      "domain": string,
      "verified": boolean
    }
  ]
}`;

  const userPayload = JSON.stringify({
    repository: forensics.repository,
    readme_excerpt: forensics.readme_excerpt,
    recent_commits: forensics.recent_commits.slice(0, 10),
    dependencies: forensics.dependencies,
    lockfiles: forensics.lockfiles_detected,
    open_issues: forensics.open_issues_titles,
    package_intelligence: packageIntelligence,
  });

  const response = await callDeepSeek<ThawDiagnosticResult>({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Analyze this repository payload and provide the structured THAW diagnostic:\n\n${userPayload}` },
    ],
    temperature: 0.2,
    maxTokens: 3500,
  });

  if (!response.success || !response.data) {
    const fallback = buildDeterministicDiagnostic({
      forensics,
      packageIntelligence,
      registryCitations: [],
      classification: {
        top_category: 'DEPRECATED_DEPENDENCY',
        band: 'STRONG SEMANTIC MATCH',
        method: 'RULE_BASED_FALLBACK',
        backend: 'rule-based',
        ranked_categories: [],
        supporting_evidence: [response.error || 'DeepSeek AI call failed; used rule-based fallback.'],
      },
    });
    return {
      diagnostic: fallback,
      analysisSource: 'RULE_BASED_AND_REGISTRY',
    };
  }

  const resultData = response.data;
  resultData.package_intelligence = packageIntelligence;

  return {
    diagnostic: resultData,
    analysisSource: 'DEEPSEEK_AI',
    usage: response.usage,
  };
}
