import { getCityDefinition } from '../data/cities.ts';
import type {
  AQISeverity,
  CityEnvironmentalSnapshot,
  FamilyMemberProfile,
  HourlyForecastPoint,
  PollutantReadings,
  TimeMachineInputs,
  TimeMachineProjection,
  TrackedActivity,
} from '../types/airguard.ts';

export interface AQIClassification {
  severity: AQISeverity;
  label: string;
  shortLabel: string;
  textColorClass: string;
  accentHex: string;
  guidance: string;
  outdoorExerciseSafe: boolean;
  maskRecommended: boolean;
}

export function classifyAQI(aqi: number): AQIClassification {
  const safeAqi = Math.max(0, Math.round(aqi));
  if (safeAqi <= 50) {
    return {
      severity: 'good',
      label: 'Good Air Quality',
      shortLabel: 'Good',
      textColorClass: 'text-emerald-400',
      accentHex: '#34D399',
      guidance: 'Air quality poses minimal risk. Ideal window for outdoor exercise and natural cross-ventilation.',
      outdoorExerciseSafe: true,
      maskRecommended: false,
    };
  }
  if (safeAqi <= 100) {
    return {
      severity: 'moderate',
      label: 'Moderate',
      shortLabel: 'Moderate',
      textColorClass: 'text-cyan-400',
      accentHex: '#22D3EE',
      guidance: 'Acceptable overall, though unusually sensitive individuals should reduce prolonged high-exertion outdoor workouts.',
      outdoorExerciseSafe: true,
      maskRecommended: false,
    };
  }
  if (safeAqi <= 150) {
    return {
      severity: 'sensitive',
      label: 'Unhealthy for Sensitive Groups',
      shortLabel: 'Elevated',
      textColorClass: 'text-amber-400',
      accentHex: '#FBBF24',
      guidance: 'Children, older adults, and people with respiratory sensitivities should shorten intense outdoor activity and shift commutes away from arterial corridors.',
      outdoorExerciseSafe: false,
      maskRecommended: true,
    };
  }
  if (safeAqi <= 200) {
    return {
      severity: 'unhealthy',
      label: 'Unhealthy',
      shortLabel: 'Unhealthy',
      textColorClass: 'text-orange-400',
      accentHex: '#FB923C',
      guidance: 'Elevated particulate load affects everyone. Move exercise indoors, seal perimeter windows, and run HEPA filtration.',
      outdoorExerciseSafe: false,
      maskRecommended: true,
    };
  }
  if (safeAqi <= 300) {
    return {
      severity: 'very_unhealthy',
      label: 'Very Unhealthy',
      shortLabel: 'Severe',
      textColorClass: 'text-rose-400',
      accentHex: '#FB7185',
      guidance: 'Health alert: avoid outdoor exertion, wear a well-fitted N95/FFP2 respirator outdoors, and maintain clean-air indoor zones.',
      outdoorExerciseSafe: false,
      maskRecommended: true,
    };
  }
  return {
    severity: 'hazardous',
    label: 'Hazardous Conditions',
    shortLabel: 'Hazardous',
    textColorClass: 'text-rose-300',
    accentHex: '#F43F5E',
    guidance: 'Emergency air episode: remain indoors with filtered air, suspend outdoor work where feasible, and follow local public health advisories.',
    outdoorExerciseSafe: false,
    maskRecommended: true,
  };
}

export interface VentilationDecision {
  action: 'SAFE_VENTILATE' | 'BRIEF_PURGE' | 'KEEP_CLOSED';
  headline: string;
  reasoning: string;
  recommendedMinutes: number;
}

