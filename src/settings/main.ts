// Settings window — the place where anything that writes to disk is confirmed.
// Stage 2 covers the Claude Code hooks and the general preferences; API keys and
// integrations land here too in a later stage.

import "./settings.css";
import { Bridge, onEvent, type HookPreview, type HookStatus } from "../core/bridge";
import { DEFAULT_SETTINGS, type Settings } from "../core/state";
import type { JournalEntry } from "../core/journal";
import { h, clear } from "../views/dom";
import { t, setLanguage, lang, LANGS, LANG_NAMES } from "../core/i18n";
import { MODELS as CHAT_MODELS } from "../core/models";
import { PALETTES, PALETTE_IDS, drawSimpleOctopus, setPalette } from "../pal/octopus";
import { OUTFIT_GROUPS, type OutfitId } from "../pal/outfits";

let settings: Settings = { ...DEFAULT_SETTINGS };
let version = "";

const root = document.getElementById("settings-root")!;

async function save() {
  await Bridge.saveSettings(settings);
}

// ── Reusable bits ─────────────────────────────────────────────────────────────

function toggle(on: boolean, onChange: (v: boolean) => void): HTMLElement {
  const el = h("button", { class: on ? "switch on" : "switch", "aria-pressed": on });
  el.addEventListener("click", () => {
    const next = !el.classList.contains("on");
    el.classList.toggle("on", next);
    onChange(next);
  });
  return el;
}

function statusDot(ok: boolean): HTMLElement {
  return h("i", { class: "dot", style: `background:${ok ? "#22c55e" : "#f4505e"}` });
}

function renderDiff(text: string): HTMLElement {
  const box = h("div", { class: "diff" });
  for (const line of text.split("\n")) {
    const cls = line.startsWith("+") ? "add" : line.startsWith("-") ? "del" : "ctx";
    box.append(h("div", { class: cls, text: line }));
  }
  return box;
}

// ── Coding agent sections (Claude Code, Gemini CLI, Antigravity, Cursor) ───────────────────────────

interface AgentHooks {
  name: string;
  /** i18n key of a line under the title (what it covers, what to do after). */
  hint?: string;
  status: () => Promise<HookStatus | null>;
  preview: (install: boolean) => Promise<HookPreview>;
  apply: (install: boolean, fingerprint: string) => Promise<string>;
}

const CLAUDE_HOOKS: AgentHooks = {
  name: "Claude Code",
  status: () => Bridge.hooksStatus(),
  preview: (i) => Bridge.hooksPreview(i),
  apply: (i, f) => Bridge.hooksApply(i, f),
};

const GEMINI_HOOKS: AgentHooks = {
  name: "Gemini CLI",
  status: () => Bridge.geminiHooksStatus(),
  preview: (i) => Bridge.geminiHooksPreview(i),
  apply: (i, f) => Bridge.geminiHooksApply(i, f),
};

const ANTIGRAVITY_HOOKS: AgentHooks = {
  name: "Antigravity",
  hint: "s.antigravityHint",
  status: () => Bridge.agentHooksStatus("antigravity"),
  preview: (i) => Bridge.agentHooksPreview("antigravity", i),
  apply: (i, f) => Bridge.agentHooksApply("antigravity", i, f),
};

const CURSOR_HOOKS: AgentHooks = {
  name: "Cursor",
  hint: "s.cursorHint",
  status: () => Bridge.agentHooksStatus("cursor"),
  preview: (i) => Bridge.agentHooksPreview("cursor", i),
  apply: (i, f) => Bridge.agentHooksApply("cursor", i, f),
};

/** "C:\Users\a\.cursor\hooks.json" → "hooks.json". */
function fileName(path: string): string {
  return path.split(/[\\/]/).pop() || "settings.json";
}

function agentSection(status: HookStatus, agent: AgentHooks): HTMLElement {
  const body = h("div", { style: "display:flex;flex-direction:column;gap:12px" });
  const section = h(
    "section",
    {},
    h("h2", {}, statusDot(status.installed), h("span", { text: agent.name })),
    body,
  );

  const rebuild = async () => {
    const fresh = await agent.status();
    if (fresh) Object.assign(status, fresh);
    clear(body);
    draw();
    const head = section.querySelector("h2")!;
    clear(head);
    head.append(statusDot(status.installed), h("span", { text: agent.name }));
  };

  function draw() {
    body.append(
      h("div", {
        class: "hint",
        text: status.installed
          ? t("s.installed", { agent: agent.name })
          : t("s.notInstalled", { agent: agent.name }),
      }),
      h("div", { class: "row" },
        h("label", { text: fileName(status.settingsPath) }),
        h("span", { class: "path", text: status.settingsPath }),
      ),
      h("div", { class: "row" },
        h("label", { text: t("s.relay") }),
        h("span", { class: "path", text: status.hookPath }),
        statusDot(status.hookReady),
      ),
    );

    if (agent.hint) body.append(h("div", { class: "hint", text: t(agent.hint) }));
    if (agent.name === "Gemini CLI") body.append(cliKeyRow());

    if (!status.hookReady) {
      body.append(h("div", {
        class: "notice warn",
        text: t("s.relayMissing"),
      }));
    }

    const actions = h("div", { class: "row" });
    const install = h("button", {
      class: "primary",
      text: status.installed ? t("s.reinstall") : t("s.install"),
      onclick: () => showPreview(true),
    });
    // Writing hook commands that point at a relay which isn't there would give
    // every Claude Code session a broken hook and nothing to show for it.
    if (!status.hookReady) {
      install.disabled = true;
      install.title = t("s.relayNotReady");
    }
    actions.append(install);
    if (status.installed) {
      actions.append(h("button", {
        class: "danger",
        text: t("s.uninstall"),
        onclick: () => showPreview(false),
      }));
    }
    body.append(actions);
  }

  async function showPreview(install: boolean) {
    let preview;
    try {
      preview = await agent.preview(install);
    } catch (err) {
      // An unreadable or invalid settings.json stops here rather than being
      // treated as empty and written over.
      clear(body);
      body.append(
        h("div", { class: "notice err", text: String(err).replace(/^Error:\s*/, "") }),
        h("div", { class: "row" }, h("button", {
          text: t("s.back"),
          onclick: () => { clear(body); draw(); },
        })),
      );
      return;
    }
    if (!preview) return;
    clear(body);
    body.append(
      h("div", {
        class: "hint",
        text: install ? t("s.diffInstall", { file: fileName(status.settingsPath) }) : t("s.diffRemove"),
      }),
      renderDiff(preview.diff),
      h("div", { class: "row" },
        h("span", { class: "path", text: t("s.backup", { path: preview.backup }) }),
      ),
    );
    const confirm = h("button", {
      class: install ? "primary" : "danger",
      text: install ? t("s.write") : t("s.remove"),
    });
    confirm.addEventListener("click", async () => {
      confirm.disabled = true;
      try {
        const backup = await agent.apply(install, preview.fingerprint);
        clear(body);
        body.append(h("div", {
          class: "notice ok",
          text: t("s.done", { path: backup, agent: agent.name }),
        }));
        window.setTimeout(() => void rebuild(), 2600);
      } catch (err) {
        confirm.disabled = false;
        body.append(h("div", { class: "notice err", text: t("s.writeFailed", { err: String(err) }) }));
      }
    });
    body.append(h("div", { class: "row" }, confirm, h("button", {
      text: t("btn.cancel"),
      onclick: () => { clear(body); draw(); },
    })));
  }

  draw();
  return section;
}

