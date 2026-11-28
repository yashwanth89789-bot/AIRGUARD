import React, { useState } from 'react';
import { ArrowUp, Plus, Users } from 'lucide-react';
import type {
  CityEnvironmentalSnapshot,
  CleanupCampaign,
  CommunityCategory,
  CommunityReport,
} from '../types/airguard';

interface CommunityNetworkProps {
  snapshot: CityEnvironmentalSnapshot;
  reports: CommunityReport[];
  campaigns: CleanupCampaign[];
  onSubmitReport: (input: {
    neighborhood: string;
    category: CommunityCategory;
    severity: 'Low' | 'Moderate' | 'High';
    description: string;
    anonymous: boolean;
  }) => Promise<void>;
  onUpvoteReport: (reportId: string) => Promise<void>;
  onToggleCampaign: (campaignId: string) => Promise<void>;
}

const CATEGORIES: CommunityCategory[] = [
  'Waste Burning',
  'Construction Dust',
  'Traffic Congestion',
  'Industrial Plume',
  'Clean Corridor',
];

export const CommunityNetwork: React.FC<CommunityNetworkProps> = ({
  snapshot,
  reports,
  campaigns,
  onSubmitReport,
  onUpvoteReport,
  onToggleCampaign,
}) => {
  const [sourceFilter, setSourceFilter] = useState<'all' | 'verified' | 'citizen'>('all');
  const [showForm, setShowForm] = useState(false);
  const [neighborhood, setNeighborhood] = useState('');
  const [category, setCategory] = useState<CommunityCategory>('Construction Dust');
  const [severity, setSeverity] = useState<'Low' | 'Moderate' | 'High'>('Moderate');
  const [description, setDescription] = useState('');
  const [anonymous, setAnonymous] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!neighborhood.trim() || description.trim().length < 6) return;
    setSubmitting(true);
    try {
      await onSubmitReport({
        neighborhood: neighborhood.trim(),
        category,
        severity,
        description: description.trim(),
        anonymous,
      });
      setNeighborhood('');
      setDescription('');
      setShowForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-labelledby="community-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="community-heading" className="font-display text-2xl font-semibold text-white">
            Community Pollution Intelligence Network
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Neighborhood observations, shared mobility corridors, and cleanup drives in {snapshot.cityName}. Citizen reports are labeled separately from verified monitoring stations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0F1622] p-1">
            {[
              { id: 'all', label: 'All Signals' },
              { id: 'verified', label: 'Verified Monitors' },
              { id: 'citizen', label: 'Citizen Reports' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSourceFilter(tab.id as 'all' | 'verified' | 'citizen')}
                className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  sourceFilter === tab.id ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {showForm ? 'Cancel' : 'Report Observation'}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-800 bg-[#0F1622] p-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="rep-neighborhood" className="block text-xs font-medium text-slate-300">
                Neighborhood / Junction
              </label>
              <input
                id="rep-neighborhood"
                type="text"
                required
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                placeholder="e.g., Kondapur Main Road"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rep-cat" className="block text-xs font-medium text-slate-300">
                Observation Category
              </label>
              <select
                id="rep-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as CommunityCategory)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rep-sev" className="block text-xs font-medium text-slate-300">
                Observed Intensity
              </label>
              <select
                id="rep-sev"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as 'Low' | 'Moderate' | 'High')}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                <option value="Low">Low</option>
                <option value="Moderate">Moderate</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="rep-desc" className="block text-xs font-medium text-slate-300">
              Observation Details
            </label>
            <textarea
              id="rep-desc"
              required
              minLength={6}
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe visible smoke, construction dust, or clean commute corridor conditions..."
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
                className="h-4 w-4 accent-cyan-400 rounded cursor-pointer"
              />
              Post anonymously (protects neighborhood privacy)
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Publish Citizen Observation'}
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* Feed Column */}
        <div className="space-y-4">
          {sourceFilter !== 'citizen' && (
            <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5">
              <div className="flex items-center justify-between text-xs text-cyan-300 font-medium mb-3">
                <span>Verified Monitoring Stations (Reference Grade)</span>
                <span>{snapshot.stations.length} active</span>
              </div>
              <div className="divide-y divide-slate-800/70">
                {snapshot.stations.map((st) => (
                  <div key={st.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-medium text-slate-100">{st.name}</div>
                      <div className="text-slate-400 mt-0.5">
                        Verified Sensor · {st.agency} · Updated {new Date(st.lastUpdatedIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-semibold text-white">AQI {st.aqi}</div>
                      <div className="text-slate-400">PM2.5 {st.pm25}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {sourceFilter !== 'verified' && (
            <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5">
              <div className="flex items-center justify-between text-xs text-amber-300 font-medium mb-3">
                <span>Citizen-Submitted Neighborhood Observations (Unverified)</span>
                <span>{reports.length} reports</span>
              </div>
              {reports.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">
                  No citizen observations recorded for {snapshot.cityName} yet. Submit the first local report above.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/70">
                  {reports.map((rep) => (
                    <article key={rep.id} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="text-xs text-slate-400">
                            <span className={rep.category === 'Clean Corridor' ? 'text-emerald-300 font-medium' : 'text-amber-300 font-medium'}>
                              {rep.category}
                            </span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>{rep.severity} intensity</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>{rep.authorLabel}</span>
                          </div>
                          <h3 className="mt-1 text-sm font-semibold text-white">{rep.neighborhood}</h3>
                          <p className="mt-1 text-xs leading-relaxed text-slate-300">{rep.description}</p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onUpvoteReport(rep.id)}
                          aria-label={`Confirm observation at ${rep.neighborhood}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#0B1018] px-2.5 py-1.5 font-mono text-xs text-slate-200 hover:border-cyan-400/50 cursor-pointer shrink-0"
                        >
                          <ArrowUp className="h-3 w-3 text-cyan-400" aria-hidden="true" />
                          {rep.upvotes}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Campaigns & Shared Mobility Column */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Neighborhood Cleanups & Mobility Challenges</span>
            </div>

            {campaigns.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">
                No scheduled drives in {snapshot.cityName} this week. Check back or start a school-zone no-idling pledge.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {campaigns.map((camp) => (
                  <div key={camp.id} className="rounded-lg border border-slate-800 bg-[#0B1018] p-4">
                    <div className="text-xs text-slate-400">
                      {camp.neighborhood} · {camp.scheduleLabel}
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-white">{camp.title}</h3>
                    <p className="mt-1 text-xs text-slate-300 leading-relaxed">{camp.goalSummary}</p>

                    <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-800/70">
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        {camp.participants} participants
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleCampaign(camp.id)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          camp.joined
                            ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        {camp.joined ? 'Joined Challenge' : 'Join Campaign'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
