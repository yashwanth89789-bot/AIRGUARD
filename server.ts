import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { getCityEnvironmentalSnapshot, listSupportedCities } from './server/envService.ts';
import {
  askCityAssistant,
  exploreGroundedPlaces,
  generateCityVoiceBriefing,
  generateLifestyleRecommendations,
} from './server/geminiService.ts';
import {
  addActivity,
  addFamilyProfile,
  createCommunityReport,
  getActivities,
  getAdoptedRoutines,
  getCommunityData,
  getFamilyProfiles,
  loginOrCreateDemoCitizen,
  loginUser,
  registerUser,
  removeFamilyProfile,
  toggleAdoptedRoutine,
  toggleCampaignMembership,
  upvoteCommunityReport,
  verifySessionToken,
} from './server/store.ts';
import type { GoogleAirQualitySummary, UserAccount } from './src/types/airguard.ts';

const ALLOWED_AQ_TILE_TYPES = new Set([
  'US_AQI',
  'UAQI_RED_GREEN',
  'UAQI_INDIGO_PERSIAN',
  'PM25_INDIGO_PERSIAN',
  'IND_CPCB',
]);

const aqConditionsCache = new Map<string, { expiresAt: number; data: GoogleAirQualitySummary }>();
const aqTileCache = new Map<string, { expiresAt: number; buffer: Buffer }>();

function getGoogleMapsApiKey(): string {
  const candidate =
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    '';
  if (!candidate || candidate === 'MY_GOOGLE_MAPS_API_KEY') return '';
  return candidate;
}

interface AuthedRequest extends Request {
  user?: UserAccount;
}