/** Gemini CLI's own key: a separate free allowance from Emery's chat key. */
function cliKeyRow(): HTMLElement {
  const dot = statusDot(false);
  const field = h("input", {
    type: "password",
    placeholder: "AIza...",
    style: "flex:1 1 auto;min-width:0",
    autocomplete: "off",
    spellcheck: "false",
  }) as HTMLInputElement;
  const saveBtn = h("button", { class: "primary", text: t("s.saveKey") });
  const clearBtn = h("button", { class: "danger", text: t("s.removeKey") });
  const feedback = h("div", {});
  const refresh = async () => {
    const present = (await Bridge.geminiCliKeyPresent()) ?? false;
    dot.style.background = present ? "#22c55e" : "#f4505e";
    field.placeholder = present ? t("s.stored") : "AIza...";
    clearBtn.style.display = present ? "" : "none";
  };
  const say = (cls: "ok" | "err", text: string) => {
    clear(feedback);
    feedback.append(h("div", { class: `notice ${cls}`, text }));
  };
  saveBtn.addEventListener("click", async () => {
    const value = field.value.trim();
    if (!value) return;
    saveBtn.disabled = true;
    try {
      await Bridge.geminiCliKeySet(value);
      field.value = "";
      say("ok", t("s.cliKeySaved"));
      await refresh();
    } catch (err) {
      say("err", t("s.saveFailed", { err: String(err).replace(/^Error:\s*/, "") }));
    } finally {
      saveBtn.disabled = false;
    }
  });
  clearBtn.addEventListener("click", async () => {
    try {
      await Bridge.geminiCliKeyClear();
      say("ok", t("s.keyRemoved"));
      await refresh();
    } catch (err) {
      say("err", t("s.removeFailed", { err: String(err).replace(/^Error:\s*/, "") }));
    }
  });
  clearBtn.style.display = "none";
  void refresh();
  return h("div", { style: "display:flex;flex-direction:column;gap:8px" },
    h("div", { class: "row" }, dot, h("label", { text: t("s.cliKey") }), field, saveBtn, clearBtn),
    h("div", { class: "hint", text: t("s.cliKeyHint") }),
    feedback,
  );
}

// ── AI chat section ───────────────────────────────────────────────────────────

const MODELS: [string, string][] = CHAT_MODELS.anthropic;

/** One API key row: field, Save, Remove, status dot. */
function keyRow(opts: { key: string; label: string; placeholder: string; hasKey: boolean }) {
  const dot = statusDot(opts.hasKey);
  const field = h("input", {
    type: "password",
    placeholder: opts.hasKey ? t("s.stored") : opts.placeholder,
    style: "flex:1 1 auto;min-width:0",
    autocomplete: "off",
    spellcheck: "false",
  }) as HTMLInputElement;
  const saveBtn = h("button", { class: "primary", text: t("s.saveKey") });
  const clearBtn = h("button", { class: "danger", text: t("s.removeKey") });
  const feedback = h("div", {});

  async function refresh() {
    const present = (await Bridge.secretPresent(opts.key)) ?? false;
    dot.style.background = present ? "#22c55e" : "#f4505e";
    field.placeholder = present ? t("s.stored") : opts.placeholder;
    clearBtn.style.display = present ? "" : "none";
  }

  saveBtn.addEventListener("click", async () => {
    const value = field.value.trim();
    if (!value) return;
    clear(feedback);
    try {
      await Bridge.secretSet(opts.key, value);
      field.value = "";
      feedback.append(h("div", { class: "notice ok", text: t("s.keySaved") }));
      await refresh();
    } catch (err) {
      feedback.append(h("div", { class: "notice err", text: t("s.saveFailed", { err: String(err) }) }));
    }
  });
  clearBtn.addEventListener("click", async () => {
    clear(feedback);
    try {
      await Bridge.secretClear(opts.key);
      feedback.append(h("div", { class: "notice ok", text: t("s.keyRemoved") }));
      await refresh();
    } catch (err) {
      feedback.append(h("div", { class: "notice err", text: t("s.removeFailed", { err: String(err) }) }));
    }
  });
  clearBtn.style.display = opts.hasKey ? "" : "none";

  return {
    row: h("div", { class: "row" }, dot, h("label", { text: opts.label }), field, saveBtn, clearBtn),
    feedback,
  };
}

