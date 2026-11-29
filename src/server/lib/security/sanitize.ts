export interface RedactionResult {
  text: string;
  redactedCount: number;
}

const SECRET_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
  { pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g, replacement: '[REDACTED_PRIVATE_KEY]' },
  { pattern: /\bAIza[0-9A-Za-z\-_]{35}\b/g, replacement: '[REDACTED_GOOGLE_API_KEY]' },
  { pattern: /\b(?:sk|rk)-(?:proj-|live-|test-)?[0-9A-Za-z\-_]{20,}\b/g, replacement: '[REDACTED_API_KEY]' },
  { pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{20,}\b/g, replacement: '[REDACTED_GITHUB_TOKEN]' },
  { pattern: /\bgithub_pat_[0-9A-Za-z_]{20,}\b/g, replacement: '[REDACTED_GITHUB_PAT]' },
  { pattern: /\bxox[baprs]-[0-9A-Za-z\-]{10,}\b/g, replacement: '[REDACTED_SLACK_TOKEN]' },
  { pattern: /\bAKIA[0-9A-Z]{16}\b/g, replacement: '[REDACTED_AWS_KEY]' },
  { pattern: /(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, replacement: '$1[REDACTED_BEARER_TOKEN]' },
  {
    pattern: /(\b(?:api[_-]?key|secret|password|passwd|private[_-]?key|access[_-]?token|auth[_-]?token|service[_-]?role[_-]?key|client[_-]?secret)\s*[:=]\s*["'])(?!\[REDACTED_)(?!process\.env\.)(?!import\.meta\.env\.)([A-Za-z0-9/+_\-=.]{12,})(["'])/gi,
    replacement: '$1[REDACTED_SECRET]$3',
  },
  {
    pattern: /(\b(?:api[_-]?key|secret|password|passwd|private[_-]?key|access[_-]?token|auth[_-]?token|service[_-]?role[_-]?key|client[_-]?secret)\s*[:=]\s*)(?!process\.env\.)(?!import\.meta\.env\.)(?!os\.environ)(?!\[REDACTED_)([A-Za-z0-9/+_\-=]{16,})(?=\s|$|;|,)/gi,
    replacement: '$1[REDACTED_SECRET]',
  },
  {
    pattern: /((?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s/]+:)([^@\s/]+)(@)/gi,
    replacement: '$1[REDACTED_DB_PASSWORD]$3',
  },
];

export function redactSecrets(input: string): RedactionResult {
  if (!input) {
    return { text: '', redactedCount: 0 };
  }
  let text = input;
  let redactedCount = 0;

  for (const { pattern, replacement } of SECRET_PATTERNS) {
    const matches = text.match(pattern);
    if (matches && matches.length > 0) {
      redactedCount += matches.length;
      text = text.replace(pattern, replacement);
    }
  }

  return { text, redactedCount };
}

export function containsPotentialSecrets(input: string): boolean {
  return redactSecrets(input).redactedCount > 0;
}

export function validateGitHubUsername(raw: string): { valid: boolean; normalized: string; error?: string } {
  const trimmed = raw.trim().replace(/^@/, '');
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'Please enter a GitHub username or organisation handle.' };
  }
  if (trimmed.length > 39) {
    return { valid: false, normalized: trimmed, error: 'GitHub usernames cannot exceed 39 characters.' };
  }
  // GitHub handles: alphanumeric or single hyphens, cannot start or end with a hyphen
  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Invalid GitHub handle. Use only letters, numbers, and single hyphens.',
    };
  }
  return { valid: true, normalized: trimmed };
}

export function validateRepoFullName(fullName: string): { valid: boolean; owner: string; repo: string } {
  const parts = fullName.trim().split('/');
  if (parts.length !== 2) {
    return { valid: false, owner: '', repo: '' };
  }
  const [owner, repo] = parts;
  const ownerCheck = validateGitHubUsername(owner);
  if (!ownerCheck.valid || !/^[a-zA-Z0-9._-]+$/.test(repo) || repo === '.' || repo === '..') {
    return { valid: false, owner: '', repo: '' };
  }
  return { valid: true, owner: ownerCheck.normalized, repo };
}

export function sanitizeExternalUrl(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname === '169.254.169.254' ||
      hostname.startsWith('10.') ||
      hostname.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
