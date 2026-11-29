export interface CohereMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface CohereUsage {
  input_tokens?: number;
  output_tokens?: number;
}

export interface CohereResponse<T = any> {
  success: boolean;
  data?: T;
  rawText?: string;
  usage?: CohereUsage;
  error?: string;
  statusCode?: number;
}

export async function callCohereChat<T = any>(options: {
  messages: CohereMessage[];
  temperature?: number;
  maxTokens?: number;
}): Promise<CohereResponse<T>> {
  const apiKey = process.env.COHERE_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return {
      success: false,
      error: 'COHERE_API_KEY is not configured in server environment.',
      statusCode: 401,
    };
  }

  const model = process.env.COHERE_MODEL || 'command-a-plus-05-2026';
  const url = 'https://api.cohere.com/v2/chat';
  const temperature = options.temperature ?? 0.2;
  const maxTokens = options.maxTokens ?? 3000;

  const body = {
    model,
    messages: options.messages,
    response_format: { type: 'json_object' },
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
          'X-Client-Name': 'THAW',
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
        if (response.status === 401) userFriendly = 'Cohere API key is invalid or unauthorised.';
        else if (response.status === 403) userFriendly = 'Cohere access is denied or requested model is unavailable.';
        else if (response.status === 429) userFriendly = 'Cohere request limit reached (Rate limit / Quota exceeded).';
        else if (response.status >= 500) userFriendly = 'Cohere service temporarily unavailable.';
        else if (response.status === 408) userFriendly = 'Cohere request timed out.';

        return {
          success: false,
          error: `Cohere API error (${response.status}): ${userFriendly}`,
          statusCode: response.status,
        };
      }

      const json = await response.json();
      const messageObj = json.message;
      let rawContent = '';

      if (typeof messageObj?.content === 'string') {
        rawContent = messageObj.content;
      } else if (Array.isArray(messageObj?.content)) {
        const textBlock = messageObj.content.find((b: any) => b.type === 'text' || typeof b.text === 'string');
        rawContent = textBlock?.text || JSON.stringify(messageObj.content);
      } else if (typeof json.text === 'string') {
        rawContent = json.text;
      } else {
        rawContent = JSON.stringify(messageObj || json);
      }

      if (!rawContent || !rawContent.trim()) {
        return {
          success: false,
          error: 'Empty response content received from Cohere V2 API.',
          statusCode: 502,
        };
      }

      const usage: CohereUsage = {
        input_tokens: json.usage?.billed_units?.input_tokens || json.usage?.input_tokens || 0,
        output_tokens: json.usage?.billed_units?.output_tokens || json.usage?.output_tokens || 0,
      };

      let parsedData: T;
      try {
        let cleaned = rawContent.trim();
        if (cleaned.startsWith('```json')) {
          cleaned = cleaned.replace(/^```json/, '').replace(/```$/, '').trim();
        } else if (cleaned.startsWith('```')) {
          cleaned = cleaned.replace(/^```/, '').replace(/```$/, '').trim();
        }
        parsedData = JSON.parse(cleaned) as T;
      } catch (parseErr) {
        return {
          success: false,
          error: `Failed to parse JSON response from Cohere: ${parseErr instanceof Error ? parseErr.message : 'Invalid JSON'}`,
          rawText: rawContent,
          usage,
          statusCode: 502,
        };
      }

      return {
        success: true,
        data: parsedData,
        rawText: rawContent,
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
    error: lastError?.message || 'Cohere network request failed after multiple retries.',
    statusCode: lastStatus,
  };
}
