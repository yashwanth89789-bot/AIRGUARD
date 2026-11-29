import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Home, Receipt, Shield, Users } from 'lucide-react';
import { AtmosphericMap } from './components/AtmosphericMap';
import { CityVoiceHero } from './components/CityVoiceHero';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PollutantTelemetryGrid } from './components/PollutantTelemetryGrid';
import { TopNav, type NavTabId } from './components/TopNav';
import { WorkspaceBar } from './components/WorkspaceBar';
import type {
  CityEnvironmentalSnapshot,
  CityVoiceBriefing,
  CleanupCampaign,
  CommunityCategory,
  CommunityReport,
  FamilyMemberProfile,
  TrackedActivity,
  UserAccount,
} from './types/airguard';
import { postJsonWithRetry } from './utils/apiClient';
import {
  buildBaselineCitySnapshot,
  buildFamilyGuidance,
  calculateCarbonReceipt,
  evaluateVentilationSafety,
} from './utils/environmentalMath';
import {
  SEEDED_ACTIVITIES,
  SEEDED_FAMILY_MEMBERS,
  fetchDirectOpenMeteoSnapshot,
  getSeededCommunityForCity,
} from './utils/staticFallback';

const AIChatDrawer = lazy(() =>
  import('./components/AIChatDrawer').then((m) => ({ default: m.AIChatDrawer }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const CarbonReceiptModal = lazy(() =>
  import('./components/CarbonReceiptModal').then((m) => ({ default: m.CarbonReceiptModal }))
);
const CommunityNetwork = lazy(() =>
  import('./components/CommunityNetwork').then((m) => ({ default: m.CommunityNetwork }))
);
const FamilyProtectionPanel = lazy(() =>
  import('./components/FamilyProtectionPanel').then((m) => ({ default: m.FamilyProtectionPanel }))
);
const IndoorDefensePanel = lazy(() =>
  import('./components/IndoorDefensePanel').then((m) => ({ default: m.IndoorDefensePanel }))
);
const LifestyleReprogrammer = lazy(() =>
  import('./components/LifestyleReprogrammer').then((m) => ({ default: m.LifestyleReprogrammer }))
);
const PollutionTimeMachine = lazy(() =>
  import('./components/PollutionTimeMachine').then((m) => ({ default: m.PollutionTimeMachine }))
);

const SNAPSHOT_TTL_MS = 15 * 60 * 1000;
const WORKSPACE_TTL_MS = 30 * 60 * 1000;

function readCachedItem<T>(key: string, maxAgeMs: number): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; data: T };
    if (!parsed?.savedAt || Date.now() - parsed.savedAt > maxAgeMs) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCachedItem<T>(key: string, data: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

interface WorkspaceCache {
  familyMembers?: FamilyMemberProfile[];
  activities?: TrackedActivity[];
  adoptedIds?: string[];
  reports?: CommunityReport[];
  campaigns?: CleanupCampaign[];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTabId>('command');
  const [selectedCityId, setSelectedCityId] = useState<string>('hyderabad');
  const [customGeo, setCustomGeo] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<CityEnvironmentalSnapshot>(
    () =>
      readCachedItem<CityEnvironmentalSnapshot>('airguard_snapshot_v1_hyderabad', SNAPSHOT_TTL_MS) ??
      buildBaselineCitySnapshot('hyderabad')
  );
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [briefing, setBriefing] = useState<CityVoiceBriefing | null>(() =>
    readCachedItem<CityVoiceBriefing>('airguard_briefing_v1_hyderabad', SNAPSHOT_TTL_MS)
  );
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  const [user, setUser] = useState<UserAccount | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const initialWorkspace = useMemo(
    () => readCachedItem<WorkspaceCache>('airguard_workspace_v1_hyderabad', WORKSPACE_TTL_MS),
    []
  );
  const initialCommunity = useMemo(() => getSeededCommunityForCity('hyderabad'), []);
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberProfile[]>(
    () => initialWorkspace?.familyMembers ?? SEEDED_FAMILY_MEMBERS
  );
  const [activities, setActivities] = useState<TrackedActivity[]>(
    () => initialWorkspace?.activities ?? SEEDED_ACTIVITIES
  );
  const [adoptedIds, setAdoptedIds] = useState<string[]>(
    () => initialWorkspace?.adoptedIds ?? ['rec-commute-metro']
  );
  const [reports, setReports] = useState<CommunityReport[]>(
    () => initialWorkspace?.reports ?? initialCommunity.reports
  );
  const [campaigns, setCampaigns] = useState<CleanupCampaign[]>(
    () => initialWorkspace?.campaigns ?? initialCommunity.campaigns
  );

  const [chatOpen, setChatOpen] = useState(false);
  const [chatPrompt, setChatPrompt] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    return headers;
  }, [authToken]);

  const fetchEnvironment = useCallback(async (cityId: string, geo: { lat: number; lng: number; label: string } | null) => {
    setIsRefreshing(true);
    try {
      const params = new URLSearchParams();
      if (geo) {
        params.set('lat', String(geo.lat));
        params.set('lng', String(geo.lng));
        params.set('name', geo.label);
      } else {
        params.set('cityId', cityId);
      }
      const res = await fetch(`/api/environment?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as CityEnvironmentalSnapshot;
        setSnapshot(data);
        if (!geo) {
          writeCachedItem(`airguard_snapshot_v1_${cityId}`, data);
        }
        return;
      }
      // Static preview fallback: Open-Meteo supports direct browser CORS fetches
      const directData = await fetchDirectOpenMeteoSnapshot(cityId, geo);
      setSnapshot(directData);
      if (!geo) {
        writeCachedItem(`airguard_snapshot_v1_${cityId}`, directData);
      }
    } catch {
      try {
        const directData = await fetchDirectOpenMeteoSnapshot(cityId, geo);
        setSnapshot(directData);
        if (!geo) {
          writeCachedItem(`airguard_snapshot_v1_${cityId}`, directData);
        }
      } catch {
        // Keep current baseline or cached snapshot
      }
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const fetchBriefing = useCallback(
    async (
      cityId: string,
      geo: { lat: number; lng: number; label: string } | null,
      force = false
    ) => {
      if (!force && !geo) {
        const cached = readCachedItem<CityVoiceBriefing>(
          `airguard_briefing_v1_${cityId}`,
          30 * 60 * 1000
        );
        if (cached) {
          setBriefing(cached);
          return;
        }
      }

      setBriefingLoading(true);
      setBriefingError(null);
      try {
        const result = await postJsonWithRetry<CityVoiceBriefing>(
          '/api/ai/briefing',
          geo
            ? { lat: geo.lat, lng: geo.lng, customName: geo.label, force }
            : { cityId, force },
          { timeoutMs: 25000, retries: 1 }
        );
        if (!result.ok || !result.data) {
          setBriefingError(result.error || 'AI briefing unavailable.');
        } else {
          setBriefing(result.data);
          if (!geo) {
            writeCachedItem(`airguard_briefing_v1_${cityId}`, result.data);
          }
        }
      } finally {
        setBriefingLoading(false);
      }
    },
    []
  );

  const fetchUserScopedData = useCallback(async (cityId: string, token: string | null) => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    const seededCommunity = getSeededCommunityForCity(cityId);
    const nextCache: WorkspaceCache = {};

    try {
      const [famRes, recRes, comRes] = await Promise.all([
        fetch('/api/family', { headers }),
        fetch('/api/receipt', { headers }),
        fetch(`/api/community?cityId=${encodeURIComponent(cityId)}`, { headers }),
      ]);

      if (famRes.ok) {
        const fData = await famRes.json();
        const members = fData.members ?? SEEDED_FAMILY_MEMBERS;
        setFamilyMembers(members);
        nextCache.familyMembers = members;
      } else {
        setFamilyMembers(SEEDED_FAMILY_MEMBERS);
        nextCache.familyMembers = SEEDED_FAMILY_MEMBERS;
      }

      if (recRes.ok) {
        const rData = await recRes.json();
        const nextActivities = rData.activities ?? SEEDED_ACTIVITIES;
        const nextAdopted = rData.adoptedIds ?? ['rec-commute-metro'];
        setActivities(nextActivities);
        setAdoptedIds(nextAdopted);
        nextCache.activities = nextActivities;
        nextCache.adoptedIds = nextAdopted;
      } else {
        setActivities(SEEDED_ACTIVITIES);
        setAdoptedIds(['rec-commute-metro']);
        nextCache.activities = SEEDED_ACTIVITIES;
        nextCache.adoptedIds = ['rec-commute-metro'];
      }

      if (comRes.ok) {
        const cData = await comRes.json();
        const nextReports = cData.reports ?? seededCommunity.reports;
        const nextCampaigns = cData.campaigns ?? seededCommunity.campaigns;
        setReports(nextReports);
        setCampaigns(nextCampaigns);
        nextCache.reports = nextReports;
        nextCache.campaigns = nextCampaigns;
      } else {
        setReports(seededCommunity.reports);
        setCampaigns(seededCommunity.campaigns);
        nextCache.reports = seededCommunity.reports;
        nextCache.campaigns = seededCommunity.campaigns;
      }
    } catch {
      setFamilyMembers(SEEDED_FAMILY_MEMBERS);
      setActivities(SEEDED_ACTIVITIES);
      setAdoptedIds(['rec-commute-metro']);
      setReports(seededCommunity.reports);
      setCampaigns(seededCommunity.campaigns);
      nextCache.familyMembers = SEEDED_FAMILY_MEMBERS;
      nextCache.activities = SEEDED_ACTIVITIES;
      nextCache.adoptedIds = ['rec-commute-metro'];
      nextCache.reports = seededCommunity.reports;
      nextCache.campaigns = seededCommunity.campaigns;
    }

    if (!token) {
      writeCachedItem(`airguard_workspace_v1_${cityId}`, nextCache);
    }
  }, []);

  useEffect(() => {
    void fetchEnvironment(selectedCityId, customGeo);
    void fetchBriefing(selectedCityId, customGeo);
  }, [selectedCityId, customGeo, fetchEnvironment, fetchBriefing]);

  useEffect(() => {
    void fetchUserScopedData(selectedCityId, authToken);
  }, [selectedCityId, authToken, fetchUserScopedData]);

  const handleSelectCity = (cityId: string) => {
    setCustomGeo(null);
    setGeoError(null);
    setSelectedCityId(cityId);
    setSnapshot(
      readCachedItem<CityEnvironmentalSnapshot>(`airguard_snapshot_v1_${cityId}`, SNAPSHOT_TTL_MS) ??
        buildBaselineCitySnapshot(cityId)
    );
    setBriefing(readCachedItem<CityVoiceBriefing>(`airguard_briefing_v1_${cityId}`, SNAPSHOT_TTL_MS));
  };

  const handleUseGeolocation = () => {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCustomGeo({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: `Current GPS (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`,
        });
      },
      () => {
        setGeoError('Location permission denied — using selected city.');
      },
      { timeout: 6000 }
    );
  };

  const requireSignedIn = (): boolean => {
    if (authToken) return true;
    setActionNotice('Sign in or use Demo Citizen to save personal changes.');
    setAuthOpen(true);
    return false;
  };

  const surfaceMutationError = async (res: Response, fallbackMessage: string) => {
    try {
      const payload = (await res.json()) as { error?: string };
      setActionNotice(payload.error || fallbackMessage);
    } catch {
      setActionNotice(fallbackMessage);
    }
  };

  const handleAddFamilyMember = async (member: Omit<FamilyMemberProfile, 'id'>) => {
    if (!requireSignedIn()) return;
    const res = await fetch('/api/family', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(member),
    });
    if (res.ok) {
      const data = await res.json();
      setFamilyMembers(data.members);
    } else {
      await surfaceMutationError(res, 'Unable to add family profile right now.');
    }
  };

  const handleRemoveFamilyMember = async (id: string) => {
    if (!requireSignedIn()) return;
    const res = await fetch(`/api/family/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      setFamilyMembers(data.members);
    } else {
      await surfaceMutationError(res, 'Unable to remove family profile right now.');
    }
  };

  const handleAddActivity = async (activity: Omit<TrackedActivity, 'id' | 'timestampIso'>) => {
    if (!requireSignedIn()) return;
    const res = await fetch('/api/receipt/activities', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(activity),
    });
    if (res.ok) {
      const data = await res.json();
      setActivities(data.activities);
    } else {
      await surfaceMutationError(res, 'Unable to log activity right now.');
    }
  };

  const handleToggleAdopt = async (routineId: string) => {
    if (!requireSignedIn()) return;
    const res = await fetch('/api/lifestyle/adopt', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ routineId }),
    });
    if (res.ok) {
      const data = await res.json();
      setAdoptedIds(data.adoptedIds);
    } else {
      await surfaceMutationError(res, 'Unable to update adopted routine right now.');
    }
  };

  const handleSubmitReport = async (input: {
    neighborhood: string;
    category: CommunityCategory;
    severity: 'Low' | 'Moderate' | 'High';
    description: string;
    anonymous: boolean;
  }) => {
    if (!requireSignedIn() || !snapshot) return;
    // Place citizen report near city center with slight deterministic offset
    const offsetLat = (Math.random() - 0.5) * 0.04;
    const offsetLng = (Math.random() - 0.5) * 0.04;
    const res = await fetch('/api/community/reports', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        cityId: snapshot.cityId === 'custom-gps' ? selectedCityId : snapshot.cityId,
        lat: snapshot.lat + offsetLat,
        lng: snapshot.lng + offsetLng,
        ...input,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setReports((prev) => [data.report, ...prev]);
    } else {
      await surfaceMutationError(res, 'Unable to submit community report right now.');
    }
  };

  const handleUpvoteReport = async (reportId: string) => {
    if (!requireSignedIn()) return;
    const res = await fetch(`/api/community/reports/${encodeURIComponent(reportId)}/upvote`, {
      method: 'POST',
      headers: authHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      setReports((prev) => prev.map((r) => (r.id === reportId ? data.report : r)));
    } else {
      await surfaceMutationError(res, 'Unable to upvote report right now.');
    }
  };

  const handleToggleCampaign = async (campaignId: string) => {
    if (!requireSignedIn()) return;
    const res = await fetch(`/api/community/campaigns/${encodeURIComponent(campaignId)}/toggle`, {
      method: 'POST',
      headers: authHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      setCampaigns((prev) => prev.map((c) => (c.id === campaignId ? data.campaign : c)));
    } else {
      await surfaceMutationError(res, 'Unable to update campaign membership right now.');
    }
  };

  const receiptSummary = useMemo(() => calculateCarbonReceipt(activities), [activities]);

  const ventilationPreview = useMemo(() => {
    if (!snapshot) return null;
    return evaluateVentilationSafety(
      snapshot.pollutants.pm25,
      snapshot.weather.windSpeedKmh,
      snapshot.weather.humidityPct
    );
  }, [snapshot]);

  return (
    <div className="min-h-screen bg-[#080C12] text-slate-100 flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-cyan-400 focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-slate-950"
      >
        Skip to main content
      </a>
      {gmpQuotaExceeded && (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenChat={() => setChatOpen(true)}
      />

      <WorkspaceBar
        selectedCityId={selectedCityId}
        customLocationLabel={customGeo?.label ?? null}
        onSelectCity={handleSelectCity}
        onUseGeolocation={handleUseGeolocation}
        onRefreshTelemetry={() => void fetchEnvironment(selectedCityId, customGeo)}
        isRefreshing={isRefreshing}
        sustainabilityScore={receiptSummary.sustainabilityScore}
        netCarbonKg={receiptSummary.totalAvoidedKg}
        onOpenReceipt={() => setReceiptOpen(true)}
        user={user}
        onOpenAuth={() => setAuthOpen(true)}
        onSignOut={() => {
          setUser(null);
          setAuthToken(null);
        }}
        geoError={geoError}
      />

      {actionNotice && (
        <div className="mx-auto mt-3 w-full max-w-[1400px] px-4 sm:px-6" role="status">
          <div className="flex items-center justify-between rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-xs text-cyan-200">
            <span>{actionNotice}</span>
            <button
              type="button"
              onClick={() => setActionNotice(null)}
              className="text-cyan-300 underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main id="main-content" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 sm:py-8 space-y-8">
        <div className={activeTab === 'command' ? 'space-y-8' : 'hidden'} aria-hidden={activeTab !== 'command'}>
          <CityVoiceHero
            snapshot={snapshot}
            briefing={briefing}
            briefingLoading={briefingLoading}
            briefingError={briefingError}
            isSyncingLive={isRefreshing}
            onRefreshBriefing={() => void fetchBriefing(selectedCityId, customGeo, true)}
            onOpenChatWithPrompt={(prompt) => {
              setChatPrompt(prompt);
              setChatOpen(true);
            }}
          />

          {snapshot && ventilationPreview && (
            <>
              {/* 4-Panel Survival Intelligence Summary Strip */}
              <section aria-label="Operational Survival Summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-cyan-300">
                      <Home className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Indoor Air Verdict</span>
                    </div>
                    <h2 className="mt-2 font-display text-base font-semibold text-white">
                      {ventilationPreview.headline}
                    </h2>
                    <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                      {ventilationPreview.reasoning}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('defense')}
                    className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                  >
                    Open Indoor Defense <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
                      <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Family Protection ({familyMembers.length})</span>
                    </div>
                    <h2 className="mt-2 font-display text-base font-semibold text-white">
                      {familyMembers[0]
                        ? `${familyMembers[0].name}: ${buildFamilyGuidance(familyMembers[0], snapshot.pollutants).statusLabel}`
                        : 'Configure household profiles'}
                    </h2>
                    <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                      {familyMembers[0]
                        ? buildFamilyGuidance(familyMembers[0], snapshot.pollutants).recommendedAction
                        : 'Tailor school, commute, and elderly directives.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('defense')}
                    className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                  >
                    Manage Family Planner <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
                      <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Invisible Carbon Receipt</span>
                    </div>
                    <h2 className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
                      {receiptSummary.totalAvoidedKg} <span className="text-xs font-normal text-slate-400">kg CO2e avoided</span>
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Sustainability Score {receiptSummary.sustainabilityScore} / 100 · {activities.length} items tracked today
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReceiptOpen(true)}
                    className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-emerald-300 hover:text-emerald-200 cursor-pointer"
                  >
                    Inspect Daily Receipt <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                      <Users className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                      <span>Neighborhood Pulse</span>
                    </div>
                    <h2 className="mt-2 font-display text-base font-semibold text-white">
                      {reports.length} Citizen Reports · {campaigns.length} Drives
                    </h2>
                    <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                      {reports[0]
                        ? `Latest: ${reports[0].category} near ${reports[0].neighborhood}`
                        : 'Share local dust, smoke, or clean-corridor observations.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('community')}
                    className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                  >
                    Open Community Network <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </section>

              <AtmosphericMap snapshot={snapshot} reports={reports} />
              <PollutantTelemetryGrid snapshot={snapshot} />
            </>
          )}
        </div>

        <Suspense
          fallback={
            <div className="rounded-xl border border-slate-800 bg-[#0F1622] p-8 text-xs text-slate-400">
              Loading module…
            </div>
          }
        >
          {activeTab === 'lifestyle' && snapshot && (
            <LifestyleReprogrammer
              snapshot={snapshot}
              adoptedIds={adoptedIds}
              onToggleAdopt={(id) => void handleToggleAdopt(id)}
            />
          )}

          {activeTab === 'defense' && snapshot && (
            <div className="space-y-10">
              <IndoorDefensePanel snapshot={snapshot} />
              <FamilyProtectionPanel
                snapshot={snapshot}
                members={familyMembers}
                onAddMember={handleAddFamilyMember}
                onRemoveMember={handleRemoveFamilyMember}
              />
            </div>
          )}

          {activeTab === 'timemachine' && snapshot && (
            <PollutionTimeMachine snapshot={snapshot} />
          )}

          {activeTab === 'community' && snapshot && (
            <CommunityNetwork
              snapshot={snapshot}
              reports={reports}
              campaigns={campaigns}
              onSubmitReport={handleSubmitReport}
              onUpvoteReport={handleUpvoteReport}
              onToggleCampaign={handleToggleCampaign}
            />
          )}
        </Suspense>
      </main>

      <footer className="border-t border-slate-800/80 bg-[#080C12] py-5">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6">
          <span>AIRGUARD AI — Environmental Survival Intelligence</span>
          <span>
            Verified monitoring feeds separated from citizen observations · Estimates labeled clearly
          </span>
        </div>
      </footer>

      <Suspense fallback={null}>
        {chatOpen && (
          <AIChatDrawer
            isOpen={chatOpen}
            onClose={() => setChatOpen(false)}
            snapshot={snapshot}
            initialPrompt={chatPrompt}
            onClearInitialPrompt={() => setChatPrompt(null)}
            authToken={authToken}
          />
        )}

        {receiptOpen && (
          <CarbonReceiptModal
            isOpen={receiptOpen}
            onClose={() => setReceiptOpen(false)}
            activities={activities}
            onAddActivity={handleAddActivity}
          />
        )}

        {authOpen && (
          <AuthModal
            isOpen={authOpen}
            onClose={() => setAuthOpen(false)}
            selectedCityId={selectedCityId}
            onAuthSuccess={(signedUser, token) => {
              setUser(signedUser);
              setAuthToken(token);
              setActionNotice(null);
            }}
          />
        )}
      </Suspense>

      <OfflineIndicator />
    </div>
  );
}