function apiSection(hasGemini: boolean, hasClaude: boolean, hasOpenAi: boolean, hasGroq: boolean): HTMLElement {
  const provider = h("select", {}) as HTMLSelectElement;
  provider.append(
    h("option", { value: "gemini", text: t("s.geminiFree") }),
    h("option", { value: "anthropic", text: t("s.claudePaid") }),
    h("option", { value: "openai", text: t("s.openaiPaid") }),
  );
  provider.value = settings.chatProvider ?? "gemini";

  const gemini = keyRow({ key: "gemini-api-key", label: t("s.geminiKey"), placeholder: "AIza...", hasKey: hasGemini });
  const groq = keyRow({ key: "groq-api-key", label: t("s.groqKey"), placeholder: "gsk_...", hasKey: hasGroq });
  const geminiModel = h("input", {
    type: "text",
    value: settings.geminiModel ?? "gemini-flash-latest",
    style: "flex:1 1 auto;min-width:0",
    spellcheck: "false",
  }) as HTMLInputElement;
  geminiModel.addEventListener("change", () => {
    settings.geminiModel = geminiModel.value.trim() || "gemini-flash-latest";
    void save();
  });
  const geminiBox = h(
    "div",
    {},
    h("div", {
      class: "hint",
      text: t("s.geminiHint"),
    }),
    h("div", { class: "hint", text: t("s.chatKeyNote") }),
    gemini.row,
    h("div", { class: "row" }, h("label", { text: t("s.geminiModel") }), geminiModel),
    gemini.feedback,
    // The free backup: answers when Gemini's free limit is used up.
    h("div", { class: "hint", text: t("s.groqHint") }),
    groq.row,
    groq.feedback,
  );

  const claude = keyRow({ key: "anthropic-api-key", label: t("s.claudeKey"), placeholder: "sk-ant-...", hasKey: hasClaude });
  const model = h("select", {}) as HTMLSelectElement;
  for (const [id, label] of MODELS) model.append(h("option", { value: id, text: label }));
  if (!MODELS.some(([id]) => id === settings.model)) {
    model.append(h("option", { value: settings.model, text: settings.model }));
  }
  model.value = settings.model;
  model.addEventListener("change", () => {
    settings.model = model.value;
    void save();
  });
  const claudeBox = h(
    "div",
    {},
    claude.row,
    h("div", { class: "row" }, h("label", { text: t("s.claudeModel") }), model),
    claude.feedback,
  );

  const openai = keyRow({ key: "openai-api-key", label: t("s.openaiKey"), placeholder: "sk-...", hasKey: hasOpenAi });
  const openaiModel = h("select", {}) as HTMLSelectElement;
  for (const [id, label] of CHAT_MODELS.openai) openaiModel.append(h("option", { value: id, text: label }));
  if (!CHAT_MODELS.openai.some(([id]) => id === settings.openaiModel)) {
    openaiModel.append(h("option", { value: settings.openaiModel, text: settings.openaiModel }));
  }
  openaiModel.value = settings.openaiModel;
  openaiModel.addEventListener("change", () => {
    settings.openaiModel = openaiModel.value;
    void save();
  });
  const openaiBox = h(
    "div",
    {},
    h("div", { class: "hint", text: t("s.openaiHint") }),
    openai.row,
    h("div", { class: "row" }, h("label", { text: t("s.openaiModel") }), openaiModel),
    openai.feedback,
  );

  const show = () => {
    geminiBox.style.display = provider.value === "gemini" ? "" : "none";
    claudeBox.style.display = provider.value === "anthropic" ? "" : "none";
    openaiBox.style.display = provider.value === "openai" ? "" : "none";
  };
  provider.addEventListener("change", () => {
    settings.chatProvider = provider.value as Settings["chatProvider"];
    show();
    void save();
  });
  show();

  return h(
    "section",
    {},
    h("h2", {}, h("span", { text: t("s.aiChat") })),
    h("div", { class: "row" }, h("label", { text: t("s.chatWith") }), provider),
    geminiBox,
    claudeBox,
    openaiBox,
  );
}

// ── Integrations section ──────────────────────────────────────────────────────

interface IntegrationDef {
  id: string;
  name: string;
  color: string;
  /** Credential Manager keys, in the order they are shown. */
  fields: { key: string; label: string; placeholder: string; secret: boolean }[];
}

const INTEGRATIONS: IntegrationDef[] = [
  { id: "integration_stripe", name: "Stripe", color: "#0570DE",
    fields: [{ key: "stripe-api-key", label: "Secret key", placeholder: "sk_live_…", secret: true }] },
  { id: "integration_github", name: "GitHub", color: "#F4505E",
    fields: [{ key: "github-token", label: "Token", placeholder: "ghp_…", secret: true }] },
  { id: "integration_vercel", name: "Vercel", color: "#7C5CFF",
    fields: [{ key: "vercel-token", label: "Token", placeholder: "…", secret: true }] },
  { id: "integration_n8n", name: "n8n", color: "#F29B38",
    fields: [
      { key: "n8n-url", label: "Instance URL", placeholder: "https://n8n.example.com", secret: false },
      { key: "n8n-api-key", label: "API key", placeholder: "…", secret: true },
    ] },
  { id: "integration_resend", name: "Resend", color: "#22C55E",
    fields: [{ key: "resend-api-key", label: "API key", placeholder: "re_…", secret: true }] },
  { id: "integration_notion", name: "Notion", color: "#8C8C8C",
    fields: [{ key: "notion-api-key", label: "Integration token", placeholder: "ntn_…", secret: true }] },
  { id: "integration_calcom", name: "Cal.com", color: "#C9956A",
    fields: [{ key: "calcom-api-key", label: "API key", placeholder: "cal_…", secret: true }] },
];

const MAX_ACTIVE = 4;

function integrationsSection(present: Record<string, boolean>): HTMLElement {
  const note = h("div", { class: "hint" });
  const list = h("div", { style: "display:flex;flex-direction:column;gap:14px" });

  function updateNote() {
    const used = settings.activeIntegrations.length;
    note.textContent = t("s.integrationsNote", { max: MAX_ACTIVE, used });
  }

  for (const def of INTEGRATIONS) {
    const active = settings.activeIntegrations.includes(def.id);
    const sw = h("button", { class: active ? "switch on" : "switch" });
    sw.addEventListener("click", () => {
      const on = settings.activeIntegrations.includes(def.id);
      if (on) {
        settings.activeIntegrations = settings.activeIntegrations.filter((x) => x !== def.id);
      } else {
        if (settings.activeIntegrations.length >= MAX_ACTIVE) return;
        settings.activeIntegrations = [...settings.activeIntegrations, def.id];
      }
      sw.classList.toggle("on", !on);
      updateNote();
      void save();
    });

    const rows = h("div", { style: "display:flex;flex-direction:column;gap:6px;flex:1 1 auto;min-width:0" });
    for (const field of def.fields) {
      const input = h("input", {
        type: field.secret ? "password" : "text",
        placeholder: present[field.key] ? t("s.stored") : field.placeholder,
        autocomplete: "off",
        spellcheck: "false",
        style: "flex:1 1 auto;min-width:0",
      }) as HTMLInputElement;
      const saveBtn = h("button", { text: t("s.save") });
      const dotEl = statusDot(present[field.key] ?? false);
      saveBtn.addEventListener("click", async () => {
        const value = input.value.trim();
        try {
          await Bridge.secretSet(field.key, value);
          present[field.key] = value.length > 0;
          input.value = "";
          input.placeholder = value ? t("s.stored") : field.placeholder;
          dotEl.style.background = value ? "#22c55e" : "#f4505e";
        } catch {
          dotEl.style.background = "#f5a524";
        }
      });
      rows.append(
        h("div", { class: "row" },
          h("label", { style: "min-width:104px", text: field.label }),
          input, saveBtn, dotEl,
        ),
      );
    }

    list.append(
      h("div", { style: "display:flex;gap:12px;align-items:flex-start" },
        h("div", { style: "display:flex;align-items:center;gap:8px;min-width:132px;padding-top:4px" },
          sw,
          h("i", { class: "dot", style: `background:${def.color}` }),
          h("span", { style: "font-size:12.5px", text: def.name }),
        ),
        rows,
      ),
    );
  }

  updateNote();
  return h("section", {}, h("h2", {}, h("span", { text: t("s.integrations") })), note, list);
}

