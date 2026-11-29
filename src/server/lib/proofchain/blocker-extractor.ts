import type { BlockerOriginEvidence, BlockerOriginType } from '../../../types/proofchain.ts';
import type { CompressedForensicsPayload } from '../../../types/repository.ts';

const BLOCKER_PATTERNS = [
  // Issue or PR references
  {
    regex: /(?:blocked\s+by|waiting\s+(?:on|for)|workaround\s+for|upstream\s+bug|upstream\s+issue|pending\s+fix|tracked\s+(?:in|by)|see\s+issue)\s*(?:https?:\/\/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)\/(?:issues|pull)\/(\d+)|#(\d+))/i,
    type: 'ISSUE_REF' as BlockerOriginType,
  },
  // Upstream PR references
  {
    regex: /(?:upstream\s+pr|pending\s+pr|blocked\s+by\s+pr|merge\s+pr)\s*(?:https?:\/\/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)\/pull\/(\d+)|#(\d+))/i,
    type: 'PR_REF' as BlockerOriginType,
  },
  // Workaround / hack comments
  {
    regex: /(?:\/\/|#|\/\*)\s*(?:WORKAROUND|HACK|TEMPORARY|FALLBACK):\s*(.{10,180})/i,
    type: 'COMMENT_WORKAROUND' as BlockerOriginType,
  },
  // Polyfill declarations
  {
    regex: /(?:\/\/|#|\/\*)\s*(?:polyfill|shim|custom\s+implementation)\s+(?:for|until)\s+([a-zA-Z0-9_$.]+)/i,
    type: 'POLYFILL' as BlockerOriginType,
  },
  // Pinned dependencies
  {
    regex: /(?:pinned\s+(?:to|at)|do\s+not\s+upgrade|downgrade\s+to|locked\s+to)\s+([a-zA-Z0-9_@/.-]+)\s*(?:due\s+to|because|upstream)/i,
    type: 'PINNED_DEP' as BlockerOriginType,
  },
  // Waiting for upstream release/version
  {
    regex: /(?:waiting\s+for|pending)\s+(?:upstream|version|release|update|v\d+)\s*(.{5,120})/i,
    type: 'WAITING_UPSTREAM' as BlockerOriginType,
  },
];

export function extractBlockerOrigin(forensics: CompressedForensicsPayload): BlockerOriginEvidence {
  // 1. Scan source code snippets
  if (forensics.source_snippets && forensics.source_snippets.length > 0) {
    for (const snippet of forensics.source_snippets) {
      const lines = snippet.content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        for (const pattern of BLOCKER_PATTERNS) {
          const match = line.match(pattern.regex);
          if (match) {
            const githubUrlMatch = line.match(/https:\/\/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)\/(issues|pull)\/(\d+)/i);
            return {
              evidenceId: `bo-${snippet.path.replace(/[^a-zA-Z0-9]/g, '_')}-${i + 1}`,
              type: pattern.type,
              file: snippet.path,
              line: i + 1,
              commitSha: forensics.repository.base_commit_sha,
              commitDate: forensics.repository.last_default_branch_commit_at,
              url: githubUrlMatch ? githubUrlMatch[0] : null,
              quote: line.trim(),
              established: true,
              statusMessage: `Documented blocker found in ${snippet.path} at line ${i + 1}`,
            };
          }
        }
      }
    }
  }

  // 2. Scan recent commit messages
  if (forensics.recent_commits && forensics.recent_commits.length > 0) {
    for (const commit of forensics.recent_commits) {
      for (const pattern of BLOCKER_PATTERNS) {
        const match = commit.message.match(pattern.regex);
        if (match) {
          const githubUrlMatch = commit.message.match(/https:\/\/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)\/(issues|pull)\/(\d+)/i);
          return {
            evidenceId: `bo-commit-${commit.sha.slice(0, 7)}`,
            type: pattern.type,
            file: 'COMMIT_HISTORY',
            line: 1,
            commitSha: commit.sha,
            commitDate: commit.date,
            url: githubUrlMatch ? githubUrlMatch[0] : null,
            quote: commit.message.split('\n')[0].trim(),
            established: true,
            statusMessage: `Documented blocker found in commit message (${commit.sha.slice(0, 7)})`,
          };
        }
      }
    }
  }

  // 3. Scan open issue titles / topics
  if (forensics.open_issues_titles && forensics.open_issues_titles.length > 0) {
    for (const issueTitle of forensics.open_issues_titles) {
      for (const pattern of BLOCKER_PATTERNS) {
        const match = issueTitle.match(pattern.regex);
        if (match) {
          return {
            evidenceId: `bo-issue-${issueTitle.slice(0, 15).replace(/[^a-zA-Z0-9]/g, '_')}`,
            type: pattern.type,
            file: 'OPEN_ISSUES',
            line: 1,
            commitSha: null,
            commitDate: null,
            url: null,
            quote: issueTitle,
            established: true,
            statusMessage: `Documented blocker referenced in issue: "${issueTitle}"`,
          };
        }
      }
    }
  }

  // 4. Scan README excerpt
  if (forensics.readme_excerpt) {
    const lines = forensics.readme_excerpt.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const pattern of BLOCKER_PATTERNS) {
        const match = line.match(pattern.regex);
        if (match) {
          const githubUrlMatch = line.match(/https:\/\/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)\/(issues|pull)\/(\d+)/i);
          return {
            evidenceId: `bo-readme-${i + 1}`,
            type: pattern.type,
            file: 'README.md',
            line: i + 1,
            commitSha: null,
            commitDate: null,
            url: githubUrlMatch ? githubUrlMatch[0] : null,
            quote: line.trim(),
            established: true,
            statusMessage: `Documented blocker found in README.md at line ${i + 1}`,
          };
        }
      }
    }
  }

  // Strict anti-hallucination constraint: If no explicit blocker signal exists, return NOT_ESTABLISHED
  return {
    evidenceId: 'bo-not-established',
    type: 'NOT_ESTABLISHED',
    file: '',
    line: 0,
    commitSha: null,
    commitDate: null,
    url: null,
    quote: 'No documented technical blocker or upstream dependency failure was established in repository evidence.',
    established: false,
    statusMessage: 'NOT ESTABLISHED: Repository went inactive without explicit upstream blocker documentation.',
  };
}
