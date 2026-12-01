// Emery Lab on Telegram — first version (no AI yet).
//
// What it does:
//   /start      a welcome, with buttons: open the lab, the projects, the language
//   /projects   every ready project; each button opens it in Emery Lab
//   /language   English, Français or Kiswahili
//   any text    finds the projects that match ("robot car", "led", "radar")
//   a photo     says photo checking is coming
//
// It runs as a Cloudflare Worker (free). Settings in the Worker (see README.md):
//   BOT_TOKEN   the token from @BotFather            (a secret: never in the code)
//   SETUP_KEY   a long random word you choose         (a secret)
//   LAB_URL     your lab's web address, e.g. https://emery-lab.netlify.app/
//   USERS       optional KV store: remembers each person's language
//
// Nothing is logged or sent anywhere else: the bot only talks to Telegram.

const PROJECTS = /*PROJECTS*/ [];

const T = {
  en: {
    hello: (name) => `Hello ${name}! I'm the Emery Lab bot.\n\nWith Emery Lab you build electronics on your phone: an Arduino, LEDs, motors, sensors… and the code really runs.\n\nWrite a project name (for example "robot car") or tap Projects.`,
    open: "Open Emery Lab",
    projects: "Projects",
    language: "Language",
    pick: "Pick a project. It opens in Emery Lab, ready to build step by step:",
    found: "Here is what I found:",
    question: "I can't answer questions yet (that is coming soon), but these projects may help:",
    none: "I didn't find a project for that.\n\nI can't answer questions yet: that is coming soon. For now, write a project name like \"traffic light\", \"robot car\" or \"radar\", or tap Projects.",
    photo: "Thanks! Checking your wiring from a photo is coming soon.\n\nTip for later: take the photo from straight above, with a light on, so every pin number can be read.",
    langPick: "Choose your language:",
    langSet: "OK, I'll speak English.",
    help: "Commands:\n/projects – every project\n/language – change the language\n/start – the welcome\n\nOr just write what you want to build.",
    levels: { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" },
    shared: "Here it is:",
  },
  fr: {
    hello: (name) => `Bonjour ${name} ! Je suis le bot d'Emery Lab.\n\nAvec Emery Lab, tu construis de l'électronique sur ton téléphone : un Arduino, des LED, des moteurs, des capteurs… et le code tourne vraiment.\n\nÉcris le nom d'un projet (par exemple « voiture robot ») ou touche Projets.`,
    open: "Ouvrir Emery Lab",
    projects: "Projets",
    language: "Langue",
    pick: "Choisis un projet. Il s'ouvre dans Emery Lab, prêt à construire étape par étape :",
    found: "Voici ce que j'ai trouvé :",
    question: "Je ne sais pas encore répondre aux questions (ça arrive bientôt), mais ces projets peuvent t'aider :",
    none: "Je n'ai pas trouvé de projet pour ça.\n\nJe ne sais pas encore répondre aux questions : ça arrive bientôt. Pour l'instant, écris le nom d'un projet comme « feu tricolore », « voiture robot » ou « radar », ou touche Projets.",
    photo: "Merci ! Vérifier ton câblage à partir d'une photo arrive bientôt.\n\nConseil pour plus tard : prends la photo bien d'en haut, avec de la lumière, pour qu'on puisse lire chaque numéro de broche.",
    langPick: "Choisis ta langue :",
    langSet: "D'accord, je parle français.",
    help: "Commandes :\n/projects – tous les projets\n/language – changer de langue\n/start – l'accueil\n\nOu écris simplement ce que tu veux construire.",
    levels: { beginner: "Débutant", intermediate: "Intermédiaire", advanced: "Avancé" },
    shared: "Le voici :",
  },
  sw: {
    hello: (name) => `Habari ${name}! Mimi ni boti ya Emery Lab.\n\nKwa Emery Lab unajenga vifaa vya elektroniki kwenye simu yako: Arduino, LED, mota, vihisi… na msimbo unaendeshwa kweli.\n\nAndika jina la mradi (kwa mfano "gari roboti") au gusa Miradi.`,
    open: "Fungua Emery Lab",
    projects: "Miradi",
    language: "Lugha",
    pick: "Chagua mradi. Unafunguka kwenye Emery Lab, tayari kujengwa hatua kwa hatua:",
    found: "Haya ndiyo niliyopata:",
    question: "Bado siwezi kujibu maswali (hilo linakuja hivi karibuni), lakini miradi hii inaweza kukusaidia:",
    none: "Sikupata mradi kwa hilo.\n\nBado siwezi kujibu maswali: hilo linakuja hivi karibuni. Kwa sasa, andika jina la mradi kama \"taa za barabarani\", \"gari roboti\" au \"rada\", au gusa Miradi.",
    photo: "Asante! Kukagua nyaya zako kutoka kwenye picha kunakuja hivi karibuni.\n\nUshauri kwa baadaye: piga picha kutoka juu kabisa, ukiwa na mwanga, ili kila namba ya pini isomeke.",
    langPick: "Chagua lugha yako:",
    langSet: "Sawa, nitazungumza Kiswahili.",
    help: "Amri:\n/projects – miradi yote\n/language – badilisha lugha\n/start – makaribisho\n\nAu andika tu unachotaka kujenga.",
    levels: { beginner: "Mwanzo", intermediate: "Kati", advanced: "Juu" },
    shared: "Huu hapa:",
  },
};
const LANGS = ["en", "fr", "sw"];
const LANG_NAMES = { en: "English", fr: "Français", sw: "Kiswahili" };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/setup") return setup(url, env);
    if (url.pathname === "/telegram" && req.method === "POST") {
      // Only Telegram knows this secret (we gave it when setting the webhook).
      if (!env.SETUP_KEY || req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.SETUP_KEY) return new Response("no", { status: 403 });
      try {
        await handle(await req.json(), env);
      } catch (e) {
        console.error("update failed", e && e.message);
      }
      // Always 200, or Telegram sends the same update again and again.
      return new Response("ok");
    }
    return new Response("Emery Lab bot is running.");
  },
};