// ── Language and shortcut ─────────────────────────────────────────────────────

function languageRow(): HTMLElement {
  const select = h("select", {}) as HTMLSelectElement;
  select.append(h("option", { value: "auto", text: t("s.languageAuto") }));
  for (const code of LANGS) select.append(h("option", { value: code, text: LANG_NAMES[code] }));
  select.value = settings.language || "auto";
  select.addEventListener("change", async () => {
    settings.language = select.value;
    await save();
    // Every word on the page changes: build it again in the new language.
    window.location.reload();
  });
  return h("div", { class: "row" }, h("label", { text: t("s.language") }), select);
}

/** Turns a key press into "Ctrl+Alt+Space" style text, or null for a lone modifier. */
function accelFrom(e: KeyboardEvent): string | null {
  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  if (e.metaKey) mods.push("Super");
  const code = e.code;
  if (/^(Control|Alt|Shift|Meta)(Left|Right)$/.test(code)) return null;
  let key = code;
  if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
  else if (/^Digit\d$/.test(code)) key = code.slice(5);
  // A shortcut without Ctrl, Alt or Super would fire while you type.
  if (!mods.some((m) => m !== "Shift")) return null;
  return [...mods, key].join("+");
}

type ShortcutKind = "main" | "voice" | "dictate";
const SHORTCUT_FIELD = { main: "shortcut", voice: "voiceShortcut", dictate: "dictateShortcut" } as const;
const SHORTCUT_DEFAULT = { main: "Ctrl+Alt+Space", voice: "Ctrl+Alt+V", dictate: "Ctrl+Shift+Space" } as const;
const SHORTCUT_LABEL = { main: "s.shortcut", voice: "s.voiceShortcut", dictate: "s.dictateShortcut" } as const;
const SHORTCUT_HINT = { main: "s.shortcutHint", voice: "s.voiceShortcutHint", dictate: "s.dictateShortcutHint" } as const;

function shortcutRow(kind: ShortcutKind): HTMLElement {
  const current = () => settings[SHORTCUT_FIELD[kind]] ?? "";
  const box = h("input", {
    type: "text",
    readonly: "true",
    value: current() || t("s.shortcutOff"),
    style: "width:170px;cursor:pointer;text-align:center",
  }) as HTMLInputElement;
  const feedback = h("span", { class: "hint" });
  const apply = async (accel: string) => {
    const next = {
      shortcut: settings.shortcut ?? "",
      voiceShortcut: settings.voiceShortcut ?? "",
      dictateShortcut: settings.dictateShortcut ?? "",
      [SHORTCUT_FIELD[kind]]: accel,
    };
    try {
      await Bridge.setShortcut(next.shortcut, next.voiceShortcut, next.dictateShortcut);
      Object.assign(settings, next);
      await save();
      box.value = accel || t("s.shortcutOff");
      feedback.textContent = t("s.shortcutSaved");
    } catch (err) {
      box.value = current() || t("s.shortcutOff");
      feedback.textContent = String(err).replace(/^Error:\s*/, "");
    }
  };
  box.addEventListener("focus", () => {
    box.value = t("s.shortcutPress");
    feedback.textContent = "";
  });
  box.addEventListener("blur", () => {
    if (box.value === t("s.shortcutPress")) box.value = current() || t("s.shortcutOff");
  });
  box.addEventListener("keydown", (e) => {
    e.preventDefault();
    if (e.key === "Escape") {
      box.blur();
      return;
    }
    const accel = accelFrom(e);
    if (!accel) return;
    box.value = accel;
    box.blur();
    void apply(accel);
  });
  const reset = h("button", { text: t("s.shortcutReset"), onclick: () => void apply(SHORTCUT_DEFAULT[kind]) });
  const off = h("button", { text: t("s.shortcutOff"), onclick: () => void apply("") });
  return h("div", { style: "display:flex;flex-direction:column;gap:4px" },
    h("div", { class: "row" }, h("label", { text: t(SHORTCUT_LABEL[kind]) }), box, reset, off),
    h("div", { class: "row" }, h("span", { class: "hint", text: t(SHORTCUT_HINT[kind]) }), feedback),
  );
}

// ── Contacts ──────────────────────────────────────────────────────────────────

function contactsSection(): HTMLElement {
  const list = h("div", { class: "contacts" });
  const draw = () => {
    clear(list);
    settings.contacts = settings.contacts ?? [];
    settings.contacts.forEach((c, i) => {
      const input = (key: "name" | "aliases" | "phone" | "email", placeholder: string, width: string, type = "text") => {
        const el = h("input", { type, value: c[key] ?? "", placeholder, spellcheck: "false", style: `width:${width}` }) as HTMLInputElement;
        el.addEventListener("change", () => {
          // By index: the island may have replaced the list since it was drawn.
          const current = settings.contacts?.[i];
          if (!current) return;
          current[key] = el.value.trim();
          void save();
        });
        return el;
      };
      // ⭐ Important: gets through a focus session.
      const star = h("button", { class: c.important ? "star on" : "star", title: t("ct.important"), text: c.important ? "⭐" : "☆" }) as HTMLButtonElement;
      star.addEventListener("click", () => {
        const current = settings.contacts?.[i];
        if (!current) return;
        current.important = !current.important;
        star.textContent = current.important ? "⭐" : "☆";
        void save();
      });
      const remove = h("button", { class: "danger", text: t("ct.remove") });
      remove.addEventListener("click", () => {
        settings.contacts.splice(i, 1);
        void save();
        draw();
      });
      list.append(
        h("div", { class: "row contact-row" },
          input("name", t("ct.name"), "110px"),
          input("aliases", t("ct.aliases"), "150px"),
          input("phone", t("ct.phone"), "140px", "tel"),
          input("email", t("ct.email"), "170px", "email"),
          star,
          remove,
        ),
      );
    });
  };
  const add = h("button", { class: "primary", text: t("ct.add") });
  add.addEventListener("click", () => {
    settings.contacts = [...(settings.contacts ?? []), { name: "", aliases: "", phone: "", email: "" }];
    draw();
    (list.lastElementChild?.querySelector("input") as HTMLInputElement | null)?.focus();
  });
  draw();
  return h("section", {},
    h("h2", {}, h("span", { text: t("ct.title") })),
    h("div", { class: "hint", text: t("ct.hint") }),
    list,
    h("div", { class: "row" }, add),
    h("div", { class: "hint", text: t("card.phoneHint") }),
  );
}

