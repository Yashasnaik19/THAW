import type {
  CompressedForensicsPayload,
  DependencyEntry,
  ForensicCommit,
  ManifestSnapshot,
  SourceSnippet,
} from '../../../types/repository.ts';
import { redactSecrets } from '../security/sanitize.ts';

const MAX_README_CHARS = 2_500;
const MAX_COMMIT_MSG_CHARS = 200;
const MAX_TREE_PATHS = 80;
const MAX_MANIFEST_TOTAL_BYTES = 8 * 1024;
const MAX_SNIPPET_COUNT = 3;
const MAX_SNIPPET_BYTES = 4 * 1024;

export interface RawForensicsInput {
  repository: CompressedForensicsPayload['repository'];
  analysisReferenceDate: string;
  readme: string | null;
  recentCommits: ForensicCommit[];
  treeTotalEntries: number;
  treeTruncated: boolean;
  treePaths: string[];
  blobShas: Record<string, string>;
  manifests: ManifestSnapshot[];
  dependencies: DependencyEntry[];
  lockfilesDetected: string[];
  sourceSnippets: SourceSnippet[];
  openIssuesTitles: string[];
}

export function compressForensicPayload(input: RawForensicsInput): CompressedForensicsPayload {
  let secretsRedacted = 0;

  const redact = (raw: string): string => {
    const res = redactSecrets(raw);
    secretsRedacted += res.redactedCount;
    return res.text;
  };

  // 1. README (max 5,000 chars)
  let readmeExcerpt: string | null = null;
  let readmeTruncated = false;
  if (input.readme) {
    const cleanReadme = redact(input.readme);
    if (cleanReadme.length > MAX_README_CHARS) {
      readmeExcerpt = cleanReadme.slice(0, MAX_README_CHARS) + '\n...[README truncated to 5,000 chars]';
      readmeTruncated = true;
    } else {
      readmeExcerpt = cleanReadme;
    }
  }

  // 2. Commits (max 5 x 300 chars)
  const recentCommits: ForensicCommit[] = input.recentCommits.slice(0, 5).map((commit) => ({
    ...commit,
    message: redact(commit.message).slice(0, MAX_COMMIT_MSG_CHARS),
    changed_files: commit.changed_files.slice(0, 10),
  }));

  // 3. Tree paths (max 120 paths)
  const treePaths = input.treePaths.slice(0, MAX_TREE_PATHS);
  const keptBlobShas: Record<string, string> = {};
  for (const p of treePaths) {
    if (input.blobShas[p]) {
      keptBlobShas[p] = input.blobShas[p];
    }
  }
  for (const m of input.manifests) {
    if (input.blobShas[m.path]) {
      keptBlobShas[m.path] = input.blobShas[m.path];
    }
  }
  for (const s of input.sourceSnippets) {
    if (input.blobShas[s.path]) {
      keptBlobShas[s.path] = input.blobShas[s.path];
    }
  }

  // 4. Manifests (max 12 KB total)
  let remainingManifestBudget = MAX_MANIFEST_TOTAL_BYTES;
  const manifests: ManifestSnapshot[] = [];
  for (const manifest of input.manifests) {
    if (remainingManifestBudget <= 256) {
      break;
    }
    const cleanContent = redact(manifest.content);
    const truncated = cleanContent.length > remainingManifestBudget;
    const boundedContent = truncated
      ? cleanContent.slice(0, remainingManifestBudget) + '\n...[truncated]'
      : cleanContent;
    remainingManifestBudget -= boundedContent.length;
    manifests.push({
      path: manifest.path,
      blob_sha: manifest.blob_sha,
      content: boundedContent,
      truncated,
    });
  }

  // 5. Source snippets (max 3 files, 8 KB each)
  const sourceSnippets: SourceSnippet[] = input.sourceSnippets.slice(0, MAX_SNIPPET_COUNT).map((snippet) => {
    const cleanCode = redact(snippet.content);
    const truncated = cleanCode.length > MAX_SNIPPET_BYTES;
    return {
      ...snippet,
      content: truncated ? cleanCode.slice(0, MAX_SNIPPET_BYTES) + '\n...[snippet truncated to 8KB]' : cleanCode,
      truncated,
    };
  });

  const payloadWithoutSize: Omit<CompressedForensicsPayload, 'payload_bytes'> = {
    repository: input.repository,
    analysis_reference_date: input.analysisReferenceDate,
    readme_excerpt: readmeExcerpt,
    readme_truncated: readmeTruncated,
    recent_commits: recentCommits,
    tree_summary: {
      total_entries: input.treeTotalEntries,
      truncated: input.treeTruncated,
      paths: treePaths,
      blob_shas: keptBlobShas,
    },
    manifests,
    dependencies: input.dependencies.slice(0, 50),
    lockfiles_detected: input.lockfilesDetected,
    source_snippets: sourceSnippets,
    open_issues_titles: input.openIssuesTitles.map((t) => redact(t)).slice(0, 5),
    secrets_redacted_count: secretsRedacted,
  };

  const serialized = JSON.stringify(payloadWithoutSize);
  return {
    ...payloadWithoutSize,
    payload_bytes: Buffer.byteLength(serialized, 'utf8'),
  };
}
