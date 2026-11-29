import { getCityDefinition } from '../data/cities.ts';
import type {
  CityEnvironmentalSnapshot,
  CleanupCampaign,
  CommunityReport,
  FamilyMemberProfile,
  HourlyForecastPoint,
  MonitoringStation,
  PollutantReadings,
  TrackedActivity,
  WeatherConditions,
} from '../types/airguard.ts';
import { buildBaselineCitySnapshot, windDegreesToCardinal } from './environmentalMath.ts';

export const SEEDED_FAMILY_MEMBERS: FamilyMemberProfile[] = [
  {
    id: 'fam-1',
    name: 'Aarav',
    role: 'Child',
    ageGroup: '8 yrs',
    respiratorySensitivity: 'Elevated',
    outdoorWindow: '15:45 – 17:00',
    commuteMode: 'School Bus',
    notes: 'Outdoor sports practice; sensitive during dusty mornings.',
  },
  {
    id: 'fam-2',
    name: 'Lakshmi',
    role: 'Elderly',
    ageGroup: '68 yrs',
    respiratorySensitivity: 'High',
    outdoorWindow: '06:30 – 07:30',
    commuteMode: 'Neighborhood Walk',
    notes: 'Prefers calm morning walks; avoid main arterial roads.',
  },
  {
    id: 'fam-3',
    name: 'Rohan',
    role: 'General Adult',
    ageGroup: '36 yrs',
    respiratorySensitivity: 'Standard',
    outdoorWindow: '08:30 – 09:30',
    commuteMode: 'Metro + Walk',
    notes: 'Commutes along urban transit corridor.',
  },
];

export const SEEDED_ACTIVITIES: TrackedActivity[] = [
  {
    id: 'act-1',
    title: 'Replaced 14 km private car commute with Metro Rail',
    category: 'Transport',
    co2eDeltaKg: -2.11,
    assumptionNote: 'Petrol car 0.192 kg/km minus Metro 0.041 kg/km over 14 km',
    timestampIso: '2026-11-28T08:45:00.000Z',
  },
  {
    id: 'act-2',
    title: 'Shifted AC setpoint +2°C & used ceiling fan circulation',
    category: 'Energy',
    co2eDeltaKg: -1.36,
    assumptionNote: 'Estimated 2.0 kWh saved × 0.68 kg CO2e/kWh grid factor',
    timestampIso: '2026-11-28T11:20:00.000Z',
  },
  {
    id: 'act-3',
    title: 'Kitchen range hood exhaust + induction cooking session',
    category: 'Exposure',
    co2eDeltaKg: -0.45,
    assumptionNote: 'Avoided LPG combustion peak indoor NO2 and 0.45 kg CO2e',
    timestampIso: '2026-11-28T13:10:00.000Z',
  },
  {
    id: 'act-4',
    title: 'Baseline apartment appliance & standby load',
    category: 'Energy',
    co2eDeltaKg: 2.72,
    assumptionNote: '4.0 kWh metered base load × 0.68 kg CO2e/kWh',
    timestampIso: '2026-11-28T14:00:00.000Z',
  },
];

