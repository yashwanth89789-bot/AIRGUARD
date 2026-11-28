export type AQISeverity = 'good' | 'moderate' | 'sensitive' | 'unhealthy' | 'very_unhealthy' | 'hazardous';

export interface PollutantReadings {
  aqi: number;
  pm25: number; // ug/m3
  pm10: number; // ug/m3
  no2: number;  // ug/m3
  so2: number;  // ug/m3
  co: number;   // mg/m3
  o3: number;   // ug/m3
}

export interface WeatherConditions {
  tempC: number;
  humidityPct: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  windCardinal: string;
  conditionLabel: string;
}

export interface HourlyForecastPoint {
  hourLabel: string;
  isoTime: string;
  aqi: number;
  pm25: number;
}

export interface MonitoringStation {
  id: string;
  name: string;
  agency: 'CPCB' | 'OpenAQ' | 'EPA';
  lat: number;
  lng: number;
  aqi: number;
  pm25: number;
  pm10: number;
  sourceType: 'VERIFIED_SENSOR';
  lastUpdatedIso: string;
}

export interface CityEnvironmentalSnapshot {
  cityId: string;
  cityName: string;
  country: string;
  lat: number;
  lng: number;
  pollutants: PollutantReadings;
  weather: WeatherConditions;
  forecast24h: HourlyForecastPoint[];
  stations: MonitoringStation[];
  hotspots: Array<{
    name: string;
    cause: string;
    lat: number;
    lng: number;
    severityScore: number;
  }>;
  sourceMode: 'LIVE_OPEN_METEO' | 'CALIBRATED_BASELINE';
  sourceAttribution: string;
  fetchedAtIso: string;
  cacheHit: boolean;
}

export interface CityVoiceBriefing {
  cityId: string;
  cityName: string;
  generatedAtIso: string;
  source: 'GEMINI_AI' | 'DETERMINISTIC_SYNTHESIS';
  greeting: string;
  atmosphereSummary: string;
  causeExplanation: string;
  vulnerableGroups: string;
  familyActionPlan: string[];
  everydayChoices: string[];
}

export interface LifestyleRecommendation {
  id: string;
  category: 'Commute' | 'Energy' | 'Outdoor Timing' | 'Cooking & Shopping';
  title: string;
  whatToChange: string;
  whyItMatters: string;
  environmentalImpact: string;
  householdBenefit: string;
  difficultyAndCost: string;
  estimatedCo2eKgPerMonth: number;
}

export type FamilyRole = 'Child' | 'Elderly' | 'Outdoor Worker' | 'School Commuter' | 'General Adult';

export interface FamilyMemberProfile {
  id: string;
  name: string;
  role: FamilyRole;
  ageGroup: string;
  respiratorySensitivity: 'Standard' | 'Elevated' | 'High';
  outdoorWindow: string;
  commuteMode: string;
  notes: string;
}

export type CommunityCategory =
  | 'Waste Burning'
  | 'Construction Dust'
  | 'Traffic Congestion'
  | 'Industrial Plume'
  | 'Clean Corridor';

export interface CommunityReport {
  id: string;
  cityId: string;
  neighborhood: string;
  lat: number;
  lng: number;
  category: CommunityCategory;
  severity: 'Low' | 'Moderate' | 'High';
  description: string;
  anonymous: boolean;
  authorLabel: string;
  upvotes: number;
  createdAtIso: string;
  sourceType: 'CITIZEN_OBSERVATION';
}

export interface CleanupCampaign {
  id: string;
  cityId: string;
  title: string;
  neighborhood: string;
  scheduleLabel: string;
  goalSummary: string;
  participants: number;
  joined: boolean;
}

export interface TrackedActivity {
  id: string;
  title: string;
  category: 'Transport' | 'Energy' | 'Waste' | 'Exposure';
  co2eDeltaKg: number; // negative = avoided emissions, positive = emitted
  assumptionNote: string;
  timestampIso: string;
}

export interface TimeMachineInputs {
  carTripsReplacedPerMonth: number; // 0-60 trips
  avgTripDistanceKm: number;        // 2-30 km
  electricityReductionPct: number;  // 0-50 %
  avoidPeakSmogHours: boolean;
  eliminateWasteBurning: boolean;
}

export interface TimeMachineProjection {
  householdCo2eAvoidedKg: number;
  fuelSavedLiters: number;
  electricitySavedKwh: number;
  highExposureHoursAvoided: number;
  baselineScore: number;
  projectedScore: number;
  scoreDelta: number;
  cityAqiDisclaimer: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  cityId: string;
}

export interface GroundingPlaceSource {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets?: string[];
}

export interface GroundedPlaceExploration {
  query: string;
  summary: string;
  groundingSources: GroundingPlaceSource[];
  answeredAtIso: string;
}

export interface GoogleAirQualitySummary {
  available: boolean;
  quotaExceeded?: boolean;
  dateTime?: string;
  regionCode?: string;
  uaqi?: number;
  uaqiCategory?: string;
  localAqi?: number;
  localAqiName?: string;
  dominantPollutant?: string;
  healthRecommendation?: string;
  reason?: string;
}

