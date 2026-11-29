import type { PollutantReadings, WeatherConditions } from '../types/airguard.ts';

export interface CitySeedDefinition {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  timezone: string;
  riverLine: Array<[number, number]>; // relative [x, y] in -1..1 space for schematic urban map
  arterialRoads: Array<Array<[number, number]>>;
  stations: Array<{
    id: string;
    name: string;
    agency: 'CPCB' | 'OpenAQ' | 'EPA';
    lat: number;
    lng: number;
    biasMultiplier: number;
  }>;
  hotspots: Array<{
    name: string;
    cause: string;
    lat: number;
    lng: number;
    severityScore: number;
  }>;
  baselinePollutants: PollutantReadings;
  baselineWeather: WeatherConditions;
}

export const CITY_CATALOG: CitySeedDefinition[] = [
  {
    id: 'hyderabad',
    name: 'Hyderabad',
    country: 'India',
    lat: 17.385,
    lng: 78.4867,
    timezone: 'Asia/Kolkata',
    riverLine: [
      [-0.85, 0.25],
      [-0.45, 0.16],
      [0.0, 0.21],
      [0.45, 0.18],
      [0.88, 0.28],
    ],
    arterialRoads: [
      [[-0.8, -0.5], [-0.2, -0.1], [0.25, 0.05], [0.85, 0.4]],
      [[-0.3, -0.8], [-0.1, -0.2], [0.1, 0.35], [0.25, 0.8]],
      [[-0.7, 0.55], [0.0, 0.0], [0.65, -0.45]],
    ],
    stations: [
      { id: 'HYD-SN', name: 'Sanathnagar Industrial', agency: 'CPCB', lat: 17.456, lng: 78.442, biasMultiplier: 1.24 },
      { id: 'HYD-ZP', name: 'Zoo Park Corridor', agency: 'CPCB', lat: 17.349, lng: 78.451, biasMultiplier: 1.15 },
      { id: 'HYD-HC', name: 'Hitec City / Madhapur', agency: 'CPCB', lat: 17.448, lng: 78.382, biasMultiplier: 1.06 },
      { id: 'HYD-JH', name: 'Jubilee Hills Ridge', agency: 'OpenAQ', lat: 17.431, lng: 78.407, biasMultiplier: 0.86 },
      { id: 'HYD-SC', name: 'Secunderabad Junction', agency: 'CPCB', lat: 17.439, lng: 78.498, biasMultiplier: 1.12 },
    ],
    hotspots: [
      { name: 'Balanagar–Sanathnagar Belt', cause: 'Morning freight exhaust & industrial boilers', lat: 17.462, lng: 78.448, severityScore: 84 },
      { name: 'Panjagutta Flyover Bottleneck', cause: 'Peak commuter idling & urban canyon trapping', lat: 17.425, lng: 78.451, severityScore: 76 },
      { name: 'ORR Construction Stretch', cause: 'Resuspended road & earthwork dust', lat: 17.441, lng: 78.368, severityScore: 68 },
    ],
    baselinePollutants: { aqi: 142, pm25: 52.4, pm10: 104.2, no2: 38.6, so2: 14.2, co: 1.1, o3: 54.0 },
    baselineWeather: { tempC: 24.5, humidityPct: 58, windSpeedKmh: 7.4, windDirectionDeg: 115, windCardinal: 'ESE', conditionLabel: 'Morning Haze' },
  },
  {
    id: 'delhi',
    name: 'New Delhi',
    country: 'India',
    lat: 28.6139,
    lng: 77.209,
    timezone: 'Asia/Kolkata',
    riverLine: [
      [0.42, -0.85],
      [0.48, -0.35],
      [0.54, 0.15],
      [0.58, 0.78],
    ],
    arterialRoads: [
      [[-0.85, 0.0], [0.0, 0.05], [0.85, -0.05]],
      [[0.0, -0.85], [0.05, 0.0], [-0.08, 0.85]],
      [[-0.65, -0.6], [0.0, 0.0], [0.65, 0.6]],
    ],
    stations: [
      { id: 'DEL-AV', name: 'Anand Vihar Terminal', agency: 'CPCB', lat: 28.646, lng: 77.316, biasMultiplier: 1.28 },
      { id: 'DEL-RK', name: 'R.K. Puram Sector 2', agency: 'CPCB', lat: 28.563, lng: 77.186, biasMultiplier: 1.05 },
      { id: 'DEL-IT', name: 'ITO Intersection', agency: 'CPCB', lat: 28.628, lng: 77.241, biasMultiplier: 1.16 },
      { id: 'DEL-DW', name: 'Dwarka Sector 8', agency: 'CPCB', lat: 28.571, lng: 77.071, biasMultiplier: 0.94 },
      { id: 'DEL-PB', name: 'Punjabi Bagh', agency: 'OpenAQ', lat: 28.668, lng: 77.131, biasMultiplier: 1.11 },
    ],
    hotspots: [
      { name: 'Anand Vihar Transit Hub', cause: 'Heavy diesel bus volume & boundary layer inversion', lat: 28.648, lng: 77.314, severityScore: 95 },
      { name: 'Ring Road ITO Spine', cause: 'Stop-and-go congestion & NO2 accumulation', lat: 28.628, lng: 77.242, severityScore: 88 },
      { name: 'Outer Industrial Perimeter', cause: 'Solid fuel combustion & regional plume drift', lat: 28.672, lng: 77.145, severityScore: 81 },
    ],
    baselinePollutants: { aqi: 248, pm25: 138.6, pm10: 242.0, no2: 64.5, so2: 22.8, co: 2.3, o3: 41.2 },
    baselineWeather: { tempC: 17.8, humidityPct: 74, windSpeedKmh: 4.2, windDirectionDeg: 305, windCardinal: 'NW', conditionLabel: 'Temperature Inversion Smog' },
  },
  {
    id: 'bengaluru',
    name: 'Bengaluru',
    country: 'India',
    lat: 12.9716,
    lng: 77.5946,
    timezone: 'Asia/Kolkata',
    riverLine: [
      [-0.6, 0.55],
      [-0.1, 0.45],
      [0.35, 0.58],
      [0.75, 0.48],
    ],
    arterialRoads: [
      [[-0.85, 0.15], [0.0, 0.0], [0.85, -0.1]],
      [[0.0, -0.82], [-0.05, 0.0], [0.1, 0.82]],
      [[-0.5, -0.5], [0.35, 0.35]],
    ],
    stations: [
      { id: 'BLR-SB', name: 'Central Silk Board', agency: 'CPCB', lat: 12.917, lng: 77.623, biasMultiplier: 1.22 },
      { id: 'BLR-BT', name: 'BTM Layout', agency: 'CPCB', lat: 12.916, lng: 77.61, biasMultiplier: 1.04 },
      { id: 'BLR-HB', name: 'Hebbal Flyover', agency: 'CPCB', lat: 13.035, lng: 77.597, biasMultiplier: 1.09 },
      { id: 'BLR-WF', name: 'Whitefield Tech Park', agency: 'OpenAQ', lat: 12.969, lng: 77.749, biasMultiplier: 0.96 },
      { id: 'BLR-JN', name: 'Jayanagar 5th Block', agency: 'CPCB', lat: 12.925, lng: 77.584, biasMultiplier: 0.84 },
    ],
    hotspots: [
      { name: 'Silk Board Outer Ring', cause: 'Prolonged commuter idling & metro civil works', lat: 12.918, lng: 77.624, severityScore: 72 },
      { name: 'Bellandur–Marathahalli Corridor', cause: 'Road dust resuspension during peak office hours', lat: 12.936, lng: 77.685, severityScore: 64 },
    ],
    baselinePollutants: { aqi: 86, pm25: 28.4, pm10: 62.5, no2: 29.1, so2: 8.4, co: 0.78, o3: 46.5 },
    baselineWeather: { tempC: 23.1, humidityPct: 62, windSpeedKmh: 11.8, windDirectionDeg: 85, windCardinal: 'E', conditionLabel: 'Breezy & Partly Cloudy' },
  },
  {
    id: 'mumbai',
    name: 'Mumbai',
    country: 'India',
    lat: 19.076,
    lng: 72.8777,
    timezone: 'Asia/Kolkata',
    riverLine: [
      [-0.55, -0.88],
      [-0.48, -0.3],
      [-0.52, 0.25],
      [-0.62, 0.85],
    ],
    arterialRoads: [
      [[-0.25, -0.82], [-0.15, 0.0], [-0.28, 0.82]],
      [[-0.3, 0.1], [0.35, -0.05], [0.8, -0.2]],
    ],
    stations: [
      { id: 'MUM-BK', name: 'Bandra Kurla Complex', agency: 'CPCB', lat: 19.065, lng: 72.868, biasMultiplier: 1.15 },
      { id: 'MUM-CH', name: 'Chembur Basin', agency: 'CPCB', lat: 19.052, lng: 72.899, biasMultiplier: 1.24 },
      { id: 'MUM-WR', name: 'Worli Sea Face', agency: 'CPCB', lat: 19.01, lng: 72.815, biasMultiplier: 0.82 },
      { id: 'MUM-AE', name: 'Andheri East Chakala', agency: 'CPCB', lat: 19.113, lng: 72.869, biasMultiplier: 1.12 },
    ],
    hotspots: [
      { name: 'Chembur–Deonar Corridor', cause: 'Refinery emissions & eastern freight traffic', lat: 19.055, lng: 72.905, severityScore: 79 },
      { name: 'Western Express Highway', cause: 'Diesel congestion & coastal humidity trapping', lat: 19.105, lng: 72.855, severityScore: 71 },
    ],
    baselinePollutants: { aqi: 128, pm25: 46.2, pm10: 98.4, no2: 36.2, so2: 15.8, co: 1.05, o3: 49.0 },
    baselineWeather: { tempC: 28.4, humidityPct: 76, windSpeedKmh: 9.6, windDirectionDeg: 255, windCardinal: 'WSW', conditionLabel: 'Humid Coastal Haze' },
  },
  {
    id: 'london',
    name: 'London',
    country: 'United Kingdom',
    lat: 51.5074,
    lng: -0.1278,
    timezone: 'Europe/London',
    riverLine: [
      [-0.88, 0.15],
      [-0.38, 0.02],
      [0.05, 0.12],
      [0.48, 0.22],
      [0.88, 0.14],
    ],
    arterialRoads: [
      [[-0.85, -0.25], [0.0, -0.15], [0.85, -0.2]],
      [[-0.2, -0.82], [0.0, 0.0], [0.15, 0.82]],
    ],
    stations: [
      { id: 'LDN-MR', name: 'Marylebone Road', agency: 'OpenAQ', lat: 51.522, lng: -0.154, biasMultiplier: 1.24 },
      { id: 'LDN-BL', name: 'Bloomsbury Urban', agency: 'OpenAQ', lat: 51.522, lng: -0.125, biasMultiplier: 0.96 },
      { id: 'LDN-GR', name: 'Greenwich Peninsula', agency: 'OpenAQ', lat: 51.49, lng: 0.008, biasMultiplier: 0.88 },
      { id: 'LDN-CM', name: 'Camden Kerbside', agency: 'OpenAQ', lat: 51.544, lng: -0.145, biasMultiplier: 1.08 },
    ],
    hotspots: [
      { name: 'Marylebone Road Canyon', cause: 'Bus & delivery kerbside NO2 concentration', lat: 51.522, lng: -0.154, severityScore: 54 },
    ],
    baselinePollutants: { aqi: 42, pm25: 10.2, pm10: 18.6, no2: 24.4, so2: 3.1, co: 0.35, o3: 52.0 },
    baselineWeather: { tempC: 9.2, humidityPct: 79, windSpeedKmh: 16.4, windDirectionDeg: 235, windCardinal: 'SW', conditionLabel: 'Crisp Atlantic Breeze' },
  },
  {
    id: 'los-angeles',
    name: 'Los Angeles',
    country: 'United States',
    lat: 34.0522,
    lng: -118.2437,
    timezone: 'America/Los_Angeles',
    riverLine: [
      [-0.78, 0.45],
      [-0.45, 0.52],
      [-0.1, 0.65],
      [0.3, 0.78],
    ],
    arterialRoads: [
      [[-0.85, -0.1], [0.0, 0.0], [0.85, 0.05]],
      [[-0.1, -0.8], [0.05, 0.0], [0.15, 0.8]],
    ],
    stations: [
      { id: 'LAX-DT', name: 'Downtown Main St', agency: 'EPA', lat: 34.066, lng: -118.226, biasMultiplier: 1.16 },
      { id: 'LAX-LB', name: 'Long Beach Port Corridor', agency: 'EPA', lat: 33.822, lng: -118.189, biasMultiplier: 1.25 },
      { id: 'LAX-PS', name: 'Pasadena Foothills', agency: 'EPA', lat: 34.132, lng: -118.127, biasMultiplier: 1.04 },
      { id: 'LAX-SM', name: 'Santa Monica Coast', agency: 'EPA', lat: 34.019, lng: -118.491, biasMultiplier: 0.74 },
    ],
    hotspots: [
      { name: 'I-710 Port Freight Spine', cause: 'Heavy drayage diesel & marine inversion', lat: 33.845, lng: -118.205, severityScore: 73 },
      { name: 'East Basin Foothill Trap', cause: 'Afternoon photochemical ozone accumulation', lat: 34.115, lng: -118.145, severityScore: 68 },
    ],
    baselinePollutants: { aqi: 94, pm25: 31.8, pm10: 54.0, no2: 33.5, so2: 5.2, co: 0.68, o3: 88.4 },
    baselineWeather: { tempC: 21.6, humidityPct: 48, windSpeedKmh: 8.5, windDirectionDeg: 265, windCardinal: 'W', conditionLabel: 'Onshore Basin Haze' },
  },
];

export function getCityDefinition(cityId: string): CitySeedDefinition {
  return CITY_CATALOG.find((c) => c.id === cityId) ?? CITY_CATALOG[0];
}
