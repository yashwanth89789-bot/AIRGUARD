import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, Wind } from 'lucide-react';
import type { CityEnvironmentalSnapshot } from '../types/airguard';
import { calculateHepaRequirement, evaluateVentilationSafety } from '../utils/environmentalMath';

interface IndoorDefensePanelProps {
  snapshot: CityEnvironmentalSnapshot;
}

type RoomKey = 'Bedroom' | 'Living Room' | 'Kitchen' | 'Home Office';

const ROOM_GUIDANCE: Record<
  RoomKey,
  {
    defaultSqFt: number;
    sources: string;
    actions: string[];
    schedule: string;
  }
> = {
  Bedroom: {
    defaultSqFt: 180,
    sources: 'Outdoor PM2.5 infiltration around window frames, settled mattress/curtain dust.',
    actions: [
      'Run True HEPA (H13) purifier continuously on Night/Low mode 1 hour before sleep.',
      'Seal window sash gaps with EPDM weatherstripping during elevated PM2.5 episodes.',
      'Wash pillowcases and bedding weekly at 60°C and damp-mop hard floors instead of dry sweeping.',
    ],
    schedule: 'Damp-wipe surfaces Tue/Fri · Pre-filter vacuum every 14 days',
  },
  'Living Room': {
    defaultSqFt: 320,
    sources: 'Entryway shoe dust, balcony door leakage, incense or scented candles.',
    actions: [
      'Maintain a strict shoe-free entry mat to prevent heavy roadside PM10 and lead dust tracking.',
      'Avoid burning incense, dhoop, or paraffin candles when outdoor AQI exceeds 100.',
      'Position primary HEPA purifier away from corners so airflow circulates across the main seating zone.',
    ],
    schedule: 'HEPA vacuum rugs twice weekly · Entry mat shakeout outdoors daily',
  },
  Kitchen: {
    defaultSqFt: 140,
    sources: 'Gas/LPG NO2 combustion, high-temperature frying oil aerosols (PM2.5 spikes >200 µg/m³).',
    actions: [
      'Turn on the ducted chimney/exhaust hood 2 minutes before lighting the stove and keep running 10 minutes after.',
      'Use back burners first (stronger hood capture) and cover pans with lids when simmering or tempering.',
      'Prefer induction or electric kettles where feasible to eliminate indoor NO2 and CO buildup.',
    ],
    schedule: 'Degrease hood baffle filters every 3 weeks · Wipe stovetop splashback daily',
  },
  'Home Office': {
    defaultSqFt: 150,
    sources: 'Sealed-room CO2 accumulation (>1,200 ppm causes fatigue), laser printer toner fine particles.',
    actions: [
      'Track indoor CO2; if windows stay sealed due to high outdoor PM2.5, do brief 10-minute off-peak purges or use a filtered fresh-air intake.',
      'Keep indoor relative humidity between 40–55% to limit dust mites and mold spores.',
      'Place printers in ventilated utility corners rather than right beside your desk.',
    ],
    schedule: 'Purge check at 11:30 and 16:00 · Check humidifier/dehumidifier basin weekly',
  },
};

