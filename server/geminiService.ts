import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentConfig,
  type GenerateContentResponse,
  type Schema,
  type Tool,
  type ToolConfig,
} from '@google/genai';
import type {
  CityEnvironmentalSnapshot,
  CityVoiceBriefing,
  FamilyMemberProfile,
  GroundedPlaceExploration,
  GroundingPlaceSource,
  LifestyleRecommendation,
} from '../src/types/airguard.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('GEMINI_API_KEY is not configured in server secrets.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 20000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const BRIEFING_TTL_MS = 30 * 60 * 1000;
const COOLDOWN_TTL_MS = 5 * 60 * 1000;
const briefingCache = new Map<string, { expiresAt: number; data: CityVoiceBriefing }>();
const inFlightBriefings = new Map<string, Promise<CityVoiceBriefing>>();
const placesCache = new Map<string, { expiresAt: number; data: GroundedPlaceExploration }>();
const inFlightPlaces = new Map<string, Promise<GroundedPlaceExploration>>();
const reprogramCache = new Map<string, { expiresAt: number; data: LifestyleRecommendation[] }>();

let primaryModelCooldownUntil = 0;
let mapsToolCooldownUntil = 0;

export function isAuthOrConfigError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : '';
  return (
    raw.includes('GEMINI_API_KEY') ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('403')
  );
}

export function isQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : '';
  return raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED');
}

export function isFallbackEligibleError(err: unknown): boolean {
  if (isAuthOrConfigError(err)) return false;
  const raw = err instanceof Error ? err.message : '';
  const name = err instanceof Error ? err.name : '';
  return (
    isQuotaError(err) ||
    raw.includes('404') ||
    raw.includes('NOT_FOUND') ||
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('high demand') ||
    raw.includes('timeout') ||
    raw.includes('Timeout') ||
    raw.includes('timed out') ||
    raw.includes('aborted') ||
    raw.includes('DEADLINE_EXCEEDED') ||
    raw.includes('fetch failed') ||
    name === 'AbortError'
  );
}

export function isNonRetryableGeminiError(err: unknown): boolean {
  return isAuthOrConfigError(err) || isQuotaError(err);
}

function isSafeHttpUri(rawUri: string): boolean {
  try {
    const parsed = new URL(rawUri);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function generateWithModelFallback(
  ai: GoogleGenAI,
  params: {
    contents: string;
    systemInstruction?: string;
    responseMimeType?: string;
    responseSchema?: Schema;
    tools?: Tool[];
    toolConfig?: ToolConfig;
  }
): Promise<GenerateContentResponse> {
  const buildConfig = (model: string): GenerateContentConfig => {
    const cfg: GenerateContentConfig = {};
    if (model === 'gemini-4-hydrogen') {
      cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }
    if (params.systemInstruction) cfg.systemInstruction = params.systemInstruction;
    if (params.responseMimeType) cfg.responseMimeType = params.responseMimeType;
    if (params.responseSchema) cfg.responseSchema = params.responseSchema;
    if (params.tools) cfg.tools = params.tools;
    if (params.toolConfig) cfg.toolConfig = params.toolConfig;
    return cfg;
  };

  if (Date.now() < primaryModelCooldownUntil) {
    return await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: params.contents,
      config: buildConfig('gemini-3.1-flash-lite'),
    });
  }

  try {
    return await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: params.contents,
      config: buildConfig('gemini-4-hydrogen'),
    });
  } catch (err) {
    if (!isFallbackEligibleError(err)) {
      throw err;
    }
    primaryModelCooldownUntil = Date.now() + COOLDOWN_TTL_MS;
    // Fallback to gemini-3.1-flash-lite if gemini-4-hydrogen hits quota, high demand, or timeout
    return await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: params.contents,
      config: buildConfig('gemini-3.1-flash-lite'),
    });
  }
}