// ─── One-time setup: open https://<your-worker>/setup?key=<SETUP_KEY> ────────

async function setup(url, env) {
  if (!env.BOT_TOKEN || !env.SETUP_KEY || !env.LAB_URL) return text("Missing a setting: BOT_TOKEN, SETUP_KEY and LAB_URL are all needed.", 500);
  if (url.searchParams.get("key") !== env.SETUP_KEY) return text("Wrong key.", 403);
  if (!/^[A-Za-z0-9_-]{16,256}$/.test(env.SETUP_KEY)) return text("SETUP_KEY must be 16+ letters, digits, _ or - (no spaces).", 500);
  const out = [];
  const hook = await tg(env, "setWebhook", {
    url: `${url.origin}/telegram`,
    secret_token: env.SETUP_KEY,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: true,
  });
  out.push(`Webhook: ${hook.ok ? "OK" : hook.description}`);
  for (const lang of LANGS) {
    const t = T[lang];
    const r = await tg(env, "setMyCommands", {
      commands: [
        { command: "projects", description: t.projects },
        { command: "language", description: t.language },
        { command: "start", description: t.open },
      ],
      ...(lang === "en" ? {} : { language_code: lang }),
    });
    out.push(`Commands (${lang}): ${r.ok ? "OK" : r.description}`);
  }
  return text(out.join("\n"));
}

// ─── Messages ────────────────────────────────────────────────────────────────

async function handle(update, env) {
  if (update.callback_query) return onButton(update.callback_query, env);
  const msg = update.message;
  if (!msg || !msg.chat) return;
  const lang = await langOf(msg.from, env);
  const t = T[lang];
  const chat = msg.chat.id;
  const raw = (msg.text || "").trim();
  const [cmd, arg] = raw.startsWith("/") ? [raw.split(/[\s@]/)[0].toLowerCase(), raw.split(/\s+/)[1] || ""] : ["", ""];

  if (cmd === "/start") {
    // t.me/<bot>?start=p_robot_car opens straight onto that project.
    const p = arg.startsWith("p_") && PROJECTS.find((x) => x.id === arg.slice(2));
    if (p) return send(env, chat, t.shared, { inline_keyboard: [[projectButton(p, lang, env)]] });
    return send(env, chat, t.hello(msg.from?.first_name || ""), welcomeKeys(lang, env));
  }
  if (cmd === "/projects") return send(env, chat, t.pick, projectKeys(PROJECTS, lang, env));
  if (cmd === "/language" || cmd === "/lang") return send(env, chat, t.langPick, langKeys());
  if (cmd === "/help") return send(env, chat, t.help);
  if (msg.photo || msg.document?.mime_type?.startsWith("image/")) return send(env, chat, t.photo);
  if (!raw || cmd) return send(env, chat, t.help);

  const hits = search(raw);
  const asks = /\?\s*$/.test(raw) || /^(why|how|what|when|where|which|can|does|is|pourquoi|comment|quoi|quel|quelle|est-ce|kwa nini|vipi|nini|je|ni)\b/i.test(raw);
  if (hits.length) return send(env, chat, asks ? t.question : t.found, projectKeys(hits, lang, env));
  return send(env, chat, t.none, { inline_keyboard: [[{ text: `📋 ${t.projects}`, callback_data: "projects" }]] });
}

