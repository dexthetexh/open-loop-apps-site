import { CG, store } from './platform';
import { BIOME_IDS, BiomeId, CompanionId, RegionState, SkillId, SKILLS, StanceId, ECHOES, Echo, COMPANIONS } from './data';

export interface CompanionState { joined: boolean; trust: number; ended?: string; sceneSeen: number }
export interface Settings { volume: number; music: number; assist: boolean; reducedFlash: boolean; shake: boolean; showDamage: boolean }

export interface SaveData {
  v: 1;
  rev: number;
  deviceId: string;
  updatedAt: number;
  createdAt: number;
  level: number;
  xp: number;
  skillPoints: number;
  skills: Partial<Record<SkillId, number>>;
  fragments: number;
  fragmentsTotal: number;
  ingredients: Record<string, number>;
  meal: string | null;
  region: Record<BiomeId, number>;
  echoes: Record<string, number>;
  flags: Record<string, boolean>;
  companions: Record<CompanionId, CompanionState>;
  party: CompanionId[];
  stance: StanceId;
  expeditions: number;
  deaths: number;
  guardians: Partial<Record<BiomeId, number>>;
  bestTier: number;
  loreSeen: string[];
  pendingScene: string | null; // companion ending or camp scene to show on return
  lastPlayed: number;
  settings: Settings;
  sync: { code: string | null; rev: number; at: number };
}

const KEY = 'echoes-of-eternity.save.v1';
const BACKUP_KEY = 'echoes-of-eternity.backup.v1';

