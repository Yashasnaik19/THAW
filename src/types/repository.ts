export type AnalysisMode = 'LIVE' | 'DEMO';

export interface GitHubProfile {
  login: string;
  name: string | null;
  avatar_url: string;
  html_url: string;
  type: 'User' | 'Organization';
  public_repos: number;
  bio: string | null;
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  reset_at: string;
  authenticated: boolean;
}

export interface RepositoryCardData {
  id: number;
  name: string;
  full_name: string;
  owner: string;
  description: string | null;
  language: string | null;
  default_branch: string;
  created_at: string;
  updated_at: string;
  pushed_at: string;
  last_default_branch_commit_at: string;
  last_commit_sha: string | null;
  last_commit_message: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  archived: boolean;
  disabled: boolean;
  fork: boolean;
  html_url: string;
  topics: string[];
  stale_candidate: boolean;
  stale_label: string | null;
  inactivity_months: number;
  inactivity_label: string;
  mode: AnalysisMode;
}

export interface ScanResponse {
  profile: GitHubProfile;
  analysis_date: string;
  cutoff_date: string;
  total_public_repos_reported: number;
  repos_inspected: number;
  pages_fetched: number;
  page_limit_reached: boolean;
  has_more_pages: boolean;
  next_page: number | null;
  repositories: RepositoryCardData[];
  rate_limit: RateLimitInfo | null;
  mode: AnalysisMode;
}

export interface ForensicCommit {
  sha: string;
  date: string;
  message: string;
  author_name: string | null;
  changed_files: string[];
}

export interface DependencyEntry {
  name: string;
  declared_version: string;
  resolved_version: string | null;
  source_manifest: string;
  lockfile_used: string | null;
  section: 'dependencies' | 'devDependencies' | 'peerDependencies' | 'runtime' | 'unknown';
}

export interface ManifestSnapshot {
  path: string;
  blob_sha: string;
  content: string;
  truncated: boolean;
}

export interface SourceSnippet {
  path: string;
  blob_sha: string;
  content: string;
  reason_selected: string;
  truncated: boolean;
}

export interface CompressedForensicsPayload {
  repository: {
    full_name: string;
    owner: string;
    name: string;
    description: string | null;
    language: string | null;
    default_branch: string;
    created_at: string;
    pushed_at: string;
    last_default_branch_commit_at: string;
    base_commit_sha: string | null;
    archived: boolean;
    stargazers_count: number;
    html_url: string;
  };
  analysis_reference_date: string;
  readme_excerpt: string | null;
  readme_truncated: boolean;
  recent_commits: ForensicCommit[];
  tree_summary: {
    total_entries: number;
    truncated: boolean;
    paths: string[];
    blob_shas: Record<string, string>;
  };
  manifests: ManifestSnapshot[];
  dependencies: DependencyEntry[];
  lockfiles_detected: string[];
  source_snippets: SourceSnippet[];
  open_issues_titles: string[];
  payload_bytes: number;
  secrets_redacted_count: number;
}