// ── Email ─────────────────────────────────────────────────────────────────────

function emailSection(hasPassword: boolean): HTMLElement {
  const from = h("input", {
    type: "email", value: settings.emailFrom ?? "", placeholder: "you@gmail.com", spellcheck: "false", style: "width:220px",
  }) as HTMLInputElement;
  from.addEventListener("change", () => {
    settings.emailFrom = from.value.trim();
    void save();
  });
  const server = h("input", {
    type: "text", value: settings.smtpHost ?? "", placeholder: t("em.serverAuto"), spellcheck: "false", style: "width:220px",
  }) as HTMLInputElement;
  server.addEventListener("change", () => {
    settings.smtpHost = server.value.trim();
    void save();
  });
  const pass = keyRow({ key: "email-app-password", label: t("em.password"), placeholder: "abcd efgh ijkl mnop", hasKey: hasPassword });
  const feedback = h("div", {});
  const test = h("button", { text: t("em.test") }) as HTMLButtonElement;
  test.addEventListener("click", async () => {
    clear(feedback);
    test.disabled = true;
    try {
      await Bridge.emailSend(settings.emailFrom, "Emery ✉️", t("em.testBody"));
      feedback.append(h("div", { class: "notice ok", text: t("em.testOk") }));
    } catch (err) {
      feedback.append(h("div", { class: "notice err", text: String(err).replace(/^Error:\s*/, "") }));
    } finally {
      test.disabled = false;
    }
  });
  return h("section", {},
    h("h2", {}, h("span", { text: t("em.title") })),
    h("div", { class: "hint", text: t("em.hint") }),
    h("div", { class: "row" }, h("label", { text: t("em.from") }), from),
    pass.row,
    pass.feedback,
    h("div", { class: "row" }, h("label", { text: t("em.server") }), server, test),
    feedback,
  );
}

// ── Safety net ────────────────────────────────────────────────────────────────

function safetySection(): HTMLElement {
  const list = h("div", { class: "contacts" });
  const feedback = h("div", {});
  const draw = async () => {
    const snaps = (await Bridge.snapshotList()) ?? [];
    clear(list);
    if (snaps.length === 0) {
      list.append(h("div", { class: "hint", text: t("safe.none") }));
      return;
    }
    for (const snap of snaps) {
      const when = new Date(snap.atMs).toLocaleString(undefined, {
        weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
      });
      const restore = h("button", { text: t("safe.restore") }) as HTMLButtonElement;
      let armed = false;
      restore.addEventListener("click", async () => {
        // Two clicks: this rewrites files in the project.
        if (!armed) {
          armed = true;
          restore.textContent = t("safe.restoreSure");
          window.setTimeout(() => {
            armed = false;
            restore.textContent = t("safe.restore");
          }, 4000);
          return;
        }
        restore.disabled = true;
        clear(feedback);
        try {
          const r = await Bridge.snapshotRestore(snap.cwd, snap.id);
          feedback.append(h("div", { class: "notice ok", text: t("safe.restored", { count: r.restored }) }));
          void draw();
        } catch (err) {
          feedback.append(h("div", { class: "notice err", text: String(err).replace(/^Error:\s*/, "") }));
        } finally {
          restore.disabled = false;
        }
      });
      list.append(h("div", { class: "row" },
        h("span", { class: "reminder-when", text: when }),
        h("span", { class: "reminder-text", text: `${snap.project} · ${snap.label}` }),
        restore,
      ));
    }
  };
  void draw();
  const level = h("select", {}) as HTMLSelectElement;
  for (const id of ["beginner", "student", "pro"]) {
    level.append(h("option", { value: id, text: t(`level.${id}`) }));
  }
  level.value = settings.learnerLevel ?? "beginner";
  level.addEventListener("change", () => {
    settings.learnerLevel = level.value;
    void save();
  });
  return h("section", {},
    h("h2", {}, h("span", { text: t("safe.title") })),
    h("div", { class: "hint", text: t("safe.hint") }),
    h("div", { class: "row" }, h("label", { text: t("level.label") }), level),
    h("div", { class: "hint", text: t("level.hint") }),
    h("div", { class: "row" },
      h("label", { text: t("coachp.setting") }),
      toggle(settings.promptTips ?? true, (v) => { settings.promptTips = v; void save(); }),
    ),
    h("div", { class: "row" },
      h("label", { text: t("safe.danger") }),
      toggle(settings.guardDanger, (v) => { settings.guardDanger = v; void save(); }),
    ),
    h("div", { class: "row" },
      h("label", { text: t("safe.secrets") }),
      toggle(settings.guardSecrets, (v) => { settings.guardSecrets = v; void save(); }),
    ),
    h("div", { class: "row" },
      h("label", { text: t("safe.undo") }),
      toggle(settings.undoSnapshots, (v) => { settings.undoSnapshots = v; void save(); }),
    ),
    h("h3", { text: t("safe.recent") }),
    list,
    feedback,
  );
}

// ── Everyday helpers ──────────────────────────────────────────────────────────

function everydaySection(): HTMLElement {
  return h("section", {},
    h("h2", {}, h("span", { text: t("ev.title") })),
    h("div", { class: "hint", text: t("ev.hint") }),
    h("div", { class: "row" },
      h("label", { text: t("ev.scamToggle") }),
      toggle(settings.scamGuard ?? true, (v) => { settings.scamGuard = v; void save(); }),
    ),
    h("div", { class: "row" },
      h("label", { text: t("ev.studyToggle") }),
      toggle(settings.studyReminders ?? true, (v) => { settings.studyReminders = v; void save(); }),
    ),
    h("div", { class: "row" },
      h("label", { text: t("ev.forgetToggle") }),
      toggle(settings.forgetNudges ?? false, (v) => { settings.forgetNudges = v; void save(); }),
    ),
    h("div", { class: "hint", text: t("ev.forgetHint") }),
    h("div", { class: "hint", text: t("ev.focusHint") }),
  );
}

// ── Memory & notes ────────────────────────────────────────────────────────────

