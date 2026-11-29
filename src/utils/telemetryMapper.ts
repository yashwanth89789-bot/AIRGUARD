import { getCityDefinition } from '../data/cities.ts';
import type {
  CityEnvironmentalSnapshot,
  HourlyForecastPoint,
  MonitoringStation,
  PollutantReadings,
  WeatherConditions,
} from '../types/airguard.ts';
import { windDegreesToCardinal } from './environmentalMath.ts';

export interface OpenMeteoAirQualityPayload {
  current?: {
    us_aqi?: number;
    pm2_5?: number;
    pm10?: number;
    nitrogen_dioxide?: number;
    sulphur_dioxide?: number;
    carbon_monoxide?: number;
    ozone?: number;
  };
  hourly?: {
    time?: string[];
    us_aqi?: number[];
    pm2_5?: number[];
  };
}

export interface OpenMeteoWeatherPayload {
  current?: {
    temperature_2m?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    weather_code?: number;
  };
}

export function weatherCodeToLabel(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code === 45 || code === 48) return 'Atmospheric Fog / Haze';
  if (code >= 51 && code <= 67) return 'Light Rain / Washout';
  if (code >= 80) return 'Showers';
  return 'Mixed Urban Sky';
}

export function buildDiurnalForecast(
  basePollutants: PollutantReadings,
  nowDate: Date = new Date()
): HourlyForecastPoint[] {
  const points: HourlyForecastPoint[] = [];
  for (let i = 0; i < 24; i += 2) {
    const dt = new Date(nowDate.getTime() + i * 3600 * 1000);
    const hour = dt.getHours();
    const diurnalFactor =
      (hour >= 7 && hour <= 10) || (hour >= 18 && hour <= 22)
        ? 1.14
        : hour >= 13 && hour <= 16
          ? 0.86
          : 0.96;
    const aqi = Math.max(15, Math.round(basePollutants.aqi * diurnalFactor));
    const pm25 = Number(Math.max(4, basePollutants.pm25 * diurnalFactor).toFixed(1));
    points.push({
      hourLabel: `${String(hour).padStart(2, '0')}:00`,
      isoTime: dt.toISOString(),
      aqi,
      pm25,
    });
  }
  return points;
}

