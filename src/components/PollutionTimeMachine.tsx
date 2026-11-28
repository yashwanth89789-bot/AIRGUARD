import React, { useMemo, useState } from 'react';
import { Clock, Info } from 'lucide-react';
import type { CityEnvironmentalSnapshot } from '../types/airguard';
import { calculateTimeMachineProjection } from '../utils/environmentalMath';

interface PollutionTimeMachineProps {
  snapshot: CityEnvironmentalSnapshot;
}

export const PollutionTimeMachine: React.FC<PollutionTimeMachineProps> = ({ snapshot }) => {
  const [carTripsReplaced, setCarTripsReplaced] = useState(16);
  const [avgTripKm, setAvgTripKm] = useState(12);
  const [electricityCutPct, setElectricityCutPct] = useState(20);
  const [avoidPeakSmog, setAvoidPeakSmog] = useState(true);
  const [eliminateWasteBurn, setEliminateWasteBurn] = useState(true);

  const projection = useMemo(
    () =>
      calculateTimeMachineProjection(
        {
          carTripsReplacedPerMonth: carTripsReplaced,
          avgTripDistanceKm: avgTripKm,
          electricityReductionPct: electricityCutPct,
          avoidPeakSmogHours: avoidPeakSmog,
          eliminateWasteBurning: eliminateWasteBurn,
        },
        snapshot.pollutants.aqi
      ),
    [carTripsReplaced, avgTripKm, electricityCutPct, avoidPeakSmog, eliminateWasteBurn, snapshot.pollutants.aqi]
  );

  return (
    <section aria-labelledby="timemachine-heading" className="space-y-6">
      <div>
        <div className="flex items-center gap-2 text-xs font-medium text-cyan-300">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>30-Day Counterfactual Simulator</span>
        </div>
        <h2 id="timemachine-heading" className="mt-1 font-display text-2xl font-semibold text-white">
          Pollution Time Machine: What If Your Family Changes for 30 Days?
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Simulate 30-day shifts in household transport, energy, exposure timing, and waste habits inside {snapshot.cityName}.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        {/* Controls Column */}
        <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-6 space-y-5">
          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="tm-trips" className="font-medium text-slate-200">
                Car Trips Replaced by Transit/Cycle
              </label>
              <span className="font-mono text-cyan-300 tabular-nums">{carTripsReplaced} trips / 30d</span>
            </div>
            <input
              id="tm-trips"
              type="range"
              min={0}
              max={60}
              step={2}
              value={carTripsReplaced}
              onChange={(e) => setCarTripsReplaced(Number(e.target.value))}
              className="mt-2 w-full accent-cyan-400 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="tm-dist" className="font-medium text-slate-200">
                Average Round-Trip Distance
              </label>
              <span className="font-mono text-cyan-300 tabular-nums">{avgTripKm} km</span>
            </div>
            <input
              id="tm-dist"
              type="range"
              min={2}
              max={30}
              step={1}
              value={avgTripKm}
              onChange={(e) => setAvgTripKm(Number(e.target.value))}
              className="mt-2 w-full accent-cyan-400 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="tm-elec" className="font-medium text-slate-200">
                Household Electricity Reduction
              </label>
              <span className="font-mono text-emerald-300 tabular-nums">{electricityCutPct}%</span>
            </div>
            <input
              id="tm-elec"
              type="range"
              min={0}
              max={50}
              step={5}
              value={electricityCutPct}
              onChange={(e) => setElectricityCutPct(Number(e.target.value))}
              className="mt-2 w-full accent-emerald-400 cursor-pointer"
            />
          </div>

          <div className="space-y-3 border-t border-slate-800 pt-4">
            <label className="flex items-start gap-3 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={avoidPeakSmog}
                onChange={(e) => setAvoidPeakSmog(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-cyan-400 rounded cursor-pointer"
              />
              <span>
                <span className="font-medium block">Avoid peak morning/evening smog hours</span>
                <span className="text-slate-400">Shift outdoor exercise and walks to lower-AQI windows.</span>
              </span>
            </label>

            <label className="flex items-start gap-3 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={eliminateWasteBurn}
                onChange={(e) => setEliminateWasteBurn(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-emerald-400 rounded cursor-pointer"
              />
              <span>
                <span className="font-medium block">Eliminate dry-leaf / household waste burning</span>
                <span className="text-slate-400">Compost organics and prevent localized black-carbon smoke.</span>
              </span>
            </label>
          </div>
        </div>

        {/* Simulation Outputs */}
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5">
              <div className="text-xs text-slate-400">Household CO2e Avoided (30d)</div>
              <div className="mt-2 font-mono text-3xl font-semibold text-emerald-300 tabular-nums">
                {projection.householdCo2eAvoidedKg} <span className="text-xs font-normal text-slate-400">kg</span>
              </div>
              <div className="mt-2 text-xs text-slate-400">Estimated direct household reduction</div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5">
              <div className="text-xs text-slate-400">Fuel & Energy Conserved</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-cyan-300 tabular-nums">
                {projection.fuelSavedLiters} L <span className="text-slate-500">·</span> {projection.electricitySavedKwh} kWh
              </div>
              <div className="mt-2 text-xs text-slate-400">Petrol saved + grid electricity avoided</div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5 sm:col-span-2 lg:col-span-1">
              <div className="text-xs text-slate-400">High-Exposure Hours Avoided</div>
              <div className="mt-2 font-mono text-3xl font-semibold text-white tabular-nums">
                {projection.highExposureHoursAvoided} <span className="text-xs font-normal text-slate-400">hrs</span>
              </div>
              <div className="mt-2 text-xs text-slate-400">Personal outdoor particulate load reduced</div>
            </div>
          </div>

          {/* Sustainability Score Progression */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  30-Day Sustainability Score Trajectory
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Projected personal score change based on verified lifestyle shifts.
                </p>
              </div>
              <div className="font-mono text-lg font-semibold text-emerald-300 tabular-nums">
                {projection.baselineScore} → {projection.projectedScore}{' '}
                <span className="text-xs text-slate-400">(+{projection.scoreDelta} pts)</span>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>Current Baseline Habit</span>
                  <span className="font-mono tabular-nums">{projection.baselineScore} / 100</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-slate-500"
                    style={{ width: `${projection.baselineScore}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-cyan-300 mb-1">
                  <span>Simulated 30-Day Routine</span>
                  <span className="font-mono tabular-nums">{projection.projectedScore} / 100</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-200"
                    style={{ width: `${projection.projectedScore}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Mandatory Citywide vs Household Distinction */}
          <div className="rounded-xl border border-cyan-500/25 bg-[#0B111C] p-5 flex gap-3">
            <Info className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs leading-relaxed text-slate-300">
              <span className="font-semibold text-white">Scientific Attribution Boundary: </span>
              {projection.cityAqiDisclaimer}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
