import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeHttpUrl, parseResponseBody, postJsonWithRetry } from './apiClient';

test('parseResponseBody parses successful JSON payloads', () => {
  const result = parseResponseBody<{ reply: string }>(200, true, '{"reply":"Stay indoors."}');
  assert.equal(result.ok, true);
  assert.equal(result.data?.reply, 'Stay indoors.');
});

test('parseResponseBody extracts structured server error messages', () => {
  const result = parseResponseBody(429, false, '{"error":"AI rate limit reached."}');
  assert.equal(result.ok, false);
  assert.equal(result.status, 429);
  assert.equal(result.error, 'AI rate limit reached.');
});

test('parseResponseBody handles non-JSON HTML 502/504 gateway responses gracefully', () => {
  const timeoutRes = parseResponseBody(504, false, '<html><body>504 Gateway Timeout</body></html>');
  assert.equal(timeoutRes.ok, false);
  assert.match(timeoutRes.error || '', /timeout/i);

  const gatewayRes = parseResponseBody(502, false, '<html><body>Bad Gateway</body></html>');
  assert.equal(gatewayRes.ok, false);
  assert.match(gatewayRes.error || '', /502/);
});

test('parseResponseBody guards against unexpected HTML on 200 OK', () => {
  const htmlOn200 = parseResponseBody(200, true, '<!doctype html><html></html>');
  assert.equal(htmlOn200.ok, false);
  assert.match(htmlOn200.error || '', /non-JSON/i);
});

test('parseResponseBody reports clear backend error on HTML 404', () => {
  const notFoundRes = parseResponseBody(404, false, '<html><title>404 Page not found</title></html>');
  assert.equal(notFoundRes.ok, false);
  assert.equal(notFoundRes.status, 404);
  assert.match(notFoundRes.error || '', /HTTP 404/);
});

test('postJsonWithRetry recovers after transient network failure', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    if (calls === 1) {
      throw new TypeError('Failed to fetch');
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const result = await postJsonWithRetry<{ ok: boolean }>('/api/ai/test', { a: 1 }, { retries: 1 });
    assert.equal(calls, 2);
    assert.equal(result.ok, true);
    assert.equal(result.data?.ok, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('isSafeHttpUrl allows http/https URLs and blocks unsafe schemes', () => {
  assert.equal(isSafeHttpUrl('https://maps.google.com/?cid=123'), true);
  assert.equal(isSafeHttpUrl('http://localhost:3000/test'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('not-a-url'), false);
  assert.equal(isSafeHttpUrl(undefined), false);
});
