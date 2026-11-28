import React from 'react';
import { Crosshair, LogIn, LogOut, Receipt, RefreshCw, UserCheck } from 'lucide-react';
import { CITY_CATALOG } from '../data/cities';
import type { UserAccount } from '../types/airguard';
import { PWAInstallButton } from './OfflineIndicator';

interface WorkspaceBarProps {
  selectedCityId: string;
  customLocationLabel: string | null;
  onSelectCity: (cityId: string) => void;
  onUseGeolocation: () => void;
  onRefreshTelemetry: () => void;
  isRefreshing: boolean;
  sustainabilityScore: number;
  netCarbonKg: number;
  onOpenReceipt: () => void;
  user: UserAccount | null;
  onOpenAuth: () => void;
  onSignOut: () => void;
  geoError: string | null;
}

export const WorkspaceBar: React.FC<WorkspaceBarProps> = ({
  selectedCityId,
  customLocationLabel,
  onSelectCity,
  onUseGeolocation,
  onRefreshTelemetry,
  isRefreshing,
  sustainabilityScore,
  netCarbonKg,
  onOpenReceipt,
  user,
  onOpenAuth,
  onSignOut,
  geoError,
}) => {
  return (
    <div className="border-b border-slate-800/70 bg-[#0B1018]">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="city-selector" className="text-xs font-medium text-slate-400 whitespace-nowrap">
            Active City
          </label>
          <select
            id="city-selector"
            value={customLocationLabel ? 'custom-gps' : selectedCityId}
            onChange={(e) => {
              if (e.target.value !== 'custom-gps') onSelectCity(e.target.value);
            }}
            className="rounded-md border border-slate-700/80 bg-[#111926] px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
          >
            {CITY_CATALOG.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.country}
              </option>
            ))}
            {customLocationLabel && (
              <option value="custom-gps">{customLocationLabel}</option>
            )}
          </select>

          <button
            type="button"
            onClick={onUseGeolocation}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-[#111926] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            Use My Location
          </button>

          <button
            type="button"
            onClick={onRefreshTelemetry}
            disabled={isRefreshing}
            aria-label="Refresh atmospheric telemetry"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-[#111926] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            Sync Feed
          </button>

          {geoError && (
            <span className="text-xs text-amber-400" role="alert">
              {geoError}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenReceipt}
            className="inline-flex items-center gap-2 rounded-md border border-slate-700/80 bg-[#111926] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-400/50 hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Receipt className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span>Carbon Receipt</span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-emerald-300">
              {netCarbonKg.toFixed(1)} kg avoided
            </span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-cyan-300">Score {sustainabilityScore}</span>
          </button>

          <PWAInstallButton />

          {user ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-300 whitespace-nowrap">
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                {user.name}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-600 transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Sign In
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
