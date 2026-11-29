import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  CleanupCampaign,
  CommunityReport,
  FamilyMemberProfile,
  TrackedActivity,
  UserAccount,
} from '../src/types/airguard.ts';

interface StoredUser extends UserAccount {
  passwordHash: string;
  salt: string;
  createdAtIso: string;
}

interface StoreData {
  users: StoredUser[];
  familyByUser: Record<string, FamilyMemberProfile[]>;
  adoptedByUser: Record<string, string[]>;
  activitiesByUser: Record<string, TrackedActivity[]>;
  communityReports: CommunityReport[];
  campaigns: CleanupCampaign[];
  campaignMembership: Record<string, string[]>; // campaignId -> userIds
}

const DEFAULT_STORE_PATH = process.env.AIRGUARD_STORE_PATH
  ? path.resolve(process.env.AIRGUARD_STORE_PATH)
  : path.join(path.resolve(process.cwd(), 'data'), 'airguard-store.json');
const SESSION_SECRET = process.env.AUTH_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const DEFAULT_FAMILY_SAMPLE: FamilyMemberProfile[] = [
  {
    id: 'fam-1',
    name: 'Aarav',
    role: 'Child',
    ageGroup: '8 yrs',
    respiratorySensitivity: 'Elevated',
    outdoorWindow: '15:45 – 17:00',
    commuteMode: 'School Bus',
    notes: 'Outdoor sports practice; sensitive during dusty mornings.',
  },
  {
    id: 'fam-2',
    name: 'Lakshmi',
    role: 'Elderly',
    ageGroup: '68 yrs',
    respiratorySensitivity: 'High',
    outdoorWindow: '06:30 – 07:30',
    commuteMode: 'Neighborhood Walk',
    notes: 'Prefers calm morning walks; avoid main arterial roads.',
  },
  {
    id: 'fam-3',
    name: 'Rohan',
    role: 'General Adult',
    ageGroup: '36 yrs',
    respiratorySensitivity: 'Standard',
    outdoorWindow: '08:30 – 09:30',
    commuteMode: 'Metro + Walk',
    notes: 'Commutes from Jubilee Hills to Hitec City corridor.',
  },
];

const DEFAULT_ACTIVITIES_SAMPLE: TrackedActivity[] = [
  {
    id: 'act-1',
    title: 'Replaced 14 km private car commute with Metro Rail',
    category: 'Transport',
    co2eDeltaKg: -2.11,
    assumptionNote: 'Petrol car 0.192 kg/km minus Metro 0.041 kg/km over 14 km',
    timestampIso: '2026-11-28T08:45:00.000Z',
  },
  {
    id: 'act-2',
    title: 'Shifted AC setpoint +2°C & used ceiling fan circulation',
    category: 'Energy',
    co2eDeltaKg: -1.36,
    assumptionNote: 'Estimated 2.0 kWh saved × 0.68 kg CO2e/kWh grid factor',
    timestampIso: '2026-11-28T11:20:00.000Z',
  },
  {
    id: 'act-3',
    title: 'Kitchen range hood exhaust + induction cooking session',
    category: 'Exposure',
    co2eDeltaKg: -0.45,
    assumptionNote: 'Avoided LPG combustion peak indoor NO2 and 0.45 kg CO2e',
    timestampIso: '2026-11-28T13:10:00.000Z',
  },
  {
    id: 'act-4',
    title: 'Baseline apartment appliance & standby load',
    category: 'Energy',
    co2eDeltaKg: 2.72,
    assumptionNote: '4.0 kWh metered base load × 0.68 kg CO2e/kWh',
    timestampIso: '2026-11-28T14:00:00.000Z',
  },
];

