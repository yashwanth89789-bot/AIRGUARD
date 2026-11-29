import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractMapsGroundingSources,
  isAuthOrConfigError,
  isFallbackEligibleError,
  isNonRetryableGeminiError,
  isQuotaError,
} from './geminiService';

test('extractMapsGroundingSources deduplicates, extracts snippets, and strips unsafe schemes', () => {
  const sources = extractMapsGroundingSources({
    candidates: [
      {
        groundingMetadata: {
          groundingChunks: [
            {
              maps: {
                title: 'KBR National Park',
                uri: 'https://maps.google.com/?cid=101',
                placeId: 'place-101',
                placeAnswerSources: {
                  reviewSnippets: [
                    'Great shaded walking loop',
                    { content: 'Fresh morning breeze' },
                    { text: 'Should be truncated to 2' },
                  ],
                },
              },
            },
            {
              maps: {
                title: 'KBR National Park Duplicate',
                uri: 'https://maps.google.com/?cid=101',
              },
            },
            {
              maps: {
                title: 'Malicious Link',
                uri: 'javascript:alert(1)',
              },
            },
          ],
        },
      },
    ],
  });

  assert.equal(sources.length, 1);
  assert.equal(sources[0].title, 'KBR National Park');
  assert.equal(sources[0].placeId, 'place-101');
  assert.deepEqual(sources[0].reviewSnippets, ['Great shaded walking loop', 'Fresh morning breeze']);
});

test('Gemini error classifiers distinguish auth, quota, and fallback-eligible transient errors', () => {
  const authErr = new Error('PERMISSION_DENIED (403)');
  assert.equal(isAuthOrConfigError(authErr), true);
  assert.equal(isFallbackEligibleError(authErr), false);
  assert.equal(isNonRetryableGeminiError(authErr), true);

  const quotaErr = new Error('RESOURCE_EXHAUSTED 429');
  assert.equal(isQuotaError(quotaErr), true);
  assert.equal(isFallbackEligibleError(quotaErr), true);
  assert.equal(isNonRetryableGeminiError(quotaErr), true);

  const transientErr = new Error('503 UNAVAILABLE high demand');
  assert.equal(isAuthOrConfigError(transientErr), false);
  assert.equal(isQuotaError(transientErr), false);
  assert.equal(isFallbackEligibleError(transientErr), true);
  assert.equal(isNonRetryableGeminiError(transientErr), false);
});
