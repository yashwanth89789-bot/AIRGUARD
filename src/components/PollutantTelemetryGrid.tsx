import React, { useState } from 'react';
import { CloudRain, Droplets, Thermometer, Wind } from 'lucide-react';
import type { CityEnvironmentalSnapshot } from '../types/airguard';

interface PollutantTelemetryGridProps {
  snapshot: CityEnvironmentalSnapshot;
}

interface PollutantSpec {
  key: keyof CityEnvironmentalSnapshot['pollutants'];
  label: string;
  unit: string;
  safeLimit: number;
  plainMeaning: string;
}

const POLLUTANT_SPECS: PollutantSpec[] = [
  {
    key: 'pm25',
    label: 'PM2.5 Fine Particles',
    unit: 'µg/m³',
    safeLimit: 15,
    plainMeaning: 'Microscopic soot and combustion particles (<2.5 µm) that penetrate deep into lung alveoli.',
  },
  {
    key: 'pm10',
    label: 'PM10 Coarse Dust',
    unit: 'µg/m³',
    safeLimit: 45,
    plainMeaning: 'Road dust, construction grit, and pollen particles irritating upper airways.',
  },
  {
    key: 'no2',
    label: 'Nitrogen Dioxide (NO2)',
    unit: 'µg/m³',
    safeLimit: 25,
    plainMeaning: 'Tailpipe and diesel combustion gas concentrated along congested traffic corridors.',
  },
  {
    key: 'o3',
    label: 'Ground-Level Ozone (O3)',
    unit: 'µg/m³',
    safeLimit: 100,
    plainMeaning: 'Sunlight-driven secondary oxidant formed from vehicle exhaust and industrial vapors.',
  },
  {
    key: 'so2',
    label: 'Sulfur Dioxide (SO2)',
    unit: 'µg/m³',
    safeLimit: 40,
    plainMeaning: 'Industrial fuel and power-generation gas that triggers airway constriction.',
  },
  {
    key: 'co',
    label: 'Carbon Monoxide (CO)',
    unit: 'mg/m³',
    safeLimit: 4,
    plainMeaning: 'Colorless gas from incomplete combustion in idling traffic and poorly vented stoves.',
  },
];

export const PollutantTelemetryGrid: React.FC<PollutantTelemetryGridProps> = ({ snapshot }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { pollutants, weather, forecast24h } = snapshot;

  const maxForecastAqi = Math.max(100, ...forecast24h.map((p) => p.aqi));
  const minForecastAqi = Math.min(...forecast24h.map((p) => p.aqi));
  const chartW = 540;
  const chartH = 140;
  const padX = 24;
  const padY = 18;

  const points = forecast24h.map((pt, idx) => {
    const x = padX + (idx / Math.max(1, forecast24h.length - 1)) * (chartW - padX * 2);
    const ratio = (pt.aqi - Math.max(0, minForecastAqi - 15)) / Math.max(20, maxForecastAqi - Math.max(0, minForecastAqi - 15));
    const y = chartH - padY - ratio * (chartH - padY * 2);
    return { x, y, pt };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : points[0];

  return (
    <section aria-labelledby="telemetry-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="telemetry-heading" className="font-display text-xl font-semibold text-white">
            Atmospheric Intelligence Telemetry
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Pollutant concentrations compared against WHO 24-hour reference thresholds, with live dispersion weather.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <Thermometer className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            <span className="font-mono tabular-nums">{weather.tempC}°C</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Droplets className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            <span className="font-mono tabular-nums">{weather.humidityPct}% RH</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Wind className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            <span className="font-mono tabular-nums">{weather.windSpeedKmh} km/h {weather.windCardinal}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CloudRain className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>{weather.conditionLabel}</span>
          </span>
        </div>
      </div>

      {/* 6 Pollutant Metric Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {POLLUTANT_SPECS.map((spec) => {
          const val = pollutants[spec.key];
          const ratio = val / spec.safeLimit;
          const statusLabel = ratio > 2.0 ? 'High' : ratio > 1.0 ? 'Above WHO Guide' : 'Within Guide';
          const statusColor =
            ratio > 2.0 ? 'text-rose-400' : ratio > 1.0 ? 'text-amber-400' : 'text-emerald-400';
          const barColor =
            ratio > 2.0 ? 'bg-rose-400' : ratio > 1.0 ? 'bg-amber-400' : 'bg-emerald-400';

          return (
            <div
              key={spec.key}
              className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-400">{spec.label}</span>
                  <span className={`text-xs font-medium ${statusColor}`}>{statusLabel}</span>
                </div>

                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="font-mono text-2xl font-semibold tabular-nums text-white">
                    {val}
                  </span>
                  <span className="font-mono text-xs text-slate-400">{spec.unit}</span>
                </div>

                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${Math.min(100, Math.round((ratio / 3) * 100))}%` }}
                  />
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                {spec.plainMeaning}
              </p>
            </div>
          );
        })}
      </div>

      {/* 24-Hour Dispersion Forecast */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-white">24-Hour Atmospheric Trajectory</h3>
            <p className="text-xs text-slate-400">
              Hourly projected US AQI and fine particulate curve for timing outdoor exercise and ventilation.
            </p>
          </div>
          {activePoint && (
            <div className="font-mono text-xs text-slate-200 tabular-nums">
              {activePoint.pt.hourLabel} <span className="text-slate-500">·</span> AQI {activePoint.pt.aqi}{' '}
              <span className="text-slate-500">·</span> PM2.5 {activePoint.pt.pm25} µg/m³
            </div>
          )}
        </div>

        <div className="mt-4 overflow-x-auto">
          <svg
            viewBox={`0 0 ${chartW} ${chartH + 22}`}
            className="w-full min-w-[460px]"
            aria-hidden="true"
          >
            <line x1={padX} y1={chartH - padY} x2={chartW - padX} y2={chartH - padY} stroke="#1E293B" strokeWidth="1" />
            <line x1={padX} y1={padY} x2={chartW - padX} y2={padY} stroke="#1E293B" strokeDasharray="3 3" strokeWidth="1" />

            {polyline && (
              <polyline
                fill="none"
                stroke="#22D3EE"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={polyline}
              />
            )}

            {points.map((p, idx) => (
              <g key={p.pt.isoTime}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={hoveredIdx === idx ? 5 : 3}
                  fill={hoveredIdx === idx ? '#34D399' : '#22D3EE'}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                />
                <text
                  x={p.x}
                  y={chartH + 12}
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {p.pt.hourLabel}
                </text>
              </g>
            ))}
          </svg>
        </div>

        {points.length > 0 && (
          <div
            role="group"
            aria-label="Hourly AQI forecast points"
            className="mt-3 flex flex-wrap gap-1.5"
          >
            {points.map((p, idx) => {
              const selected = (hoveredIdx ?? 0) === idx;
              return (
                <button
                  key={p.pt.isoTime}
                  type="button"
                  onClick={() => setHoveredIdx(idx)}
                  onFocus={() => setHoveredIdx(idx)}
                  aria-pressed={selected}
                  className={`rounded-md border px-2 py-1 font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                    selected
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-800 bg-[#0B1018] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {p.pt.hourLabel} · {p.pt.aqi}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
