import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

type GmpWindow = Window & {
  gm_authFailure?: () => void;
  __airguardGmpMapError?: string | null;
  __airguardGmpMapIdUnavailable?: boolean;
};

function notifyGmpMapError(reason: string, isQuota = true): void {
  const win = window as GmpWindow;
  win.__airguardGmpMapError = reason;
  if (isQuota) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
  window.dispatchEvent(new CustomEvent('gmp-map-error', { detail: { reason } }));
}

function classifyGoogleMapsConsoleMessage(msg: string): void {
  const win = window as GmpWindow;
  if (
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError')
  ) {
    notifyGmpMapError('Google Maps API quota limit reached.', true);
    return;
  }
  if (
    msg.includes('BillingNotEnabledMapError') ||
    msg.includes('ApiNotActivatedMapError') ||
    msg.includes('RefererNotAllowedMapError') ||
    msg.includes('ApiProjectMapError') ||
    msg.includes('InvalidKeyMapError') ||
    msg.includes('ExpiredKeyMapError') ||
    msg.includes('MissingKeyMapError') ||
    msg.includes("can't load Google Maps correctly")
  ) {
    notifyGmpMapError('Google Maps API key configuration or billing restriction detected.', true);
    return;
  }
  if (
    msg.includes('Unable to fetch configuration for mapId') ||
    msg.includes('without a valid Map ID')
  ) {
    win.__airguardGmpMapIdUnavailable = true;
    window.dispatchEvent(new CustomEvent('gmp-mapid-unavailable'));
  }
}

// Demo Key Tier 1 Quota Defense: detect Google Maps auth/quota/mapId failures early
(window as GmpWindow).gm_authFailure = () => {
  notifyGmpMapError('Google Maps authentication or billing check failed.', true);
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  classifyGoogleMapsConsoleMessage(args.map((a) => String(a)).join(' '));
};

const origConsoleWarn = console.warn;
console.warn = (...args: unknown[]) => {
  origConsoleWarn.apply(console, args);
  classifyGoogleMapsConsoleMessage(args.map((a) => String(a)).join(' '));
};

if ('serviceWorker' in navigator) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(<App />);
