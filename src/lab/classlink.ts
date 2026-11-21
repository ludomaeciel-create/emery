// A student's link to their class: the phone opened Emery Lab from the
// teacher's PC (the QR code), joined with a name, and keeps sending its course
// progress there. Everything goes over the classroom network to that PC only.

import type { Progress } from "./course";

export interface Member {
  token: string;
  id: string;
  name: string;
  /** The class's name and code, and the address of the teacher's PC (this page's origin). */
  class: string;
  code: string;
  base: string;
  /** "pending" until the teacher approves, then "ok"; "no" or "gone" if refused or removed. */
  status: string;
}

const KEY = "emery.lab.classMember";

export function member(): Member | null {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? "null") as Member | null;
    return m && m.token && m.base === location.origin ? m : null;
  } catch {
    return null;
  }
}

function store(m: Member | null) {
  if (m) localStorage.setItem(KEY, JSON.stringify(m));
  else localStorage.removeItem(KEY);
}

export function leave() {
  store(null);
}

/** The class code in the address (the QR code opens …/lab.html?join=ABC-DEF). */
export function joinCode(): string | null {
  const c = new URLSearchParams(location.search).get("join");
  return c ? c.trim().toUpperCase() : null;
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api/class/${path}`, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

/** The class's name for a code, or null if the code is wrong (or this page is not on a teacher's PC). */
export async function classInfo(code: string): Promise<string | null> {
  try {
    const r = await api<{ name?: string }>(`info?code=${encodeURIComponent(code)}`);
    return r.name ?? null;
  } catch {
    return null;
  }
}

export async function join(code: string, name: string): Promise<Member | "code" | "full" | "offline"> {
  try {
    const r = await api<{ token?: string; id?: string; name?: string; class?: string; error?: string }>("join", { code, name });
    if (r.error === "full") return "full";
    if (!r.token || !r.id) return "code";
    const m: Member = { token: r.token, id: r.id, name: r.name ?? name, class: r.class ?? "", code, base: location.origin, status: "pending" };
    store(m);
    return m;
  } catch {
    return "offline";
  }
}

/** Only what the teacher needs: no teacher mode, no open test. */
function clean(p: Progress): Progress {
  return { lessons: p.lessons };
}

/** The better of two progress records, lesson by lesson (nothing earned is ever lost). */
export function merge(a: Progress, b: Progress | null | undefined): Progress {
  const out: Progress = { ...a, lessons: { ...a.lessons } };
  for (const [id, x] of Object.entries(b?.lessons ?? {})) {
    const y = out.lessons[id] ?? {};
    out.lessons[id] = {
      ...(Math.max(y.quiz ?? -1, x.quiz ?? -1) >= 0 ? { quiz: Math.max(y.quiz ?? -1, x.quiz ?? -1) } : {}),
      ...(y.test || x.test ? { test: true } : {}),
      ...(Math.max(y.at ?? 0, x.at ?? 0) ? { at: Math.max(y.at ?? 0, x.at ?? 0) } : {}),
    };
  }
  return out;
}

/**
 * Keeps the link alive: asks the teacher's PC whether we are in, takes back any
 * progress kept there (a new phone, cleared data), and sends ours every few seconds.
 * `onChange` is told the status each time it changes.
 */
export function startSync(read: () => Progress, write: (p: Progress) => void, onChange: (m: Member) => void) {
  let last = "";
  let sent = "";
  const tick = async () => {
    const m = member();
    if (!m) return;
    let status = m.status;
    try {
      if (status !== "ok") {
        const r = await api<{ status: string; progress?: Progress | null; class?: string }>(`me?token=${encodeURIComponent(m.token)}`);
        status = r.status;
        if (status === "ok" && r.progress) write(merge(read(), r.progress));
      } else {
        const now = JSON.stringify(clean(read()));
        if (now !== sent) {
          const r = await api<{ status: string }>("sync", { token: m.token, progress: clean(read()) });
          status = r.status;
          if (status === "ok") sent = now;
        } else {
          const r = await api<{ status: string }>(`me?token=${encodeURIComponent(m.token)}`);
          status = r.status;
        }
      }
    } catch {
      status = m.status === "ok" ? "ok-offline" : m.status;
    }
    const stored = status === "ok-offline" ? "ok" : status;
    if (stored !== m.status) store({ ...m, status: stored });
    if (status !== last) {
      last = status;
      onChange({ ...m, status });
    }
  };
  void tick();
  return window.setInterval(() => void tick(), 6000);
}

// ─── What the teacher gives the class: the week's lessons, and quizzes ──────

export interface Work {
  assignment: { from: string; to: string; due: string; note: string } | null;
  quizzes: { id: string; title: string; count: number; done: { score: number; total: number } | null }[];
}

export async function work(): Promise<Work | null> {
  const m = member();
  if (!m || m.status !== "ok") return null;
  try {
    const r = await api<Work & { error?: string }>(`work?token=${encodeURIComponent(m.token)}`);
    return r.error ? null : r;
  } catch {
    return null;
  }
}

export interface ClassQuizForStudent {
  id: string;
  title: string;
  questions: { q: string; options: string[] }[];
}

export async function quiz(id: string): Promise<ClassQuizForStudent | null> {
  const m = member();
  if (!m) return null;
  try {
    const r = await api<ClassQuizForStudent & { error?: string }>(`quiz?token=${encodeURIComponent(m.token)}&id=${encodeURIComponent(id)}`);
    return r.error ? null : r;
  } catch {
    return null;
  }
}

export interface QuizAnswer {
  score: number;
  total: number;
  picks: number[];
  review: { right: number; why: string }[];
  already?: boolean;
}

export async function answer(id: string, picks: number[]): Promise<QuizAnswer | null> {
  const m = member();
  if (!m) return null;
  try {
    const r = await api<QuizAnswer & { error?: string }>("answer", { token: m.token, id, picks });
    return r.error ? null : r;
  } catch {
    return null;
  }
}
