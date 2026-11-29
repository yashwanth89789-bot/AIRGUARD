import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalibratedFallbackSnapshot,
  buildDiurnalForecast,
  buildOpenMeteoSnapshot,
  weatherCodeToLabel,
} from './telemetryMapper';

test('weatherCodeToLabel classifies Open-Meteo WMO weather codes cleanly', () => {
  assert.equal(weatherCodeToLabel(0), 'Clear Sky');
  assert.equal(weatherCodeToLabel(2), 'Partly Cloudy');
  assert.equal(weatherCodeToLabel(45), 'Atmospheric Fog / Haze');
  assert.equal(weatherCodeToLabel(61), 'Light Rain / Washout');
  assert.equal(weatherCodeToLabel(82), 'Showers');
});

test('buildDiurnalForecast returns 12 valid 2-hour interval points', () => {
  const points = buildDiurnalForecast(
    { aqi: 100, pm25: 30, pm10: 55, no2: 20, so2: 10, co: 0.7, o3: 40 },
    new Date('2026-11-29T06:00:00.000Z')
  );
  assert.equal(points.length, 12);
  assert.ok(points.every((p) => p.aqi >= 15 && p.pm25 >= 4));
});

test('buildOpenMeteoSnapshot converts CO ug/m3 to mg/m3 and handles custom GPS sectors', () => {
  const snapshot = buildOpenMeteoSnapshot({
    cityId: 'hyderabad',
    lat: 19.076,
    lng: 72.8777,
    customName: 'Mumbai Coastal Sector',
    nowDate: new Date('2026-11-29T08:00:00.000Z'),
    aqData: {
      current: {
        us_aqi: 82,
        pm2_5: 25.4,
        pm10: 44.2,
        nitrogen_dioxide: 18.1,
        sulphur_dioxide: 6.4,
        carbon_monoxide: 540,
        ozone: 42.3,
      },
    },
    weatherData: {
      current: {
        temperature_2m: 29.5,
        relative_humidity_2m: 62,
        wind_speed_10m: 14.2,
        wind_direction_10m: 225,
        weather_code: 1,
      },
    },
  });

  assert.equal(snapshot.cityId, 'custom-gps');
  assert.equal(snapshot.cityName, 'Mumbai Coastal Sector');
  assert.equal(snapshot.pollutants.co, 0.54);
  assert.equal(snapshot.weather.windCardinal, 'SW');
  assert.equal(snapshot.weather.conditionLabel, 'Partly Cloudy');
  assert.equal(snapshot.stations.length, 1);
  assert.equal(snapshot.stations[0].id, 'GEO-LOCAL');
  assert.equal(snapshot.forecast24h.length, 12);
});

test('buildCalibratedFallbackSnapshot returns city stations and CALIBRATED_BASELINE mode', () => {
  const fallback = buildCalibratedFallbackSnapshot({
    cityId: 'delhi',
    nowDate: new Date('2026-11-29T08:00:00.000Z'),
  });
  assert.equal(fallback.cityId, 'delhi');
  assert.equal(fallback.sourceMode, 'CALIBRATED_BASELINE');
  assert.ok(fallback.stations.length >= 1);
  assert.equal(fallback.forecast24h.length, 12);
});
