import type { CommunityCategory, FamilyMemberProfile, TrackedActivity } from '../src/types/airguard.ts';

export const ALLOWED_FAMILY_ROLES: ReadonlySet<FamilyMemberProfile['role']> = new Set([
  'Child',
  'Elderly',
  'Outdoor Worker',
  'School Commuter',
  'General Adult',
]);

export const ALLOWED_SENSITIVITIES: ReadonlySet<FamilyMemberProfile['respiratorySensitivity']> = new Set([
  'Standard',
  'Elevated',
  'High',
]);

export const ALLOWED_ACTIVITY_CATEGORIES: ReadonlySet<TrackedActivity['category']> = new Set([
  'Transport',
  'Energy',
  'Waste',
  'Exposure',
]);

export const ALLOWED_COMMUNITY_CATEGORIES: ReadonlySet<CommunityCategory> = new Set([
  'Waste Burning',
  'Construction Dust',
  'Traffic Congestion',
  'Industrial Plume',
  'Clean Corridor',
]);

export const ALLOWED_SEVERITIES: ReadonlySet<'Low' | 'Moderate' | 'High'> = new Set([
  'Low',
  'Moderate',
  'High',
]);

export function parseCoordinatePair(
  rawLat: unknown,
  rawLng: unknown
): { ok: true; lat?: number; lng?: number } | { ok: false; error: string } {
  const hasLat = rawLat !== undefined && rawLat !== null && String(rawLat).trim() !== '';
  const hasLng = rawLng !== undefined && rawLng !== null && String(rawLng).trim() !== '';
  if (!hasLat && !hasLng) {
    return { ok: true };
  }
  if (!hasLat || !hasLng) {
    return { ok: false, error: 'Both lat and lng coordinates must be provided together.' };
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { ok: false, error: 'Latitude must be a valid number between -90 and 90.' };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { ok: false, error: 'Longitude must be a valid number between -180 and 180.' };
  }
  return { ok: true, lat, lng };
}

export function validateRegisterInput(body: Record<string, unknown>):
  | { ok: true; value: { name: string; email: string; password: string; cityId: string } }
  | { ok: false; error: string } {
  const { name, email, password, cityId } = body;
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
    return { ok: false, error: 'Name must be between 2 and 80 characters.' };
  }
  const trimmedEmail = typeof email === 'string' ? email.trim() : '';
  if (
    trimmedEmail.length < 5 ||
    trimmedEmail.length > 160 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
  ) {
    return { ok: false, error: 'Valid email address is required.' };
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    return { ok: false, error: 'Password must be between 6 and 128 characters.' };
  }
  const safeCity = typeof cityId === 'string' && cityId.trim() ? cityId.trim().slice(0, 40) : 'hyderabad';
  return {
    ok: true,
    value: {
      name: name.trim(),
      email: trimmedEmail.toLowerCase(),
      password,
      cityId: safeCity,
    },
  };
}

export function validateFamilyInput(body: Record<string, unknown>):
  | { ok: true; value: Omit<FamilyMemberProfile, 'id'> }
  | { ok: false; error: string } {
  const { name, role, ageGroup, respiratorySensitivity, outdoorWindow, commuteMode, notes } = body;
  if (typeof name !== 'string' || name.trim().length < 1 || name.trim().length > 60) {
    return { ok: false, error: 'Member name must be between 1 and 60 characters.' };
  }
  const safeRole =
    typeof role === 'string' && ALLOWED_FAMILY_ROLES.has(role as FamilyMemberProfile['role'])
      ? (role as FamilyMemberProfile['role'])
      : 'General Adult';
  const safeSens =
    typeof respiratorySensitivity === 'string' &&
    ALLOWED_SENSITIVITIES.has(respiratorySensitivity as FamilyMemberProfile['respiratorySensitivity'])
      ? (respiratorySensitivity as FamilyMemberProfile['respiratorySensitivity'])
      : 'Standard';

  return {
    ok: true,
    value: {
      name: name.trim(),
      role: safeRole,
      ageGroup: typeof ageGroup === 'string' && ageGroup.trim() ? ageGroup.trim().slice(0, 32) : 'Adult',
      respiratorySensitivity: safeSens,
      outdoorWindow:
        typeof outdoorWindow === 'string' && outdoorWindow.trim()
          ? outdoorWindow.trim().slice(0, 48)
          : '07:00 – 08:30',
      commuteMode:
        typeof commuteMode === 'string' && commuteMode.trim() ? commuteMode.trim().slice(0, 64) : 'Public Transit',
      notes: typeof notes === 'string' ? notes.trim().slice(0, 240) : '',
    },
  };
}

