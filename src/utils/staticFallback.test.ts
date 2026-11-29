import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEEDED_ACTIVITIES,
  SEEDED_FAMILY_MEMBERS,
  buildDirectOpenMeteoSnapshot,
  getSeededCommunityForCity,
} from './staticFallback.ts';

test('buildDirectOpenMeteoSnapshot transforms Open-Meteo payloads into live snapshot', () => {
  const now = new Date('2026-11-29T10:00:00.000Z');
  const snapshot = buildDirectOpenMeteoSnapshot({
    cityId: 'hyderabad',
    geo: null,
    aqData: {
      current: {
        us_aqi: 98,
        pm2_5: 34.2,
        pm10: 68.4,
        nitrogen_dioxide: 28.5,
        sulphur_dioxide: 9.1,
        carbon_monoxide: 850,
        ozone: 47.0,
      },
      hourly: {
        time: Array.from({ length: 14 }, (_, i) =>
          new Date(now.getTime() + i * 3600 * 1000).toISOString()
        ),
        us_aqi: Array.from({ length: 14 }, (_, i) => 95 + i),
        pm2_5: Array.from({ length: 14 }, (_, i) => 30 + i),
      },
    },
    weatherData: {
      current: {
        temperature_2m: 25.2,
        relative_humidity_2m: 54,
        wind_speed_10m: 10.4,
        wind_direction_10m: 90,
        weather_code: 1,
      },
    },
    nowDate: now,
  });

  assert.equal(snapshot.sourceMode, 'LIVE_OPEN_METEO');
  assert.equal(snapshot.pollutants.aqi, 98);
  assert.equal(snapshot.pollutants.co, 0.85);
  assert.equal(snapshot.weather.windCardinal, 'E');
  assert.equal(snapshot.weather.conditionLabel, 'Partly Cloudy');
  assert.ok(snapshot.stations.length >= 4);
  assert.ok(snapshot.forecast24h.length >= 6);
});

test('seeded workspace data provides non-empty defaults for family, receipt, and community', () => {
  assert.ok(SEEDED_FAMILY_MEMBERS.length >= 3);
  assert.ok(SEEDED_ACTIVITIES.length >= 4);
  const hyd = getSeededCommunityForCity('hyderabad');
  assert.ok(hyd.reports.length >= 3);
  assert.ok(hyd.campaigns.length >= 2);
});
