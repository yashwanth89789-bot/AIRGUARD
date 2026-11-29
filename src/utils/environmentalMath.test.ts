import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBaselineCitySnapshot,
  buildFamilyGuidance,
  calculateCarbonReceipt,
  calculateHepaRequirement,
  calculateTimeMachineProjection,
  classifyAQI,
  evaluateVentilationSafety,
  windDegreesToCardinal,
} from './environmentalMath';

test('classifyAQI classifies thresholds accurately and enforces safety flags', () => {
  const good = classifyAQI(38);
  assert.equal(good.severity, 'good');
  assert.equal(good.outdoorExerciseSafe, true);
  assert.equal(good.maskRecommended, false);

  const unhealthy = classifyAQI(178);
  assert.equal(unhealthy.severity, 'unhealthy');
  assert.equal(unhealthy.outdoorExerciseSafe, false);
  assert.equal(unhealthy.maskRecommended, true);

  const hazardous = classifyAQI(340);
  assert.equal(hazardous.severity, 'hazardous');
});

test('evaluateVentilationSafety recommends sealing windows under high PM2.5', () => {
  const sealed = evaluateVentilationSafety(68, 8, 55, 850);
  assert.equal(sealed.action, 'KEEP_CLOSED');
  assert.equal(sealed.recommendedMinutes, 0);

  const safe = evaluateVentilationSafety(14, 12, 48, 700);
  assert.equal(safe.action, 'SAFE_VENTILATE');
  assert.ok(safe.recommendedMinutes > 0);
});

test('calculateHepaRequirement scales CADR for room size and high PM2.5', () => {
  const normal = calculateHepaRequirement(220, 9, 30);
  const severe = calculateHepaRequirement(220, 9, 110);
  assert.ok(severe.requiredCadrM3h >= normal.requiredCadrM3h);
  assert.ok(severe.filterCheckMonths < normal.filterCheckMonths);
});

test('calculateTimeMachineProjection computes 30-day savings and includes city AQI disclaimer', () => {
  const projection = calculateTimeMachineProjection(
    {
      carTripsReplacedPerMonth: 20,
      avgTripDistanceKm: 12,
      electricityReductionPct: 20,
      avoidPeakSmogHours: true,
      eliminateWasteBurning: true,
    },
    165
  );
  assert.ok(projection.householdCo2eAvoidedKg > 80);
  assert.ok(projection.fuelSavedLiters > 15);
  assert.equal(projection.electricitySavedKwh, 64);
  assert.ok(projection.scoreDelta > 0);
  assert.match(projection.cityAqiDisclaimer, /do not by themselves/i);
});

test('calculateCarbonReceipt aggregates emitted vs avoided CO2e accurately', () => {
  const receipt = calculateCarbonReceipt([
    {
      id: '1',
      title: 'Replaced car trip with Metro',
      category: 'Transport',
      co2eDeltaKg: -1.8,
      assumptionNote: '12 km urban trip',
      timestampIso: '2026-11-28T08:00:00Z',
    },
    {
      id: '2',
      title: 'Evening apartment electricity',
      category: 'Energy',
      co2eDeltaKg: 2.4,
      assumptionNote: '3.5 kWh @ 0.68 kg/kWh',
      timestampIso: '2026-11-28T09:00:00Z',
    },
  ]);
  assert.equal(receipt.totalEmittedKg, 2.4);
  assert.equal(receipt.totalAvoidedKg, 1.8);
  assert.equal(receipt.netBalanceKg, 0.6);
});

test('buildFamilyGuidance adapts to child sensitivity during high AQI', () => {
  const advice = buildFamilyGuidance(
    {
      id: 'm1',
      name: 'Aarav',
      role: 'Child',
      ageGroup: '8 yrs',
      respiratorySensitivity: 'Elevated',
      outdoorWindow: '16:00',
      commuteMode: 'School Bus',
      notes: 'Mild seasonal wheeze',
    },
    { aqi: 138, pm25: 51, pm10: 96, no2: 34, so2: 12, co: 0.9, o3: 48 }
  );
  assert.match(advice.statusLabel, /Indoor Recess/i);
});

test('windDegreesToCardinal maps angles cleanly', () => {
  assert.equal(windDegreesToCardinal(0), 'N');
  assert.equal(windDegreesToCardinal(90), 'E');
  assert.equal(windDegreesToCardinal(225), 'SW');
});

test('buildBaselineCitySnapshot produces deterministic instant baseline snapshot', () => {
  const snap = buildBaselineCitySnapshot('delhi', new Date('2026-11-28T08:00:00Z'));
  assert.equal(snap.cityId, 'delhi');
  assert.equal(snap.sourceMode, 'CALIBRATED_BASELINE');
  assert.ok(snap.stations.length >= 4);
  assert.equal(snap.forecast24h.length, 12);
});
