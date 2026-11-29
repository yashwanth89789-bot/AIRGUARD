export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

export function isSafeHttpUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function parseResponseBody<T>(
  status: number,
  ok: boolean,
  rawText: string
): ApiResult<T> {
  let parsed: Record<string, unknown> | null = null;
  if (rawText && rawText.trim().length > 0) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }

  if (ok) {
    if (parsed !== null) {
      return { ok: true, status, data: parsed as unknown as T };
    }
    return {
      ok: false,
      status,
      error: 'Received an unexpected non-JSON response from the server. Please retry.',
    };
  }

  if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
    return { ok: false, status, error: parsed.error };
  }

  if (status === 504 || status === 408) {
    return {
      ok: false,
      status,
      error: 'The AI service took too long to respond (timeout). Please try again.',
    };
  }
  if (status === 502 || status === 503) {
    return {
      ok: false,
      status,
      error: `Service temporarily unavailable (HTTP ${status}). Please retry in a moment.`,
    };
  }
  if (status === 429) {
    return {
      ok: false,
      status,
      error: 'AI rate limit reached. Please retry in a moment.',
    };
  }
  if (status === 401 || status === 403) {
    return {
      ok: false,
      status,
      error: 'Session or preview authorization expired. Reload the page and try again.',
    };
  }

  if (status === 404) {
    return {
      ok: false,
      status,
      error: 'AI backend endpoint (/api/ai) returned HTTP 404. Static shared previews do not run the full-stack server—use the live AI Studio preview or deploy as a full-stack Node service.',
    };
  }

  return {
    ok: false,
    status,
    error: `Request failed (HTTP ${status || 'unknown'}). Please try again.`,
  };
}

export async function postJsonWithRetry<T>(
  url: string,
  body: unknown,
  options?: {
    headers?: Record<string, string>;
    timeoutMs?: number;
    retries?: number;
  }
): Promise<ApiResult<T>> {
  const timeoutMs = options?.timeoutMs ?? 25000;
  const maxAttempts = 1 + Math.max(2, options?.retries ?? 2);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...(options?.headers ?? {}),
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const rawText = await res.text();
      const result = parseResponseBody<T>(res.status, res.ok, rawText);

      const isTransientStatus = res.status === 502 || res.status === 503 || res.status === 504;
      if (!result.ok && isTransientStatus && attempt + 1 < maxAttempts) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }

      return result;
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (attempt + 1 < maxAttempts && !isAbort) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
      return {
        ok: false,
        status: isAbort ? 408 : 0,
        error: isAbort
          ? 'Request timed out waiting for the AI service. Please try again.'
          : 'Unable to reach the server right now. Check your connection or reload the page.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    status: 0,
    error: 'Unable to reach the server right now. Please try again.',
  };
}
