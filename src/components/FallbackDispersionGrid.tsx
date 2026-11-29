import React, { useMemo } from 'react';
import { Flame, RefreshCw, Wind } from 'lucide-react';
import type { CityEnvironmentalSnapshot, CommunityReport, MonitoringStation } from '../types/airguard';
import { classifyAQI } from '../utils/environmentalMath';
import { projectGeoPointsToViewport } from '../utils/mapGridMath';

export type GridInspectedItem =
  | { kind: 'station'; id: string; data: MonitoringStation }
  | { kind: 'report'; id: string; data: CommunityReport }
  | { kind: 'hotspot'; id: string; data: CityEnvironmentalSnapshot['hotspots'][number] };

interface FallbackDispersionGridProps {
  snapshot: CityEnvironmentalSnapshot;
  reports: CommunityReport[];
  showPlumes: boolean;
  showStations: boolean;
  showHotspots: boolean;
  showReports: boolean;
  inspectedId: string | null;
  noticeText: string;
  onSelectItem: (item: GridInspectedItem) => void;
  onRetryMaps: () => void;
}

export const FallbackDispersionGrid: React.FC<FallbackDispersionGridProps> = ({
  snapshot,
  reports,
  showPlumes,
  showStations,
  showHotspots,
  showReports,
  inspectedId,
  noticeText,
  onSelectItem,
  onRetryMaps,
}) => {
  const projectionMap = useMemo(() => {
    const allInputs = [
      ...snapshot.stations.map((s) => ({ id: s.id, lat: s.lat, lng: s.lng })),
      ...snapshot.hotspots.map((h, i) => ({ id: `hotspot-${i}-${h.name}`, lat: h.lat, lng: h.lng })),
      ...reports.map((r) => ({ id: r.id, lat: r.lat, lng: r.lng })),
    ];
    const projected = projectGeoPointsToViewport(allInputs, {
      lat: snapshot.lat,
      lng: snapshot.lng,
    });
    const lookup: Record<string, { x: number; y: number }> = {};
    for (const pt of projected) {
      lookup[pt.id] = {
        x: Math.round(pt.xPct * 10),
        y: Math.round(pt.yPct * 4.4),
      };
    }
    return lookup;
  }, [snapshot, reports]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#070D16] select-none">
      {/* Top status bar */}
      <div className="absolute inset-x-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-slate-700/80 bg-[#0B121D]/90 px-3 py-1.5 text-[11px] text-slate-200 backdrop-blur-xs">
          <span className="h-2 w-2 rounded-full bg-cyan-400" aria-hidden="true" />
          <span>{noticeText}</span>
        </div>

        <button
          type="button"
          onClick={onRetryMaps}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-[#0B121D]/95 px-2.5 py-1.5 text-[11px] font-medium text-cyan-200 hover:border-cyan-400 hover:text-white transition-colors cursor-pointer"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          Retry Google Maps
        </button>
      </div>

      {/* Bottom-right wind telemetry pill */}
      <div className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#0B121D]/90 px-2.5 py-1 text-[11px] font-mono text-slate-300 tabular-nums">
        <Wind className="h-3 w-3 text-cyan-400" aria-hidden="true" />
        <span>
          {snapshot.cityName} · {snapshot.weather.windSpeedKmh} km/h {snapshot.weather.windCardinal}
        </span>
      </div>

      {/* Interactive SVG Coordinate Dispersion Radar */}
      <svg
        viewBox="0 0 1000 440"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        role="img"
        aria-label={`Interactive atmospheric dispersion grid for ${snapshot.cityName}`}
      >
        <defs>
          <pattern id="airguard-grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#132236" strokeWidth="1" />
          </pattern>
          <radialGradient id="airguard-radar-glow" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#0E2942" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#070D16" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1000" height="440" fill="url(#airguard-grid)" />
        <rect width="1000" height="440" fill="url(#airguard-radar-glow)" />

        {/* Concentric distance reference rings */}
        <circle cx="500" cy="220" r="95" fill="none" stroke="#1B2E46" strokeDasharray="4 6" />
        <circle cx="500" cy="220" r="185" fill="none" stroke="#16263A" strokeDasharray="4 6" />
        <circle cx="500" cy="220" r="285" fill="none" stroke="#122032" strokeDasharray="4 6" />

        {/* Station Dispersion Plumes */}
        {showPlumes &&
          snapshot.stations.map((st) => {
            const pos = projectionMap[st.id];
            if (!pos) return null;
            const meta = classifyAQI(st.aqi);
            const r = Math.min(92, Math.max(40, 28 + st.aqi * 0.25));
            return (
              <circle
                key={`plume-${st.id}`}
                cx={pos.x}
                cy={pos.y}
                r={r}
                fill={meta.accentHex}
                fillOpacity="0.16"
                stroke={meta.accentHex}
                strokeOpacity="0.45"
                strokeWidth="1.5"
              />
            );
          })}

        {/* Urban Hotspots */}
        {showHotspots &&
          snapshot.hotspots.map((h, idx) => {
            const id = `hotspot-${idx}-${h.name}`;
            const pos = projectionMap[id];
            if (!pos) return null;
            const isSelected = inspectedId === id;
            return (
              <g
                key={id}
                transform={`translate(${pos.x}, ${pos.y})`}
                role="button"
                tabIndex={0}
                aria-label={`Hotspot: ${h.name}`}
                onClick={() => onSelectItem({ kind: 'hotspot', id, data: h })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectItem({ kind: 'hotspot', id, data: h });
                  }
                }}
                className="cursor-pointer"
              >
                <circle
                  r={isSelected ? 17 : 14}
                  fill={isSelected ? '#FB923C' : '#0B1018'}
                  stroke={isSelected ? '#FFFFFF' : '#FB923C'}
                  strokeWidth="2"
                />
                <foreignObject x="-7" y="-7" width="14" height="14">
                  <div className="flex h-full w-full items-center justify-center">
                    <Flame
                      className={`h-3.5 w-3.5 ${isSelected ? 'text-slate-950' : 'text-orange-300'}`}
                      aria-hidden="true"
                    />
                  </div>
                </foreignObject>
              </g>
            );
          })}

        {/* Citizen Reports */}
        {showReports &&
          reports.map((r) => {
            const pos = projectionMap[r.id];
            if (!pos) return null;
            const isSelected = inspectedId === r.id;
            const isClean = r.category === 'Clean Corridor';
            return (
              <g
                key={r.id}
                transform={`translate(${pos.x + 12}, ${pos.y - 10})`}
                role="button"
                tabIndex={0}
                aria-label={`Citizen report: ${r.category} at ${r.neighborhood}`}
                onClick={() => onSelectItem({ kind: 'report', id: r.id, data: r })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectItem({ kind: 'report', id: r.id, data: r });
                  }
                }}
                className="cursor-pointer"
              >
                <rect
                  x="-22"
                  y="-11"
                  width="44"
                  height="22"
                  rx="5"
                  fill={isSelected ? '#FFFFFF' : isClean ? '#091A16' : '#1A1408'}
                  stroke={isSelected ? '#FFFFFF' : isClean ? '#34D399' : '#FBBF24'}
                  strokeWidth="1.5"
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={isSelected ? '#020617' : isClean ? '#6EE7B7' : '#FCD34D'}
                  fontSize="10"
                  fontWeight="700"
                >
                  {isClean ? 'CLEAN' : 'RPT'}
                </text>
              </g>
            );
          })}

        {/* Verified Monitoring Stations */}
        {showStations &&
          snapshot.stations.map((st) => {
            const pos = projectionMap[st.id];
            if (!pos) return null;
            const meta = classifyAQI(st.aqi);
            const isSelected = inspectedId === st.id;
            return (
              <g
                key={st.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                role="button"
                tabIndex={0}
                aria-label={`Verified station: ${st.name}, AQI ${st.aqi}`}
                onClick={() => onSelectItem({ kind: 'station', id: st.id, data: st })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectItem({ kind: 'station', id: st.id, data: st });
                  }
                }}
                className="cursor-pointer"
              >
                <circle
                  r={isSelected ? 21 : 17}
                  fill={meta.accentHex}
                  stroke={isSelected ? '#FFFFFF' : '#080C12'}
                  strokeWidth={isSelected ? '3' : '2'}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#080C12"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {st.aqi}
                </text>
                <text
                  y="30"
                  textAnchor="middle"
                  fill="#CBD5E1"
                  fontSize="11"
                  fontWeight="500"
                >
                  {st.name.split('/')[0].trim()}
                </text>
              </g>
            );
          })}
      </svg>
    </div>
  );
};
