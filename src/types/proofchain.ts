import type { Verdict } from './diagnostic.ts';

export type BlockerOriginType =
  | 'ISSUE_REF'
  | 'PR_REF'
  | 'COMMENT_WORKAROUND'
  | 'POLYFILL'
  | 'PINNED_DEP'
  | 'WAITING_UPSTREAM'
  | 'NOT_ESTABLISHED';

export type ResolutionConfidenceLevel =
  | 'CONFIRMED'
  | 'PROBABLE'
  | 'UNVERIFIED'
  | 'STILL_BLOCKED';

export type UpstreamResolutionType =
  | 'MERGED_FIX'
  | 'CLOSED_UNRESOLVED'
  | 'STILL_OPEN'
  | 'UNVERIFIED';

export type PatchTierType =
  | 'TIER_1_MANIFEST'
  | 'TIER_2_API_MIGRATION'
  | 'TIER_3_SUGGESTED';

export interface BlockerOriginEvidence {
  evidenceId: string;
  type: BlockerOriginType;
  file: string;
  line: number;
  commitSha: string | null;
  commitDate: string | null;
  url: string | null;
  quote: string;
  established: boolean;
  statusMessage: string;
}

export interface UpstreamLinkage {
  upstreamRepo: string | null;
  upstreamUrl: string | null;
  issueNumber: number | null;
  prNumber: number | null;
  packageName: string;
  ecosystem: 'npm' | 'pypi' | 'cargo' | 'generic';
  apiSymbol: string | null;
  historicalVersion: string;
  workaroundDescription: string;
}

export interface UpstreamResolution {
  verifiedVia: 'GITHUB_API' | 'REGISTRY_METADATA' | 'OFFLINE_PROOF_FIXTURE';
  issueState: 'open' | 'closed' | 'not_found' | null;
  issueStateReason: 'completed' | 'not_planned' | 'reopened' | 'duplicate' | null;
  prMerged: boolean;
  mergedAt: string | null;
  mergedCommitSha: string | null;
  releaseTag: string | null;
  releaseDate: string | null;
  isPreRelease: boolean;
  resolutionType: UpstreamResolutionType;
  upstreamNotes: string;
}

export interface ApiSurfaceDifferential {
  packageName: string;
  historicalVersion: string;
  targetVersion: string;
  apiSymbol: string;
  historicalStatus: 'ABSENT' | 'DEPRECATED' | 'BUGGY_SIGNATURE' | 'PRESENT';
  modernStatus: 'PRESENT' | 'NATIVE_SUPPORT' | 'DEPRECATED' | 'ABSENT';
  historicalDeclaration: string | null;
  modernDeclaration: string | null;
  differentialSummary: string;
  proofType: 'DECLARATION_DIFF' | 'REGISTRY_EXPORT' | 'SYNTHETIC_OFFLINE_PROOF';
}

export interface ProofchainConfidence {
  level: ResolutionConfidenceLevel;
  verdict: Verdict;
  score: number; // 0-100
  deterministicRule: string;
  explanation: string;
  caveats: string[];
}

export interface RevivalPatchItem {
  tier: PatchTierType;
  title: string;
  filePath: string;
  description: string;
  requiresReview: boolean;
  oldSnippet: string;
  newSnippet: string;
  unifiedDiff?: string;
}

export interface RevivalOpportunityPlan {
  opportunitySummary: string;
  primaryAction: string;
  estimatedEffortHours: number;
  patches: RevivalPatchItem[];
  firstExecutableStep: {
    command: string;
    working_directory: string;
    expected_result: string;
    validation_command: string;
  };
}

export interface ProofGraphNode {
  id: string;
  stage: 1 | 2 | 3 | 4 | 5 | 6;
  stageName: string;
  title: string;
  subtitle: string;
  status: 'VERIFIED' | 'WARNING' | 'FAILED' | 'INFO';
  badge: string;
  details: Record<string, any>;
}

export interface ProofGraphEdge {
  from: string;
  to: string;
  label?: string;
  status: 'SOLID' | 'DASHED' | 'BROKEN';
}

export interface ProofchainResult {
  id: string;
  repoFullName: string;
  analyzedAt: string;
  blockerOrigin: BlockerOriginEvidence;
  upstreamLinkage: UpstreamLinkage;
  upstreamResolution: UpstreamResolution;
  apiSurfaceDifferential: ApiSurfaceDifferential;
  confidence: ProofchainConfidence;
  revivalOpportunity: RevivalOpportunityPlan;
  graph: {
    nodes: ProofGraphNode[];
    edges: ProofGraphEdge[];
  };
}