function memorySection(): HTMLElement {
  const target = h("select", {}) as HTMLSelectElement;
  target.append(
    h("option", { value: "google", text: t("notes.target.google") }),
    h("option", { value: "notion", text: t("notes.target.notion") }),
    h("option", { value: "pc", text: t("notes.target.pc") }),
  );
  target.value = settings.notesTarget ?? "google";
  target.addEventListener("change", () => {
    settings.notesTarget = target.value as typeof settings.notesTarget;
    void save();
  });
  const folder = h("button", { text: t("notes.folder") });
  folder.addEventListener("click", () => void Bridge.docsReveal());

  const forget = h("button", { class: "danger", text: t("mem.forget") }) as HTMLButtonElement;
  let armed = false;
  forget.addEventListener("click", async () => {
    if (!armed) {
      armed = true;
      forget.textContent = t("journal.clearSure");
      window.setTimeout(() => {
        armed = false;
        forget.textContent = t("mem.forget");
      }, 4000);
      return;
    }
    armed = false;
    try {
      await Bridge.memoryClear();
      forget.textContent = t("mem.forgotten");
    } catch {
      forget.textContent = t("mem.forget");
    }
  });

  return h("section", {},
    h("h2", {}, h("span", { text: t("mem.section") })),
    h("div", { class: "row" },
      h("label", { text: t("notes.where") }),
      target,
    ),
    h("div", { class: "hint", text: t("notes.hint") }),
    h("div", { class: "row" }, folder),
    h("div", { class: "row" },
      h("label", { text: t("mem.toggle") }),
      toggle(settings.memory ?? true, (v) => { settings.memory = v; void save(); }),
    ),
    h("div", { class: "hint", text: t("mem.hint") }),
    h("div", { class: "row" }, forget),
  );
}

// ── Arduino & robotics ────────────────────────────────────────────────────────

function arduinoSection(): HTMLElement {
  const list = h("div", { class: "contacts" });
  const draw = async () => {
    clear(list);
    list.append(h("div", { class: "hint", text: t("ard.looking") }));
    const boards = (await Bridge.boardsList()) ?? [];
    clear(list);
    if (boards.length === 0) {
      list.append(h("div", { class: "hint", text: t("ard.none") }));
      return;
    }
    for (const b of boards) {
      list.append(h("div", { class: "row" },
        h("span", { class: "reminder-when", text: b.port || "—" }),
        h("span", { class: "reminder-text", text: b.driverProblem ? `⚠️ ${b.name} · ${t("ard.noDriver")}` : `🔌 ${b.name}` }),
      ));
    }
  };
  const refresh = h("button", { text: t("ard.refresh"), onclick: () => void draw() });
  void draw();
  return h("section", {},
    h("h2", {}, h("span", { text: t("ard.title") })),
    h("div", { class: "hint", text: t("ard.hint") }),
    h("div", { class: "row" },
      h("label", { text: t("ard.toggle") }),
      toggle(settings.arduinoHelper ?? true, (v) => { settings.arduinoHelper = v; void save(); }),
    ),
    h("div", { class: "row" }, h("button", { class: "primary", text: t("b.open"), onclick: () => void Bridge.openBuilderWindow() })),
    h("h3", { text: t("ard.connected") }),
    list,
    h("div", { class: "row" }, refresh),
  );
}

// ── Error journal ─────────────────────────────────────────────────────────────

function journalSection(): HTMLElement {
  const stats = h("div", { class: "hint" });
  const list = h("div", { class: "contacts" });
  const draw = async () => {
    let data: { errors: JournalEntry[]; quizzes: { score: number; total: number }[] } = { errors: [], quizzes: [] };
    try {
      const raw = JSON.parse((await Bridge.journalRead()) ?? "{}");
      data = { errors: raw.errors ?? [], quizzes: raw.quizzes ?? [] };
    } catch {
      /* empty journal */
    }
    const right = data.quizzes.reduce((n, q) => n + q.score, 0);
    const asked = data.quizzes.reduce((n, q) => n + q.total, 0);
    stats.textContent = t("journal.stats", {
      errors: data.errors.length,
      fixed: data.errors.filter((e) => e.resolvedAt).length,
      quizzes: data.quizzes.length,
      right,
      asked,
    });
    clear(list);
    if (data.errors.length === 0) {
      list.append(h("div", { class: "hint", text: t("journal.none") }));
      return;
    }
    for (const e of data.errors.slice(0, 15)) {
      const when = new Date(e.lastAt).toLocaleDateString(undefined, { day: "numeric", month: "short" });
      const status = e.fixedBy?.length && e.resolvedAt
        ? t("journal.fixed", { how: e.fixedBy.slice(0, 2).join(" → ") })
        : t("journal.open");
      const item = h("details", { class: "journal-item" },
        h("summary", {},
          h("span", { class: "reminder-when", text: `${when} · ${e.project} · ${t("journal.times", { count: e.count })}` }),
          h("span", { class: "journal-error", text: e.error.split("\n").find((l: string) => /error|cannot|failed|not found/i.test(l)) ?? e.error.slice(0, 120) }),
        ),
        h("div", { class: "hint", text: status }),
        e.explanation ? h("div", { class: "journal-expl", text: e.explanation }) : h("span", {}),
      );
      list.append(item);
    }
  };
  const clearBtn = h("button", { class: "danger", text: t("journal.clear") }) as HTMLButtonElement;
  let armed = false;
  clearBtn.addEventListener("click", async () => {
    if (!armed) {
      armed = true;
      clearBtn.textContent = t("journal.clearSure");
      window.setTimeout(() => {
        armed = false;
        clearBtn.textContent = t("journal.clear");
      }, 4000);
      return;
    }
    await Bridge.journalWrite(JSON.stringify({ errors: [], quizzes: [] }));
    armed = false;
    clearBtn.textContent = t("journal.clear");
    void draw();
  });
  void draw();
  void onEvent<null>("journal-changed", () => void draw());
  return h("section", {},
    h("h2", {}, h("span", { text: t("journal.title") })),
    h("div", { class: "hint", text: t("journal.hint") }),
    stats,
    list,
    h("div", { class: "row" }, clearBtn),
  );
}

// ── WhatsApp messages ─────────────────────────────────────────────────────────

