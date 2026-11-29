import type { PackageIntelligenceItem } from './diagnostic.ts';

export interface ValidatedFileDiff {
  path: string;
  operation: 'UPDATE' | 'ADD';
  base_blob_sha: string | null;
  verified_blob_sha: string | null;
  sha_verified: boolean;
  sha256_before: string | null;
  sha256_after: string;
  original_content: string;
  proposed_content: string;
  unified_diff: string;
  change_reason: string;
  supporting_evidence: string;
  validation_steps: string[];
}

export interface RejectedFileChange {
  path: string;
  reason: string;
}

export interface DependencyAuditArtifact {
  generated_at: string;
  repository: string;
  base_commit_sha: string;
  lockfiles_detected: string[];
  packages: PackageIntelligenceItem[];
  note: string;
}

export interface PatchPackageMetadata {
  generator: 'THAW';
  generated_at: string;
  repository_url: string;
  full_name: string;
  default_branch: string;
  base_commit_sha: string;
  patch_status: 'PATCH_READY' | 'PATCH_REQUIRES_REVIEW' | 'NO_SAFE_PATCH';
  files_changed: Array<{
    path: string;
    operation: 'UPDATE' | 'ADD';
    base_blob_sha: string | null;
    sha256_before: string | null;
    sha256_after: string;
    reason: string;
    evidence: string;
  }>;
  rejected_changes: RejectedFileChange[];
  apply_commands: string[];
  validation_commands: string[];
  tests_executed: false;
  note: string;
}

export interface PatchGenerationResponse {
  patch_available: boolean;
  status_message: string;
  full_name: string;
  repository_url: string;
  default_branch: string;
  base_commit_sha: string;
  validated_diffs: ValidatedFileDiff[];
  rejected_changes: RejectedFileChange[];
  combined_patch: string;
  revive_markdown: string;
  metadata: PatchPackageMetadata;
  dependency_audit: DependencyAuditArtifact;
}