const INITIAL_STORE: StoreData = {
  users: [],
  familyByUser: {},
  adoptedByUser: {},
  activitiesByUser: {},
  communityReports: [
    {
      id: 'rep-1',
      cityId: 'hyderabad',
      neighborhood: 'Madhapur Inner Ring',
      lat: 17.445,
      lng: 78.389,
      category: 'Construction Dust',
      severity: 'High',
      description: 'Uncovered excavation trucks kicking up dense PM10 plumes near metro pillar 1742.',
      anonymous: false,
      authorLabel: 'Meera K.',
      upvotes: 19,
      createdAtIso: '2026-11-28T04:15:00.000Z',
      sourceType: 'CITIZEN_OBSERVATION',
    },
    {
      id: 'rep-2',
      cityId: 'hyderabad',
      neighborhood: 'Sanathnagar Industrial Edge',
      lat: 17.458,
      lng: 78.445,
      category: 'Waste Burning',
      severity: 'Moderate',
      description: 'Early morning dry leaf & packaging smoke accumulation along service lane.',
      anonymous: true,
      authorLabel: 'Anonymous Neighbor',
      upvotes: 14,
      createdAtIso: '2026-11-28T03:40:00.000Z',
      sourceType: 'CITIZEN_OBSERVATION',
    },
    {
      id: 'rep-3',
      cityId: 'hyderabad',
      neighborhood: 'KBR Park Perimeter',
      lat: 17.423,
      lng: 78.421,
      category: 'Clean Corridor',
      severity: 'Low',
      description: 'Noticeably lower dust and steady shade breeze on the west walking loop before 08:00.',
      anonymous: false,
      authorLabel: 'Karthik V.',
      upvotes: 27,
      createdAtIso: '2026-11-28T02:55:00.000Z',
      sourceType: 'CITIZEN_OBSERVATION',
    },
    {
      id: 'rep-4',
      cityId: 'delhi',
      neighborhood: 'Patparganj Crossing',
      lat: 28.636,
      lng: 77.295,
      category: 'Traffic Congestion',
      severity: 'High',
      description: 'Diesel freight bottleneck causing thick exhaust haze at ground level.',
      anonymous: true,
      authorLabel: 'Anonymous Neighbor',
      upvotes: 31,
      createdAtIso: '2026-11-28T04:10:00.000Z',
      sourceType: 'CITIZEN_OBSERVATION',
    },
    {
      id: 'rep-5',
      cityId: 'bengaluru',
      neighborhood: 'HSR Sector 2',
      lat: 12.912,
      lng: 77.641,
      category: 'Clean Corridor',
      severity: 'Low',
      description: 'Neighborhood carpool & shaded cycle lane active cleanly this morning.',
      anonymous: false,
      authorLabel: 'Divya R.',
      upvotes: 11,
      createdAtIso: '2026-11-28T03:20:00.000Z',
      sourceType: 'CITIZEN_OBSERVATION',
    },
  ],
  campaigns: [
    {
      id: 'camp-1',
      cityId: 'hyderabad',
      title: 'Zero-Burn Leaf Composting Drive',
      neighborhood: 'Jubilee Hills & Banjara Sector',
      scheduleLabel: 'Sat · 07:30 – 10:00',
      goalSummary: 'Replace neighborhood dry-waste burning with municipal mulch bins across 14 lanes.',
      participants: 48,
      joined: false,
    },
    {
      id: 'camp-2',
      cityId: 'hyderabad',
      title: 'School Zone No-Idling Pledge',
      neighborhood: 'Hitec City & Kondapur',
      scheduleLabel: 'Weekdays · 07:45 – 08:45',
      goalSummary: 'Coordinate carpool drop-offs 200m from school gates to cut child NO2 exposure.',
      participants: 92,
      joined: false,
    },
    {
      id: 'camp-3',
      cityId: 'delhi',
      title: 'Dust-Suppression & Construction Audit',
      neighborhood: 'East Delhi Ward 19',
      scheduleLabel: 'Sun · 08:00 – 11:00',
      goalSummary: 'Document uncovered sand/debris sites and coordinate municipal water misting.',
      participants: 64,
      joined: false,
    },
    {
      id: 'camp-4',
      cityId: 'bengaluru',
      title: 'Outer Ring Carpool & Cycle Escort',
      neighborhood: 'Bellandur – Silk Board',
      scheduleLabel: 'Tue & Thu · 08:15',
      goalSummary: 'Organized commuter bike & shuttle pods replacing solo single-occupant car trips.',
      participants: 71,
      joined: false,
    },
  ],
  campaignMembership: {},
};

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const target = Buffer.from(storedHash, 'hex');
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