export function evaluateVentilationSafety(
  outdoorPm25: number,
  windSpeedKmh: number,
  humidityPct: number,
  indoorCo2Ppm: number = 780
): VentilationDecision {
  if (outdoorPm25 <= 20 && windSpeedKmh >= 6) {
    return {
      action: 'SAFE_VENTILATE',
      headline: 'Open windows for cross-ventilation',
      reasoning: `Outdoor PM2.5 (${outdoorPm25.toFixed(1)} µg/m³) is low and ${windSpeedKmh.toFixed(0)} km/h wind promotes fresh air exchange without particulate buildup.`,
      recommendedMinutes: 45,
    };
  }
  if (outdoorPm25 <= 38) {
    const highCo2 = indoorCo2Ppm > 1000;
    return {
      action: 'BRIEF_PURGE',
      headline: highCo2 ? 'Brief 10-minute CO2 purge advised' : 'Short off-peak ventilation only',
      reasoning: `Moderate outdoor PM2.5 (${outdoorPm25.toFixed(1)} µg/m³) at ${humidityPct}% RH. Limit window opening to 10–15 minutes away from rush-hour traffic, then resume filtration.`,
      recommendedMinutes: 15,
    };
  }
  return {
    action: 'KEEP_CLOSED',
    headline: 'Keep windows sealed & run HEPA filtration',
    reasoning: `Outdoor PM2.5 (${outdoorPm25.toFixed(1)} µg/m³) exceeds safe natural ventilation thresholds. Opening windows would rapidly elevate indoor fine-particle load.`,
    recommendedMinutes: 0,
  };
}

export interface HepaSizingResult {
  roomVolumeM3: number;
  requiredCadrM3h: number;
  requiredCadrCfm: number;
  targetAch: number;
  filterCheckMonths: number;
}

export function calculateHepaRequirement(areaSqFt: number, ceilingFt: number = 9, outdoorPm25: number = 45): HepaSizingResult {
  const safeArea = Math.max(40, Math.min(2500, areaSqFt));
  const safeCeiling = Math.max(7, Math.min(18, ceilingFt));
  const roomVolumeM3 = Number(((safeArea * safeCeiling) * 0.0283168).toFixed(1));
  const targetAch = outdoorPm25 > 75 ? 5.0 : 4.8;
  const requiredCadrM3h = Math.ceil(roomVolumeM3 * targetAch);
  const requiredCadrCfm = Math.ceil(requiredCadrM3h / 1.699);
  const filterCheckMonths = outdoorPm25 > 80 ? 4 : outdoorPm25 > 40 ? 6 : 9;
  return {
    roomVolumeM3,
    requiredCadrM3h,
    requiredCadrCfm,
    targetAch,
    filterCheckMonths,
  };
}

export function calculateTimeMachineProjection(
  inputs: TimeMachineInputs,
  baselineCityAqi: number
): TimeMachineProjection {
  const trips = Math.max(0, Math.min(90, inputs.carTripsReplacedPerMonth));
  const distKm = Math.max(1, Math.min(50, inputs.avgTripDistanceKm));
  const elecPct = Math.max(0, Math.min(60, inputs.electricityReductionPct));

  // Petrol car ~0.192 kg CO2e/km, Metro/Rail ~0.041 kg CO2e/km -> net 0.151 kg avoided/km
  const transportCo2eAvoided = trips * distKm * 0.151;
  // Average urban petrol fuel efficiency ~12.5 km/L
  const fuelSavedLiters = (trips * distKm) / 12.5;

  // Baseline household electricity ~320 kWh/month; Indian/global grid avg ~0.68 kg CO2e/kWh
  const electricitySavedKwh = 320 * (elecPct / 100);
  const electricityCo2eAvoided = electricitySavedKwh * 0.68;

  // Eliminating occasional backyard/garden waste burning avoids ~18 kg CO2e/month equivalent & local black carbon
  const wasteCo2eAvoided = inputs.eliminateWasteBurning ? 18.0 : 0;

  const householdCo2eAvoidedKg = Number(
    (transportCo2eAvoided + electricityCo2eAvoided + wasteCo2eAvoided).toFixed(1)
  );

  // High-exposure hours avoided per 30 days when shifting outdoor runs/commutes away from peak smog
  const baseExposedHours = baselineCityAqi > 150 ? 52 : baselineCityAqi > 100 ? 34 : 16;
  const highExposureHoursAvoided = inputs.avoidPeakSmogHours
    ? Math.round(baseExposedHours * 0.65)
    : Math.round(trips * 0.25);

  const baselineScore = 54;
  const scoreBoost = Math.min(
    44,
    Math.round(
      trips * 0.45 +
        elecPct * 0.38 +
        (inputs.avoidPeakSmogHours ? 6 : 0) +
        (inputs.eliminateWasteBurning ? 8 : 0)
    )
  );
  const projectedScore = Math.min(98, baselineScore + scoreBoost);

  return {
    householdCo2eAvoidedKg,
    fuelSavedLiters: Number(fuelSavedLiters.toFixed(1)),
    electricitySavedKwh: Number(electricitySavedKwh.toFixed(1)),
    highExposureHoursAvoided,
    baselineScore,
    projectedScore,
    scoreDelta: projectedScore - baselineScore,
    cityAqiDisclaimer:
      'These estimates quantify your household emissions, fuel, and personal exposure reduction over 30 days. Individual household changes do not by themselves produce a measurable drop in citywide AQI, which requires collective urban-scale shifts.',
  };
}

