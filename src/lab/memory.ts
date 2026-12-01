// The lab's memory, on this device only (nothing goes online):
//
// • Profiles: on a shared PC or phone, each person picks their name (with an
//   optional 4-digit PIN) and sees only their own projects. With one person
//   (the usual case) nobody is asked anything.
// • Autosave: the work in progress, kept every few seconds, so a flat battery
//   or a closed browser loses nothing; the lab opens where it was left.
// • Pictures of each saved project, for the "My projects" page.
// • Project files: a project downloads as one .json file and uploads back
//   exactly as it was (to move it between a phone and the school's PC).
//
// The PIN keeps classmates out of each other's projects; it is not a lock
// against someone who knows computers (everything is in this browser).

import type { Circuit, LinkedType, Linked, Placed, PlacedType } from "./model";
import { MODULES } from "./modules";
import { kitPart } from "./kits";
import { semiDef } from "./semis";
import { dcDef, servoDef } from "./motors";

export interface Profile {
  id: string;
  name: string;
  /** A hash of the PIN, if there is one. */
  pin?: string;
}

/** The first person on a device (and every project saved before profiles existed). */
export const ME = "me";

const PROFILES = "emery.lab.profiles";
const CURRENT = "emery.lab.profile";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // storage full or blocked (private mode): the lab keeps working
  }
}

// ─── Profiles ───────────────────────────────────────────────────────────────

export function profiles(): Profile[] {
  const list = read<Profile[]>(PROFILES, []);
  return list.length ? list : [{ id: ME, name: "" }];
}

export function currentProfile(): Profile {
  const id = read<string>(CURRENT, ME);
  return profiles().find((p) => p.id === id) ?? profiles()[0];
}

export function setCurrentProfile(id: string) {
  write(CURRENT, id);
}