export async function generateCityVoiceBriefing(
  snapshot: CityEnvironmentalSnapshot,
  forceRefresh = false
): Promise<CityVoiceBriefing> {
  const cacheKey = snapshot.cityId;
  if (!forceRefresh) {
    const cached = briefingCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
  }

  const existing = inFlightBriefings.get(cacheKey);
  if (existing) {
    return existing;
  }

  const work = (async (): Promise<CityVoiceBriefing> => {
    const ai = getGeminiClient();

  const prompt = `Generate today's environmental survival briefing in the first-person voice of the city "${snapshot.cityName}, ${snapshot.country}".
Live atmospheric telemetry:
- US AQI: ${snapshot.pollutants.aqi}
- PM2.5: ${snapshot.pollutants.pm25} ug/m3, PM10: ${snapshot.pollutants.pm10} ug/m3
- NO2: ${snapshot.pollutants.no2} ug/m3, SO2: ${snapshot.pollutants.so2} ug/m3, CO: ${snapshot.pollutants.co} mg/m3, O3: ${snapshot.pollutants.o3} ug/m3
- Weather: ${snapshot.weather.tempC}°C, ${snapshot.weather.humidityPct}% humidity, Wind ${snapshot.weather.windSpeedKmh} km/h from ${snapshot.weather.windCardinal} (${snapshot.weather.conditionLabel})
- Known hotspots: ${snapshot.hotspots.map((h) => `${h.name} (${h.cause})`).join('; ') || 'Urban arterial corridors'}

Address these 5 questions clearly, concisely, and scientifically:
1. Greeting in the voice of the city (under 22 words).
2. What is happening in the atmosphere right now (concise 2 sentences)?
3. Why is it happening (wind, inversion, traffic, dust, humidity)?
4. Who is most exposed today?
5. What should families do today (3 short concrete actions) and which everyday choices improve the situation (3 short concrete choices)?
Never diagnose medical conditions or claim indoor plants remove PM2.5.`;

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await generateWithModelFallback(ai, {
        contents: prompt,
        systemInstruction:
          'You are AIRGUARD City Voice, an atmospheric scientist speaking calmly and concisely as the living city. Be accurate, non-alarmist, and practical.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            greeting: { type: Type.STRING },
            atmosphereSummary: { type: Type.STRING },
            causeExplanation: { type: Type.STRING },
            vulnerableGroups: { type: Type.STRING },
            familyActionPlan: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            everydayChoices: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            'greeting',
            'atmosphereSummary',
            'causeExplanation',
            'vulnerableGroups',
            'familyActionPlan',
            'everydayChoices',
          ],
        },
      });

      const rawText = (response.text ?? '{}')
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/```$/i, '')
        .trim();
      const parsed = JSON.parse(rawText) as Omit<
        CityVoiceBriefing,
        'cityId' | 'cityName' | 'generatedAtIso' | 'source'
      >;

      const result: CityVoiceBriefing = {
        cityId: snapshot.cityId,
        cityName: snapshot.cityName,
        generatedAtIso: new Date().toISOString(),
        source: 'GEMINI_AI',
        greeting: parsed.greeting,
        atmosphereSummary: parsed.atmosphereSummary,
        causeExplanation: parsed.causeExplanation,
        vulnerableGroups: parsed.vulnerableGroups,
        familyActionPlan: parsed.familyActionPlan ?? [],
        everydayChoices: parsed.everydayChoices ?? [],
      };
      briefingCache.set(cacheKey, { expiresAt: Date.now() + BRIEFING_TTL_MS, data: result });
      return result;
    } catch (err) {
      lastErr = err;
      if (isNonRetryableGeminiError(err)) {
        throw err;
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  throw lastErr;
  })();

  inFlightBriefings.set(cacheKey, work);
  try {
    return await work;
  } finally {
    inFlightBriefings.delete(cacheKey);
  }
}

export async function generateLifestyleRecommendations(
  snapshot: CityEnvironmentalSnapshot,
  familyProfiles: FamilyMemberProfile[]
): Promise<LifestyleRecommendation[]> {
  const familyKey = familyProfiles.map((m) => `${m.role}:${m.respiratorySensitivity}:${m.commuteMode}`).join('|');
  const cacheKey = `${snapshot.cityId}:${familyKey}`;
  const cached = reprogramCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const ai = getGeminiClient();

  const prompt = `Create 4 hyper-practical low-emission daily lifestyle changes tailored for a household in ${snapshot.cityName} today.
Conditions: AQI ${snapshot.pollutants.aqi}, PM2.5 ${snapshot.pollutants.pm25} ug/m3, NO2 ${snapshot.pollutants.no2} ug/m3, Temp ${snapshot.weather.tempC}°C, Wind ${snapshot.weather.windSpeedKmh} km/h.
Household members: ${familyProfiles.map((m) => `${m.role} (${m.commuteMode}, sensitivity: ${m.respiratorySensitivity})`).join(', ')}.

Cover categories: Commute, Energy, Outdoor Timing, Cooking & Shopping.
Each recommendation MUST include all 5 required dimensions:
1. whatToChange
2. whyItMatters
3. environmentalImpact
4. householdBenefit
5. difficultyAndCost (e.g., "Low effort · Zero cost")
And realistic estimatedCo2eKgPerMonth (number).`;

  const response = await generateWithModelFallback(ai, {
    contents: prompt,
    systemInstruction:
      'You are an urban sustainability strategist. Return realistic, evidence-based household routines with honest impact estimates.',
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          category: { type: Type.STRING },
          title: { type: Type.STRING },
          whatToChange: { type: Type.STRING },
          whyItMatters: { type: Type.STRING },
          environmentalImpact: { type: Type.STRING },
          householdBenefit: { type: Type.STRING },
          difficultyAndCost: { type: Type.STRING },
          estimatedCo2eKgPerMonth: { type: Type.NUMBER },
        },
        required: [
          'id',
          'category',
          'title',
          'whatToChange',
          'whyItMatters',
          'environmentalImpact',
          'householdBenefit',
          'difficultyAndCost',
          'estimatedCo2eKgPerMonth',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '[]').trim()) as LifestyleRecommendation[];
  if (parsed.length > 0) {
    reprogramCache.set(cacheKey, { expiresAt: Date.now() + 15 * 60 * 1000, data: parsed });
  }
  return parsed;
}

export interface GroundingResponseShape {
  candidates?: Array<{
    groundingMetadata?: {
      groundingChunks?: Array<{
        maps?: {
          uri?: string;
          title?: string;
          placeId?: string;
          placeAnswerSources?: {
            reviewSnippets?: Array<{ content?: string; text?: string } | string>;
          };
        };
      }>;
    };
  }>;
}

export function extractMapsGroundingSources(response: GroundingResponseShape): GroundingPlaceSource[] {
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: GroundingPlaceSource[] = [];

  for (const chunk of chunks) {
    const maps = chunk.maps;
    if (!maps?.uri || !isSafeHttpUri(maps.uri)) continue;
    if (seen.has(maps.uri)) continue;
    seen.add(maps.uri);

    const snippets = (maps.placeAnswerSources?.reviewSnippets ?? [])
      .map((s) => {
        if (typeof s === 'string') return s;
        return s.content || s.text || '';
      })
      .filter((s) => s.trim().length > 0)
      .slice(0, 2);

    sources.push({
      title: maps.title || 'View on Google Maps',
      uri: maps.uri,
      placeId: maps.placeId,
      reviewSnippets: snippets.length > 0 ? snippets : undefined,
    });
  }

  return sources;
}

export async function askCityAssistant(params: {
  question: string;
  snapshot: CityEnvironmentalSnapshot;
  familyProfiles: FamilyMemberProfile[];
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<{ reply: string; groundingSources: GroundingPlaceSource[] }> {
  const ai = getGeminiClient();
  const { question, snapshot, familyProfiles, history } = params;

  const knowledgeContext = `
ACTIVE LOCATION TELEMETRY (${snapshot.cityName}, ${snapshot.country}, coords: ${snapshot.lat}, ${snapshot.lng}):
- Source Mode: ${snapshot.sourceMode} (${snapshot.sourceAttribution})
- Timestamp: ${snapshot.fetchedAtIso}
- AQI: ${snapshot.pollutants.aqi}, PM2.5: ${snapshot.pollutants.pm25} ug/m3, PM10: ${snapshot.pollutants.pm10} ug/m3
- NO2: ${snapshot.pollutants.no2} ug/m3, SO2: ${snapshot.pollutants.so2} ug/m3, CO: ${snapshot.pollutants.co} mg/m3, O3: ${snapshot.pollutants.o3} ug/m3
- Weather: ${snapshot.weather.tempC}°C, RH ${snapshot.weather.humidityPct}%, Wind ${snapshot.weather.windSpeedKmh} km/h ${snapshot.weather.windCardinal} (${snapshot.weather.conditionLabel})
- Local Hotspots: ${snapshot.hotspots.map((h) => `${h.name}: ${h.cause}`).join(' | ') || 'General urban corridors'}
- Household Profiles: ${familyProfiles.map((m) => `${m.name} (${m.role}, ${m.respiratorySensitivity} sensitivity, commute: ${m.commuteMode})`).join('; ')}

SCIENTIFIC & SAFETY GUARDRAILS:
1. Ground every answer in the exact telemetry numbers above.
2. When the user asks about local places, parks, transit, routes, or clinics, use the Google Maps tool grounded near (${snapshot.lat}, ${snapshot.lng}).
3. Never claim ordinary indoor plants meaningfully remove dangerous PM2.5 concentrations.
4. Never diagnose medical conditions or replace physician advice; use cautious, evidence-based guidance.
5. Distinguish household carbon reductions from citywide AQI changes (never claim one person's trip change measurably drops city AQI).
6. Keep answers structured, concise (under 200 words unless asked for detail), and immediately actionable.`;

  const recentHistory = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'AIRGUARD'}: ${m.content}`)
    .join('\n');

  const contents = `${recentHistory ? `Prior context:\n${recentHistory}\n\n` : ''}User question: ${question}`;
  const systemInstruction = `You are AIRGUARD AI, an autonomous environmental survival intelligence combining atmospheric science, indoor air defense, family protection, and low-emission lifestyle strategy.\n${knowledgeContext}`;
  const needsMapsGrounding =
    /(park|route|transit|metro|bus|rail|station|clinic|hospital|near|where|corridor|zone|place|map|lake|green)/i.test(
      question
    );

  if (needsMapsGrounding && Date.now() >= mapsToolCooldownUntil) {
    try {
      const response = await generateWithModelFallback(ai, {
        contents,
        systemInstruction,
        tools: [{ googleMaps: {} }],
        toolConfig: {
          retrievalConfig: {
            latLng: {
              latitude: snapshot.lat,
              longitude: snapshot.lng,
            },
          },
        },
      });

      return {
        reply: (response.text ?? 'Unable to generate a response right now.').trim(),
        groundingSources: extractMapsGroundingSources(response as GroundingResponseShape),
      };
    } catch (err) {
      if (isAuthOrConfigError(err)) {
        throw err;
      }
      if (isQuotaError(err)) {
        mapsToolCooldownUntil = Date.now() + COOLDOWN_TTL_MS;
      }
      // Fall through to fast telemetry-grounded Gemini response if Google Maps tool is rate-limited or unavailable
    }
  }

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await generateWithModelFallback(ai, {
        contents,
        systemInstruction,
      });
      return {
        reply: (response.text ?? 'Unable to generate a response right now.').trim(),
        groundingSources: [],
      };
    } catch (err) {
      lastErr = err;
      if (isNonRetryableGeminiError(err)) {
        throw err;
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  throw lastErr;
}

export async function exploreGroundedPlaces(params: {
  query: string;
  snapshot: CityEnvironmentalSnapshot;
}): Promise<GroundedPlaceExploration> {
  const { query, snapshot } = params;
  const cacheKey = `${snapshot.cityId}:${snapshot.lat.toFixed(2)}:${snapshot.lng.toFixed(2)}:${query.trim().toLowerCase()}`;
  const cached = placesCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const existing = inFlightPlaces.get(cacheKey);
  if (existing) {
    return existing;
  }

  const work = (async (): Promise<GroundedPlaceExploration> => {
    const ai = getGeminiClient();

    const prompt = `Find relevant real-world locations in ${snapshot.cityName}, ${snapshot.country} (around latitude ${snapshot.lat}, longitude ${snapshot.lng}) for the environmental survival request: "${query}".
Current conditions: AQI ${snapshot.pollutants.aqi}, PM2.5 ${snapshot.pollutants.pm25} ug/m3, Wind ${snapshot.weather.windSpeedKmh} km/h ${snapshot.weather.windCardinal}.

Provide a concise, practical overview (3-5 bullet points or short paragraphs) explaining how these real places fit today's air quality conditions (for example: lower-exposure green breathing zones, low-emission transit hubs, or nearby medical/respiratory facilities if requested). Do not invent coordinates or place names—rely strictly on Google Maps grounding results.`;

    const runTelemetryPlaceFallback = async (): Promise<GroundedPlaceExploration> => {
      const fallbackPrompt = `Provide practical environmental survival guidance for "${query}" in ${snapshot.cityName}, ${snapshot.country} (around ${snapshot.lat.toFixed(3)}, ${snapshot.lng.toFixed(3)}).
Current conditions: AQI ${snapshot.pollutants.aqi}, PM2.5 ${snapshot.pollutants.pm25} ug/m3, Wind ${snapshot.weather.windSpeedKmh} km/h ${snapshot.weather.windCardinal}.
Known monitoring sectors: ${snapshot.stations.map((s) => `${s.name} (AQI ${s.aqi})`).join(', ')}.
Known pollution hotspots to avoid: ${snapshot.hotspots.map((h) => h.name).join(', ') || 'High-traffic arterial roads'}.
Give 3-4 concise, practical recommendations referencing safer sector types (e.g., windward green corridors, rail/metro transit, indoor filtered clinics) without inventing unverified street addresses.`;
      const fallbackRes = await generateWithModelFallback(ai, {
        contents: fallbackPrompt,
        systemInstruction:
          'You are AIRGUARD Geospatial Intelligence. Provide concise, evidence-based location strategy using the supplied atmospheric telemetry and station readings without fabricating specific venue addresses.',
      });
      const result: GroundedPlaceExploration = {
        query,
        summary: (fallbackRes.text ?? 'No location guidance available right now.').trim(),
        groundingSources: [],
        answeredAtIso: new Date().toISOString(),
      };
      placesCache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, data: result });
      return result;
    };

    if (Date.now() < mapsToolCooldownUntil) {
      return runTelemetryPlaceFallback();
    }

    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await generateWithModelFallback(ai, {
          contents: prompt,
          systemInstruction:
            'You are AIRGUARD Geospatial Intelligence. Always ground local place recommendations via Google Maps near the provided coordinates and tailor advice to current AQI and wind conditions.',
          tools: [{ googleMaps: {} }],
          toolConfig: {
            retrievalConfig: {
              latLng: {
                latitude: snapshot.lat,
                longitude: snapshot.lng,
              },
            },
          },
        });

        const result: GroundedPlaceExploration = {
          query,
          summary: (response.text ?? 'No grounded locations found for this query.').trim(),
          groundingSources: extractMapsGroundingSources(response as GroundingResponseShape),
          answeredAtIso: new Date().toISOString(),
        };
        placesCache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, data: result });
        return result;
      } catch (err) {
        lastErr = err;
        if (isAuthOrConfigError(err)) {
          throw err;
        }
        // If Google Maps grounding tool quota/feature is unavailable on the key, remember cooldown & fall back cleanly
        if (isFallbackEligibleError(err)) {
          if (isQuotaError(err)) {
            mapsToolCooldownUntil = Date.now() + COOLDOWN_TTL_MS;
          }
          return runTelemetryPlaceFallback();
        }
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 400));
        }
      }
    }
    throw lastErr;
  })();

  inFlightPlaces.set(cacheKey, work);
  try {
    return await work;
  } finally {
    inFlightPlaces.delete(cacheKey);
  }
}