function whatsappSection(): HTMLElement {
  const state = h("div", {});
  const showAccess = (status: string | null) => {
    clear(state);
    if (!status) return;
    const ok = status === "allowed";
    const text = ok ? t("wa.allowed") : status === "unsupported" ? t("wa.unsupported") : t("wa.blocked");
    state.append(h("div", { class: `notice ${ok ? "ok" : "err"}`, text }));
  };
  const allow = h("button", { text: t("wa.allow") }) as HTMLButtonElement;
  allow.addEventListener("click", async () => {
    // Opens Windows' notification settings too when access is still off.
    showAccess((await Bridge.messagesAccess(true)) ?? "unsupported");
  });
  if (settings.watchWhatsapp) void Bridge.messagesAccess(false).then(showAccess);

  return h("section", {},
    h("h2", {}, h("span", { text: t("wa.title") })),
    h("div", { class: "hint", text: t("wa.hint") }),
    h("div", { class: "row" },
      h("label", { text: t("wa.watch") }),
      toggle(settings.watchWhatsapp, async (v) => {
        settings.watchWhatsapp = v;
        await save();
        if (v) showAccess((await Bridge.messagesAccess(true)) ?? "unsupported");
        else showAccess(null);
      }),
      allow,
    ),
    state,
    h("div", { class: "row" },
      h("label", { text: t("wa.onScreen") }),
      toggle(settings.messagesOnScreen, (v) => { settings.messagesOnScreen = v; void save(); }),
    ),
    h("div", { class: "row" },
      h("label", { text: t("wa.toPhone") }),
      toggle(settings.messagesToTelegram, (v) => { settings.messagesToTelegram = v; void save(); }),
    ),
    h("div", { class: "row" },
      h("label", { text: t("wa.rightAway") }),
      toggle(settings.sendRightAway, (v) => { settings.sendRightAway = v; void save(); }),
    ),
    h("div", { class: "hint", text: t("wa.rightAwayHint") }),
    h("div", { class: "hint", text: t("wa.contactsHint") }),
  );
}

// ── Reminders ─────────────────────────────────────────────────────────────────

function remindersSection(): HTMLElement {
  const list = h("div", {});
  const draw = async () => {
    const items = (await Bridge.reminderList()) ?? [];
    clear(list);
    if (items.length === 0) {
      list.append(h("div", { class: "hint", text: t("rm.none") }));
      return;
    }
    for (const r of items) {
      const when = new Date(r.atMs).toLocaleString(undefined, {
        weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
      });
      const remove = h("button", { class: "danger", text: t("ct.remove") });
      remove.addEventListener("click", async () => {
        await Bridge.reminderRemove(r.id);
        void draw();
      });
      list.append(h("div", { class: "row" }, h("span", { class: "reminder-when", text: when }), h("span", { class: "reminder-text", text: r.text }), remove));
    }
  };
  void draw();
  // New reminders are added from the island: keep the list fresh.
  window.setInterval(() => void draw(), 30_000);
  return h("section", {}, h("h2", {}, h("span", { text: t("rm.title") })), list);
}

// ── Telegram ──────────────────────────────────────────────────────────────────

function telegramSection(hasToken: boolean): HTMLElement {
  const token = keyRow({ key: "telegram-token", label: t("tg.token"), placeholder: "123456:ABC…", hasKey: hasToken });
  const feedback = h("div", {});
  const note = (cls: "ok" | "err", text: string) => {
    clear(feedback);
    feedback.append(h("div", { class: `notice ${cls}`, text }));
  };

  const chatField = h("input", {
    type: "text",
    value: settings.telegramChatId ?? "",
    placeholder: "123456789",
    style: "width:150px",
    spellcheck: "false",
  }) as HTMLInputElement;
  chatField.addEventListener("change", () => {
    settings.telegramChatId = chatField.value.trim();
    void save();
  });
  const find = h("button", { text: t("tg.find") });
  find.addEventListener("click", async () => {
    try {
      const chat = await Bridge.telegramFindChat();
      settings.telegramChatId = chat.id;
      chatField.value = chat.id;
      await save();
      note("ok", t("tg.found", { name: chat.name }));
    } catch (err) {
      const msg = String(err).replace(/^Error:\s*/, "");
      note("err", msg === "NOT_FOUND" ? t("tg.notFound") : t("tg.error", { err: msg }));
    }
  });
  const test = h("button", { text: t("tg.test") });
  test.addEventListener("click", async () => {
    try {
      await Bridge.telegramTest(`🐙 Emery: ${t("tg.testSent")}`);
      note("ok", t("tg.testSent"));
    } catch (err) {
      note("err", t("tg.error", { err: String(err).replace(/^Error:\s*/, "") }));
    }
  });

  return h(
    "section",
    {},
    h("h2", {}, h("span", { text: t("tg.title") })),
    h("div", { class: "hint", text: t("tg.hint") }),
    token.row,
    token.feedback,
    h("div", { class: "row" }, h("label", { text: t("tg.chat") }), chatField, find, test),
    h("div", { class: "row" },
      h("label", { text: t("tg.enabled") }),
      toggle(settings.telegramEnabled, (v) => { settings.telegramEnabled = v; void save(); }),
    ),
    h("div", { class: "row" },
      h("label", { text: t("tg.alerts") }),
      toggle(settings.telegramAlerts, (v) => { settings.telegramAlerts = v; void save(); }),
    ),
    h("div", { class: "row" },
      h("label", { text: t("tg.approve") }),
      toggle(settings.telegramApprovals, (v) => { settings.telegramApprovals = v; void save(); }),
    ),
    h("div", { class: "row" },
      h("label", { text: t("tg.onlyAway") }),
      toggle(settings.telegramOnlyAway, (v) => { settings.telegramOnlyAway = v; void save(); }),
    ),
    feedback,
    h("div", { class: "hint", text: t("tg.privacy") }),
  );
}

// ── Wardrobe ──────────────────────────────────────────────────────────────────

/** A small live preview of Emery wearing `outfit`, in the chosen colour. */
function preview(outfit: OutfitId | "none", size = 76): HTMLCanvasElement {
  const c = h("canvas", { class: "outfit-preview" }) as HTMLCanvasElement;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = size * dpr;
  c.height = size * dpr;
  c.style.width = `${size}px`;
  c.style.height = `${size}px`;
  const draw = () => {
    const x = c.getContext("2d");
    if (!x) return;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, size, size);
    x.save();
    x.translate(size / 2, size * 0.62);
    drawSimpleOctopus(x, size * 0.21, {
      t: 1.3,
      outfit: outfit === "none" ? undefined : outfit,
    });
    x.restore();
  };
  draw();
  (c as unknown as { redraw: () => void }).redraw = draw;
  return c;
}