const SEEDED_REPORTS: CommunityReport[] = [
  {
    id: 'rep-1',
    cityId: 'hyderabad',
    neighborhood: 'Madhapur Inner Ring',
    lat: 17.445,
    lng: 78.389,
    category: 'Construction Dust',
    severity: 'High',
    description: 'Uncovered excavation trucks kicking up dense PM10 plumes near metro pillar 1742.',
    anonymous: false,
    authorLabel: 'Meera K.',
    upvotes: 19,
    createdAtIso: '2026-11-28T04:15:00.000Z',
    sourceType: 'CITIZEN_OBSERVATION',
  },
  {
    id: 'rep-2',
    cityId: 'hyderabad',
    neighborhood: 'Sanathnagar Industrial Edge',
    lat: 17.458,
    lng: 78.445,
    category: 'Waste Burning',
    severity: 'Moderate',
    description: 'Early morning dry leaf & packaging smoke accumulation along service lane.',
    anonymous: true,
    authorLabel: 'Anonymous Neighbor',
    upvotes: 14,
    createdAtIso: '2026-11-28T03:40:00.000Z',
    sourceType: 'CITIZEN_OBSERVATION',
  },
  {
    id: 'rep-3',
    cityId: 'hyderabad',
    neighborhood: 'KBR Park Perimeter',
    lat: 17.423,
    lng: 78.421,
    category: 'Clean Corridor',
    severity: 'Low',
    description: 'Noticeably lower dust and steady shade breeze on the west walking loop before 08:00.',
    anonymous: false,
    authorLabel: 'Karthik V.',
    upvotes: 27,
    createdAtIso: '2026-11-28T02:55:00.000Z',
    sourceType: 'CITIZEN_OBSERVATION',
  },
  {
    id: 'rep-4',
    cityId: 'delhi',
    neighborhood: 'Patparganj Crossing',
    lat: 28.636,
    lng: 77.295,
    category: 'Traffic Congestion',
    severity: 'High',
    description: 'Diesel freight bottleneck causing thick exhaust haze at ground level.',
    anonymous: true,
    authorLabel: 'Anonymous Neighbor',
    upvotes: 31,
    createdAtIso: '2026-11-28T04:10:00.000Z',
    sourceType: 'CITIZEN_OBSERVATION',
  },
  {
    id: 'rep-5',
    cityId: 'bengaluru',
    neighborhood: 'HSR Sector 2',
    lat: 12.912,
    lng: 77.641,
    category: 'Clean Corridor',
    severity: 'Low',
    description: 'Neighborhood carpool & shaded cycle lane active cleanly this morning.',
    anonymous: false,
    authorLabel: 'Divya R.',
    upvotes: 11,
    createdAtIso: '2026-11-28T03:20:00.000Z',
    sourceType: 'CITIZEN_OBSERVATION',
  },
];

const SEEDED_CAMPAIGNS: CleanupCampaign[] = [
  {
    id: 'camp-1',
    cityId: 'hyderabad',
    title: 'Zero-Burn Leaf Composting Drive',
    neighborhood: 'Jubilee Hills & Banjara Sector',
    scheduleLabel: 'Sat · 07:30 – 10:00',
    goalSummary: 'Replace neighborhood dry-waste burning with municipal mulch bins across 14 lanes.',
    participants: 48,
    joined: false,
  },
  {
    id: 'camp-2',
    cityId: 'hyderabad',
    title: 'School Zone No-Idling Pledge',
    neighborhood: 'Hitec City & Kondapur',
    scheduleLabel: 'Weekdays · 07:45 – 08:45',
    goalSummary: 'Coordinate carpool drop-offs 200m from school gates to cut child NO2 exposure.',
    participants: 92,
    joined: false,
  },
  {
    id: 'camp-3',
    cityId: 'delhi',
    title: 'Dust-Suppression & Construction Audit',
    neighborhood: 'East Delhi Ward 19',
    scheduleLabel: 'Sun · 08:00 – 11:00',
    goalSummary: 'Document uncovered sand/debris sites and coordinate municipal water misting.',
    participants: 64,
    joined: false,
  },
  {
    id: 'camp-4',
    cityId: 'bengaluru',
    title: 'Outer Ring Carpool & Cycle Escort',
    neighborhood: 'Bellandur – Silk Board',
    scheduleLabel: 'Tue & Thu · 08:15',
    goalSummary: 'Organized commuter bike & shuttle pods replacing solo single-occupant car trips.',
    participants: 71,
    joined: false,
  },
];

function weatherCodeToLabel(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code === 45 || code === 48) return 'Atmospheric Fog / Haze';
  if (code >= 51 && code <= 67) return 'Light Rain / Washout';
  if (code >= 80) return 'Showers';
  return 'Mixed Urban Sky';
}