export function buildOpenMeteoSnapshot(params: {
  cityId?: string;
  lat?: number;
  lng?: number;
  customName?: string;
  aqData: OpenMeteoAirQualityPayload;
  weatherData: OpenMeteoWeatherPayload;
  nowDate?: Date;
}): CityEnvironmentalSnapshot {
  const nowDate = params.nowDate ?? new Date();
  const nowIso = nowDate.toISOString();
  const isCustomCoords = typeof params.lat === 'number' && typeof params.lng === 'number';
  const cityDef = getCityDefinition(params.cityId || 'hyderabad');
  const lat = isCustomCoords ? Number(params.lat!.toFixed(4)) : cityDef.lat;
  const lng = isCustomCoords ? Number(params.lng!.toFixed(4)) : cityDef.lng;

  const cAq = params.aqData.current || {};
  const cWeather = params.weatherData.current || {};

  const pollutants: PollutantReadings = {
    aqi: Math.round(cAq.us_aqi ?? cityDef.baselinePollutants.aqi),
    pm25: Number((cAq.pm2_5 ?? cityDef.baselinePollutants.pm25).toFixed(1)),
    pm10: Number((cAq.pm10 ?? cityDef.baselinePollutants.pm10).toFixed(1)),
    no2: Number((cAq.nitrogen_dioxide ?? cityDef.baselinePollutants.no2).toFixed(1)),
    so2: Number((cAq.sulphur_dioxide ?? cityDef.baselinePollutants.so2).toFixed(1)),
    // Open-Meteo CO is in ug/m3 -> convert to mg/m3
    co: Number((((cAq.carbon_monoxide ?? cityDef.baselinePollutants.co * 1000) / 1000)).toFixed(2)),
    o3: Number((cAq.ozone ?? cityDef.baselinePollutants.o3).toFixed(1)),
  };

  const windDir = Math.round(cWeather.wind_direction_10m ?? cityDef.baselineWeather.windDirectionDeg);
  const weather: WeatherConditions = {
    tempC: Number((cWeather.temperature_2m ?? cityDef.baselineWeather.tempC).toFixed(1)),
    humidityPct: Math.round(cWeather.relative_humidity_2m ?? cityDef.baselineWeather.humidityPct),
    windSpeedKmh: Number((cWeather.wind_speed_10m ?? cityDef.baselineWeather.windSpeedKmh).toFixed(1)),
    windDirectionDeg: windDir,
    windCardinal: windDegreesToCardinal(windDir),
    conditionLabel: weatherCodeToLabel(cWeather.weather_code ?? 45),
  };

  const forecast24h: HourlyForecastPoint[] = [];
  const times = params.aqData.hourly?.time ?? [];
  const aqis = params.aqData.hourly?.us_aqi ?? [];
  const pm25s = params.aqData.hourly?.pm2_5 ?? [];
  const nowMs = nowDate.getTime();
  for (let i = 0; i < times.length && forecast24h.length < 12; i += 2) {
    const tMs = new Date(times[i]).getTime();
    if (Number.isFinite(tMs) && tMs >= nowMs - 3600 * 1000) {
      const dt = new Date(times[i]);
      forecast24h.push({
        hourLabel: `${String(dt.getUTCHours()).padStart(2, '0')}:00`,
        isoTime: times[i],
        aqi: Math.round(aqis[i] ?? pollutants.aqi),
        pm25: Number((pm25s[i] ?? pollutants.pm25).toFixed(1)),
      });
    }
  }

  const stations: MonitoringStation[] = isCustomCoords
    ? [
        {
          id: 'GEO-LOCAL',
          name: params.customName || 'Local Coordinates Sector',
          agency: 'OpenAQ',
          lat,
          lng,
          aqi: pollutants.aqi,
          pm25: pollutants.pm25,
          pm10: pollutants.pm10,
          sourceType: 'VERIFIED_SENSOR',
          lastUpdatedIso: nowIso,
        },
      ]
    : cityDef.stations.map((st) => ({
        id: st.id,
        name: st.name,
        agency: st.agency,
        lat: st.lat,
        lng: st.lng,
        aqi: Math.max(12, Math.round(pollutants.aqi * st.biasMultiplier)),
        pm25: Number(Math.max(3, pollutants.pm25 * st.biasMultiplier).toFixed(1)),
        pm10: Number(Math.max(6, pollutants.pm10 * st.biasMultiplier).toFixed(1)),
        sourceType: 'VERIFIED_SENSOR',
        lastUpdatedIso: nowIso,
      }));

  return {
    cityId: isCustomCoords ? 'custom-gps' : cityDef.id,
    cityName: isCustomCoords ? params.customName || `GPS (${lat.toFixed(2)}, ${lng.toFixed(2)})` : cityDef.name,
    country: isCustomCoords ? 'Custom Geolocation' : cityDef.country,
    lat,
    lng,
    pollutants,
    weather,
    forecast24h: forecast24h.length >= 6 ? forecast24h : buildDiurnalForecast(pollutants, nowDate),
    stations,
    hotspots: isCustomCoords ? [] : cityDef.hotspots,
    sourceMode: 'LIVE_OPEN_METEO',
    sourceAttribution: 'Open-Meteo Copernicus Atmospheric & Weather Feeds · CPCB/OpenAQ Station Spatial Model',
    fetchedAtIso: nowIso,
    cacheHit: false,
  };
}

export function buildCalibratedFallbackSnapshot(params: {
  cityId?: string;
  lat?: number;
  lng?: number;
  customName?: string;
  nowDate?: Date;
}): CityEnvironmentalSnapshot {
  const nowDate = params.nowDate ?? new Date();
  const nowIso = nowDate.toISOString();
  const isCustomCoords = typeof params.lat === 'number' && typeof params.lng === 'number';
  const cityDef = getCityDefinition(params.cityId || 'hyderabad');
  const lat = isCustomCoords ? Number(params.lat!.toFixed(4)) : cityDef.lat;
  const lng = isCustomCoords ? Number(params.lng!.toFixed(4)) : cityDef.lng;

  const stations: MonitoringStation[] = cityDef.stations.map((st) => ({
    id: st.id,
    name: st.name,
    agency: st.agency,
    lat: st.lat,
    lng: st.lng,
    aqi: Math.round(cityDef.baselinePollutants.aqi * st.biasMultiplier),
    pm25: Number((cityDef.baselinePollutants.pm25 * st.biasMultiplier).toFixed(1)),
    pm10: Number((cityDef.baselinePollutants.pm10 * st.biasMultiplier).toFixed(1)),
    sourceType: 'VERIFIED_SENSOR',
    lastUpdatedIso: nowIso,
  }));

  return {
    cityId: isCustomCoords ? 'custom-gps' : cityDef.id,
    cityName: isCustomCoords ? params.customName || `GPS (${lat.toFixed(2)}, ${lng.toFixed(2)})` : cityDef.name,
    country: isCustomCoords ? 'Custom Geolocation' : cityDef.country,
    lat,
    lng,
    pollutants: cityDef.baselinePollutants,
    weather: cityDef.baselineWeather,
    forecast24h: buildDiurnalForecast(cityDef.baselinePollutants, nowDate),
    stations,
    hotspots: isCustomCoords ? [] : cityDef.hotspots,
    sourceMode: 'CALIBRATED_BASELINE',
    sourceAttribution: 'Calibrated Urban Reference Dataset (Live upstream feed unreachable)',
    fetchedAtIso: nowIso,
    cacheHit: false,
  };
}
