import { CITY_CATALOG, getCityDefinition } from '../src/data/cities.ts';
import type { CityEnvironmentalSnapshot } from '../src/types/airguard.ts';
import {
  buildCalibratedFallbackSnapshot,
  buildOpenMeteoSnapshot,
  type OpenMeteoAirQualityPayload,
  type OpenMeteoWeatherPayload,
} from '../src/utils/telemetryMapper.ts';

interface CachedSnapshot {
  expiresAt: number;
  data: CityEnvironmentalSnapshot;
}

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes TTL cache
const envCache = new Map<string, CachedSnapshot>();
const inFlightRequests = new Map<string, Promise<CityEnvironmentalSnapshot>>();

export async function getCityEnvironmentalSnapshot(options: {
  cityId?: string;
  lat?: number;
  lng?: number;
  customName?: string;
}): Promise<CityEnvironmentalSnapshot> {
  const isCustomCoords = typeof options.lat === 'number' && typeof options.lng === 'number';
  const cityDef = getCityDefinition(options.cityId || 'hyderabad');
  const lat = isCustomCoords ? Number(options.lat!.toFixed(4)) : cityDef.lat;
  const lng = isCustomCoords ? Number(options.lng!.toFixed(4)) : cityDef.lng;
  const cacheKey = isCustomCoords ? `geo:${lat}:${lng}` : `city:${cityDef.id}`;

  const cached = envCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.data, cacheHit: true };
  }

  const existingFlight = inFlightRequests.get(cacheKey);
  if (existingFlight) {
    return existingFlight;
  }

  const work = (async (): Promise<CityEnvironmentalSnapshot> => {
    try {
      const aqUrl = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
      aqUrl.searchParams.set('latitude', String(lat));
      aqUrl.searchParams.set('longitude', String(lng));
      aqUrl.searchParams.set(
        'current',
        'us_aqi,pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone'
      );
      aqUrl.searchParams.set('hourly', 'us_aqi,pm2_5');
      aqUrl.searchParams.set('forecast_days', '2');

      const weatherUrl = new URL('https://api.open-meteo.com/v1/forecast');
      weatherUrl.searchParams.set('latitude', String(lat));
      weatherUrl.searchParams.set('longitude', String(lng));
      weatherUrl.searchParams.set(
        'current',
        'temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code'
      );

      const [aqRes, weatherRes] = await Promise.all([
        fetch(aqUrl.toString(), { signal: AbortSignal.timeout(2500) }),
        fetch(weatherUrl.toString(), { signal: AbortSignal.timeout(2500) }),
      ]);

      if (!aqRes.ok || !weatherRes.ok) {
        throw new Error(`Open-Meteo HTTP ${aqRes.status}/${weatherRes.status}`);
      }

      const [aqData, weatherData] = (await Promise.all([
        aqRes.json(),
        weatherRes.json(),
      ])) as [OpenMeteoAirQualityPayload, OpenMeteoWeatherPayload];

      const snapshot = buildOpenMeteoSnapshot({
        cityId: options.cityId,
        lat: isCustomCoords ? lat : undefined,
        lng: isCustomCoords ? lng : undefined,
        customName: options.customName,
        aqData,
        weatherData,
      });

      envCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: snapshot });
      return snapshot;
    } catch {
      const fallback = buildCalibratedFallbackSnapshot({
        cityId: options.cityId,
        lat: isCustomCoords ? lat : undefined,
        lng: isCustomCoords ? lng : undefined,
        customName: options.customName,
      });
      envCache.set(cacheKey, { expiresAt: Date.now() + 60 * 1000, data: fallback });
      return fallback;
    }
  })();

  inFlightRequests.set(cacheKey, work);
  try {
    return await work;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}

export function listSupportedCities() {
  return CITY_CATALOG.map((c) => ({
    id: c.id,
    name: c.name,
    country: c.country,
    lat: c.lat,
    lng: c.lng,
  }));
}
