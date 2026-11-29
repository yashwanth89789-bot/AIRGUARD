import React, { useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import type { CityEnvironmentalSnapshot, LifestyleRecommendation } from '../types/airguard';
import { postJsonWithRetry } from '../utils/apiClient';

interface LifestyleReprogrammerProps {
  snapshot: CityEnvironmentalSnapshot;
  adoptedIds: string[];
  onToggleAdopt: (routineId: string) => void;
}

function buildBaselineRoutines(snapshot: CityEnvironmentalSnapshot): LifestyleRecommendation[] {
  const highPollution = snapshot.pollutants.aqi > 120;
  return [
    {
      id: 'rec-commute-metro',
      category: 'Commute',
      title: 'Shift arterial car commutes to Metro or Rail corridor',
      whatToChange: `Replace 3 weekly solo car trips in ${snapshot.cityName} with Metro/rail plus a 600m shaded last-mile walk.`,
      whyItMatters: `Stop-and-go congestion elevates roadside NO2 (${snapshot.pollutants.no2} µg/m³) and exposes cabin occupants to tailpipe plumes.`,
      environmentalImpact: 'Avoids ~18–26 kg CO2e per month and lowers local tailpipe NOx along arterial bottlenecks.',
      householdBenefit: 'Cuts monthly fuel spend and removes parking stress during peak commute hours.',
      difficultyAndCost: 'Low difficulty · Saves money immediately',
      estimatedCo2eKgPerMonth: 22.4,
    },
    {
      id: 'rec-outdoor-window',
      category: 'Outdoor Timing',
      title: highPollution ? 'Relocate outdoor runs to low-dispersion off-peak slots' : 'Time outdoor exercise before midday ozone peak',
      whatToChange: highPollution
        ? 'Move morning outdoor jogging indoors or reschedule to late afternoon (15:30–17:00) when boundary layer mixing deepens.'
        : 'Schedule outdoor cycling or running before 08:30 along secondary tree-lined lanes.',
      whyItMatters: `Deep breathing during exercise increases fine particulate inhalation by 4–6× when PM2.5 is ${snapshot.pollutants.pm25} µg/m³.`,
      environmentalImpact: 'Encourages zero-emission active mobility during cleaner atmospheric windows.',
      householdBenefit: 'Reduces airway irritation and preserves weekly cardiovascular fitness safely.',
      difficultyAndCost: 'Low difficulty · Zero cost',
      estimatedCo2eKgPerMonth: 4.5,
    },
    {
      id: 'rec-energy-cooling',
      category: 'Energy',
      title: 'Raise cooling setpoint by 2°C with ceiling fan circulation',
      whatToChange: 'Set AC thermostats to 25–26°C paired with medium ceiling fan airflow, and clean AC pre-filters monthly.',
      whyItMatters: 'Peak cooling demand drives thermal power generation emissions and strains urban neighborhood transformers.',
      environmentalImpact: 'Cuts household cooling electricity by ~15–20%, avoiding ~28 kg CO2e/month.',
      householdBenefit: 'Lowers monthly utility bills by 12–18% without sacrificing thermal comfort.',
      difficultyAndCost: 'Very easy · Zero cost',
      estimatedCo2eKgPerMonth: 28.0,
    },
    {
      id: 'rec-cooking-shopping',
      category: 'Cooking & Shopping',
      title: 'Batch-cook with exhaust hood + consolidate local errands',
      whatToChange: 'Always run kitchen range hood exhaust during frying/roasting and combine grocery pickups into one walking or zero-emission trip.',
      whyItMatters: 'High-heat cooking spikes indoor PM2.5 sharply, while short cold-start car errands emit disproportionate emissions per km.',
      environmentalImpact: 'Avoids ~11 kg CO2e/month from short cold-start trips and reduces indoor particulate spikes.',
      householdBenefit: 'Cleaner kitchen air for family members and fewer weekly errand runs.',
      difficultyAndCost: 'Low difficulty · Zero cost',
      estimatedCo2eKgPerMonth: 11.2,
    },
  ];
}

export const LifestyleReprogrammer: React.FC<LifestyleReprogrammerProps> = ({
  snapshot,
  adoptedIds,
  onToggleAdopt,
}) => {
  const [aiRoutines, setAiRoutines] = useState<LifestyleRecommendation[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  const routines = aiRoutines ?? buildBaselineRoutines(snapshot);
  const filtered =
    categoryFilter === 'All' ? routines : routines.filter((r) => r.category === categoryFilter);

  const handleGenerateAI = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await postJsonWithRetry<{ recommendations: LifestyleRecommendation[] }>(
        '/api/ai/reprogram',
        {
          cityId: snapshot.cityId,
          lat: snapshot.lat,
          lng: snapshot.lng,
        },
        { timeoutMs: 25000, retries: 1 }
      );
      if (!result.ok || !result.data) {
        setError(result.error || 'Unable to generate custom AI routines right now.');
      } else if (
        Array.isArray(result.data.recommendations) &&
        result.data.recommendations.length > 0
      ) {
        setAiRoutines(result.data.recommendations);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <section aria-labelledby="lifestyle-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="lifestyle-heading" className="font-display text-2xl font-semibold text-white">
            AI Lifestyle Reprogrammer
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Explainable, low-emission daily adjustments tailored to {snapshot.cityName} (AQI {snapshot.pollutants.aqi}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#0F1622] border border-slate-800 p-1">
            {['All', 'Commute', 'Outdoor Timing', 'Energy', 'Cooking & Shopping'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  categoryFilter === cat ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleGenerateAI}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            {loading ? 'Generating AI Plan...' : 'Tailor with Gemini AI'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200" role="alert">
          {error} Showing calibrated baseline routines for {snapshot.cityName}.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {filtered.map((rec) => {
          const isAdopted = adoptedIds.includes(rec.id);
          return (
            <article
              key={rec.id}
              className="flex flex-col justify-between rounded-xl border border-slate-800/90 bg-[#0F1622] p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                  <span>{rec.category} · {rec.difficultyAndCost}</span>
                  <span className="font-mono text-emerald-300 tabular-nums">
                    ~{rec.estimatedCo2eKgPerMonth} kg CO2e/mo
                  </span>
                </div>

                <h3 className="mt-2 font-display text-lg font-semibold text-white">
                  {rec.title}
                </h3>

                <dl className="mt-4 space-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-medium text-cyan-300">1. What to change</dt>
                    <dd className="mt-0.5 text-slate-200">{rec.whatToChange}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-400">2. Why it matters</dt>
                    <dd className="mt-0.5 text-slate-300">{rec.whyItMatters}</dd>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 pt-2 border-t border-slate-800/70">
                    <div>
                      <dt className="text-xs font-medium text-emerald-300">3. Environmental impact</dt>
                      <dd className="mt-0.5 text-xs text-slate-300">{rec.environmentalImpact}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-slate-300">4. Household benefit</dt>
                      <dd className="mt-0.5 text-xs text-slate-300">{rec.householdBenefit}</dd>
                    </div>
                  </div>
                </dl>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-800/80 pt-4">
                <span className="text-xs text-slate-400">5. {rec.difficultyAndCost}</span>
                <button
                  type="button"
                  onClick={() => onToggleAdopt(rec.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    isAdopted
                      ? 'border border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                      : 'border border-slate-700 bg-slate-800/80 text-slate-200 hover:border-cyan-400/50'
                  }`}
                >
                  {isAdopted && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  {isAdopted ? 'Adopted in Daily Plan' : 'Adopt Routine'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