function newDeviceId() {
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function freshSave(): SaveData {
  const now = Date.now();
  return {
    v: 1, rev: 0, deviceId: newDeviceId(), updatedAt: now, createdAt: now,
    level: 1, xp: 0, skillPoints: 1, skills: {},
    fragments: 0, fragmentsTotal: 0,
    ingredients: { barley: 2, mint: 1 },
    meal: null,
    region: { ashen: 0, belfry: 0, ossuary: 0 },
    echoes: {}, flags: {},
    companions: {
      maren: { joined: true, trust: 0, sceneSeen: -1 },
      ivo: { joined: true, trust: 0, sceneSeen: -1 },
      sela: { joined: false, trust: 0, sceneSeen: -1 },
    },
    party: ['maren', 'ivo'],
    stance: 'vanguard',
    expeditions: 0, deaths: 0, guardians: {}, bestTier: 1,
    loreSeen: [],
    pendingScene: null,
    lastPlayed: now,
    settings: { volume: 0.8, music: 0.6, assist: false, reducedFlash: false, shake: true, showDamage: true },
    sync: { code: null, rev: 0, at: 0 },
  };
}

/** Fill in anything a save from an earlier build is missing, so old saves keep loading. */
export function normalize(raw: any): SaveData {
  const base = freshSave();
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return base;
  const s: SaveData = { ...base, ...raw };
  s.settings = { ...base.settings, ...(raw.settings || {}) };
  s.sync = { ...base.sync, ...(raw.sync || {}) };
  s.region = { ...base.region, ...(raw.region || {}) };
  s.companions = { ...base.companions, ...(raw.companions || {}) };
  for (const id of Object.keys(base.companions) as CompanionId[]) s.companions[id] = { ...base.companions[id], ...(s.companions[id] || {}) };
  s.ingredients = { ...(raw.ingredients || {}) };
  s.skills = { ...(raw.skills || {}) };
  s.echoes = { ...(raw.echoes || {}) };
  s.flags = { ...(raw.flags || {}) };
  s.party = Array.isArray(raw.party) ? raw.party.filter((c: CompanionId) => s.companions[c]?.joined && !isGone(s, c)) : base.party;
  s.loreSeen = Array.isArray(raw.loreSeen) ? raw.loreSeen : [];
  return s;
}

export function loadLocal(): SaveData | null {
  try {
    const txt = store.getItem(KEY);
    if (!txt) return null;
    return normalize(JSON.parse(txt));
  } catch {
    return null;
  }
}

export function saveLocal(s: SaveData, bumpRev = true) {
  if (bumpRev) s.rev += 1;
  s.updatedAt = Date.now();
  s.lastPlayed = s.updatedAt;
  try {
    store.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full or blocked: the game keeps running from memory */
  }
}

export function backupLocal(s: SaveData) {
  try { store.setItem(BACKUP_KEY, JSON.stringify({ at: Date.now(), save: s })); } catch { /* ignore */ }
}

export function wipeLocal() {
  try { store.removeItem(KEY); } catch { /* ignore */ }
}

// ---------- Derived values ----------
export const xpForLevel = (lvl: number) => Math.round(60 + 40 * (lvl - 1) + 6 * (lvl - 1) * (lvl - 1));
export const echoesResolved = (s: SaveData) => Object.keys(s.echoes).length;
export const progressScore = (s: SaveData) => s.level * 100 + s.expeditions * 10 + echoesResolved(s) * 25;
export const skillRank = (s: SaveData, id: SkillId) => s.skills[id] || 0;
export function regionState(s: SaveData, b: BiomeId): RegionState {
  const v = s.region[b];
  if (v >= 2) return 'thriving';
  if (v <= -2) return 'lost';
  return 'struggling';
}
export const tierFor = (s: SaveData) => 1 + Math.floor(s.expeditions / 2);
export const lanternsLit = (s: SaveData) => Math.min(24, Math.floor(s.fragmentsTotal / 3));

/** Add XP; returns how many levels were gained. Each level gives one skill point. */
export function addXp(s: SaveData, amount: number) {
  s.xp += Math.round(amount);
  let gained = 0;
  while (s.xp >= xpForLevel(s.level)) {
    s.xp -= xpForLevel(s.level);
    s.level += 1;
    s.skillPoints += 1;
    gained += 1;
  }
  return gained;
}

export function canRankSkill(s: SaveData, id: SkillId) {
  const sk = SKILLS.find((k) => k.id === id)!;
  return skillRank(s, id) < sk.max && s.skillPoints >= sk.cost;
}

/** Which Echo a biome is holding right now: a companion's final Echo comes first once trust is high enough. */
export function nextEcho(s: SaveData, b: BiomeId): Echo | null {
  const open = ECHOES.filter((e) => e.biome === b && s.echoes[e.id] === undefined && echoAvailable(s, e));
  const arc = open.find((e) => e.arcFinal);
  return arc || open.find((e) => !e.arcFinal) || null;
}

export function echoAvailable(s: SaveData, e: Echo) {
  if (!e.requires) return true;
  if (e.requires.flag && !s.flags[e.requires.flag]) return false;
  if (e.requires.trust) {
    const [cid, min] = e.requires.trust;
    const c = s.companions[cid];
    if (!c.joined || c.ended || c.trust < min) return false;
  }
  return true;
}

/** Companions who can still walk with you. */
export function isGone(s: SaveData, c: CompanionId) {
  const st = s.companions[c];
  return !!st.ended && !!COMPANIONS[c].endings[st.ended]?.leaves;
}
export function availableCompanions(s: SaveData): CompanionId[] {
  return (Object.keys(COMPANIONS) as CompanionId[]).filter((c) => s.companions[c].joined && !isGone(s, c));
}

export function regionSummary(s: SaveData) {
  return BIOME_IDS.map((b) => ({ id: b, state: regionState(s, b), value: s.region[b] }));
}

// ---------- Cloud sync client (Pages Function /api/echoes/save) ----------
export type SyncResult =
  | { ok: true; code: string; rev: number; note?: string }
  | { ok: false; conflict: true; server: { rev: number; progress: number; device: string; updated_at: number; data: SaveData } }
  | { ok: false; conflict?: false; error: string };

const API = (() => {
  // The game lives at /play/echoes-of-eternity/ on the site; the API is at the site root.
  return '/api/echoes/save';
})();

async function call(method: string, body?: unknown, query = ''): Promise<any> {
  if (CG) throw new Error('No sync service in this build.');
  const res = await fetch(API + query, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  let data: any = null;
  try { data = await res.json(); } catch { /* not json */ }
  return { status: res.status, data };
}

export const formatCode = (c: string) => c.replace(/[^0-9A-Z]/gi, '').toUpperCase().replace(/(.{4})(?=.)/g, '$1-');
export const cleanCode = (c: string) => c.replace(/[^0-9A-Z]/gi, '').toUpperCase();

export async function syncCreate(s: SaveData): Promise<SyncResult> {
  try {
    const { status, data } = await call('POST', { save: s, progress: progressScore(s), device: s.deviceId });
    if (status === 200 && data?.code) return { ok: true, code: data.code, rev: data.rev };
    return { ok: false, error: data?.error || `The sync service answered ${status}.` };
  } catch {
    return { ok: false, error: 'Could not reach the sync service. Your save is safe on this device.' };
  }
}

export async function syncPush(s: SaveData, force = false): Promise<SyncResult> {
  if (!s.sync.code) return { ok: false, error: 'No sync code yet.' };
  try {
    const { status, data } = await call('PUT', { code: s.sync.code, baseRev: s.sync.rev, save: s, progress: progressScore(s), device: s.deviceId, force });
    if (status === 200 && data?.ok) return { ok: true, code: s.sync.code, rev: data.rev, note: data.note };
    if (status === 409 && data?.server) return { ok: false, conflict: true, server: { ...data.server, data: normalize(data.server.data) } };
    return { ok: false, error: data?.error || `The sync service answered ${status}.` };
  } catch {
    return { ok: false, error: 'Offline. Your progress will sync next time.' };
  }
}

export async function syncPull(code: string): Promise<{ ok: true; rev: number; data: SaveData; progress: number } | { ok: false; error: string }> {
  try {
    const { status, data } = await call('GET', undefined, `?code=${encodeURIComponent(cleanCode(code))}`);
    if (status === 200 && data?.data) return { ok: true, rev: data.rev, data: normalize(data.data), progress: data.progress };
    if (status === 404) return { ok: false, error: 'No save matches that code.' };
    return { ok: false, error: data?.error || `The sync service answered ${status}.` };
  } catch {
    return { ok: false, error: 'Could not reach the sync service.' };
  }
}
