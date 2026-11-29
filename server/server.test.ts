import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { AddressInfo } from 'net';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'airguard-http-'));
process.env.AIRGUARD_STORE_PATH = path.join(tmpDir, 'http-store.json');

const { createApp } = await import('../server.ts');
const app = await createApp({ attachFrontend: false });
const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});
const port = (server.address() as AddressInfo).port;
const baseUrl = `http://127.0.0.1:${port}`;

test.after(() => {
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('HTTP server sets security headers and exposes /api/health and /api/cities', async () => {
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(healthRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(healthRes.headers.get('x-powered-by'), null);
  const healthData = (await healthRes.json()) as { ok: boolean };
  assert.equal(healthData.ok, true);

  const citiesRes = await fetch(`${baseUrl}/api/cities`);
  assert.equal(citiesRes.status, 200);
  const citiesData = (await citiesRes.json()) as { cities: Array<{ id: string }> };
  assert.ok(citiesData.cities.length >= 4);
});

test('HTTP protected mutations require valid bearer authentication', async () => {
  const famRes = await fetch(`${baseUrl}/api/family`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test Child' }),
  });
  assert.equal(famRes.status, 401);

  const repRes = await fetch(`${baseUrl}/api/community/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ neighborhood: 'Zone 1', description: 'Heavy dust cloud observed' }),
  });
  assert.equal(repRes.status, 401);
});

test('HTTP routes reject malformed coordinates, invalid community categories, and oversized AI inputs', async () => {
  const demoRes = await fetch(`${baseUrl}/api/auth/demo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cityId: 'hyderabad' }),
  });
  assert.equal(demoRes.status, 200);
  const demoData = (await demoRes.json()) as { token: string };
  assert.ok(demoData.token);

  const badEnv = await fetch(`${baseUrl}/api/environment?lat=120&lng=78`);
  assert.equal(badEnv.status, 400);

  const badTile = await fetch(`${baseUrl}/api/maps/aq-tile/INVALID_LAYER/2/0/0`);
  assert.equal(badTile.status, 400);

  const badReport = await fetch(`${baseUrl}/api/community/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${demoData.token}`,
    },
    body: JSON.stringify({
      neighborhood: 'Test Sector',
      description: 'Valid description length',
      category: 'NotAllowed',
      severity: 'Moderate',
    }),
  });
  assert.equal(badReport.status, 400);

  const badChat = await fetch(`${baseUrl}/api/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: 'x'.repeat(1200) }),
  });
  assert.equal(badChat.status, 400);

  const unknownApi = await fetch(`${baseUrl}/api/does-not-exist`);
  assert.equal(unknownApi.status, 404);
  const unknownData = (await unknownApi.json()) as { error: string };
  assert.match(unknownData.error, /not found/i);
});
