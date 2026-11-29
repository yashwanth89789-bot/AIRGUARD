import React, { useState } from 'react';
import { RefreshCw, ShieldAlert, Wind } from 'lucide-react';
import type { CityEnvironmentalSnapshot, CityVoiceBriefing } from '../types/airguard';
import { classifyAQI, evaluateVentilationSafety } from '../utils/environmentalMath';

interface CityVoiceHeroProps {
  snapshot: CityEnvironmentalSnapshot | null;
  briefing: CityVoiceBriefing | null;
  briefingLoading: boolean;
  briefingError: string | null;
  isSyncingLive?: boolean;
  onRefreshBriefing: () => void;
  onOpenChatWithPrompt: (prompt: string) => void;
}

export const CityVoiceHero: React.FC<CityVoiceHeroProps> = ({
  snapshot,
  briefing,
  briefingLoading,
  briefingError,
  isSyncingLive = false,
  onRefreshBriefing,
  onOpenChatWithPrompt,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (!snapshot) {
    return (
      <section className="rounded-xl border border-slate-800 bg-[#0F1622] p-6 sm:p-8 animate-pulse">
        <div className="h-6 w-48 rounded bg-slate-800" />
        <div className="mt-4 h-10 w-3/4 rounded bg-slate-800" />
        <div className="mt-4 h-24 w-full rounded bg-slate-800" />
      </section>
    );
  }

  const aqiMeta = classifyAQI(snapshot.pollutants.aqi);
  const vent = evaluateVentilationSafety(
    snapshot.pollutants.pm25,
    snapshot.weather.windSpeedKmh,
    snapshot.weather.humidityPct
  );

  // Deterministic non-AI telemetry synthesis used ONLY to label & display factual readings if AI endpoint errors
  const fallbackBriefing = {
    greeting: `Good day, ${snapshot.cityName}. Atmospheric conditions currently register an AQI of ${snapshot.pollutants.aqi} (${aqiMeta.shortLabel}).`,
    atmosphereSummary: `Fine particulate matter (PM2.5) stands at ${snapshot.pollutants.pm25.toFixed(1)} µg/m³ alongside PM10 at ${snapshot.pollutants.pm10.toFixed(1)} µg/m³ under ${snapshot.weather.conditionLabel.toLowerCase()} skies.`,
    causeExplanation: `Surface winds are moving at ${snapshot.weather.windSpeedKmh} km/h from the ${snapshot.weather.windCardinal} at ${snapshot.weather.humidityPct}% humidity, ${snapshot.weather.windSpeedKmh < 8 ? 'limiting horizontal dispersion near busy traffic corridors' : 'supporting moderate urban dispersion'}.`,
    vulnerableGroups: aqiMeta.guidance,
    familyActionPlan: [
      vent.headline,
      aqiMeta.outdoorExerciseSafe
        ? 'Outdoor cardio is safe on lower-traffic streets away from major junctions.'
        : 'Move vigorous outdoor running and children’s field sports indoors today.',
      aqiMeta.maskRecommended
        ? 'Wear a well-fitted N95/FFP2 respirator along congested commuter spines.'
        : 'Prefer metro, rail, or tree-lined secondary routes during rush hour.',
    ],
    everydayChoices: [
      'Replace one solo car or two-wheeler trip with Metro or shared transit.',
      'Use kitchen exhaust ventilation while cooking and avoid open dry-waste burning.',
      'Raise thermostat cooling by 1–2°C and rely on ceiling fan circulation.',
    ],
  };

  const activeContent = briefing ?? fallbackBriefing;
  const formattedTime = new Date(snapshot.fetchedAtIso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  // Gauge angle for 0..350 AQI arc
  const pct = Math.min(1, Math.max(0, snapshot.pollutants.aqi / 350));
  const arcLength = 251.2;
  const dashOffset = arcLength * (1 - pct);

  return (
    <section
      aria-labelledby="city-voice-heading"
      className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#0F1622]"
    >
      <div className="relative min-h-[260px] border-b border-slate-800/80">
        {!imgFailed ? (
          <img
            src="/src/assets/images/city_atmosphere_hero_1795872495120.jpg"
            alt={`${snapshot.cityName} urban skyline atmospheric layer`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#0D1A2D] via-[#0B121E] to-[#080C12]"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#080C12]/95 via-[#0B111B]/85 to-[#080C12]/90"
        />

        <div className="relative z-10 grid gap-8 p-6 sm:p-8 lg:grid-cols-[1fr_320px] lg:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-medium text-cyan-300">Living City Voice</span>
              <span aria-hidden="true">·</span>
              <span>{snapshot.cityName}, {snapshot.country}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Synced {formattedTime}</span>
              <span aria-hidden="true">·</span>
              <span>
                {snapshot.sourceMode === 'LIVE_OPEN_METEO' ? 'Live Atmospheric Feed' : 'Calibrated Baseline'}
              </span>
              {isSyncingLive && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-cyan-300/90">Syncing live telemetry…</span>
                </>
              )}
            </div>

            <h1
              id="city-voice-heading"
              className="mt-3 max-w-3xl font-display text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl text-balance leading-snug"
            >
              “{activeContent.greeting}”
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">
              {activeContent.atmosphereSummary} {activeContent.causeExplanation}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onRefreshBriefing}
                disabled={briefingLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111926]/90 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/60 hover:text-cyan-200 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${briefingLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                {briefingLoading ? 'Synthesizing City Voice...' : 'Refresh AI Briefing'}
              </button>

              <button
                type="button"
                onClick={() =>
                  onOpenChatWithPrompt(
                    `What should my household do right now in ${snapshot.cityName} given AQI ${snapshot.pollutants.aqi} and wind ${snapshot.weather.windSpeedKmh} km/h?`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400/15 border border-cyan-400/40 px-3.5 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-400/25 transition-colors cursor-pointer"
              >
                Ask Follow-up to {snapshot.cityName}
              </button>
            </div>

            {briefingError && (
              <p className="mt-3 text-xs text-amber-300/90" role="status">
                Live AI briefing note: {briefingError} Showing verified telemetry synthesis.
              </p>
            )}
          </div>

          {/* Live AQI Instrument Gauge */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800/90 bg-[#0A0F18]/90 p-5">
            <div className="flex w-full items-center justify-between text-xs text-slate-400">
              <span>Live US AQI</span>
              <span className={`font-medium ${aqiMeta.textColorClass}`}>{aqiMeta.shortLabel}</span>
            </div>

            <div className="relative mt-2 flex items-center justify-center">
              <svg width="200" height="120" viewBox="0 0 200 120" aria-label={`AQI gauge reading ${snapshot.pollutants.aqi}`}>
                <path
                  d="M 20 100 A 80 80 0 0 1 180 100"
                  fill="none"
                  stroke="#1E293B"
                  strokeWidth="12"
                  strokeLinecap="round"
                />
                <path
                  d="M 20 100 A 80 80 0 0 1 180 100"
                  fill="none"
                  stroke={aqiMeta.accentHex}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={arcLength}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute bottom-2 text-center">
                <div className="font-mono text-4xl font-semibold tabular-nums text-white">
                  {snapshot.pollutants.aqi}
                </div>
                <div className="text-xs text-slate-400">US AQI Index</div>
              </div>
            </div>

            <div className="mt-3 grid w-full grid-cols-2 gap-3 border-t border-slate-800 pt-3 text-xs">
              <div>
                <div className="text-slate-400">PM2.5</div>
                <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-100">
                  {snapshot.pollutants.pm25.toFixed(1)} <span className="text-[11px] font-normal text-slate-400">µg/m³</span>
                </div>
              </div>
              <div>
                <div className="text-slate-400">Wind Dispersion</div>
                <div className="mt-0.5 flex items-center gap-1 font-mono text-sm font-semibold tabular-nums text-slate-100">
                  <Wind className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  {snapshot.weather.windSpeedKmh} <span className="text-[11px] font-normal text-slate-400">km/h {snapshot.weather.windCardinal}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3-Column Actionable Synthesis Strip */}
      <div className="grid divide-y divide-slate-800/80 md:grid-cols-3 md:divide-x md:divide-y-0">
        <div className="p-5 sm:p-6">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Who May Be More Exposed</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {activeContent.vulnerableGroups}
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-cyan-300">What Families Should Do Today</div>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-300">
            {activeContent.familyActionPlan.slice(0, 3).map((step, i) => (
              <li key={i} className="flex gap-2">
                <span className="font-mono text-xs text-slate-500 mt-0.5">0{i + 1}.</span>
                <span>{step}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-emerald-300">Choices That Lower Your Footprint</div>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-300">
            {activeContent.everydayChoices.slice(0, 3).map((choice, i) => (
              <li key={i} className="flex gap-2">
                <span className="font-mono text-xs text-slate-500 mt-0.5">0{i + 1}.</span>
                <span>{choice}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-800/70 bg-[#0B1018] px-6 py-2.5 text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
        <span>Source: {snapshot.sourceAttribution}</span>
        <span>{briefing?.source === 'GEMINI_AI' ? 'City Voice generated via Gemini AI' : 'Telemetry synthesis active'}</span>
      </div>
    </section>
  );
};