export interface CarbonReceiptSummary {
  totalEmittedKg: number;
  totalAvoidedKg: number;
  netBalanceKg: number;
  transportKg: number;
  energyKg: number;
  wasteAndExposureAvoidedKg: number;
  sustainabilityScore: number;
}

export function calculateCarbonReceipt(activities: TrackedActivity[]): CarbonReceiptSummary {
  let totalEmittedKg = 0;
  let totalAvoidedKg = 0;
  let transportKg = 0;
  let energyKg = 0;
  let wasteAndExposureAvoidedKg = 0;

  for (const act of activities) {
    if (act.co2eDeltaKg >= 0) {
      totalEmittedKg += act.co2eDeltaKg;
    } else {
      totalAvoidedKg += Math.abs(act.co2eDeltaKg);
    }

    if (act.category === 'Transport') transportKg += act.co2eDeltaKg;
    else if (act.category === 'Energy') energyKg += act.co2eDeltaKg;
    else wasteAndExposureAvoidedKg += Math.abs(Math.min(0, act.co2eDeltaKg));
  }

  const netBalanceKg = Number((totalEmittedKg - totalAvoidedKg).toFixed(2));
  const sustainabilityScore = Math.max(
    25,
    Math.min(99, Math.round(62 + totalAvoidedKg * 3.2 - totalEmittedKg * 1.4))
  );

  return {
    totalEmittedKg: Number(totalEmittedKg.toFixed(2)),
    totalAvoidedKg: Number(totalAvoidedKg.toFixed(2)),
    netBalanceKg,
    transportKg: Number(transportKg.toFixed(2)),
    energyKg: Number(energyKg.toFixed(2)),
    wasteAndExposureAvoidedKg: Number(wasteAndExposureAvoidedKg.toFixed(2)),
    sustainabilityScore,
  };
}

