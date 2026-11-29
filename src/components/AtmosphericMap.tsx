import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  ColorScheme,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  type AdvancedMarkerProps,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  ExternalLink,
  Flame,
  Layers,
  Navigation,
  Search,
  Sparkles,
  Wind,
} from 'lucide-react';
import type {
  CityEnvironmentalSnapshot,
  CommunityReport,
  GoogleAirQualitySummary,
  GroundedPlaceExploration,
  MonitoringStation,
} from '../types/airguard';
import { postJsonWithRetry } from '../utils/apiClient';
import { classifyAQI } from '../utils/environmentalMath';
import { FallbackDispersionGrid } from './FallbackDispersionGrid';

interface AtmosphericMapProps {
  snapshot: CityEnvironmentalSnapshot;
  reports: CommunityReport[];
}

type InspectedItem =
  | { kind: 'station'; id: string; data: MonitoringStation }
  | { kind: 'report'; id: string; data: CommunityReport }
  | { kind: 'hotspot'; id: string; data: CityEnvironmentalSnapshot['hotspots'][number] };

type AQTileType = 'US_AQI' | 'UAQI_INDIGO_PERSIAN' | 'PM25_INDIGO_PERSIAN';

const AQ_TILE_OPTIONS: Array<{ id: AQTileType; label: string }> = [
  { id: 'US_AQI', label: 'US AQI' },
  { id: 'PM25_INDIGO_PERSIAN', label: 'PM2.5' },
  { id: 'UAQI_INDIGO_PERSIAN', label: 'UAQI' },
];

const GROUNDING_PRESETS = [
  {
    label: 'Clean-Air Parks & Green Zones',
    query: 'Quiet parks, lakesides, or green breathing corridors with lower traffic pollution nearby',
  },
  {
    label: 'Metro & Low-Emission Transit',
    query: 'Nearest metro rail stations or electric transit hubs for low-emission commuting',
  },
  {
    label: 'Pulmonary Clinics & Hospitals',
    query: 'Major hospitals or respiratory care clinics nearby for sensitive household members',
  },
];

interface AdvancedMarkerWithRefProps extends Omit<AdvancedMarkerProps, 'onClick'> {
  onMarkerSelect: (marker: google.maps.marker.AdvancedMarkerElement) => void;
}

const AdvancedMarkerWithRef: React.FC<AdvancedMarkerWithRefProps> = ({
  children,
  onMarkerSelect,
  ...markerProps
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <AdvancedMarker
      ref={markerRef}
      onClick={() => {
        if (marker) {
          onMarkerSelect(marker);
        }
      }}
      {...markerProps}
    >
      {children}
    </AdvancedMarker>
  );
};

interface MapViewportProps {
  snapshot: CityEnvironmentalSnapshot;
  reports: CommunityReport[];
  baseMapType: 'roadmap' | 'hybrid';
  showPlumes: boolean;
  googleAqAvailable: boolean;
  aqTileType: AQTileType;
  showStations: boolean;
  showReports: boolean;
  showHotspots: boolean;
  inspected: InspectedItem | null;
  onSelectInspected: (
    item: InspectedItem | null,
    markerEl: google.maps.marker.AdvancedMarkerElement | null
  ) => void;
  selectedMarkerEl: google.maps.marker.AdvancedMarkerElement | null;
  advancedMarkersAvailable: boolean;
  onReportMapError: (reason: string) => void;
  onReportMapIdUnavailable: () => void;
  onRegisterControls: (controls: {
    fitAll: () => void;
    focusPoint: (lat: number, lng: number, zoom?: number) => void;
  }) => void;
}

