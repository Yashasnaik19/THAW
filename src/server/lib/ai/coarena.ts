export interface CoarenaMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface CoarenaUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}

export interface CoarenaResponse<T = any> {
  success: boolean;
  data?: T;
  rawText?: string;
  usage?: CoarenaUsage;
  error?: string;
  statusCode?: number;
}

export async function callCoarenaChat<T = any>(options: {
  messages: CoarenaMessage[];
  temperature?: number;
  maxTokens?: number;
}): Promise<CoarenaResponse<T>> {
  const apiKey = process.env.COARENA_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return {
      success: false,
      error: 'COARENA_API_KEY is not configured in server environment.',
      statusCode: 401,
    };
  }

  const model = process.env.COARENA_MODEL || 'deepseek-v4-1-flash-1017';
  const url = 'https://coarena.ai/api/v1/chat/completions';
  const temperature = options.temperature ?? 0.2;
  const maxTokens = options.maxTokens ?? 3000;

  const body = {
    model,
    messages: options.messages,
    temperature,
    max_tokens: maxTokens,
    stream: false,
  };

  const maxRetries = 2;
  let attempt = 0;
  let lastError: Error | null = null;
  let lastStatus = 500;

  while (attempt <= maxRetries) {
    attempt++;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      lastStatus = response.status;

      if (!response.ok) {
        let errorBody = '';
        try {
          errorBody = await response.text();
        } catch {
          // ignore
        }

        const isRateLimit = response.status === 429;
        const isTransient = [408, 500, 502, 503, 504].includes(response.status) || isRateLimit;

        if (isTransient && attempt <= maxRetries) {
          const backoff = Math.pow(2, attempt) * 1000 + Math.random() * 500;
          await new Promise((resolve) => setTimeout(resolve, backoff));
          continue;
        }

        let userFriendly = errorBody || response.statusText;
        if (response.status === 401) userFriendly = 'Coarena API key is invalid or unauthorised.';
        else if (response.status === 403) userFriendly = 'Coarena access is denied or requested model is unavailable.';
        else if (response.status === 429) userFriendly = 'Coarena request limit reached (Rate limit / Quota exceeded).';
        else if (response.status >= 500) userFriendly = 'Coarena service temporarily unavailable.';
        else if (response.status === 408) userFriendly = 'Coarena request timed out.';

        return {
          success: false,
          error: `Coarena API error (${response.status}): ${userFriendly}`,
          statusCode: response.status,
        };
      }

      const json = await response.json();
      const choice = json.choices?.[0];
      const content = choice?.message?.content;

      if (!content || !content.trim()) {
        return {
          success: false,
          error: 'Empty response content received from Coarena API.',
          statusCode: 502,
        };
      }

      const usage: CoarenaUsage = {
        prompt_tokens: json.usage?.prompt_tokens || 0,
        completion_tokens: json.usage?.completion_tokens || 0,
        total_tokens: json.usage?.total_tokens || 0,
      };

      let parsedData: T;
      try {
        let cleaned = content.trim();
        if (cleaned.startsWith('```json')) {
          cleaned = cleaned.replace(/^```json/, '').replace(/```$/, '').trim();
        } else if (cleaned.startsWith('```')) {
          cleaned = cleaned.replace(/^```/, '').replace(/```$/, '').trim();
        }
        parsedData = JSON.parse(cleaned) as T;
      } catch (parseErr) {
        return {
          success: false,
          error: `Failed to parse JSON response from Coarena: ${parseErr instanceof Error ? parseErr.message : 'Invalid JSON'}`,
          rawText: content,
          usage,
          statusCode: 502,
        };
      }

      return {
        success: true,
        data: parsedData,
        rawText: content,
        usage,
        statusCode: 200,
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt <= maxRetries) {
        const backoff = Math.pow(2, attempt) * 1000 + Math.random() * 500;
        await new Promise((resolve) => setTimeout(resolve, backoff));
        continue;
      }
    }
  }

  return {
    success: false,
    error: lastError?.message || 'Coarena network request failed after multiple retries.',
    statusCode: lastStatus,
  };
}