/** A short hash of a PIN (FNV-1a): enough to compare, not to keep secrets. */
export function pinHash(pin: string): string {
  let h = 0x811c9dc5;
  for (const c of `emery-lab:${pin}`) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

export function addProfile(name: string, pin: string): Profile {
  const list = read<Profile[]>(PROFILES, []);
  // The device's first person becomes a named profile too, keeping the projects saved so far.
  if (!list.length) list.push({ id: ME, name: "" });
  const id = `p${Math.random().toString(36).slice(2, 6).padEnd(4, "0")}`;
  const p: Profile = { id, name: name.trim().slice(0, 30), ...(pin ? { pin: pinHash(pin) } : {}) };
  list.push(p);
  write(PROFILES, list);
  return p;
}

export function updateProfile(id: string, change: Partial<Pick<Profile, "name" | "pin">>) {
  const list = read<Profile[]>(PROFILES, []);
  if (!list.length) list.push({ id: ME, name: "" });
  const p = list.find((x) => x.id === id);
  if (!p) return;
  if (change.name !== undefined) p.name = change.name.trim().slice(0, 30);
  if (change.pin !== undefined) {
    if (change.pin) p.pin = pinHash(change.pin);
    else delete p.pin;
  }
  write(PROFILES, list);
}

/** Removes a person and their autosave and pictures (their saved projects are deleted by the caller). */
export function removeProfile(id: string) {
  if (id === ME) return;
  write(PROFILES, read<Profile[]>(PROFILES, []).filter((p) => p.id !== id));
  try {
    localStorage.removeItem(autosaveKey(id));
    localStorage.removeItem(thumbsKey(id));
  } catch {
    /* fine */
  }
  if (read<string>(CURRENT, ME) === id) write(CURRENT, ME);
}

// ─── Saved projects of a profile ────────────────────────────────────────────
// Saves are one list per device (files on the PC, the browser's storage on a
// phone). A profile's own saves carry its id in front: "p3k9_ My robot".

const OWNED = /^p[a-z0-9]{4}_ /;

export function storedName(profile: string, name: string): string {
  return profile === ME ? name : `${profile}_ ${name}`;
}

/** The name a person sees, or null if this save belongs to someone else. */
export function shownName(profile: string, stored: string): string | null {
  if (profile === ME) return OWNED.test(stored) ? null : stored;
  return stored.startsWith(`${profile}_ `) ? stored.slice(profile.length + 2) : null;
}

/** A name for new work: "My project 3" (the first number not used yet). */
export function freshName(taken: string[], base: string): string {
  for (let n = 1; ; n++) {
    const name = `${base} ${n}`;
    if (!taken.includes(name)) return name;
  }
}

/** Names as the PC's files allow them: letters, digits, spaces, - and _. */
export function cleanName(name: string): string {
  return name.replace(/[^\p{L}\p{N} _-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 50);
}

// ─── Autosave ───────────────────────────────────────────────────────────────

export interface Snapshot {
  v: 1;
  at: number;
  /** What was open: a saved project (by name), a ready project or lesson (by id and step), or new work. */
  open: { kind: "free"; name: string | null } | { kind: "ready"; id: string; step: number; diy?: boolean };
  circuit: Circuit;
}

const autosaveKey = (profile: string) => `emery.lab.autosave.${profile}`;

export function readAutosave(profile: string): Snapshot | null {
  const s = read<Snapshot | null>(autosaveKey(profile), null);
  if (!s || s.v !== 1 || !s.open) return null;
  const c = checkCircuit(s.circuit);
  return c.ok ? { ...s, circuit: c.circuit } : null;
}

export function writeAutosave(profile: string, s: Snapshot): boolean {
  return write(autosaveKey(profile), s);
}

// ─── Pictures of saved projects ─────────────────────────────────────────────

const thumbsKey = (profile: string) => `emery.lab.thumbs.${profile}`;
const MAX_THUMBS = 60;

export function thumbs(profile: string): Record<string, { img: string; at: number }> {
  return read(thumbsKey(profile), {});
}

export function setThumb(profile: string, name: string, img: string) {
  const all = thumbs(profile);
  all[name] = { img, at: Date.now() };
  // Keep the newest ones: the browser's storage is small (about 5 MB).
  const keep = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_THUMBS);
  write(thumbsKey(profile), Object.fromEntries(keep));
}

export function moveThumb(profile: string, from: string, to: string | null) {
  const all = thumbs(profile);
  if (to && all[from]) all[to] = all[from];
  delete all[from];
  write(thumbsKey(profile), all);
}

// ─── Project files ──────────────────────────────────────────────────────────

/** What a downloaded project file holds. */
export function projectFile(name: string, circuit: Circuit): string {
  return JSON.stringify({ app: "Emery Lab", version: 1, name, savedAt: new Date().toISOString(), circuit }, null, 1);
}

// Every kind of part (PlacedType in model.ts): the compiler checks this list is complete.
const PART_LIST = ["semi", "kit", "uno", "breadboard", "led", "button", "ldr", "pir", "mic", "buzzer", "pot", "rgb", "battery", "tmp", "servo", "npn", "motor", "sonar", "lcd", "turret", "block", "dht", "bmp", "driver", "gear", "esc", "bldc", "f450", "fc", "rx", "mod"] as const satisfies readonly PlacedType[];
type Missing = Exclude<PlacedType, (typeof PART_LIST)[number]>;
const allListed: Missing extends never ? true : Missing = true;
void allListed;
const PART_TYPES = new Set<string>(PART_LIST);

const finite = (x: unknown, lo = -1e5, hi = 1e5): x is number => typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;

const HEX = /^#[0-9a-fA-F]{6}$/;
const MOD_KINDS = new Set(MODULES.map((m) => m.kind));
const LINK_TYPES = new Set<string>(["wire", "resistor"] satisfies LinkedType[]);
const num = (x: unknown, lo?: number, hi?: number) => (finite(x, lo, hi) ? x : undefined);

/** One part, rebuilt from known fields only (a file could hold anything). */
function cleanPart(p: Record<string, unknown>): Placed | null {
  if (typeof p.id !== "string" || !p.id || p.id.length > 40 || typeof p.type !== "string" || !PART_TYPES.has(p.type) || !finite(p.x) || !finite(p.z)) return null;
  const kind = typeof p.kind === "string" && p.kind.length < 30 ? p.kind : undefined;
  if (p.type === "mod" && (!kind || !MOD_KINDS.has(kind))) return null;
  if (p.type === "kit" && !kitPart(kind)) return null;
  if (p.type === "uno" && kind && kind !== "nano" && kind !== "shield") return null;
  if (p.type === "semi" && !semiDef(kind)) return null;
  if ((p.type === "motor" && kind && !dcDef(kind)) || (p.type === "servo" && kind && !servoDef(kind))) return null;
  const out: Placed = { id: p.id, type: p.type as PlacedType, x: p.x, z: p.z, rot: finite(p.rot, 0, 3) ? Math.round(p.rot) : 0 };
  if (typeof p.color === "string" && HEX.test(p.color)) out.color = p.color;
  const extra = { value: num(p.value, -1e4, 1e4), value2: num(p.value2, 0, 1), volts: num(p.volts, 0, 60), humid: num(p.humid, 0, 100), y: num(p.y, -500, 500), kind };
  for (const [k, v] of Object.entries(extra)) if (v !== undefined) (out as unknown as Record<string, unknown>)[k] = v;
  return out;
}

/**
 * Checks a circuit read from a file or storage (anything could be in it): the
 * right shape, sizes and numbers. Parts of unknown kinds are left out, and
 * wires to them; the count of what was left out is returned.
 */
export function checkCircuit(raw: unknown): { ok: true; circuit: Circuit; dropped: number } | { ok: false } {
  if (!raw || typeof raw !== "object") return { ok: false };
  const c = raw as Record<string, unknown>;
  if (!Array.isArray(c.parts) || !Array.isArray(c.links) || c.parts.length > 400 || c.links.length > 1200) return { ok: false };
  let dropped = 0;
  const parts: Placed[] = [];
  const ids = new Set<string>();
  for (const raw of c.parts as unknown[]) {
    const p = raw && typeof raw === "object" ? cleanPart(raw as Record<string, unknown>) : null;
    if (!p || ids.has(p.id)) dropped++;
    else {
      parts.push(p);
      ids.add(p.id);
    }
  }
  const ref = (r: unknown) => {
    const x = r as { part?: unknown; pin?: unknown } | null;
    return !!x && typeof x === "object" && typeof x.part === "string" && ids.has(x.part) && typeof x.pin === "string" && x.pin.length < 20 ? { part: x.part, pin: x.pin } : null;
  };
  const links: Linked[] = [];
  for (const raw of c.links as unknown[]) {
    const l = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const a = ref(l.a), b = ref(l.b);
    if (typeof l.id !== "string" || l.id.length > 40 || typeof l.type !== "string" || !LINK_TYPES.has(l.type) || !a || !b) {
      dropped++;
      continue;
    }
    const out: Linked = { id: l.id, type: l.type as LinkedType, a, b };
    if (typeof l.color === "string" && HEX.test(l.color)) out.color = l.color;
    if (finite(l.ohms, 0, 1e7)) out.ohms = l.ohms;
    links.push(out);
  }
  const program = typeof c.program === "string" && c.program.length < 40 ? c.program : "blink";
  const code = c.code && typeof c.code === "object" && typeof (c.code as { ino?: unknown }).ino === "string" && (c.code as { ino: string }).ino.length < 200_000
    ? { ino: (c.code as { ino: string }).ino, ...(typeof (c.code as { hex?: unknown }).hex === "string" && (c.code as { hex: string }).hex.length < 400_000 ? { hex: (c.code as { hex: string }).hex } : {}) }
    : undefined;
  const notes = Array.isArray(c.notes)
    ? (c.notes as Record<string, unknown>[]).filter((n) => n && typeof n === "object" && typeof n.id === "string" && typeof n.text === "string" && n.text.length < 2000 && finite(n.x) && finite(n.z)).slice(0, 100).map((n) => ({ id: n.id as string, x: n.x as number, z: n.z as number, text: n.text as string }))
    : undefined;
  return { ok: true, dropped, circuit: { parts, links, program, ...(code ? { code } : {}), ...(notes ? { notes } : {}) } as Circuit };
}