export function validateActivityInput(body: Record<string, unknown>):
  | { ok: true; value: Omit<TrackedActivity, 'id' | 'timestampIso'> }
  | { ok: false; error: string } {
  const { title, category, co2eDeltaKg, assumptionNote } = body;
  if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 140) {
    return { ok: false, error: 'Activity description must be between 3 and 140 characters.' };
  }
  const numericDelta = Number(co2eDeltaKg);
  if (!Number.isFinite(numericDelta) || numericDelta < -500 || numericDelta > 500) {
    return { ok: false, error: 'CO2e kg delta must be a valid number between -500 and 500.' };
  }
  const safeCategory =
    typeof category === 'string' && ALLOWED_ACTIVITY_CATEGORIES.has(category as TrackedActivity['category'])
      ? (category as TrackedActivity['category'])
      : 'Transport';

  return {
    ok: true,
    value: {
      title: title.trim(),
      category: safeCategory,
      co2eDeltaKg: Number(numericDelta.toFixed(2)),
      assumptionNote:
        typeof assumptionNote === 'string' && assumptionNote.trim()
          ? assumptionNote.trim().slice(0, 240)
          : 'User-logged daily decision estimate',
    },
  };
}

export function validateCommunityReportInput(body: Record<string, unknown>):
  | {
      ok: true;
      value: {
        cityId: string;
        neighborhood: string;
        lat: number;
        lng: number;
        category: CommunityCategory;
        severity: 'Low' | 'Moderate' | 'High';
        description: string;
        anonymous: boolean;
      };
    }
  | { ok: false; error: string } {
  const { cityId, neighborhood, lat, lng, category, severity, description, anonymous } = body;
  if (typeof neighborhood !== 'string' || neighborhood.trim().length < 2 || neighborhood.trim().length > 80) {
    return { ok: false, error: 'Neighborhood name must be between 2 and 80 characters.' };
  }
  if (typeof description !== 'string' || description.trim().length < 6 || description.trim().length > 500) {
    return { ok: false, error: 'Observation description must be between 6 and 500 characters.' };
  }
  if (category !== undefined && (typeof category !== 'string' || !ALLOWED_COMMUNITY_CATEGORIES.has(category as CommunityCategory))) {
    return { ok: false, error: 'Unsupported observation category.' };
  }
  if (severity !== undefined && (typeof severity !== 'string' || !ALLOWED_SEVERITIES.has(severity as 'Low' | 'Moderate' | 'High'))) {
    return { ok: false, error: 'Severity must be Low, Moderate, or High.' };
  }

  const parsedCoords = parseCoordinatePair(lat, lng);
  if (!parsedCoords.ok) {
    return { ok: false, error: parsedCoords.error };
  }

  return {
    ok: true,
    value: {
      cityId: typeof cityId === 'string' && cityId.trim() ? cityId.trim().slice(0, 40) : 'hyderabad',
      neighborhood: neighborhood.trim(),
      lat: parsedCoords.lat ?? 17.39,
      lng: parsedCoords.lng ?? 78.48,
      category: (category as CommunityCategory) ?? 'Traffic Congestion',
      severity: (severity as 'Low' | 'Moderate' | 'High') ?? 'Moderate',
      description: description.trim(),
      anonymous: Boolean(anonymous),
    },
  };
}

export function sanitizeChatHistory(
  rawHistory: unknown
): Array<{ role: 'user' | 'assistant'; content: string }> {
  if (!Array.isArray(rawHistory)) return [];
  const cleaned: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const item of rawHistory.slice(-10)) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    if (record.role !== 'user' && record.role !== 'assistant') continue;
    if (typeof record.content !== 'string') continue;
    const text = record.content.trim();
    if (!text) continue;
    cleaned.push({
      role: record.role,
      content: text.slice(0, 1500),
    });
  }
  return cleaned.slice(-6);
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : 'AI service error';
  const errName = err instanceof Error ? err.name : '';
  const statusCode = (err as Error & { statusCode?: number })?.statusCode;
  if (statusCode === 503 || raw.includes('GEMINI_API_KEY')) {
    return { status: 503, message: 'Gemini API key is not configured in Settings > Secrets.' };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    const retryMatch = raw.match(/retry in ([0-9.]+s)/i);
    const retryHint = retryMatch ? ` Retry in ~${retryMatch[1]}.` : '';
    return {
      status: 429,
      message: `Gemini API quota limit reached on the active key.${retryHint} Select a billing-enabled API key in Settings > Secrets to increase quota.`,
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return { status: 503, message: 'AI service is temporarily experiencing high demand. Please retry shortly.' };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return { status: 403, message: 'Gemini API key was rejected. Check Settings > Secrets.' };
  }
  if (
    errName === 'AbortError' ||
    raw.includes('timeout') ||
    raw.includes('Timeout') ||
    raw.includes('timed out') ||
    raw.includes('DEADLINE_EXCEEDED') ||
    raw.includes('aborted')
  ) {
    return { status: 504, message: 'AI service timed out waiting for a response. Please retry.' };
  }
  return { status: 502, message: 'Unable to reach AI service right now. Please try again.' };
}