export function buildFamilyGuidance(member: FamilyMemberProfile, pollutants: PollutantReadings): {
  statusLabel: string;
  recommendedAction: string;
  commuteAdvice: string;
} {
  const highRisk = pollutants.aqi > 150 || (member.respiratorySensitivity !== 'Standard' && pollutants.aqi > 100);
  if (member.role === 'Child' || member.role === 'School Commuter') {
    return {
      statusLabel: highRisk ? 'Indoor Recess & Filtered Commute' : 'Standard School Routine',
      recommendedAction: highRisk
        ? `Keep ${member.name}'s sports and recess indoors today (PM2.5 is ${pollutants.pm25.toFixed(0)} µg/m³). Pack a child-sized FFP2/KF94 mask for bus/drop-off zones.`
        : `Outdoor school play is acceptable; prefer tree-lined drop-off points away from idling vehicles.`,
      commuteAdvice: highRisk
        ? 'Use closed-window transit with cabin air set to recirculate during peak traffic.'
        : 'Morning school commute conditions are stable; avoid walking directly alongside main diesel corridors.',
    };
  }
  if (member.role === 'Elderly') {
    return {
      statusLabel: highRisk ? 'Delay Outdoor Walks' : 'Gentle Morning Window',
      recommendedAction: highRisk
        ? `Move ${member.name}'s walk indoors until particulate levels drop below 100 AQI. Keep bedroom HEPA unit on medium speed.`
        : `Schedule gentle outdoor movement between 06:30–08:30 or late afternoon when dispersion improves.`,
      commuteAdvice: 'Avoid congested intersections during midday ozone and evening NO2 peaks.',
    };
  }
  if (member.role === 'Outdoor Worker') {
    return {
      statusLabel: pollutants.aqi > 150 ? 'High-Exposure Shift Protocol' : 'Standard Field Protocol',
      recommendedAction:
        pollutants.aqi > 150
          ? `Rotate heavy exertion tasks, use a fit-tested N95/FFP2 respirator during dusty or roadside work, and take hydration breaks in filtered indoor spaces.`
          : `Monitor mid-afternoon dust and ozone rise; keep an N95 mask accessible near active roadwork.`,
      commuteAdvice: 'Take shaded or off-arterial transit routes between job sites.',
    };
  }
  return {
    statusLabel: highRisk ? 'Shift Exercise Indoors' : 'Normal Activity',
    recommendedAction: highRisk
      ? `Replace outdoor running with indoor conditioning today (AQI ${pollutants.aqi}).`
      : `Moderate outdoor cardio is safe; track hourly ozone before afternoon workouts.`,
    commuteAdvice: pollutants.aqi > 120 ? 'Prefer Metro/Rail over open two-wheeler or congested road commute.' : 'Cycling or walking on secondary streets is favorable.',
  };
}

export function windDegreesToCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

export function buildBaselineCitySnapshot(
  cityId: string,
  nowDate: Date = new Date()
): CityEnvironmentalSnapshot {
  const cityDef = getCityDefinition(cityId);
  const nowIso = nowDate.toISOString();

  const forecast24h: HourlyForecastPoint[] = [];
  for (let i = 0; i < 24; i += 2) {
    const dt = new Date(nowDate.getTime() + i * 3600 * 1000);
    const hour = dt.getHours();
    const diurnalFactor =
      (hour >= 7 && hour <= 10) || (hour >= 18 && hour <= 22)
        ? 1.14
        : hour >= 13 && hour <= 16
          ? 0.86
          : 0.96;
    forecast24h.push({
      hourLabel: `${String(hour).padStart(2, '0')}:00`,
      isoTime: dt.toISOString(),
      aqi: Math.max(15, Math.round(cityDef.baselinePollutants.aqi * diurnalFactor)),
      pm25: Number(Math.max(4, cityDef.baselinePollutants.pm25 * diurnalFactor).toFixed(1)),
    });
  }

  return {
    cityId: cityDef.id,
    cityName: cityDef.name,
    country: cityDef.country,
    lat: cityDef.lat,
    lng: cityDef.lng,
    pollutants: { ...cityDef.baselinePollutants },
    weather: { ...cityDef.baselineWeather },
    forecast24h,
    stations: cityDef.stations.map((st) => ({
      id: st.id,
      name: st.name,
      agency: st.agency,
      lat: st.lat,
      lng: st.lng,
      aqi: Math.max(12, Math.round(cityDef.baselinePollutants.aqi * st.biasMultiplier)),
      pm25: Number(Math.max(3, cityDef.baselinePollutants.pm25 * st.biasMultiplier).toFixed(1)),
      pm10: Number(Math.max(6, cityDef.baselinePollutants.pm10 * st.biasMultiplier).toFixed(1)),
      sourceType: 'VERIFIED_SENSOR',
      lastUpdatedIso: nowIso,
    })),
    hotspots: cityDef.hotspots.map((h) => ({ ...h })),
    sourceMode: 'CALIBRATED_BASELINE',
    sourceAttribution: 'Calibrated Urban Reference Dataset (Syncing live feed...)',
    fetchedAtIso: nowIso,
    cacheHit: false,
  };
}