function wardrobeSection(): HTMLElement {
  setPalette(settings.palette);
  const tiles: HTMLElement[] = [];
  const canvases: HTMLCanvasElement[] = [];
  const redrawAll = () => canvases.forEach((c) => (c as unknown as { redraw: () => void }).redraw());

  // Colours.
  const swatches = h("div", { class: "swatches" });
  for (const id of PALETTE_IDS) {
    const p = PALETTES[id];
    const sw = h("button", {
      class: settings.palette === id ? "swatch on" : "swatch",
      title: t(`c.${id}`),
      style: `background:linear-gradient(160deg, ${p.top}, ${p.mid} 55%, ${p.bot})`,
    });
    sw.addEventListener("click", () => {
      settings.palette = id;
      setPalette(id);
      swatches.querySelectorAll(".swatch").forEach((b) => b.classList.remove("on"));
      sw.classList.add("on");
      redrawAll();
      void save();
    });
    swatches.append(sw);
  }

  // Outfits.
  const pick = (id: string, tile: HTMLElement) => {
    settings.outfit = id;
    tiles.forEach((tl) => tl.classList.remove("on"));
    tile.classList.add("on");
    void save();
  };
  const tile = (id: OutfitId | "none", label: string) => {
    const cv = preview(id === "auto" ? "auto" : id);
    canvases.push(cv);
    const el = h("button", { class: settings.outfit === id ? "outfit on" : "outfit", title: label },
      cv, h("span", { text: label }));
    el.addEventListener("click", () => pick(id, el));
    tiles.push(el);
    return el;
  };

  const groups = h("div", { class: "outfit-groups" });
  groups.append(
    h("div", { class: "outfit-group" },
      h("div", { class: "outfit-row" }, tile("none", t("w.none")), tile("auto", t("w.auto")))),
  );
  for (const g of OUTFIT_GROUPS) {
    groups.append(h("div", { class: "outfit-group" },
      h("div", { class: "outfit-label", text: t(`w.${g.id}`) }),
      h("div", { class: "outfit-row" }, ...g.items.map((id) => tile(id, t(`o.${id}`)))),
    ));
  }

  return h(
    "section",
    {},
    h("h2", {}, h("span", { text: t("w.title") })),
    h("div", { class: "hint", text: t("w.hint") }),
    h("div", { class: "row" }, h("label", { text: t("w.colour") }), swatches),
    groups,
  );
}

// ── General section ───────────────────────────────────────────────────────────

function generalSection(): HTMLElement {
  const volume = h("input", {
    type: "range", min: "0", max: "0.2", step: "0.005",
    value: String(settings.soundVolume),
  }) as HTMLInputElement;
  volume.addEventListener("input", () => {
    settings.soundVolume = Number(volume.value);
    void save();
  });

  const autoClose = h("input", {
    type: "number", min: "5", max: "120", step: "1",
    value: String(Math.round(settings.autoCloseInterval)),
    style: "width:72px",
  }) as HTMLInputElement;
  autoClose.addEventListener("change", () => {
    settings.autoCloseInterval = Math.max(5, Math.min(120, Number(autoClose.value) || 15));
    autoClose.value = String(settings.autoCloseInterval);
    void save();
  });

  const screen = h("select", {}) as HTMLSelectElement;
  screen.append(
    h("option", { value: "primary", text: t("s.mainDisplay") }),
    h("option", { value: "cursor", text: t("s.cursorDisplay") }),
  );
  screen.value = settings.screen;
  screen.addEventListener("change", () => {
    settings.screen = screen.value as Settings["screen"];
    void save();
  });

  return h(
    "section",
    {},
    h("h2", {}, h("span", { text: t("s.general") })),
    languageRow(),
    shortcutRow("main"),
    shortcutRow("voice"),
    shortcutRow("dictate"),
    h("div", { class: "row" },
      h("label", { text: t("s.sound") }),
      toggle(settings.soundEnabled, (v) => { settings.soundEnabled = v; void save(); }),
      volume,
    ),
    h("div", { class: "row" },
      h("label", { text: t("s.lofi") }),
      toggle(settings.lofiEnabled, (v) => { settings.lofiEnabled = v; void save(); }),
      h("span", { class: "hint", text: t("s.lofiHint") }),
    ),
    h("div", { class: "row" },
      h("label", { text: t("s.autoClose") }),
      autoClose,
      h("span", { class: "hint", text: t("s.autoCloseHint") }),
    ),
    h("div", { class: "row" },
      h("label", { text: t("s.screen") }),
      screen,
    ),
    h("div", { class: "row" },
      h("label", { text: t("s.autostart") }),
      toggle(settings.autostart, (v) => { settings.autostart = v; void save(); }),
    ),
  );
}

// ── Boot ──────────────────────────────────────────────────────────────────────

async function main() {
  const boot = await Bridge.boot();
  if (boot) {
    settings = { ...settings, ...boot.settings };
    version = boot.version;
  }
  setLanguage(settings.language);
  document.documentElement.dir = lang() === "ar" ? "rtl" : "ltr";
  document.title = `${t("settings")} — Emery`;
  const status = (await Bridge.hooksStatus()) ?? {
    installed: false, settingsPath: "", hookPath: "", hookReady: false,
  };

  const geminiStatus = (await Bridge.geminiHooksStatus()) ?? {
    installed: false, settingsPath: "", hookPath: "", hookReady: false,
  };
  const noHooks = { installed: false, settingsPath: "", hookPath: "", hookReady: false };
  const antigravityStatus = (await Bridge.agentHooksStatus("antigravity")) ?? { ...noHooks };
  const cursorStatus = (await Bridge.agentHooksStatus("cursor")) ?? { ...noHooks };
  const hasClaude = (await Bridge.secretPresent("anthropic-api-key")) ?? false;
  const hasGemini = (await Bridge.secretPresent("gemini-api-key")) ?? false;
  const hasTelegram = (await Bridge.secretPresent("telegram-token")) ?? false;
  const hasOpenAi = (await Bridge.secretPresent("openai-api-key")) ?? false;
  const hasGroq = (await Bridge.secretPresent("groq-api-key")) ?? false;
  const hasMailPassword = (await Bridge.secretPresent("email-app-password")) ?? false;

  const keys = [
    "stripe-api-key", "github-token", "vercel-token",
    "n8n-url", "n8n-api-key", "resend-api-key", "notion-api-key", "calcom-api-key",
  ];
  const present: Record<string, boolean> = {};
  for (const k of keys) present[k] = (await Bridge.secretPresent(k)) ?? false;

  clear(root);
  root.append(
    h("h1", {}, h("span", { text: "Emery" }), h("span", { class: "version", text: version })),
    generalSection(),
    agentSection(status, CLAUDE_HOOKS),
    agentSection(geminiStatus, GEMINI_HOOKS),
    agentSection(antigravityStatus, ANTIGRAVITY_HOOKS),
    agentSection(cursorStatus, CURSOR_HOOKS),
    safetySection(),
    journalSection(),
    arduinoSection(),
    wardrobeSection(),
    apiSection(hasGemini, hasClaude, hasOpenAi, hasGroq),
    contactsSection(),
    everydaySection(),
    memorySection(),
    whatsappSection(),
    emailSection(hasMailPassword),
    remindersSection(),
    telegramSection(hasTelegram),
    integrationsSection(present),
    h("div", {
      class: "hint",
      text: t("s.privacy"),
    }),
  );

  void onEvent<Settings>("settings-changed", (s) => {
    settings = { ...settings, ...s };
  });
}

void main();
