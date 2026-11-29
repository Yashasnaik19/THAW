import type { AnalysisMode, CompressedForensicsPayload, RateLimitInfo } from './repository.ts';

export type Verdict = 'THAW' | 'REMIX' | 'LET_REST';

export type CauseCategory =
  | 'DEPRECATED_DEPENDENCY'
  | 'OUTDATED_FRAMEWORK'
  | 'DEPENDENCY_VERSION_DRIFT'
  | 'RUNTIME_COMPATIBILITY'
  | 'BUILD_CONFIGURATION'
  | 'MISSING_IMPLEMENTATION'
  | 'OBSOLETE_TOOLING'
  | 'API_INTEGRATION'
  | 'TECHNICAL_DEBT'
  | 'UNCERTAIN';

export type SemanticMatchBand =
  | 'STRONG SEMANTIC MATCH'
  | 'POSSIBLE MATCH'
  | 'LOW CONFIDENCE'
  | 'INSUFFICIENT EVIDENCE';

export type ForensicStatus =
  | 'EVIDENCE_CONFIRMED'
  | 'SUPPORTED_HYPOTHESIS'
  | 'NOT_DETERMINABLE';

export type EvidenceStrength = 'HIGH' | 'MODERATE' | 'LOW' | 'UNVERIFIED';

export type PatchStatus = 'PATCH_READY' | 'PATCH_REQUIRES_REVIEW' | 'NO_SAFE_PATCH';

export type RepoCardPhase =
  | 'DISCOVERED'
  | 'READING_REPOSITORY'
  | 'ANALYSING_DEPENDENCIES'
  | 'RUNNING_LOCAL_ML'
  | 'CHECKING_RELEASES'
  | 'REPORT_READY'
  | 'PATCH_AVAILABLE'
  | 'INSUFFICIENT_EVIDENCE';

export type MlModelState = 'IDLE' | 'LOADING' | 'READY' | 'INFERRING' | 'FAILED';
export type MlExecutionBackend = 'webgpu' | 'wasm' | 'rule-based' | 'deepseek-flash';

export interface MlEngineStatus {
  state: MlModelState;
  backend: MlExecutionBackend;
  modelId: string;
  progress: number | null;
  detail: string;
  error: string | null;
}

export interface SemanticCategoryScore {
  category: CauseCategory;
  similarity: number;
  band: SemanticMatchBand;
  matched_evidence: string[];
}

export interface SemanticClassificationResult {
  top_category: CauseCategory;
  band: SemanticMatchBand;
  method: 'LOCAL_ML_EMBEDDING' | 'RULE_BASED_FALLBACK';
  backend: MlExecutionBackend;
  ranked_categories: SemanticCategoryScore[];
  supporting_evidence: string[];
}

export type PackageEcosystem = 'npm' | 'pypi' | 'cargo' | 'runtime';
export type VersionDriftLevel = 'CURRENT' | 'PATCH_MINOR' | 'MAJOR_BEHIND' | 'DEPRECATED' | 'UNKNOWN';

export interface PackageIntelligenceItem {
  ecosystem: PackageEcosystem;
  package_name: string;
  declared_version: string;
  resolved_version: string | null;
  latest_published_version: string | null;
  latest_satisfying_range: string | null;
  deprecated_notice: string | null;
  release_date: string | null;
  repository_url: string | null;
  release_url: string | null;
  release_notes_excerpt: string | null;
  registry_url: string | null;
  version_drift: VersionDriftLevel;
  compatibility_statement: string;
}

export interface OpportunityScoringFactor {
  score: number;
  max: number;
  reason: string;
}

export interface OpportunityBreakdown {
  evidence_quality: OpportunityScoringFactor;
  dependency_maintenance: OpportunityScoringFactor;
  configuration_health: OpportunityScoringFactor;
  upgrade_path: OpportunityScoringFactor;
  reusable_structure: OpportunityScoringFactor;
  total: number;
  disclaimer: string;
}

export interface GroundingCitation {
  url: string;
  title: string;
  domain: string;
  verified: boolean;
}