const GoogleMapViewport: React.FC<MapViewportProps> = ({
  snapshot,
  reports,
  baseMapType,
  showPlumes,
  googleAqAvailable,
  aqTileType,
  showStations,
  showReports,
  showHotspots,
  inspected,
  onSelectInspected,
  selectedMarkerEl,
  advancedMarkersAvailable,
  onReportMapError,
  onReportMapIdUnavailable,
  onRegisterControls,
}) => {
  const map = useMap();
  const apiStatus = useApiLoadingStatus();

  useEffect(() => {
    if (apiStatus === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      onReportMapError('Google Maps authentication or quota limit reached.');
    } else if (apiStatus === APILoadingStatus.FAILED) {
      onReportMapError('Google Maps failed to load.');
    }
  }, [apiStatus, onReportMapError]);

  useEffect(() => {
    if (!map || typeof map.getMapCapabilities !== 'function') return;
    const syncCapabilities = () => {
      try {
        const caps = map.getMapCapabilities();
        if (caps && caps.isAdvancedMarkersAvailable === false) {
          onReportMapIdUnavailable();
        }
      } catch {
        // Ignore if map capabilities API is unavailable
      }
    };
    syncCapabilities();
    const listener = map.addListener('mapcapabilities_changed', syncCapabilities);
    return () => listener.remove();
  }, [map, onReportMapIdUnavailable]);

  const fitCityBounds = useCallback(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.LatLngBounds) return;
    const points: Array<{ lat: number; lng: number }> = [
      { lat: snapshot.lat, lng: snapshot.lng },
      ...snapshot.stations.map((s) => ({ lat: s.lat, lng: s.lng })),
      ...snapshot.hotspots.map((h) => ({ lat: h.lat, lng: h.lng })),
      ...reports.map((r) => ({ lat: r.lat, lng: r.lng })),
    ];

    if (points.length <= 1) {
      map.panTo({ lat: snapshot.lat, lng: snapshot.lng });
      map.setZoom(12);
      return;
    }

    const bounds = new google.maps.LatLngBounds();
    points.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, { top: 64, right: 56, bottom: 48, left: 56 });
  }, [map, snapshot, reports]);

  useEffect(() => {
    if (!map) return;
    onRegisterControls({
      fitAll: fitCityBounds,
      focusPoint: (lat: number, lng: number, zoom = 13) => {
        map.panTo({ lat, lng });
        map.setZoom(zoom);
      },
    });
  }, [map, fitCityBounds, onRegisterControls]);

  // Fit bounds when active city or coordinates change so all stations sit cleanly inside viewport
  useEffect(() => {
    fitCityBounds();
  }, [fitCityBounds]);

  // Dispersion circles on Google Maps + optional Google Air Quality Heatmap Tiles when enabled
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;

    map.overlayMapTypes.clear();
    const circles: google.maps.Circle[] = [];

    if (showPlumes) {
      if (googleAqAvailable && google.maps.ImageMapType) {
        const aqOverlay = new google.maps.ImageMapType({
          getTileUrl: (coord, zoom) => {
            if (zoom < 0 || zoom > 16) return null;
            const numTiles = 1 << zoom;
            if (coord.y < 0 || coord.y >= numTiles) return null;
            const x = ((coord.x % numTiles) + numTiles) % numTiles;
            return `/api/maps/aq-tile/${encodeURIComponent(aqTileType)}/${zoom}/${x}/${coord.y}`;
          },
          tileSize: new google.maps.Size(256, 256),
          maxZoom: 16,
          minZoom: 0,
          name: 'Google Air Quality Heatmap',
          opacity: 0.54,
        });
        map.overlayMapTypes.insertAt(0, aqOverlay);
      } else if (google.maps.Circle) {
        snapshot.stations.forEach((st) => {
          const meta = classifyAQI(st.aqi);
          const circle = new google.maps.Circle({
            map,
            center: { lat: st.lat, lng: st.lng },
            radius: 1600 + st.aqi * 10,
            strokeColor: meta.accentHex,
            strokeOpacity: 0.45,
            strokeWeight: 1.25,
            fillColor: meta.accentHex,
            fillOpacity: 0.14,
            clickable: !advancedMarkersAvailable,
          });
          if (!advancedMarkersAvailable) {
            circle.addListener('click', () => {
              onSelectInspected({ kind: 'station', id: st.id, data: st }, null);
            });
          }
          circles.push(circle);
        });
      }
    }

    // If Map ID config is unavailable for Advanced Markers, add clickable Circle nodes so stations remain selectable
    if (!advancedMarkersAvailable && google.maps.Circle && showStations) {
      snapshot.stations.forEach((st) => {
        const meta = classifyAQI(st.aqi);
        const node = new google.maps.Circle({
          map,
          center: { lat: st.lat, lng: st.lng },
          radius: 480,
          strokeColor: '#FFFFFF',
          strokeOpacity: 0.9,
          strokeWeight: 1.5,
          fillColor: meta.accentHex,
          fillOpacity: 0.9,
          clickable: true,
          zIndex: 60,
        });
        node.addListener('click', () => {
          onSelectInspected({ kind: 'station', id: st.id, data: st }, null);
        });
        circles.push(node);
      });
    }

    return () => {
      map.overlayMapTypes.clear();
      circles.forEach((c) => c.setMap(null));
    };
  }, [
    map,
    showPlumes,
    showStations,
    googleAqAvailable,
    aqTileType,
    snapshot.stations,
    advancedMarkersAvailable,
    onSelectInspected,
  ]);

  const sortedStations = useMemo(
    () =>
      [...snapshot.stations]
        .sort((a, b) => b.lat - a.lat)
        .map((st, idx) => ({ st, zIndex: 30 + idx })),
    [snapshot.stations]
  );

  const sortedHotspots = useMemo(
    () =>
      snapshot.hotspots.map((h, idx) => ({
        h,
        id: `hotspot-${idx}-${h.name}`,
        zIndex: 10 + idx,
      })),
    [snapshot.hotspots]
  );

  // Apply subtle deterministic offset if a citizen report shares exact coords with a station
  const sortedReports = useMemo(
    () =>
      reports.map((r, idx) => {
        const collides = snapshot.stations.some(
          (st) => Math.abs(st.lat - r.lat) < 0.004 && Math.abs(st.lng - r.lng) < 0.004
        );
        return {
          r,
          lat: collides ? r.lat - 0.0045 : r.lat,
          lng: collides ? r.lng + 0.005 : r.lng,
          zIndex: 20 + idx,
        };
      }),
    [reports, snapshot.stations]
  );

  return (
    <>
      <GoogleMap
        className="h-full w-full"
        defaultCenter={{ lat: snapshot.lat, lng: snapshot.lng }}
        defaultZoom={11}
        mapId="DEMO_MAP_ID"
        colorScheme={ColorScheme.DARK}
        mapTypeId={baseMapType}
        gestureHandling="greedy"
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={true}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        onClick={() => onSelectInspected(null, null)}
      >
        {advancedMarkersAvailable &&
          showStations &&
          sortedStations.map(({ st, zIndex }) => {
            const meta = classifyAQI(st.aqi);
            const isSelected = inspected?.id === st.id;
            return (
              <AdvancedMarkerWithRef
                key={st.id}
                position={{ lat: st.lat, lng: st.lng }}
                zIndex={isSelected ? 1000 : zIndex}
                title={`${st.name} (${st.agency}) — AQI ${st.aqi}`}
                onMarkerSelect={(markerEl) =>
                  onSelectInspected({ kind: 'station', id: st.id, data: st }, markerEl)
                }
              >
                <Pin
                  background={meta.accentHex}
                  borderColor={isSelected ? '#FFFFFF' : '#080C12'}
                  glyphColor="#080C12"
                  glyphText={String(st.aqi)}
                  scale={isSelected ? 1.18 : 0.96}
                />
              </AdvancedMarkerWithRef>
            );
          })}

        {advancedMarkersAvailable &&
          showHotspots &&
          sortedHotspots.map(({ h, id, zIndex }) => {
            const isSelected = inspected?.id === id;
            return (
              <AdvancedMarkerWithRef
                key={id}
                position={{ lat: h.lat, lng: h.lng }}
                zIndex={isSelected ? 1000 : zIndex}
                title={`Pollution Hotspot: ${h.name}`}
                onMarkerSelect={(markerEl) =>
                  onSelectInspected({ kind: 'hotspot', id, data: h }, markerEl)
                }
              >
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full border-2 shadow-lg transition-transform ${
                    isSelected
                      ? 'scale-115 border-white bg-orange-400 text-slate-950'
                      : 'border-orange-400 bg-[#0B1018]/95 text-orange-300'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </AdvancedMarkerWithRef>
            );
          })}

        {advancedMarkersAvailable &&
          showReports &&
          sortedReports.map(({ r, lat, lng, zIndex }) => {
            const isSelected = inspected?.id === r.id;
            const isClean = r.category === 'Clean Corridor';
            return (
              <AdvancedMarkerWithRef
                key={r.id}
                position={{ lat, lng }}
                zIndex={isSelected ? 1000 : zIndex}
                title={`Citizen Report: ${r.category} — ${r.neighborhood}`}
                onMarkerSelect={(markerEl) =>
                  onSelectInspected({ kind: 'report', id: r.id, data: r }, markerEl)
                }
              >
                <div
                  className={`flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-bold shadow-lg transition-transform ${
                    isSelected
                      ? 'scale-110 border-white bg-white text-slate-950'
                      : isClean
                        ? 'border-emerald-400 bg-[#091A16]/95 text-emerald-300'
                        : 'border-amber-400 bg-[#1A1408]/95 text-amber-300'
                  }`}
                >
                  <span>{isClean ? 'CLEAN' : 'RPT'}</span>
                </div>
              </AdvancedMarkerWithRef>
            );
          })}

        {inspected && selectedMarkerEl && (
          <InfoWindow
            anchor={selectedMarkerEl}
            onCloseClick={() => onSelectInspected(null, null)}
          >
            <div className="max-w-[260px] text-slate-900 p-0.5">
              {inspected.kind === 'station' ? (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-cyan-700">
                    Verified Monitor · {inspected.data.agency}
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-slate-950">
                    {inspected.data.name}
                  </div>
                  <div className="mt-1.5 font-mono text-xs text-slate-700">
                    AQI {inspected.data.aqi} · PM2.5 {inspected.data.pm25} µg/m³ · PM10 {inspected.data.pm10} µg/m³
                  </div>
                </div>
              ) : inspected.kind === 'report' ? (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">
                    Citizen Observation · {inspected.data.category}
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-slate-950">
                    {inspected.data.neighborhood}
                  </div>
                  <p className="mt-1 text-xs text-slate-700 leading-snug">
                    {inspected.data.description}
                  </p>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Unverified community report · {inspected.data.upvotes} confirmations
                  </div>
                </div>
              ) : (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-orange-700">
                    Urban Pollution Hotspot
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-slate-950">
                    {inspected.data.name}
                  </div>
                  <p className="mt-1 text-xs text-slate-700 leading-snug">
                    {inspected.data.cause}
                  </p>
                </div>
              )}
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </>
  );
};

export const AtmosphericMap: React.FC<AtmosphericMapProps> = ({ snapshot, reports }) => {
  const envKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    envKey && envKey !== 'MY_GOOGLE_MAPS_API_KEY' ? envKey : ''
  );
  const [keyResolved, setKeyResolved] = useState<boolean>(
    Boolean(envKey && envKey !== 'MY_GOOGLE_MAPS_API_KEY')
  );

  const [baseMapType, setBaseMapType] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [showPlumes, setShowPlumes] = useState(true);
  const [aqTileType, setAqTileType] = useState<AQTileType>('US_AQI');
  const [showStations, setShowStations] = useState(true);
  const [showReports, setShowReports] = useState(true);
  const [showHotspots, setShowHotspots] = useState(true);

  const [inspected, setInspected] = useState<InspectedItem | null>(null);
  const [selectedMarkerEl, setSelectedMarkerEl] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const [mapControls, setMapControls] = useState<{
    fitAll: () => void;
    focusPoint: (lat: number, lng: number, zoom?: number) => void;
  } | null>(null);

  const [googleAq, setGoogleAq] = useState<GoogleAirQualitySummary | null>(null);
  const [mapsLoadError, setMapsLoadError] = useState<string | null>(() => {
    const win = window as Window & { __airguardGmpMapError?: string | null };
    return win.__airguardGmpMapError ?? null;
  });
  const [advancedMarkersAvailable, setAdvancedMarkersAvailable] = useState<boolean>(() => {
    const win = window as Window & { __airguardGmpMapIdUnavailable?: boolean };
    return !win.__airguardGmpMapIdUnavailable;
  });
  const [mapAttempt, setMapAttempt] = useState(0);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);

  // Grounding Explorer state
  const [placeQuery, setPlaceQuery] = useState('');
  const [exploration, setExploration] = useState<GroundedPlaceExploration | null>(null);
  const [exploreLoading, setExploreLoading] = useState(false);
  const [exploreError, setExploreError] = useState<string | null>(null);

  useEffect(() => {
    const onMapError = (evt: Event) => {
      const detail = (evt as CustomEvent<{ reason?: string }>).detail;
      setMapsLoadError(detail?.reason || 'Google Maps basemap is temporarily unavailable.');
    };
    const onMapIdUnavailable = () => {
      setAdvancedMarkersAvailable(false);
    };
    window.addEventListener('gmp-map-error', onMapError);
    window.addEventListener('gmp-mapid-unavailable', onMapIdUnavailable);
    return () => {
      window.removeEventListener('gmp-map-error', onMapError);
      window.removeEventListener('gmp-mapid-unavailable', onMapIdUnavailable);
    };
  }, []);

  // Watch for Google Maps' built-in error overlay (.gm-err-container) and replace with interactive dispersion grid
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || !mapsApiKey || mapsLoadError) return;

    const checkOverlay = () => {
      if (
        el.querySelector('.gm-err-container') ||
        el.textContent?.includes("This page can't load Google Maps correctly") ||
        el.textContent?.includes('Do you own this website?')
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setMapsLoadError('Google Maps basemap temporarily unavailable due to API quota or key configuration.');
      }
    };

    checkOverlay();
    const observer = new MutationObserver(checkOverlay);
    observer.observe(el, { childList: true, subtree: true });
    const timer = setTimeout(checkOverlay, 2500);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [mapsApiKey, mapsLoadError, mapAttempt]);

  useEffect(() => {
    if (mapsApiKey) return;
    let active = true;
    fetch('/api/maps/config')
      .then((r) => (r.ok ? r.json() : { browserKey: '' }))
      .then((data: { browserKey?: string }) => {
        if (!active) return;
        if (data.browserKey) setMapsApiKey(data.browserKey);
        setKeyResolved(true);
      })
      .catch(() => {
        if (active) setKeyResolved(true);
      });
    return () => {
      active = false;
    };
  }, [mapsApiKey]);

  // Check Google Maps Air Quality API availability & conditions (via server proxy)
  useEffect(() => {
    let active = true;
    setGoogleAq(null);
    fetch('/api/maps/air-quality', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: snapshot.lat, lng: snapshot.lng }),
    })
      .then(async (res) => {
        if (res.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          return { available: false, quotaExceeded: true } as GoogleAirQualitySummary;
        }
        return (await res.json()) as GoogleAirQualitySummary;
      })
      .then((data) => {
        if (!active) return;
        if (data.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setGoogleAq(data);
      })
      .catch(() => {
        if (active) setGoogleAq({ available: false });
      });
    return () => {
      active = false;
    };
  }, [snapshot.lat, snapshot.lng]);

  // Reset inspected marker when city changes
  useEffect(() => {
    setInspected(null);
    setSelectedMarkerEl(null);
    setExploration(null);
    setExploreError(null);
  }, [snapshot.cityId, snapshot.lat, snapshot.lng]);

  const registerControls = useCallback(
    (controls: {
      fitAll: () => void;
      focusPoint: (lat: number, lng: number, zoom?: number) => void;
    }) => {
      setMapControls(controls);
    },
    []
  );

  const handleSelectInspected = useCallback(
    (item: InspectedItem | null, markerEl: google.maps.marker.AdvancedMarkerElement | null) => {
      setInspected(item);
      setSelectedMarkerEl(markerEl);
    },
    []
  );

  const handleExplorePlaces = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed || exploreLoading) return;
    setExploreLoading(true);
    setExploreError(null);
    setPlaceQuery(trimmed);

    try {
      const result = await postJsonWithRetry<GroundedPlaceExploration>(
        '/api/ai/explore-places',
        {
          query: trimmed,
          cityId: snapshot.cityId === 'custom-gps' ? undefined : snapshot.cityId,
          lat: snapshot.lat,
          lng: snapshot.lng,
          customName: snapshot.cityName,
        },
        { timeoutMs: 25000, retries: 1 }
      );
      if (!result.ok || !result.data) {
        setExploreError(result.error || 'Unable to query Google Maps Grounding right now.');
        return;
      }
      setExploration(result.data);
    } finally {
      setExploreLoading(false);
    }
  };

  const googleAqReady = Boolean(googleAq?.available);

  return (
    <section
      aria-labelledby="map-heading"
      className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-5 sm:p-6 space-y-5"
    >
      {/* Header & Layer Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="map-heading" className="font-display text-lg font-semibold text-white">
            Google Maps Atmospheric Dispersion & Sensor Grid
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Dark Google Maps vector grid plotting verified monitors, dispersion plumes, urban hotspots, citizen reports, and grounded safe zones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBaseMapType((t) => (t === 'roadmap' ? 'hybrid' : 'roadmap'))}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#0B1018] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-cyan-400/60 transition-colors cursor-pointer"
          >
            <Compass className="h-3 w-3 text-cyan-400" aria-hidden="true" />
            {baseMapType === 'roadmap' ? 'Dark Street Map' : 'Satellite Hybrid'}
          </button>

          <button
            type="button"
            onClick={() => setShowPlumes((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer ${
              showPlumes
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            <Layers className="h-3 w-3" aria-hidden="true" />
            {googleAqReady ? 'AQ Heatmap' : 'Dispersion Plumes'}
          </button>

          <button
            type="button"
            onClick={() => setShowStations((v) => !v)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer ${
              showStations
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            Verified ({snapshot.stations.length})
          </button>

          <button
            type="button"
            onClick={() => setShowHotspots((v) => !v)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer ${
              showHotspots
                ? 'border-orange-400/50 bg-orange-500/15 text-orange-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            Hotspots ({snapshot.hotspots.length})
          </button>

          <button
            type="button"
            onClick={() => setShowReports((v) => !v)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer ${
              showReports
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            Citizen ({reports.length})
          </button>
        </div>
      </div>

      {/* Telemetry & Heatmap Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800/80 bg-[#0A0F18] px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {googleAqReady ? (
            <>
              <span className="text-slate-400 font-medium">Google AQ Tiles:</span>
              {AQ_TILE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!showPlumes}
                  onClick={() => setAqTileType(opt.id)}
                  className={`rounded px-2 py-0.5 font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                    aqTileType === opt.id && showPlumes
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </>
          ) : (
            <span className="text-slate-300">
              <strong className="text-cyan-300">Station Dispersion Layer:</strong>{' '}
              AQI-scaled spatial radius overlays anchored to live monitoring stations
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-slate-300">
          {googleAqReady && googleAq ? (
            <span className="font-mono tabular-nums">
              Google AQ: <strong className="text-cyan-300">UAQI {googleAq.uaqi ?? '—'}</strong>
              {googleAq.localAqi !== undefined && (
                <> · {googleAq.localAqiName || 'Local'} {googleAq.localAqi}</>
              )}
              {googleAq.dominantPollutant && <> · Dominant {googleAq.dominantPollutant}</>}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-mono text-slate-400 tabular-nums">
              <Wind className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              Wind {snapshot.weather.windSpeedKmh} km/h {snapshot.weather.windCardinal}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              mapControls?.fitAll();
              setInspected(null);
              setSelectedMarkerEl(null);
            }}
            className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-slate-300 hover:border-cyan-400/60 hover:text-white cursor-pointer"
          >
            <Navigation className="h-3 w-3 text-cyan-400" aria-hidden="true" />
            Fit {snapshot.cityName}
          </button>
        </div>
      </div>

      {/* Google Map Canvas Container (Explicit CSS Height — CF2) */}
      <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#090E16]">
        <div
          ref={mapContainerRef}
          data-testid="google-atmospheric-map"
          className="relative h-[380px] w-full sm:h-[440px]"
        >
          {!keyResolved ? (
            <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
              Initializing Google Maps Platform runtime...
            </div>
          ) : !mapsApiKey || mapsLoadError ? (
            <FallbackDispersionGrid
              snapshot={snapshot}
              reports={reports}
              showPlumes={showPlumes}
              showStations={showStations}
              showHotspots={showHotspots}
              showReports={showReports}
              inspectedId={inspected?.id ?? null}
              noticeText={
                mapsLoadError
                  ? 'Interactive Sensor Dispersion Grid · Live telemetry active (Google Maps basemap temporarily unavailable)'
                  : 'Interactive Sensor Dispersion Grid · Live telemetry active (Google Maps API key not configured)'
              }
              onSelectItem={(item) => {
                setInspected(item);
                setSelectedMarkerEl(null);
              }}
              onRetryMaps={() => {
                const win = window as Window & {
                  __airguardGmpMapError?: string | null;
                  __airguardGmpMapIdUnavailable?: boolean;
                };
                win.__airguardGmpMapError = null;
                win.__airguardGmpMapIdUnavailable = false;
                setMapsLoadError(null);
                setAdvancedMarkersAvailable(true);
                setMapAttempt((n) => n + 1);
              }}
            />
          ) : (
            <APIProvider key={mapAttempt} apiKey={mapsApiKey} libraries={['marker']} language="en">
              <GoogleMapViewport
                snapshot={snapshot}
                reports={reports}
                baseMapType={baseMapType}
                showPlumes={showPlumes}
                googleAqAvailable={googleAqReady}
                aqTileType={aqTileType}
                showStations={showStations}
                showReports={showReports}
                showHotspots={showHotspots}
                inspected={inspected}
                onSelectInspected={handleSelectInspected}
                selectedMarkerEl={selectedMarkerEl}
                advancedMarkersAvailable={advancedMarkersAvailable}
                onReportMapError={(reason) => setMapsLoadError(reason)}
                onReportMapIdUnavailable={() => setAdvancedMarkersAvailable(false)}
                onRegisterControls={registerControls}
              />
            </APIProvider>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-[#0A0F18] px-4 py-2 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-400" />
              Verified Sensor Pin (AQI)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Flame className="h-3 w-3 text-orange-400" aria-hidden="true" />
              Urban Hotspot
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="rounded border border-amber-400/70 px-1 text-[10px] font-bold text-amber-300">
                RPT
              </span>
              Citizen Observation (Unverified)
            </span>
          </div>
          <span className="font-mono tabular-nums">
            {snapshot.lat.toFixed(3)}, {snapshot.lng.toFixed(3)} · Wind {snapshot.weather.windSpeedKmh} km/h {snapshot.weather.windCardinal}
          </span>
        </div>
      </div>

      {/* Station Quick Selector + Inspector */}
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-wrap gap-2">
          {snapshot.stations.map((st) => {
            const isSelected = inspected?.id === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setInspected({ kind: 'station', id: st.id, data: st });
                  setSelectedMarkerEl(null);
                  mapControls?.focusPoint(st.lat, st.lng, 13);
                }}
                className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-cyan-400/70 bg-cyan-500/10'
                    : 'border-slate-800 bg-[#0B1018] hover:border-cyan-500/50'
                }`}
              >
                <div className="font-medium text-slate-200">{st.name}</div>
                <div className="mt-0.5 font-mono text-slate-400 tabular-nums">
                  {st.agency} · AQI {st.aqi} · PM2.5 {st.pm25}
                </div>
              </button>
            );
          })}
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0B1018] p-4 text-xs">
          {inspected ? (
            inspected.kind === 'station' ? (
              <div>
                <div className="text-cyan-300 font-medium">
                  Verified Station · {inspected.data.agency}
                </div>
                <div className="mt-1 text-sm font-semibold text-white">{inspected.data.name}</div>
                <div className="mt-2 font-mono text-slate-300 tabular-nums">
                  AQI {inspected.data.aqi} · PM2.5 {inspected.data.pm25} µg/m³ · PM10 {inspected.data.pm10} µg/m³
                </div>
              </div>
            ) : inspected.kind === 'report' ? (
              <div>
                <div className="text-amber-300 font-medium">
                  Citizen Observation · {inspected.data.category}
                </div>
                <div className="mt-1 text-sm font-semibold text-white">{inspected.data.neighborhood}</div>
                <p className="mt-1 text-slate-300">{inspected.data.description}</p>
              </div>
            ) : (
              <div>
                <div className="text-orange-300 font-medium">Identified Pollution Hotspot</div>
                <div className="mt-1 text-sm font-semibold text-white">{inspected.data.name}</div>
                <p className="mt-1 text-slate-300">{inspected.data.cause}</p>
              </div>
            )
          ) : (
            <div className="text-slate-400">
              Click any pin on the Google Map or select a verified station on the left to zoom in and inspect live readings.
            </div>
          )}
        </div>
      </div>

      {/* Gemini Grounding with Google Maps — Clean-Air Places Explorer */}
      <div className="rounded-lg border border-slate-800/90 bg-[#0B1018] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Grounded Google Maps Survival Explorer</span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Search real-world parks, metro transit corridors, or respiratory clinics near {snapshot.cityName} grounded in live Google Maps data.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {GROUNDING_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                disabled={exploreLoading}
                onClick={() => void handleExplorePlaces(preset.query)}
                className="rounded-md border border-slate-700 bg-[#0F1622] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-cyan-400/60 hover:text-cyan-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleExplorePlaces(placeQuery);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={placeQuery}
            onChange={(e) => setPlaceQuery(e.target.value)}
            placeholder={`Search ${snapshot.cityName} for clean-air parks, metro stations, or clinics...`}
            aria-label="Search grounded Google Maps places"
            className="flex-1 rounded-lg border border-slate-700 bg-[#080C12] px-3.5 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={exploreLoading || placeQuery.trim().length < 2}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            {exploreLoading ? 'Searching Google Maps...' : 'Explore Places'}
          </button>
        </form>

        {exploreError && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200" role="alert">
            {exploreError}
          </div>
        )}

        {exploration && (
          <div className="space-y-3 border-t border-slate-800/80 pt-3">
            <div className="text-xs leading-relaxed text-slate-200 whitespace-pre-line">
              {exploration.summary}
            </div>

            {exploration.groundingSources.length > 0 && (
              <div>
                <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-cyan-300">
                  Verified Google Maps Grounding Links ({exploration.groundingSources.length})
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {exploration.groundingSources.map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#0F1622] p-3 text-xs hover:border-cyan-400/50 transition-colors"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-white">{src.title}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-cyan-400" aria-hidden="true" />
                        </div>
                        {src.reviewSnippets?.[0] && (
                          <p className="mt-1.5 text-[11px] text-slate-400 line-clamp-2">
                            “{src.reviewSnippets[0]}”
                          </p>
                        )}
                      </div>
                      <span className="mt-2 text-[11px] font-medium text-cyan-300">
                        Open in Google Maps →
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