async function onButton(q, env) {
  const chat = q.message?.chat?.id;
  await tg(env, "answerCallbackQuery", { callback_query_id: q.id });
  if (!chat) return;
  const data = q.data || "";
  if (data.startsWith("lang:")) {
    const lang = data.slice(5);
    if (!LANGS.includes(lang)) return;
    if (env.USERS) await env.USERS.put(`lang:${q.from.id}`, lang);
    return send(env, chat, T[lang].langSet, welcomeKeys(lang, env));
  }
  const lang = await langOf(q.from, env);
  if (data === "projects") return send(env, chat, T[lang].pick, projectKeys(PROJECTS, lang, env));
  if (data === "language") return send(env, chat, T[lang].langPick, langKeys());
}

// ─── Finding projects ────────────────────────────────────────────────────────

const plain = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ");
const SMALL = new Set(["a", "an", "the", "le", "la", "les", "un", "une", "de", "du", "des", "et", "and", "my", "mon", "ma", "na", "ya", "wa", "how", "to", "comment", "faire", "make", "build", "je", "veux", "i", "want", "nataka", "kujenga"]);

/** Projects whose names (in any language) share words with the text, best first. */
function search(q) {
  const words = plain(q).split(/\s+/).filter((w) => w.length > 1 && !SMALL.has(w));
  if (!words.length) return [];
  const scored = PROJECTS.map((p) => {
    const titles = plain([p.id.replace(/_/g, " "), p.en[0], p.fr[0], p.sw[0]].join(" "));
    const learn = plain([p.en[1], p.fr[1], p.sw[1]].join(" "));
    let score = 0;
    for (const w of words) {
      if (new RegExp(`\\b${w}`).test(titles)) score += 3;
      else if (new RegExp(`\\b${w}`).test(learn)) score += 1;
    }
    return { p, score };
  });
  const best = Math.max(0, ...scored.map((s) => s.score));
  // Keep the close matches only: "traffic light" should not also list "night light".
  return scored.filter((s) => s.score > 0 && s.score >= best - 2 && s.score * 2 >= best).sort((a, b) => b.score - a.score).slice(0, 4).map((s) => s.p);
}

// ─── Buttons ─────────────────────────────────────────────────────────────────

function labLink(env, lang, id) {
  const u = new URL(env.LAB_URL);
  if (id) u.searchParams.set("p", id);
  u.searchParams.set("lang", lang);
  return u.toString();
}
const ICON = { beginner: "🟢", intermediate: "🟡", advanced: "🔴" };
function projectButton(p, lang, env) {
  return { text: `${ICON[p.level] || "🟢"} ${p[lang][0]}`, url: labLink(env, lang, p.id) };
}
function projectKeys(list, lang, env) {
  const rows = [];
  for (let i = 0; i < list.length; i += 2) rows.push(list.slice(i, i + 2).map((p) => projectButton(p, lang, env)));
  return { inline_keyboard: rows };
}
function welcomeKeys(lang, env) {
  const t = T[lang];
  return {
    inline_keyboard: [
      [{ text: `🔧 ${t.open}`, url: labLink(env, lang) }],
      [{ text: `📋 ${t.projects}`, callback_data: "projects" }, { text: `🌍 ${t.language}`, callback_data: "language" }],
    ],
  };
}
function langKeys() {
  return { inline_keyboard: [LANGS.map((l) => ({ text: LANG_NAMES[l], callback_data: `lang:${l}` }))] };
}

// ─── Telegram and small helpers ──────────────────────────────────────────────

async function langOf(user, env) {
  if (user && env.USERS) {
    const saved = await env.USERS.get(`lang:${user.id}`);
    if (LANGS.includes(saved)) return saved;
  }
  const code = (user?.language_code || "").slice(0, 2);
  return LANGS.includes(code) ? code : "en";
}

function send(env, chat, msg, keyboard) {
  return tg(env, "sendMessage", { chat_id: chat, text: msg, ...(keyboard ? { reply_markup: keyboard } : {}), link_preview_options: { is_disabled: true } });
}

async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return r.json().catch(() => ({ ok: false, description: `HTTP ${r.status}` }));
}

function text(s, status = 200) {
  return new Response(s, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
}

// For the tests (bot/test.mjs); Cloudflare ignores this.
export const __test = { search, handle, PROJECTS, T };