export function buildDirectOpenMeteoSnapshot(params: {
  cityId: string;
  geo: { lat: number; lng: number; label: string } | null;
  aqData: {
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
  };
  weatherData: {
    current?: {
      temperature_2m?: number;
      relative_humidity_2m?: number;
      wind_speed_10m?: number;
      wind_direction_10m?: number;
      weather_code?: number;
    };
  };
  nowDate?: Date;
}): CityEnvironmentalSnapshot {
  const { cityId, geo, aqData, weatherData } = params;
  const nowDate = params.nowDate ?? new Date();
  const nowIso = nowDate.toISOString();
  const isCustomCoords = Boolean(geo);
  const cityDef = getCityDefinition(cityId);
  const lat = geo ? Number(geo.lat.toFixed(4)) : cityDef.lat;
  const lng = geo ? Number(geo.lng.toFixed(4)) : cityDef.lng;

  const cAq = aqData.current || {};
  const cWeather = weatherData.current || {};

  const pollutants: PollutantReadings = {
    aqi: Math.round(cAq.us_aqi ?? cityDef.baselinePollutants.aqi),
    pm25: Number((cAq.pm2_5 ?? cityDef.baselinePollutants.pm25).toFixed(1)),
    pm10: Number((cAq.pm10 ?? cityDef.baselinePollutants.pm10).toFixed(1)),
    no2: Number((cAq.nitrogen_dioxide ?? cityDef.baselinePollutants.no2).toFixed(1)),
    so2: Number((cAq.sulphur_dioxide ?? cityDef.baselinePollutants.so2).toFixed(1)),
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
  const times = aqData.hourly?.time ?? [];
  const aqis = aqData.hourly?.us_aqi ?? [];
  const pm25s = aqData.hourly?.pm2_5 ?? [];
  const nowMs = nowDate.getTime();
  for (let i = 0; i < times.length && forecast24h.length < 12; i += 2) {
    const tMs = new Date(times[i]).getTime();
    if (tMs >= nowMs - 3600 * 1000) {
      const dt = new Date(times[i]);
      forecast24h.push({
        hourLabel: `${String(dt.getUTCHours()).padStart(2, '0')}:00`,
        isoTime: times[i],
        aqi: Math.round(aqis[i] ?? pollutants.aqi),
        pm25: Number((pm25s[i] ?? pollutants.pm25).toFixed(1)),
      });
    }
  }

  const baseline = buildBaselineCitySnapshot(cityId, nowDate);
  const stations: MonitoringStation[] = isCustomCoords
    ? [
        {
          id: 'GEO-LOCAL',
          name: geo?.label || 'Local Coordinates Sector',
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
    cityName: isCustomCoords ? geo?.label || `GPS (${lat.toFixed(2)}, ${lng.toFixed(2)})` : cityDef.name,
    country: isCustomCoords ? 'Custom Geolocation' : cityDef.country,
    lat,
    lng,
    pollutants,
    weather,
    forecast24h: forecast24h.length >= 6 ? forecast24h : baseline.forecast24h,
    stations,
    hotspots: isCustomCoords ? [] : cityDef.hotspots,
    sourceMode: 'LIVE_OPEN_METEO',
    sourceAttribution: 'Open-Meteo Copernicus Atmospheric & Weather Feeds · CPCB/OpenAQ Station Spatial Model',
    fetchedAtIso: nowIso,
    cacheHit: false,
  };
}

export async function fetchDirectOpenMeteoSnapshot(
  cityId: string,
  geo: { lat: number; lng: number; label: string } | null
): Promise<CityEnvironmentalSnapshot> {
  const cityDef = getCityDefinition(cityId);
  const lat = geo ? Number(geo.lat.toFixed(4)) : cityDef.lat;
  const lng = geo ? Number(geo.lng.toFixed(4)) : cityDef.lng;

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
    fetch(aqUrl.toString(), { signal: AbortSignal.timeout(4000) }),
    fetch(weatherUrl.toString(), { signal: AbortSignal.timeout(4000) }),
  ]);

  if (!aqRes.ok || !weatherRes.ok) {
    throw new Error(`Open-Meteo HTTP ${aqRes.status}/${weatherRes.status}`);
  }

  const [aqData, weatherData] = await Promise.all([aqRes.json(), weatherRes.json()]);
  return buildDirectOpenMeteoSnapshot({ cityId, geo, aqData, weatherData });
}

export function getSeededCommunityForCity(cityId: string): {
  reports: CommunityReport[];
  campaigns: CleanupCampaign[];
} {
  return {
    reports: SEEDED_REPORTS.filter((r) => r.cityId === cityId).map((r) => ({ ...r })),
    campaigns: SEEDED_CAMPAIGNS.filter((c) => c.cityId === cityId).map((c) => ({ ...c })),
  };
}