export function createStore(storeFilePath: string = DEFAULT_STORE_PATH, sessionSecret: string = SESSION_SECRET) {
  const resolvedStorePath = path.resolve(storeFilePath);
  const dataDir = path.dirname(resolvedStorePath);

  function readStore(): StoreData {
    try {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      if (!fs.existsSync(resolvedStorePath)) {
        fs.writeFileSync(resolvedStorePath, JSON.stringify(INITIAL_STORE, null, 2), 'utf-8');
        return structuredClone(INITIAL_STORE);
      }
      const raw = fs.readFileSync(resolvedStorePath, 'utf-8');
      const parsed = JSON.parse(raw) as StoreData;
      return {
        ...structuredClone(INITIAL_STORE),
        ...parsed,
      };
    } catch {
      return structuredClone(INITIAL_STORE);
    }
  }

  function writeStore(data: StoreData): void {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const tmpPath = `${resolvedStorePath}.${process.pid}.${crypto.randomUUID().slice(0, 8)}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, resolvedStorePath);
  }

  function signSessionToken(user: UserAccount): string {
    const payload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    };
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto.createHmac('sha256', sessionSecret).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  function verifySessionToken(token: string): UserAccount | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 2) return null;
      const [encoded, sig] = parts;
      const expectedSig = crypto.createHmac('sha256', sessionSecret).update(encoded).digest('base64url');
      const a = Buffer.from(sig);
      const b = Buffer.from(expectedSig);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as {
        sub: string;
        email: string;
        name: string;
        exp: number;
      };
      if (!payload.exp || payload.exp < Date.now()) return null;
      const store = readStore();
      const user = store.users.find((u) => u.id === payload.sub);
      if (!user) return null;
      return { id: user.id, name: user.name, email: user.email, cityId: user.cityId };
    } catch {
      return null;
    }
  }

  function registerUser(name: string, email: string, password: string, cityId: string): { user: UserAccount; token: string } {
    const store = readStore();
    const normalizedEmail = email.trim().toLowerCase();
    if (store.users.some((u) => u.email === normalizedEmail)) {
      throw new Error('EMAIL_EXISTS');
    }
    const { hash, salt } = hashPassword(password);
    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID()}`,
      name: name.trim(),
      email: normalizedEmail,
      cityId: cityId || 'hyderabad',
      passwordHash: hash,
      salt,
      createdAtIso: new Date().toISOString(),
    };
    store.users.push(newUser);
    store.familyByUser[newUser.id] = structuredClone(DEFAULT_FAMILY_SAMPLE);
    store.activitiesByUser[newUser.id] = structuredClone(DEFAULT_ACTIVITIES_SAMPLE);
    store.adoptedByUser[newUser.id] = ['rec-commute-metro'];
    writeStore(store);

    const account: UserAccount = {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      cityId: newUser.cityId,
    };
    return { user: account, token: signSessionToken(account) };
  }

  function loginUser(email: string, password: string): { user: UserAccount; token: string } | null {
    const store = readStore();
    const normalizedEmail = email.trim().toLowerCase();
    const found = store.users.find((u) => u.email === normalizedEmail);
    if (!found || !verifyPassword(password, found.passwordHash, found.salt)) {
      return null;
    }
    const account: UserAccount = {
      id: found.id,
      name: found.name,
      email: found.email,
      cityId: found.cityId,
    };
    return { user: account, token: signSessionToken(account) };
  }

  function loginOrCreateDemoCitizen(cityId: string): { user: UserAccount; token: string } {
    const store = readStore();
    const demoEmail = 'citizen.demo@airguard.local';
    let found = store.users.find((u) => u.email === demoEmail);
    if (!found) {
      const randomPw = crypto.randomBytes(24).toString('hex');
      const { hash, salt } = hashPassword(randomPw);
      found = {
        id: 'usr-demo-citizen',
        name: 'Ananya Rao',
        email: demoEmail,
        cityId: cityId || 'hyderabad',
        passwordHash: hash,
        salt,
        createdAtIso: new Date().toISOString(),
      };
      store.users.push(found);
      store.familyByUser[found.id] = structuredClone(DEFAULT_FAMILY_SAMPLE);
      store.activitiesByUser[found.id] = structuredClone(DEFAULT_ACTIVITIES_SAMPLE);
      store.adoptedByUser[found.id] = ['rec-commute-metro'];
      writeStore(store);
    }
    const account: UserAccount = {
      id: found.id,
      name: found.name,
      email: found.email,
      cityId: found.cityId,
    };
    return { user: account, token: signSessionToken(account) };
  }

  function getFamilyProfiles(userId?: string): FamilyMemberProfile[] {
    if (!userId) return structuredClone(DEFAULT_FAMILY_SAMPLE);
    const store = readStore();
    return store.familyByUser[userId] ?? structuredClone(DEFAULT_FAMILY_SAMPLE);
  }

  function addFamilyProfile(userId: string, profile: Omit<FamilyMemberProfile, 'id'>): FamilyMemberProfile[] {
    const store = readStore();
    const current = store.familyByUser[userId] ?? structuredClone(DEFAULT_FAMILY_SAMPLE);
    const created: FamilyMemberProfile = {
      ...profile,
      id: `fam-${crypto.randomUUID().slice(0, 8)}`,
    };
    const updated = [...current, created];
    store.familyByUser[userId] = updated;
    writeStore(store);
    return updated;
  }

  function removeFamilyProfile(userId: string, memberId: string): FamilyMemberProfile[] {
    const store = readStore();
    const current = store.familyByUser[userId] ?? structuredClone(DEFAULT_FAMILY_SAMPLE);
    const updated = current.filter((m) => m.id !== memberId);
    store.familyByUser[userId] = updated;
    writeStore(store);
    return updated;
  }

  function getActivities(userId?: string): TrackedActivity[] {
    if (!userId) return structuredClone(DEFAULT_ACTIVITIES_SAMPLE);
    const store = readStore();
    return store.activitiesByUser[userId] ?? structuredClone(DEFAULT_ACTIVITIES_SAMPLE);
  }

  function addActivity(userId: string, activity: Omit<TrackedActivity, 'id' | 'timestampIso'>): TrackedActivity[] {
    const store = readStore();
    const current = store.activitiesByUser[userId] ?? structuredClone(DEFAULT_ACTIVITIES_SAMPLE);
    const created: TrackedActivity = {
      ...activity,
      id: `act-${crypto.randomUUID().slice(0, 8)}`,
      timestampIso: new Date().toISOString(),
    };
    const updated = [created, ...current];
    store.activitiesByUser[userId] = updated;
    writeStore(store);
    return updated;
  }

  function getAdoptedRoutines(userId?: string): string[] {
    if (!userId) return ['rec-commute-metro'];
    const store = readStore();
    return store.adoptedByUser[userId] ?? [];
  }

  function toggleAdoptedRoutine(userId: string, routineId: string): string[] {
    const store = readStore();
    const current = store.adoptedByUser[userId] ?? [];
    const exists = current.includes(routineId);
    const updated = exists ? current.filter((id) => id !== routineId) : [...current, routineId];
    store.adoptedByUser[userId] = updated;
    writeStore(store);
    return updated;
  }

  function getCommunityData(cityId: string, userId?: string): {
    reports: CommunityReport[];
    campaigns: CleanupCampaign[];
  } {
    const store = readStore();
    const reports = store.communityReports
      .filter((r) => r.cityId === cityId)
      .sort((a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime());

    const campaigns = store.campaigns
      .filter((c) => c.cityId === cityId)
      .map((c) => {
        const members = store.campaignMembership[c.id] ?? [];
        return {
          ...c,
          participants: c.participants + members.length,
          joined: userId ? members.includes(userId) : false,
        };
      });

    return { reports, campaigns };
  }

  function createCommunityReport(
    user: UserAccount,
    input: {
      cityId: string;
      neighborhood: string;
      lat: number;
      lng: number;
      category: CommunityReport['category'];
      severity: CommunityReport['severity'];
      description: string;
      anonymous: boolean;
    }
  ): CommunityReport {
    const store = readStore();
    const report: CommunityReport = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      cityId: input.cityId,
      neighborhood: input.neighborhood.trim(),
      lat: input.lat,
      lng: input.lng,
      category: input.category,
      severity: input.severity,
      description: input.description.trim(),
      anonymous: input.anonymous,
      authorLabel: input.anonymous ? 'Anonymous Neighbor' : user.name,
      upvotes: 1,
      createdAtIso: new Date().toISOString(),
      sourceType: 'CITIZEN_OBSERVATION',
    };
    store.communityReports.unshift(report);
    writeStore(store);
    return report;
  }

  function upvoteCommunityReport(reportId: string): CommunityReport | null {
    const store = readStore();
    const found = store.communityReports.find((r) => r.id === reportId);
    if (!found) return null;
    found.upvotes += 1;
    writeStore(store);
    return found;
  }

  function toggleCampaignMembership(userId: string, campaignId: string): CleanupCampaign | null {
    const store = readStore();
    const camp = store.campaigns.find((c) => c.id === campaignId);
    if (!camp) return null;
    const current = store.campaignMembership[campaignId] ?? [];
    const exists = current.includes(userId);
    const updated = exists ? current.filter((id) => id !== userId) : [...current, userId];
    store.campaignMembership[campaignId] = updated;
    writeStore(store);
    return {
      ...camp,
      participants: camp.participants + updated.length,
      joined: !exists,
    };
  }

  return {
    signSessionToken,
    verifySessionToken,
    registerUser,
    loginUser,
    loginOrCreateDemoCitizen,
    getFamilyProfiles,
    addFamilyProfile,
    removeFamilyProfile,
    getActivities,
    addActivity,
    getAdoptedRoutines,
    toggleAdoptedRoutine,
    getCommunityData,
    createCommunityReport,
    upvoteCommunityReport,
    toggleCampaignMembership,
  };
}

const defaultStore = createStore();

export const signSessionToken = defaultStore.signSessionToken;
export const verifySessionToken = defaultStore.verifySessionToken;
export const registerUser = defaultStore.registerUser;
export const loginUser = defaultStore.loginUser;
export const loginOrCreateDemoCitizen = defaultStore.loginOrCreateDemoCitizen;
export const getFamilyProfiles = defaultStore.getFamilyProfiles;
export const addFamilyProfile = defaultStore.addFamilyProfile;
export const removeFamilyProfile = defaultStore.removeFamilyProfile;
export const getActivities = defaultStore.getActivities;
export const addActivity = defaultStore.addActivity;
export const getAdoptedRoutines = defaultStore.getAdoptedRoutines;
export const toggleAdoptedRoutine = defaultStore.toggleAdoptedRoutine;
export const getCommunityData = defaultStore.getCommunityData;
export const createCommunityReport = defaultStore.createCommunityReport;
export const upvoteCommunityReport = defaultStore.upvoteCommunityReport;
export const toggleCampaignMembership = defaultStore.toggleCampaignMembership;
