import test from 'node:test';
import assert from 'node:assert/strict';
import { projectGeoPointsToViewport } from './mapGridMath';

test('projectGeoPointsToViewport maps north-west to top-left and south-east to bottom-right', () => {
  const projected = projectGeoPointsToViewport(
    [
      { id: 'nw', lat: 17.5, lng: 78.3 },
      { id: 'se', lat: 17.3, lng: 78.6 },
    ],
    { lat: 17.4, lng: 78.45 }
  );

  assert.equal(projected.length, 2);
  assert.ok(projected[0].xPct < projected[1].xPct);
  assert.ok(projected[0].yPct < projected[1].yPct);
  assert.ok(projected[0].xPct >= 14 && projected[1].xPct <= 86);
  assert.ok(projected[0].yPct >= 24 && projected[1].yPct <= 74);
});

test('projectGeoPointsToViewport avoids NaN when all coordinates are identical', () => {
  const projected = projectGeoPointsToViewport(
    [{ id: 'only', lat: 17.385, lng: 78.487 }],
    { lat: 17.385, lng: 78.487 }
  );

  assert.equal(projected.length, 1);
  assert.equal(Number.isFinite(projected[0].xPct), true);
  assert.equal(Number.isFinite(projected[0].yPct), true);
});
