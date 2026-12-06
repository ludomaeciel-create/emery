// "My AI key" for the web Lab (phones and browsers).
//
// Everyone gets Emery's free AI with a daily limit. Someone who wants more can
// paste their own key (Gemini or Groq: free; Claude or OpenAI: pay per use). The
// key is kept only in this browser (localStorage) and the Lab then talks to that
// AI company directly: not through Emery's server, so no limit and no cost to
// Emery. Anyone using this same browser could read it, which the dialog says.
// The PC app keeps keys in Windows' Credential Manager instead (Settings → AI chat).

export type Provider = "gemini" | "groq" | "anthropic" | "openai";

export interface OwnKey {
  provider: Provider;
  key: string;
  /** Optional: a model name; each provider has a default. */
  model?: string;
}

const STORE = "emery.lab.aikey";

export const PROVIDERS: Record<Provider, { name: string; free: boolean; get: string; model: string }> = {
  gemini: { name: "Google Gemini", free: true, get: "https://aistudio.google.com/apikey", model: "gemini-flash-latest" },
  groq: { name: "Groq", free: true, get: "https://console.groq.com/keys", model: "openai/gpt-oss-120b" },
  anthropic: { name: "Claude (Anthropic)", free: false, get: "https://console.anthropic.com/settings/keys", model: "claude-haiku-4-5" },
  openai: { name: "OpenAI", free: false, get: "https://platform.openai.com/api-keys", model: "gpt-4o-mini" },
};

export function ownKey(): OwnKey | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) || "null") as OwnKey | null;
    return v && v.key && v.provider in PROVIDERS ? v : null;
  } catch {
    return null;
  }
}

export function saveOwnKey(k: OwnKey) {
  localStorage.setItem(STORE, JSON.stringify({ provider: k.provider, key: k.key.trim(), model: k.model?.trim() || undefined }));
}

export function removeOwnKey() {
  localStorage.removeItem(STORE);
}

/** Why a call with the person's own key failed, in words for them. */
export class OwnKeyError extends Error {
  constructor(public kind: "refused" | "limit" | "offline" | "other", message: string) {
    super(message);
  }
}

const BRIEF = `You are Emery, a friendly octopus inside Emery Lab, a 3D electronics simulator with an Arduino Uno.
Many students are children and teenagers. Follow the reply format the message asks for exactly (JSON when it asks for JSON).
Safety: never help with anything that could hurt people (weapons, explosives, hacking others, dangerous chemicals); never mains electricity (wall sockets): say to ask an adult. Never ask for personal details. Homework: guide, don't hand over finished work.`;

/** One answer from the person's own AI key, straight from this browser. */
export async function askOwn(k: OwnKey, prompt: string): Promise<string> {
  const model = k.model || PROVIDERS[k.provider].model;
  let r: Response;
  try {
    if (k.provider === "gemini") {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": k.key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: BRIEF }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 2000, temperature: 0.4 },
        }),
      });
    } else if (k.provider === "anthropic") {
      r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": k.key,
          "anthropic-version": "2023-06-01",
          // Anthropic asks browsers to say this out loud: the key is the user's own.
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({ model, max_tokens: 2000, temperature: 0.4, system: BRIEF, messages: [{ role: "user", content: prompt }] }),
      });
    } else {
      const base = k.provider === "openai" ? "https://api.openai.com/v1" : "https://api.groq.com/openai/v1";
      const body: Record<string, unknown> = { model, max_tokens: 2000, temperature: 0.4, messages: [{ role: "system", content: BRIEF }, { role: "user", content: prompt }] };
      const thinker = k.provider === "groq" && /gpt-oss/.test(model);
      const call = (b: Record<string, unknown>) => fetch(`${base}/chat/completions`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${k.key}` }, body: JSON.stringify(b) });
      r = await call(thinker ? { ...body, max_tokens: 3000, reasoning_effort: "low", include_reasoning: false } : body);
      if (thinker && r.status === 400) r = await call(body);
    }
  } catch {
    throw new OwnKeyError("offline", "offline");
  }
  const data = (await r.json().catch(() => ({}))) as Record<string, any>;
  if (r.status === 401 || r.status === 403 || (r.status === 400 && /api.?key/i.test(JSON.stringify(data)))) throw new OwnKeyError("refused", "refused");
  if (r.status === 429) throw new OwnKeyError("limit", "limit");
  if (!r.ok) throw new OwnKeyError("other", String(data?.error?.message || r.status));
  let text = "";
  if (k.provider === "gemini") text = (data.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
  else if (k.provider === "anthropic") text = (data.content || []).map((p: { text?: string }) => p.text || "").join("");
  else text = data.choices?.[0]?.message?.content || "";
  if (!text.trim()) throw new OwnKeyError("other", "empty");
  return text.trim();
}
