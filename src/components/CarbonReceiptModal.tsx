import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Receipt, X } from 'lucide-react';
import type { TrackedActivity } from '../types/airguard';
import { calculateCarbonReceipt } from '../utils/environmentalMath';

interface CarbonReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  activities: TrackedActivity[];
  onAddActivity: (activity: Omit<TrackedActivity, 'id' | 'timestampIso'>) => Promise<void>;
}

const PRESET_DECISIONS: Array<Omit<TrackedActivity, 'id' | 'timestampIso'>> = [
  {
    title: 'Avoided one private car trip (8 km metro/walk)',
    category: 'Transport',
    co2eDeltaKg: -1.2,
    assumptionNote: 'Estimated car (0.192 kg/km) minus Metro (0.041 kg/km) over 8 km',
  },
  {
    title: 'Air-dried laundry instead of electric dryer cycle',
    category: 'Energy',
    co2eDeltaKg: -1.65,
    assumptionNote: '2.4 kWh avoided × 0.68 kg CO2e/kWh grid intensity',
  },
  {
    title: 'Composted kitchen organics (avoided burn/landfill)',
    category: 'Waste',
    co2eDeltaKg: -0.75,
    assumptionNote: 'Avoided methane & open waste smoke equivalent for 1.5 kg organics',
  },
];

export const CarbonReceiptModal: React.FC<CarbonReceiptModalProps> = ({
  isOpen,
  onClose,
  activities,
  onAddActivity,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TrackedActivity['category']>('Transport');
  const [co2eDeltaKg, setCo2eDeltaKg] = useState('-1.2');
  const [assumptionNote, setAssumptionNote] = useState('Estimated travel mode shift');
  const [saving, setSaving] = useState(false);

  const summary = useMemo(() => calculateCarbonReceipt(activities), [activities]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onAddActivity({
        title: title.trim(),
        category,
        co2eDeltaKg: Number(co2eDeltaKg) || -1.0,
        assumptionNote: assumptionNote.trim() || 'Estimated daily action',
      });
      setTitle('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-title"
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-slate-800 bg-[#0B1018]">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Receipt className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <div>
              <h2 id="receipt-title" className="font-display text-base font-semibold text-white">
                Your Invisible Carbon Receipt
              </h2>
              <p className="text-xs text-slate-400">
                Daily itemized estimates with transparent emission assumptions
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Carbon Receipt"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Receipt Ledger Summary */}
          <div className="rounded-xl border border-dashed border-slate-700 bg-[#0F1622] p-5 font-mono text-xs">
            <div className="flex justify-between text-slate-400 pb-2 border-b border-slate-800">
              <span>DAILY ENVIRONMENTAL LEDGER</span>
              <span>ESTIMATED CO2e</span>
            </div>

            <div className="mt-3 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-300">Tracked Emissions</span>
                <span className="text-slate-100 tabular-nums">+{summary.totalEmittedKg} kg</span>
              </div>
              <div className="flex justify-between">
                <span className="text-emerald-300">Avoided via Decisions</span>
                <span className="text-emerald-300 tabular-nums">-{summary.totalAvoidedKg} kg</span>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-2 text-sm font-semibold">
                <span className="text-white">Net Daily Footprint</span>
                <span className={summary.netBalanceKg <= 0 ? 'text-emerald-300' : 'text-cyan-300'}>
                  {summary.netBalanceKg > 0 ? `+${summary.netBalanceKg}` : summary.netBalanceKg} kg CO2e
                </span>
              </div>
              <div className="flex justify-between pt-1 text-slate-400">
                <span>Personal Sustainability Score</span>
                <span className="text-cyan-300 font-semibold">{summary.sustainabilityScore} / 100</span>
              </div>
            </div>
          </div>

          {/* Quick-Log Sustainable Decisions */}
          <div>
            <div className="text-xs font-medium text-slate-300 mb-2.5">
              Quick-Log Today’s Sustainable Decisions
            </div>
            <div className="space-y-2">
              {PRESET_DECISIONS.map((preset, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onAddActivity(preset)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0F1622] px-3.5 py-2.5 text-left text-xs hover:border-emerald-500/40 transition-colors cursor-pointer"
                >
                  <div>
                    <div className="font-medium text-slate-200">{preset.title}</div>
                    <div className="text-[11px] text-slate-400">{preset.assumptionNote}</div>
                  </div>
                  <span className="font-mono text-emerald-300 whitespace-nowrap shrink-0">
                    {preset.co2eDeltaKg} kg
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Custom Activity Form */}
          <form onSubmit={handleCustomSubmit} className="rounded-xl border border-slate-800 bg-[#0F1622] p-4 space-y-3">
            <div className="text-xs font-medium text-white">Log Custom Activity</div>
            <div>
              <label htmlFor="receipt-activity-title" className="block text-[11px] font-medium text-slate-400 mb-1">
                Activity description
              </label>
              <input
                id="receipt-activity-title"
                type="text"
                required
                minLength={3}
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Cycled 6 km for groceries"
                className="w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="receipt-activity-category" className="block text-[11px] font-medium text-slate-400 mb-1">
                  Category
                </label>
                <select
                  id="receipt-activity-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TrackedActivity['category'])}
                  className="w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                >
                  <option value="Transport">Transport</option>
                  <option value="Energy">Energy</option>
                  <option value="Waste">Waste</option>
                  <option value="Exposure">Exposure</option>
                </select>
              </div>
              <div>
                <label htmlFor="receipt-activity-co2e" className="block text-[11px] font-medium text-slate-400 mb-1">
                  CO2e delta (kg)
                </label>
                <input
                  id="receipt-activity-co2e"
                  type="number"
                  step="0.1"
                  min={-500}
                  max={500}
                  value={co2eDeltaKg}
                  onChange={(e) => setCo2eDeltaKg(e.target.value)}
                  aria-label="Estimated CO2e change in kg (negative for avoided)"
                  className="w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label htmlFor="receipt-activity-note" className="block text-[11px] font-medium text-slate-400 mb-1">
                Calculation assumption
              </label>
              <input
                id="receipt-activity-note"
                type="text"
                maxLength={240}
                value={assumptionNote}
                onChange={(e) => setAssumptionNote(e.target.value)}
                placeholder="Calculation assumption (e.g. 6 km × 0.19 kg/km)"
                className="w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-xs text-slate-300 focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? 'Logging...' : 'Add to Today’s Receipt'}
            </button>
          </form>

          {/* Itemized History */}
          <div>
            <div className="text-xs font-medium text-slate-300 mb-2">Tracked Items Today</div>
            <ul className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#0F1622]">
              {activities.map((act) => (
                <li key={act.id} className="p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-200">{act.title}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {act.category} · {act.assumptionNote}
                      </div>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                        act.co2eDeltaKg <= 0 ? 'text-emerald-300' : 'text-slate-300'
                      }`}
                    >
                      {act.co2eDeltaKg > 0 ? `+${act.co2eDeltaKg}` : act.co2eDeltaKg} kg
                    </span>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-slate-400">
              All values are transparent household estimates using standard transport and grid emission factors (clearly distinguished from ambient atmospheric measurements).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