function attachOptionalUser(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const user = verifySessionToken(token);
    if (user) req.user = user;
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please sign in to save changes.' });
    return;
  }
  next();
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : 'AI service error';
  const errName = err instanceof Error ? err.name : '';
  const statusCode = (err as Error & { statusCode?: number })?.statusCode;
  if (statusCode === 503 || raw.includes('GEMINI_API_KEY')) {
    return { status: 503, message: 'Gemini API key is not configured in Settings > Secrets.' };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    const retryMatch = raw.match(/retry in ([0-9.]+s)/i);
    const retryHint = retryMatch ? ` Retry in ~${retryMatch[1]}.` : '';
    return {
      status: 429,
      message: `Gemini API quota limit reached on the active key.${retryHint} Select a billing-enabled API key in Settings > Secrets to increase quota.`,
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return { status: 503, message: 'AI service is temporarily experiencing high demand. Please retry shortly.' };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return { status: 403, message: 'Gemini API key was rejected. Check Settings > Secrets.' };
  }
  if (
    errName === 'AbortError' ||
    raw.includes('timeout') ||
    raw.includes('Timeout') ||
    raw.includes('timed out') ||
    raw.includes('DEADLINE_EXCEEDED') ||
    raw.includes('aborted')
  ) {
    return { status: 504, message: 'AI service timed out waiting for a response. Please retry.' };
  }
  return { status: 502, message: 'Unable to reach AI service right now. Please try again.' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(attachOptionalUser);

  // Health & Cities
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/cities', (_req, res) => {
    res.json({ cities: listSupportedCities() });
  });

  // Google Maps Platform Client Key & Air Quality Proxy
  app.get('/api/maps/config', (_req, res) => {
    const key = getGoogleMapsApiKey();
    res.json({ browserKey: key });
  });

  app.post('/api/maps/air-quality', async (req, res) => {
    const key = getGoogleMapsApiKey();
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Valid lat and lng coordinates are required.' });
      return;
    }
    if (!key) {
      res.json({ available: false, reason: 'Google Maps API key not configured.' } satisfies GoogleAirQualitySummary);
      return;
    }

    const cacheKey = `${lat.toFixed(2)}:${lng.toFixed(2)}`;
    const cached = aqConditionsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }
    const disabledCache = aqConditionsCache.get('__SERVICE_DISABLED__');
    if (disabledCache && disabledCache.expiresAt > Date.now()) {
      res.json(disabledCache.data);
      return;
    }

    try {
      const aqRes = await fetch(
        `https://airquality.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          },
          body: JSON.stringify({
            universalAqi: true,
            location: { latitude: lat, longitude: lng },
            extraComputations: [
              'HEALTH_RECOMMENDATIONS',
              'DOMINANT_POLLUTANT_CONCENTRATION',
              'POLLUTANT_CONCENTRATION',
              'LOCAL_AQI',
            ],
            languageCode: 'en',
          }),
          signal: AbortSignal.timeout(5000),
        }
      );

      if (aqRes.status === 429) {
        res.status(429).json({
          available: false,
          quotaExceeded: true,
          error: 'RESOURCE_EXHAUSTED',
        });
        return;
      }

      if (!aqRes.ok) {
        const text = await aqRes.text();
        if (text.includes('RESOURCE_EXHAUSTED') || text.includes('OVER_QUERY_LIMIT')) {
          res.status(429).json({ available: false, quotaExceeded: true, error: 'RESOURCE_EXHAUSTED' });
          return;
        }
        const unavailableSummary: GoogleAirQualitySummary = {
          available: false,
          reason: `Air Quality API returned HTTP ${aqRes.status}`,
        };
        if (aqRes.status === 403) {
          aqConditionsCache.set('__SERVICE_DISABLED__', {
            expiresAt: Date.now() + 30 * 60 * 1000,
            data: unavailableSummary,
          });
        }
        res.json(unavailableSummary);
        return;
      }

      const payload = (await aqRes.json()) as {
        dateTime?: string;
        regionCode?: string;
        indexes?: Array<{
          code?: string;
          displayName?: string;
          aqi?: number;
          category?: string;
          dominantPollutant?: string;
        }>;
        healthRecommendations?: {
          generalPopulation?: string;
          sensitiveGroups?: string;
        };
      };

      const uaqiObj = payload.indexes?.find((i) => i.code === 'uaqi') ?? payload.indexes?.[0];
      const localObj = payload.indexes?.find((i) => i.code !== 'uaqi');

      const summary: GoogleAirQualitySummary = {
        available: true,
        dateTime: payload.dateTime,
        regionCode: payload.regionCode,
        uaqi: uaqiObj?.aqi,
        uaqiCategory: uaqiObj?.category,
        localAqi: localObj?.aqi,
        localAqiName: localObj?.displayName,
        dominantPollutant: (localObj?.dominantPollutant || uaqiObj?.dominantPollutant)?.toUpperCase(),
        healthRecommendation: payload.healthRecommendations?.generalPopulation,
      };
      aqConditionsCache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, data: summary });
      res.json(summary);
    } catch {
      res.json({ available: false, reason: 'Air Quality API lookup timed out.' } satisfies GoogleAirQualitySummary);
    }
  });

  app.get('/api/maps/aq-tile/:mapType/:z/:x/:y', async (req, res) => {
    const key = getGoogleMapsApiKey();
    const mapType = String(req.params.mapType || 'US_AQI');
    const z = Number(req.params.z);
    const x = Number(req.params.x);
    const y = Number(req.params.y);

    if (!ALLOWED_AQ_TILE_TYPES.has(mapType)) {
      res.status(400).json({ error: 'Unsupported air quality mapType.' });
      return;
    }
    if (!Number.isInteger(z) || z < 0 || z > 16) {
      res.status(400).json({ error: 'Zoom z must be an integer between 0 and 16.' });
      return;
    }
    const maxCoord = 1 << z;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= maxCoord || y < 0 || y >= maxCoord) {
      res.status(400).json({ error: 'Tile coordinates out of range for zoom level.' });
      return;
    }
    if (!key) {
      res.status(404).end();
      return;
    }

    const tileKey = `${mapType}:${z}:${x}:${y}`;
    const cached = aqTileCache.get(tileKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=900');
      res.send(cached.buffer);
      return;
    }

    try {
      const tileRes = await fetch(
        `https://airquality.googleapis.com/v1/mapTypes/${encodeURIComponent(mapType)}/heatmapTiles/${z}/${x}/${y}?key=${encodeURIComponent(key)}`,
        {
          method: 'GET',
          headers: {
            'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          },
          signal: AbortSignal.timeout(5000),
        }
      );

      if (tileRes.status === 429) {
        res.status(429).json({ error: 'RESOURCE_EXHAUSTED' });
        return;
      }
      if (!tileRes.ok) {
        res.status(404).end();
        return;
      }

      const buffer = Buffer.from(await tileRes.arrayBuffer());
      if (aqTileCache.size > 250) {
        aqTileCache.clear();
      }
      aqTileCache.set(tileKey, { expiresAt: Date.now() + 15 * 60 * 1000, buffer });
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=900');
      res.send(buffer);
    } catch {
      res.status(404).end();
    }
  });

  // Live Environmental Telemetry
  app.get('/api/environment', async (req, res) => {
    try {
      const cityId = typeof req.query.cityId === 'string' ? req.query.cityId : undefined;
      const lat = typeof req.query.lat === 'string' ? Number(req.query.lat) : undefined;
      const lng = typeof req.query.lng === 'string' ? Number(req.query.lng) : undefined;
      const customName = typeof req.query.name === 'string' ? req.query.name : undefined;

      const snapshot = await getCityEnvironmentalSnapshot({
        cityId,
        lat: Number.isFinite(lat) ? lat : undefined,
        lng: Number.isFinite(lng) ? lng : undefined,
        customName,
      });
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Telemetry fetch error' });
    }
  });

  // Authentication Routes
  app.post('/api/auth/register', (req, res) => {
    const { name, email, password, cityId } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters.' });
      return;
    }
    if (typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email address is required.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    try {
      const result = registerUser(name, email, password, typeof cityId === 'string' ? cityId : 'hyderabad');
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      res.status(500).json({ error: 'Unable to create account.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const result = loginUser(email, password);
    if (!result) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    res.json(result);
  });

  app.post('/api/auth/demo', (req, res) => {
    const { cityId } = req.body ?? {};
    const result = loginOrCreateDemoCitizen(typeof cityId === 'string' ? cityId : 'hyderabad');
    res.json(result);
  });

  app.get('/api/auth/me', (req: AuthedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Not signed in' });
      return;
    }
    res.json({ user: req.user });
  });

  // Family Profiles
  app.get('/api/family', (req: AuthedRequest, res) => {
    res.json({
      members: getFamilyProfiles(req.user?.id),
      isPersonalized: Boolean(req.user),
    });
  });

  app.post('/api/family', requireAuth, (req: AuthedRequest, res) => {
    const { name, role, ageGroup, respiratorySensitivity, outdoorWindow, commuteMode, notes } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 1) {
      res.status(400).json({ error: 'Member name is required.' });
      return;
    }
    const allowedRoles = ['Child', 'Elderly', 'Outdoor Worker', 'School Commuter', 'General Adult'];
    const allowedSens = ['Standard', 'Elevated', 'High'];
    const members = addFamilyProfile(req.user!.id, {
      name: name.trim(),
      role: allowedRoles.includes(role) ? role : 'General Adult',
      ageGroup: typeof ageGroup === 'string' && ageGroup.trim() ? ageGroup.trim() : 'Adult',
      respiratorySensitivity: allowedSens.includes(respiratorySensitivity) ? respiratorySensitivity : 'Standard',
      outdoorWindow: typeof outdoorWindow === 'string' && outdoorWindow.trim() ? outdoorWindow.trim() : '07:00 – 08:30',
      commuteMode: typeof commuteMode === 'string' && commuteMode.trim() ? commuteMode.trim() : 'Public Transit',
      notes: typeof notes === 'string' ? notes.trim() : '',
    });
    res.status(201).json({ members });
  });

  app.delete('/api/family/:id', requireAuth, (req: AuthedRequest, res) => {
    const members = removeFamilyProfile(req.user!.id, String(req.params.id));
    res.json({ members });
  });

  // Carbon Receipt Activities & Adopted Routines
  app.get('/api/receipt', (req: AuthedRequest, res) => {
    res.json({
      activities: getActivities(req.user?.id),
      adoptedIds: getAdoptedRoutines(req.user?.id),
      isPersonalized: Boolean(req.user),
    });
  });

  app.post('/api/receipt/activities', requireAuth, (req: AuthedRequest, res) => {
    const { title, category, co2eDeltaKg, assumptionNote } = req.body ?? {};
    if (typeof title !== 'string' || title.trim().length < 3) {
      res.status(400).json({ error: 'Activity description is required.' });
      return;
    }
    const numericDelta = Number(co2eDeltaKg);
    if (!Number.isFinite(numericDelta)) {
      res.status(400).json({ error: 'Valid CO2e kg delta is required.' });
      return;
    }
    const allowedCats = ['Transport', 'Energy', 'Waste', 'Exposure'];
    const activities = addActivity(req.user!.id, {
      title: title.trim(),
      category: allowedCats.includes(category) ? category : 'Transport',
      co2eDeltaKg: Number(numericDelta.toFixed(2)),
      assumptionNote:
        typeof assumptionNote === 'string' && assumptionNote.trim()
          ? assumptionNote.trim()
          : 'User-logged daily decision estimate',
    });
    res.status(201).json({ activities });
  });

  app.post('/api/lifestyle/adopt', requireAuth, (req: AuthedRequest, res) => {
    const { routineId } = req.body ?? {};
    if (typeof routineId !== 'string' || !routineId.trim()) {
      res.status(400).json({ error: 'routineId is required.' });
      return;
    }
    const adoptedIds = toggleAdoptedRoutine(req.user!.id, routineId.trim());
    res.json({ adoptedIds });
  });

  // Community Network
  app.get('/api/community', (req: AuthedRequest, res) => {
    const cityId = typeof req.query.cityId === 'string' ? req.query.cityId : 'hyderabad';
    res.json(getCommunityData(cityId, req.user?.id));
  });

  app.post('/api/community/reports', requireAuth, (req: AuthedRequest, res) => {
    const { cityId, neighborhood, lat, lng, category, severity, description, anonymous } = req.body ?? {};
    if (typeof neighborhood !== 'string' || neighborhood.trim().length < 2) {
      res.status(400).json({ error: 'Neighborhood name is required.' });
      return;
    }
    if (typeof description !== 'string' || description.trim().length < 6) {
      res.status(400).json({ error: 'Observation description must be at least 6 characters.' });
      return;
    }
    const report = createCommunityReport(req.user!, {
      cityId: typeof cityId === 'string' ? cityId : 'hyderabad',
      neighborhood,
      lat: Number.isFinite(Number(lat)) ? Number(lat) : 17.39,
      lng: Number.isFinite(Number(lng)) ? Number(lng) : 78.48,
      category: category || 'Traffic Congestion',
      severity: severity || 'Moderate',
      description,
      anonymous: Boolean(anonymous),
    });
    res.status(201).json({ report });
  });

  app.post('/api/community/reports/:id/upvote', requireAuth, (req, res) => {
    const updated = upvoteCommunityReport(String(req.params.id));
    if (!updated) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    res.json({ report: updated });
  });

  app.post('/api/community/campaigns/:id/toggle', requireAuth, (req: AuthedRequest, res) => {
    const updated = toggleCampaignMembership(req.user!.id, String(req.params.id));
    if (!updated) {
      res.status(404).json({ error: 'Campaign not found.' });
      return;
    }
    res.json({ campaign: updated });
  });

  // GenAI Endpoints (Server-Side @google/genai)
  app.post('/api/ai/briefing', async (req, res) => {
    try {
      const { cityId, lat, lng, customName, force } = req.body ?? {};
      const snapshot = await getCityEnvironmentalSnapshot({
        cityId: typeof cityId === 'string' ? cityId : 'hyderabad',
        lat: Number.isFinite(Number(lat)) ? Number(lat) : undefined,
        lng: Number.isFinite(Number(lng)) ? Number(lng) : undefined,
        customName: typeof customName === 'string' ? customName : undefined,
      });
      const briefing = await generateCityVoiceBriefing(snapshot, Boolean(force));
      res.json(briefing);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/reprogram', async (req: AuthedRequest, res) => {
    try {
      const { cityId, lat, lng } = req.body ?? {};
      const snapshot = await getCityEnvironmentalSnapshot({
        cityId: typeof cityId === 'string' ? cityId : 'hyderabad',
        lat: Number.isFinite(Number(lat)) ? Number(lat) : undefined,
        lng: Number.isFinite(Number(lng)) ? Number(lng) : undefined,
      });
      const family = getFamilyProfiles(req.user?.id);
      const recommendations = await generateLifestyleRecommendations(snapshot, family);
      res.json({ recommendations });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/chat', async (req: AuthedRequest, res) => {
    try {
      const { question, cityId, lat, lng, history } = req.body ?? {};
      if (typeof question !== 'string' || question.trim().length < 2) {
        res.status(400).json({ error: 'Please enter a question.' });
        return;
      }
      const snapshot = await getCityEnvironmentalSnapshot({
        cityId: typeof cityId === 'string' ? cityId : 'hyderabad',
        lat: Number.isFinite(Number(lat)) ? Number(lat) : undefined,
        lng: Number.isFinite(Number(lng)) ? Number(lng) : undefined,
      });
      const family = getFamilyProfiles(req.user?.id);
      const safeHistory = Array.isArray(history) ? history : [];
      const result = await askCityAssistant({
        question: question.trim(),
        snapshot,
        familyProfiles: family,
        history: safeHistory,
      });
      res.json({
        reply: result.reply,
        groundingSources: result.groundingSources,
        answeredAtIso: new Date().toISOString(),
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/explore-places', async (req, res) => {
    try {
      const { query, cityId, lat, lng, customName } = req.body ?? {};
      if (typeof query !== 'string' || query.trim().length < 2) {
        res.status(400).json({ error: 'Please provide a location search query.' });
        return;
      }
      const snapshot = await getCityEnvironmentalSnapshot({
        cityId: typeof cityId === 'string' ? cityId : 'hyderabad',
        lat: Number.isFinite(Number(lat)) ? Number(lat) : undefined,
        lng: Number.isFinite(Number(lng)) ? Number(lng) : undefined,
        customName: typeof customName === 'string' ? customName : undefined,
      });
      const exploration = await exploreGroundedPlaces({
        query: query.trim(),
        snapshot,
      });
      res.json(exploration);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  const isDevLifecycle =
    process.env.npm_lifecycle_event === 'dev' || process.argv.includes('--port');
  const distPath = path.resolve(process.cwd(), 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (!isDevLifecycle && fs.existsSync(path.join(distPath, 'index.html')));
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // HMR is disabled in AI Studio preview; replace @vite/client WebSocket transport with a safe no-op
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (result?.code) {
          const patched = result.code.replace(
            /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
            'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, async send() {} });'
          );
          res.status(200).type('application/javascript').send(patched);
          return;
        }
      } catch {
        // Fall through to Vite middleware on unexpected error
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '1y',
        immutable: true,
      })
    );
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`AIRGUARD AI command server running at http://localhost:${port}`);
    // Pre-warm default city telemetry cache asynchronously right after startup
    void getCityEnvironmentalSnapshot({ cityId: 'hyderabad' }).catch(() => {});
  });
  // Keep Node HTTP keep-alive longer than reverse-proxy/Cloud Run timeouts to avoid 502 socket resets
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
}

startServer().catch((err) => {
  console.error('Failed to start AIRGUARD AI server:', err);
  process.exit(1);
});
