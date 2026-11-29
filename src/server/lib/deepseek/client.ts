import { z } from 'zod';

export interface DeepSeekMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface DeepSeekUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface DeepSeekResponse<T = any> {
  success: boolean;
  data?: T;
  rawText?: string;
  usage?: DeepSeekUsage;
  error?: string;
  statusCode?: number;
}

export class DeepSeekApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'DeepSeekApiError';
    this.status = status;
  }
}

export async function callDeepSeek<T = any>(options: {
  messages: DeepSeekMessage[];
  temperature?: number;
  maxTokens?: number;
  responseJson?: boolean;
}): Promise<DeepSeekResponse<T>> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return {
      success: false,
      error: 'DEEPSEEK_API_KEY is not configured in server environment.',
      statusCode: 401,
    };
  }

  const model = process.env.DEEPSEEK_MODEL || 'deepseek-flash';
  const url = 'https://api.deepseek.com/chat/completions';
  const temperature = options.temperature ?? 0.2;
  const maxTokens = options.maxTokens ?? 3500;
  const responseJson = options.responseJson ?? true;

  const body = {
    model,
    messages: options.messages,
    temperature,
    max_tokens: maxTokens,
    thinking: { type: 'disabled' },
    ...(responseJson ? { response_format: { type: 'json_object' } } : {}),
  };

  const maxRetries = 3;
  let attempt = 0;
  let lastError: Error | null = null;
  let lastStatus = 500;

  while (attempt <= maxRetries) {
    attempt++;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey.trim()}`,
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

        return {
          success: false,
          error: `DeepSeek API error (${response.status}): ${errorBody || response.statusText}`,
          statusCode: response.status,
        };
      }

      const json = await response.json();
      const choice = json.choices?.[0];
      const content = choice?.message?.content;

      if (!content) {
        return {
          success: false,
          error: 'Empty response content received from DeepSeek API.',
          statusCode: 502,
        };
      }

      const usage: DeepSeekUsage = {
        prompt_tokens: json.usage?.prompt_tokens || 0,
        completion_tokens: json.usage?.completion_tokens || 0,
        total_tokens: json.usage?.total_tokens || 0,
      };

      let parsedData: T;
      if (responseJson) {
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
            error: `Failed to parse JSON response from DeepSeek: ${parseErr instanceof Error ? parseErr.message : 'Invalid JSON'}`,
            rawText: content,
            usage,
            statusCode: 502,
          };
        }
      } else {
        parsedData = content as unknown as T;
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
    error: lastError?.message || 'DeepSeek network request failed after multiple retries.',
    statusCode: lastStatus,
  };
}