export interface StallForensics {
  suspected_root_cause: string;
  cause_category: CauseCategory;
  forensic_status: ForensicStatus;
  supporting_evidence: string[];
  conflicting_evidence: string[];
  semantic_band: SemanticMatchBand;
  semantic_rankings?: SemanticCategoryScore[];
  classification_method: 'LOCAL_ML_EMBEDDING' | 'RULE_BASED_FALLBACK' | 'DEMO_FIXTURE';
  explanation: string;
}

export interface EcosystemDeltaItem {
  technology_name: string;
  ecosystem: PackageEcosystem;
  original_declared_version: string;
  resolved_version_if_known: string | null;
  latest_satisfying_range: string | null;
  current_relevant_version: string;
  change_description: string;
  original_limitation: string;
  modern_capability: string;
  release_date: string | null;
  compatibility_notes: string;
  source_urls: string[];
  evidence_strength: EvidenceStrength;
}

export interface ProposedFileChange {
  path: string;
  operation: 'UPDATE' | 'ADD';
  base_blob_sha: string | null;
  change_reason: string;
  old_content_reference: string;
  proposed_new_content: string;
  supporting_evidence: string;
  validation_steps: string[];
}

export interface FirstExecutableStep {
  command: string;
  working_directory: string;
  prerequisites: string[];
  expected_result: string;
  validation_command: string;
}

export interface ThenVsNowSummary {
  then_state: string;
  now_state: string;
  proof_summary: string;
  next_action: string;
}

import type { ProofchainResult } from './proofchain.ts';

export interface ThawDiagnosticResult {
  verdict: Verdict;
  opportunity_score: number;
  opportunity_breakdown: OpportunityBreakdown;
  blocker_headline: string;
  breakthrough_headline: string;
  research_verification_status: 'REGISTRY_VERIFIED' | 'PARTIALLY_VERIFIED' | 'LOCAL_EVIDENCE_ONLY';
  then_vs_now: ThenVsNowSummary;
  stall_forensics: StallForensics;
  ecosystem_delta: EcosystemDeltaItem[];
  package_intelligence: PackageIntelligenceItem[];
  blocker_vs_fix_diff: ProposedFileChange[];
  first_executable_step: FirstExecutableStep;
  patch_status: PatchStatus;
  patch_unavailable_reason: string | null;
  grounding_citations: GroundingCitation[];
  proofchain?: ProofchainResult;
}

export type AnalysisSource =
  | 'LOCAL_ML_AND_REGISTRY'
  | 'RULE_BASED_AND_REGISTRY'
  | 'DEEPSEEK_AI'
  | 'COARENA_AI'
  | 'CACHED'
  | 'DEMO_FIXTURE';

export interface RepositoryEvidenceBundle {
  full_name: string;
  mode: AnalysisMode;
  collected_at: string;
  forensics: CompressedForensicsPayload;
  package_intelligence: PackageIntelligenceItem[];
  registry_citations: GroundingCitation[];
  rate_limit: RateLimitInfo | null;
}

export interface AnalyzeResponse {
  full_name: string;
  mode: AnalysisMode;
  analyzed_at: string;
  forensics: CompressedForensicsPayload;
  diagnostic: ThawDiagnosticResult;
  rate_limit: RateLimitInfo | null;
  analysis_source: AnalysisSource;
  engine_version: string;
  ml_backend: MlExecutionBackend;
  proofchain?: ProofchainResult;
  cache_hit?: boolean;
  cached_at?: string | null;
}

export interface RemixConcept {
  proposed_application_name: string;
  combined_problem_statement: string;
  reusable_modules_project_a: string[];
  reusable_modules_project_b: string[];
  features_to_discard: string[];
  new_functionality_required: string[];
  suggested_architecture: string;
  recommended_stack: string[];
  twelve_hour_implementation_plan: Array<{
    hours: string;
    milestone: string;
    deliverable: string;
  }>;
  dependency_compatibility_notes: string;
  remix_markdown: string;
  analysis_source: 'DETERMINISTIC_SYNTHESIS' | 'DEMO_FIXTURE';
}