export const IndoorDefensePanel: React.FC<IndoorDefensePanelProps> = ({ snapshot }) => {
  const [selectedRoom, setSelectedRoom] = useState<RoomKey>('Bedroom');
  const [roomAreaSqFt, setRoomAreaSqFt] = useState<number>(180);
  const [indoorCo2, setIndoorCo2] = useState<number>(840);
  const [indoorHumidity, setIndoorHumidity] = useState<number>(49);
  const [windowsOpen, setWindowsOpen] = useState<boolean>(false);
  const [imgFailed, setImgFailed] = useState(false);

  const ventilation = evaluateVentilationSafety(
    snapshot.pollutants.pm25,
    snapshot.weather.windSpeedKmh,
    snapshot.weather.humidityPct,
    indoorCo2
  );
  const hepaSpec = calculateHepaRequirement(roomAreaSqFt, 9, snapshot.pollutants.pm25);
  const roomInfo = ROOM_GUIDANCE[selectedRoom];

  const handleSelectRoom = (room: RoomKey) => {
    setSelectedRoom(room);
    setRoomAreaSqFt(ROOM_GUIDANCE[room].defaultSqFt);
  };

  return (
    <section aria-labelledby="indoor-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="indoor-heading" className="font-display text-2xl font-semibold text-white">
            Indoor Air Defense Intelligence
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Room-by-room filtration sizing, ventilation timing against outdoor PM2.5, and indoor source control.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-800 bg-[#0F1622] p-1">
          {(Object.keys(ROOM_GUIDANCE) as RoomKey[]).map((room) => (
            <button
              key={room}
              type="button"
              onClick={() => handleSelectRoom(room)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                selectedRoom === room ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {room}
            </button>
          ))}
        </div>
      </div>

      {/* Top Split: Ventilation Verdict + Visual Sanctuary */}
      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-stretch">
        <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-medium">
                {ventilation.action === 'KEEP_CLOSED' ? (
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Ventilation Lock Advisable
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Ventilation Window Available
                  </span>
                )}
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="font-mono text-slate-400 tabular-nums">
                  Outdoor PM2.5 {snapshot.pollutants.pm25} µg/m³
                </span>
              </div>

              <button
                type="button"
                onClick={() => setWindowsOpen((v) => !v)}
                className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  windowsOpen
                    ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                Windows: {windowsOpen ? 'Currently Open' : 'Sealed / Closed'}
              </button>
            </div>

            <h3 className="mt-3 font-display text-xl font-semibold text-white">
              {ventilation.headline}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{ventilation.reasoning}</p>

            {windowsOpen && ventilation.action === 'KEEP_CLOSED' && (
              <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                Your windows are marked open while outdoor PM2.5 is elevated ({snapshot.pollutants.pm25} µg/m³). Consider closing perimeter windows and activating HEPA recirculation.
              </div>
            )}
          </div>

          {/* Indoor Sensor Inputs (CO2 & Humidity) */}
          <div className="mt-6 grid gap-4 border-t border-slate-800/80 pt-5 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="indoor-co2-slider" className="font-medium text-slate-300">
                  Indoor CO2 Sensor Reading
                </label>
                <span className="font-mono text-cyan-300 tabular-nums">{indoorCo2} ppm</span>
              </div>
              <input
                id="indoor-co2-slider"
                type="range"
                min={420}
                max={1800}
                step={20}
                value={indoorCo2}
                onChange={(e) => setIndoorCo2(Number(e.target.value))}
                className="mt-2 w-full accent-cyan-400 cursor-pointer"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                {indoorCo2 > 1100 ? 'CO2 elevated (>1,100 ppm): schedule a brief filtered or off-peak purge.' : 'CO2 within crisp cognitive range (<1,000 ppm).'}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="indoor-rh-slider" className="font-medium text-slate-300">
                  Indoor Relative Humidity
                </label>
                <span className="font-mono text-cyan-300 tabular-nums">{indoorHumidity}% RH</span>
              </div>
              <input
                id="indoor-rh-slider"
                type="range"
                min={25}
                max={80}
                step={1}
                value={indoorHumidity}
                onChange={(e) => setIndoorHumidity(Number(e.target.value))}
                className="mt-2 w-full accent-cyan-400 cursor-pointer"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                {indoorHumidity > 60 ? 'Above 60% RH increases mold and dust-mite risk.' : indoorHumidity < 35 ? 'Low humidity can dry airways.' : 'Optimal 40–55% indoor comfort zone.'}
              </p>
            </div>
          </div>
        </div>

        {/* Sanctuary Visual & HEPA CADR Calculator */}
        <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0F1622] flex flex-col">
          <div className="relative h-44 w-full bg-[#0A0F18]">
            {!imgFailed ? (
              <img
                src="/src/assets/images/indoor_air_sanctuary_1795872495368.jpg"
                alt="HEPA purifier positioned inside a clean modern indoor living room"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover opacity-85"
              />
            ) : (
              <div className="flex h-full items-center justify-center bg-gradient-to-br from-slate-900 to-slate-950 text-slate-400">
                <Wind className="h-8 w-8 text-cyan-400" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F1622] via-transparent to-transparent" />
            <div className="absolute bottom-3 left-5 text-xs font-medium text-slate-200">
              {selectedRoom} Filtration Sizing
            </div>
          </div>

          <div className="p-5 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="room-area-slider" className="text-slate-300 font-medium">
                  {selectedRoom} Floor Area
                </label>
                <span className="font-mono text-white tabular-nums">{roomAreaSqFt} sq ft</span>
              </div>
              <input
                id="room-area-slider"
                type="range"
                min={80}
                max={650}
                step={10}
                value={roomAreaSqFt}
                onChange={(e) => setRoomAreaSqFt(Number(e.target.value))}
                className="mt-2 w-full accent-emerald-400 cursor-pointer"
              />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-800 pt-4 text-xs">
              <div>
                <div className="text-slate-400">Min CADR</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-cyan-300 tabular-nums">
                  {hepaSpec.requiredCadrM3h} <span className="text-[11px] font-normal text-slate-400">m³/h</span>
                </div>
              </div>
              <div>
                <div className="text-slate-400">US Equivalent</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-white tabular-nums">
                  {hepaSpec.requiredCadrCfm} <span className="text-[11px] font-normal text-slate-400">CFM</span>
                </div>
              </div>
              <div>
                <div className="text-slate-400">HEPA Check</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-emerald-300 tabular-nums">
                  {hepaSpec.filterCheckMonths} <span className="text-[11px] font-normal text-slate-400">mo</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Room Action Plan & Evidence-Based Plant Reality Check */}
      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="rounded-xl border border-slate-800/90 bg-[#0F1622] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-white">
              {selectedRoom} Action & Dust Schedule
            </h3>
            <span className="text-xs text-slate-400">{roomInfo.schedule}</span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Primary indoor sources: {roomInfo.sources}
          </p>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-200">
            {roomInfo.actions.map((act, idx) => (
              <li key={idx} className="flex gap-2.5">
                <span className="font-mono text-xs text-cyan-400 mt-0.5">0{idx + 1}.</span>
                <span>{act}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-[#12161F] p-6">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>Evidence-Based Filtration Note</span>
          </div>
          <h3 className="mt-2 font-display text-base font-semibold text-white">
            Why indoor plants cannot replace HEPA filtration
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Ordinary houseplants do not meaningfully remove dangerous PM2.5 particulate matter at room scale—you would need hundreds of plants per square meter to approach a single mechanical filter. Rely on sealed True HEPA (H13) purifiers, kitchen exhaust venting, and damp dust control to protect indoor air.
          </p>
        </div>
      </div>
    </section>
  );
};
