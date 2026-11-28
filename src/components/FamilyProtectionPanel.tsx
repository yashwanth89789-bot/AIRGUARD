import React, { useState } from 'react';
import { Plus, Shield, Trash2 } from 'lucide-react';
import type { CityEnvironmentalSnapshot, FamilyMemberProfile, FamilyRole } from '../types/airguard';
import { buildFamilyGuidance, classifyAQI } from '../utils/environmentalMath';

interface FamilyProtectionPanelProps {
  snapshot: CityEnvironmentalSnapshot;
  members: FamilyMemberProfile[];
  onAddMember: (member: Omit<FamilyMemberProfile, 'id'>) => Promise<void>;
  onRemoveMember: (id: string) => Promise<void>;
}

const ROLES: FamilyRole[] = ['Child', 'Elderly', 'Outdoor Worker', 'School Commuter', 'General Adult'];

export const FamilyProtectionPanel: React.FC<FamilyProtectionPanelProps> = ({
  snapshot,
  members,
  onAddMember,
  onRemoveMember,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<FamilyRole>('Child');
  const [ageGroup, setAgeGroup] = useState('9 yrs');
  const [sensitivity, setSensitivity] = useState<'Standard' | 'Elevated' | 'High'>('Elevated');
  const [commuteMode, setCommuteMode] = useState('School Bus');
  const [outdoorWindow, setOutdoorWindow] = useState('16:00 – 17:00');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const aqiMeta = classifyAQI(snapshot.pollutants.aqi);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onAddMember({
        name: name.trim(),
        role,
        ageGroup,
        respiratorySensitivity: sensitivity,
        outdoorWindow,
        commuteMode,
        notes,
      });
      setName('');
      setNotes('');
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="family-heading" className="space-y-6 pt-4 border-t border-slate-800/80">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="family-heading" className="font-display text-2xl font-semibold text-white">
            AI Family Protection Planner
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Household-specific exposure routines for children, older adults, commuters, and outdoor workers in {snapshot.cityName}.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 transition-colors cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {showForm ? 'Cancel' : 'Add Family Profile'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-800 bg-[#0F1622] p-5 grid gap-4 sm:grid-cols-3"
        >
          <div>
            <label htmlFor="fam-name" className="block text-xs font-medium text-slate-300">
              Member Name
            </label>
            <input
              id="fam-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Meera"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="fam-role" className="block text-xs font-medium text-slate-300">
              Profile Role
            </label>
            <select
              id="fam-role"
              value={role}
              onChange={(e) => setRole(e.target.value as FamilyRole)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="fam-sens" className="block text-xs font-medium text-slate-300">
              Sensitivity Level
            </label>
            <select
              id="fam-sens"
              value={sensitivity}
              onChange={(e) => setSensitivity(e.target.value as 'Standard' | 'Elevated' | 'High')}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              <option value="Standard">Standard</option>
              <option value="Elevated">Elevated</option>
              <option value="High">High</option>
            </select>
          </div>

          <div>
            <label htmlFor="fam-age" className="block text-xs font-medium text-slate-300">
              Age / Group
            </label>
            <input
              id="fam-age"
              type="text"
              value={ageGroup}
              onChange={(e) => setAgeGroup(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="fam-commute" className="block text-xs font-medium text-slate-300">
              Typical Commute / Routine
            </label>
            <input
              id="fam-commute"
              type="text"
              value={commuteMode}
              onChange={(e) => setCommuteMode(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="fam-window" className="block text-xs font-medium text-slate-300">
              Preferred Outdoor Window
            </label>
            <input
              id="fam-window"
              type="text"
              value={outdoorWindow}
              onChange={(e) => setOutdoorWindow(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3 flex items-center justify-between gap-4 pt-2">
            <input
              type="text"
              aria-label="Additional routine notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional routine notes (e.g., outdoor shift hours or school drop-off)"
              className="flex-1 rounded-lg border border-slate-700 bg-[#080C12] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Member'}
            </button>
          </div>
        </form>
      )}

      {/* Family Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {members.map((member) => {
          const guidance = buildFamilyGuidance(member, snapshot.pollutants);
          return (
            <article
              key={member.id}
              className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-400">
                      {member.role} · {member.ageGroup} · {member.respiratorySensitivity} sensitivity
                    </div>
                    <h3 className="mt-1 font-display text-lg font-semibold text-white">
                      {member.name}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveMember(member.id)}
                    aria-label={`Remove ${member.name} from family planner`}
                    className="rounded-md p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-300 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-3 text-xs font-medium text-cyan-300">
                  Directive: {guidance.statusLabel}
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                  {guidance.recommendedAction}
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  Commute: {guidance.commuteAdvice}
                </p>
              </div>

              <div className="mt-4 border-t border-slate-800/70 pt-3 text-xs text-slate-400 flex items-center justify-between">
                <span>Window: {member.outdoorWindow}</span>
                <span>{member.commuteMode}</span>
              </div>
            </article>
          );
        })}
      </div>

      {/* Emergency Smog Checklist & Non-Medical Disclaimer */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B1018] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Shield className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <span>Severe Pollution Emergency Action Checklist</span>
          </div>
          <span className={`text-xs font-medium ${aqiMeta.textColorClass}`}>
            Current Alert Tier: {aqiMeta.label}
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs text-slate-300">
          <div className="rounded-lg border border-slate-800 bg-[#0F1622] p-3.5">
            <div className="font-semibold text-slate-100">1. Create a Clean Room</div>
            <p className="mt-1 text-slate-400">Seal one bedroom with a running True HEPA purifier for sleeping and vulnerable family members.</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0F1622] p-3.5">
            <div className="font-semibold text-slate-100">2. Respirator Fit Check</div>
            <p className="mt-1 text-slate-400">Use properly fitted N95/FFP2/KF94 masks outdoors rather than loose cloth scarves during AQI &gt; 150.</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0F1622] p-3.5">
            <div className="font-semibold text-slate-100">3. School & Shift Adjustment</div>
            <p className="mt-1 text-slate-400">Request indoor recess and rotate heavy outdoor worker tasks to mid-afternoon dispersion windows.</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0F1622] p-3.5">
            <div className="font-semibold text-slate-100">4. Medical Readiness</div>
            <p className="mt-1 text-slate-400">Keep prescribed inhalers/medications accessible as directed by your personal physician.</p>
          </div>
        </div>

        <p className="mt-4 text-[11px] text-slate-400">
          Health Guidance Notice: AIRGUARD AI provides evidence-based environmental exposure guidance and does not diagnose medical conditions or replace advice from a licensed clinician.
        </p>
      </div>
    </section>
  );
};
