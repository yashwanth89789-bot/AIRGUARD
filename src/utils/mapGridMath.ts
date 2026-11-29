export interface GeoPointInput {
  id: string;
  lat: number;
  lng: number;
}

export interface ProjectedPoint {
  id: string;
  xPct: number;
  yPct: number;
}

/**
 * Projects lat/lng coordinates into padded SVG percentage coordinates
 * (x: 14..86, y: 24..74) so top overlays and bottom labels never clip.
 */
export function projectGeoPointsToViewport(
  points: GeoPointInput[],
  fallbackCenter: { lat: number; lng: number }
): ProjectedPoint[] {
  if (points.length === 0) return [];

  const allLats = [...points.map((p) => p.lat), fallbackCenter.lat];
  const allLngs = [...points.map((p) => p.lng), fallbackCenter.lng];

  const minLat = Math.min(...allLats);
  const maxLat = Math.max(...allLats);
  const minLng = Math.min(...allLngs);
  const maxLng = Math.max(...allLngs);

  const spanLat = Math.max(0.04, maxLat - minLat);
  const spanLng = Math.max(0.04, maxLng - minLng);

  const padXMin = 14;
  const padXSpan = 72; // 14..86
  const padYMin = 24;
  const padYSpan = 50; // 24..74

  return points.map((pt) => {
    const normX = (pt.lng - minLng) / spanLng;
    const normY = (maxLat - pt.lat) / spanLat; // north is up (smaller y%)
    return {
      id: pt.id,
      xPct: Number((padXMin + normX * padXSpan).toFixed(2)),
      yPct: Number((padYMin + normY * padYSpan).toFixed(2)),
    };
  });
}
