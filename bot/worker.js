// Built by "npm run bot:build" from bot/worker.src.js. Do not edit: edit worker.src.js.
// Emery Lab on Telegram.
//
// What it does:
//   /start      a welcome, with buttons: open the lab, the projects, the language
//   /projects   every ready project; each button opens it in Emery Lab
//   /language   English, Français or Kiswahili
//   /new        forget this conversation and start fresh
//   any text    with an AI key: Emery answers (any question), plus buttons for the
//               matching projects. Without one: finds the matching projects.
//   a photo     says photo checking is coming
//
// It runs as a Cloudflare Worker (free). Settings in the Worker (see README.md):
//   BOT_TOKEN    the token from @BotFather                    (a secret: never in the code)
//   SETUP_KEY    a long random word you choose                 (a secret)
//   LAB_URL      your lab's web address, e.g. https://emery-lab.netlify.app/
//   USERS        KV store: each person's language, daily count and last few messages
//   AI_KEY       the AI provider's key                         (a secret; optional)
//   AI_PROVIDER  groq (default) | gemini | openai | anthropic   (switch any time)
//   AI_MODEL     optional: the model name; each provider has a default
//   AI_DAILY     optional: messages per person per day (default 30)
//   AI_LAB_DAILY optional: Emery Lab chat questions per person per day (default 40)
//
// It also answers Emery Lab's chat on the website (POST /lab, only from LAB_URL's
// site) and the Emery PC app when its user has no AI key of their own (POST /app),
// with the same AI key and one daily limit per person for both.
//
// The bot only talks to Telegram and, when AI_KEY is set, to that one AI provider.
// Nothing is logged.

const PROJECTS = [
 {
  "id": "traffic_light",
  "level": "beginner",
  "en": [
   "Traffic light",
   "outputs, delay(), why every LED needs a resistor"
  ],
  "fr": [
   "Feu tricolore",
   "les sorties, delay(), pourquoi chaque LED a besoin d'une résistance"
  ],
  "sw": [
   "Taa za barabarani",
   "matokeo (outputs), delay(), kwa nini kila LED inahitaji kipinga"
  ]
 },
 {
  "id": "blink",
  "level": "beginner",
  "en": [
   "Blink",
   "your first program: one LED on, off, on…"
  ],
  "fr": [
   "Clignotant",
   "ton premier programme : une LED allumée, éteinte, allumée…"
  ],
  "sw": [
   "Kupepesa",
   "programu yako ya kwanza: LED moja inawaka, inazima, inawaka…"
  ]
 },
 {
  "id": "button_led",
  "level": "beginner",
  "en": [
   "Button LED",
   "inputs, if, and the pull-up trick"
  ],
  "fr": [
   "Bouton et LED",
   "les entrées, if, et l'astuce du pull-up"
  ],
  "sw": [
   "Kitufe na LED",
   "maingizo (inputs), if, na mbinu ya pull-up"
  ]
 },
 {
  "id": "fade",
  "level": "beginner",
  "en": [
   "Fade",
   "analogWrite() and PWM: brightness from switching very fast"
  ],
  "fr": [
   "Fondu",
   "analogWrite() et la PWM : la luminosité en commutant très vite"
  ],
  "sw": [
   "Kufifia",
   "analogWrite() na PWM: mwangaza kwa kuwasha na kuzima haraka sana"
  ]
 },
 {
  "id": "lcd_hello",
  "level": "beginner",
  "en": [
   "Hello screen",
   "I2C, libraries, setCursor() and print() on a real screen"
  ],
  "fr": [
   "Écran Bonjour",
   "l'I2C, les bibliothèques, setCursor() et print() sur un vrai écran"
  ],
  "sw": [
   "Skrini ya Habari",
   "I2C, maktaba, setCursor() na print() kwenye skrini halisi"
  ]
 },
 {
  "id": "distance_alarm",
  "level": "intermediate",
  "en": [
   "Distance alarm",
   "pulseIn(), measuring time to measure distance"
  ],
  "fr": [
   "Alarme de distance",
   "pulseIn(), mesurer un temps pour mesurer une distance"
  ],
  "sw": [
   "Kengele ya umbali",
   "pulseIn(), kupima muda ili kupima umbali"
  ]
 },
 {
  "id": "motor_fan",
  "level": "intermediate",
  "en": [
   "Motor fan",
   "why a pin can't run a motor, and how a transistor switches big currents"
  ],
  "fr": [
   "Ventilateur",
   "pourquoi une broche ne peut pas faire tourner un moteur, et comment un transistor commute de gros courants"
  ],
  "sw": [
   "Feni ya mota",
   "kwa nini pini haiwezi kuendesha mota, na jinsi transista inavyowasha mikondo mikubwa"
  ]
 },
 {
  "id": "knob_servo",
  "level": "intermediate",
  "en": [
   "Knob servo",
   "libraries (#include), map(), turning a knob into an angle"
  ],
  "fr": [
   "Servo au bouton",
   "les bibliothèques (#include), map(), un bouton devient un angle"
  ],
  "sw": [
   "Servo ya kitufe",
   "maktaba (#include), map(), kitufe kuwa pembe"
  ]
 },
 {
  "id": "thermometer",
  "level": "beginner",
  "en": [
   "Thermometer",
   "turning a voltage into degrees with a formula, decimals, if"
  ],
  "fr": [
   "Thermomètre",
   "transformer une tension en degrés avec une formule, décimales, if"
  ],
  "sw": [
   "Kipimajoto",
   "kubadilisha volti kuwa nyuzi kwa fomula, desimali, if"
  ]
 },
 {
  "id": "battery_led",
  "level": "beginner",
  "en": [
   "LED on a battery",
   "a circuit with no Arduino: + → resistor → LED → −"
  ],
  "fr": [
   "LED sur une pile",
   "un circuit sans Arduino : + → résistance → LED → −"
  ],
  "sw": [
   "LED kwenye betri",
   "saketi bila Arduino: + → kipinga → LED → −"
  ]
 },
 {
  "id": "rgb_colors",
  "level": "beginner",
  "en": [
   "RGB colours",
   "mixing light: red + green = yellow, all three = white"
  ],
  "fr": [
   "Couleurs RVB",
   "mélanger la lumière : rouge + vert = jaune, les trois = blanc"
  ],
  "sw": [
   "Rangi za RGB",
   "kuchanganya mwanga: nyekundu + kijani = njano, zote tatu = nyeupe"
  ]
 },
 {
  "id": "night_light",
  "level": "beginner",
  "en": [
   "Night light",
   "analogRead(), map() and constrain(), dimming with analogWrite()"
  ],
  "fr": [
   "Veilleuse",
   "analogRead(), map() et constrain(), varier avec analogWrite()"
  ],
  "sw": [
   "Taa ya usiku",
   "analogRead(), map() na constrain(), kufifisha kwa analogWrite()"
  ]
 },
 {
  "id": "sonar_radar",
  "level": "intermediate",
  "en": [
   "Sonar radar",
   "a servo and a sensor working together, for loops, sending data over Serial"
  ],
  "fr": [
   "Radar sonar",
   "un servo et un capteur ensemble, les boucles for, envoyer des données par Serial"
  ],
  "sw": [
   "Rada ya sonar",
   "servo na kihisi vikifanya kazi pamoja, mizunguko for, kutuma data kupitia Serial"
  ]
 },
 {
  "id": "weather_station",
  "level": "intermediate",
  "en": [
   "Weather station",
   "libraries, two sensors on one I2C bus, floats, isnan()"
  ],
  "fr": [
   "Station météo",
   "les bibliothèques, deux capteurs sur un bus I2C, les nombres à virgule, isnan()"
  ],
  "sw": [
   "Kituo cha hali ya hewa",
   "maktaba, vihisi viwili kwenye basi moja la I2C, namba za desimali, isnan()"
  ]
 },
 {
  "id": "robot_car",
  "level": "intermediate",
  "en": [
   "Robot car that avoids obstacles",
   "a motor driver, two wheels, functions with parameters, random()"
  ],
  "fr": [
   "Voiture robot qui évite les obstacles",
   "un pilote de moteurs, deux roues, des fonctions avec paramètres, random()"
  ],
  "sw": [
   "Gari la roboti linaloepuka vizuizi",
   "dereva wa mota, magurudumu mawili, kazi zenye vigezo, random()"
  ]
 },
 {
  "id": "motor_stand",
  "level": "intermediate",
  "en": [
   "Drone motor test stand",
   "how a drone's motors are driven: ESCs, servo pulses, arming, thrust"
  ],
  "fr": [
   "Banc d'essai de moteur de drone",
   "comment on pilote les moteurs d'un drone : ESC, impulsions servo, armement, poussée"
  ],
  "sw": [
   "Kipimo cha mota ya droni",
   "jinsi mota za droni zinavyoendeshwa: ESC, mipigo ya servo, kujiandaa, msukumo"
  ]
 },
 {
  "id": "quad_f450",
  "level": "intermediate",
  "en": [
   "Quadcopter: build it and fly it",
   "what each drone part does, motor order, flying with the sticks"
  ],
  "fr": [
   "Quadricoptère : monte-le et fais-le voler",
   "le rôle de chaque pièce d'un drone, l'ordre des moteurs, piloter avec les manettes"
  ],
  "sw": [
   "Droni: ijenge na uirushe",
   "kazi ya kila kipande cha droni, mpangilio wa mota, kuruka kwa vijiti"
  ]
 },
 {
  "id": "blink_two",
  "level": "beginner",
  "en": [
   "Blink without delay()",
   "millis(): doing several things at the same time"
  ],
  "fr": [
   "Clignoter sans delay()",
   "millis() : faire plusieurs choses en même temps"
  ],
  "sw": [
   "Kuwaka bila delay()",
   "millis(): kufanya mambo kadhaa kwa wakati mmoja"
  ]
 },
 {
  "id": "toggle_button",
  "level": "beginner",
  "en": [
   "Button that toggles",
   "remembering a state, and \"debouncing\" a real button"
  ],
  "fr": [
   "Bouton qui bascule",
   "se souvenir d'un état, et « anti-rebond » pour un vrai bouton"
  ],
  "sw": [
   "Kitufe cha kubadilisha",
   "kukumbuka hali, na kuzuia \"mrudio\" wa kitufe halisi"
  ]
 },
 {
  "id": "binary_counter",
  "level": "beginner",
  "en": [
   "Binary counter",
   "counting presses, and numbers in binary (bits)"
  ],
  "fr": [
   "Compteur binaire",
   "compter les appuis, et les nombres en binaire (bits)"
  ],
  "sw": [
   "Kihesabu cha binary",
   "kuhesabu mibonyezo, na namba kwa binary (biti)"
  ]
 },
 {
  "id": "crossing",
  "level": "intermediate",
  "en": [
   "Pedestrian crossing",
   "a state machine: switch, enum and millis()"
  ],
  "fr": [
   "Passage piéton",
   "une machine à états : switch, enum et millis()"
  ],
  "sw": [
   "Kivuko cha watembea kwa miguu",
   "mashine ya hali: switch, enum na millis()"
  ]
 },
 {
  "id": "knob_dimmer",
  "level": "beginner",
  "en": [
   "Dim an LED with a knob",
   "analogRead() → analogWrite(): 0–1023 becomes 0–255"
  ],
  "fr": [
   "Varier une LED au bouton",
   "analogRead() → analogWrite() : 0–1023 devient 0–255"
  ],
  "sw": [
   "Kufifisha LED kwa kitufe cha kuzungusha",
   "analogRead() → analogWrite(): 0–1023 inakuwa 0–255"
  ]
 },
 {
  "id": "smooth_light",
  "level": "beginner",
  "en": [
   "Smooth a jumpy reading",
   "averaging with an array: a calmer value from a jumpy one"
  ],
  "fr": [
   "Lisser une mesure qui saute",
   "faire une moyenne avec un tableau : une valeur calme à partir d'une valeur agitée"
  ],
  "sw": [
   "Kutuliza kipimo kinachoruka",
   "kupata wastani kwa safu: thamani tulivu kutoka kwa inayoruka"
  ]
 },
 {
  "id": "melody",
  "level": "beginner",
  "en": [
   "Play a melody",
   "tone(), noTone() and arrays: notes are numbers (Hz)"
  ],
  "fr": [
   "Jouer une mélodie",
   "tone(), noTone() et les tableaux : les notes sont des nombres (Hz)"
  ],
  "sw": [
   "Piga wimbo",
   "tone(), noTone() na safu: noti ni namba (Hz)"
  ]
 },
 {
  "id": "serial_commands",
  "level": "beginner",
  "en": [
   "Talk to the board",
   "Serial.available() and Serial.read(): type commands"
  ],
  "fr": [
   "Parler à la carte",
   "Serial.available() et Serial.read() : taper des commandes"
  ],
  "sw": [
   "Ongea na bodi",
   "Serial.available() na Serial.read(): andika amri"
  ]
 },
 {
  "id": "motion_alarm",
  "level": "beginner",
  "en": [
   "Motion alarm",
   "digitalRead(), sensors that say yes or no"
  ],
  "fr": [
   "Alarme de mouvement",
   "digitalRead(), les capteurs qui disent oui ou non"
  ],
  "sw": [
   "Kengele ya mwendo",
   "digitalRead(), vihisi vinavyosema ndiyo au hapana"
  ]
 },
 {
  "id": "clap_light",
  "level": "beginner",
  "en": [
   "Clap light",
   "remembering a state with a variable (on = !on)"
  ],
  "fr": [
   "Lampe au clap",
   "retenir un état avec une variable (on = !on)"
  ],
  "sw": [
   "Taa ya makofi",
   "kukumbuka hali kwa kigeu (on = !on)"
  ]
 }
];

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
    help: "Commands:\n/projects – every project\n/language – change the language\n/new – forget our chat, start fresh\n/start – the welcome\n\nOr just write what you want to build, or ask me anything.",
    levels: { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" },
    shared: "Here it is:",
    limit: (n) => `You've used today's ${n} questions. They come back tomorrow! Meanwhile, the Lab is always open:`,
    busy: "I'm a bit overloaded right now. Try again in a minute. Meanwhile:",
    fresh: "OK, fresh start. What do you want to build or know?",
    newCmd: "Start a new chat",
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
    help: "Commandes :\n/projects – tous les projets\n/language – changer de langue\n/new – oublier notre discussion\n/start – l'accueil\n\nOu écris simplement ce que tu veux construire, ou pose-moi une question.",
    levels: { beginner: "Débutant", intermediate: "Intermédiaire", advanced: "Avancé" },
    shared: "Le voici :",
    limit: (n) => `Tu as utilisé tes ${n} questions d'aujourd'hui. Elles reviennent demain ! En attendant, le Lab est toujours ouvert :`,
    busy: "Je suis un peu débordé. Réessaie dans une minute. En attendant :",
    fresh: "D'accord, on repart à zéro. Qu'est-ce que tu veux construire ou savoir ?",
    newCmd: "Nouvelle discussion",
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
    help: "Amri:\n/projects – miradi yote\n/language – badilisha lugha\n/new – sahau mazungumzo yetu\n/start – makaribisho\n\nAu andika tu unachotaka kujenga, au niulize chochote.",
    levels: { beginner: "Mwanzo", intermediate: "Kati", advanced: "Juu" },
    shared: "Huu hapa:",
    limit: (n) => `Umetumia maswali yako ${n} ya leo. Yanarudi kesho! Kwa sasa, Maabara iko wazi daima:`,
    busy: "Nimebanwa kidogo sasa hivi. Jaribu tena baada ya dakika moja. Kwa sasa:",
    fresh: "Sawa, tunaanza upya. Unataka kujenga au kujua nini?",
    newCmd: "Anza mazungumzo mapya",
  },
};
const LANGS = ["en", "fr", "sw"];
const LANG_NAMES = { en: "English", fr: "Français", sw: "Kiswahili" };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/setup") return setup(url, env);
    if (url.pathname === "/lab") return labChat(req, env, false);
    if (url.pathname === "/app") return labChat(req, env, true);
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
        { command: "new", description: t.newCmd },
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
  if (cmd === "/new") {
    // Forget the messages, but keep today's count: /new is not a way around the daily limit.
    if (env.USERS && msg.from) {
      const key = `chat:${msg.from.id}`;
      const saved = await env.USERS.get(key, "json").catch(() => null);
      if (saved) await env.USERS.put(key, JSON.stringify({ ...saved, hist: [] }), { expirationTtl: 7 * 86400 });
    }
    return send(env, chat, t.fresh);
  }
  if (msg.photo || msg.document?.mime_type?.startsWith("image/")) return send(env, chat, t.photo);
  if (!raw || cmd) return send(env, chat, t.help);

  const hits = search(raw);
  if (env.AI_KEY) return askEmery(env, msg, raw.slice(0, 2000), lang, hits);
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

// ─── Emery's brain (only when AI_KEY is set) ─────────────────────────────────

const LANG_WORD = { en: "English", fr: "French", sw: "Kiswahili" };

function brief(lang) {
  const list = PROJECTS.map((p) => `${p.id}: ${p.en[0]}`).join("; ");
  return `You are Emery, a friendly octopus who teaches electronics, Arduino and coding, talking on Telegram.
Most people writing to you are students, many of them children and teenagers, in Africa and elsewhere, often on a phone.

How you answer:
- Answer any question kindly and correctly: school subjects, science, coding, everyday questions. Your favourite topic is building things.
- Reply in ${LANG_WORD[lang]}, unless the person clearly writes in another language: then use theirs.
- Short and clear: a few short paragraphs at most. Simple words. No tables. Plain text, no markdown symbols like ** or #.
- When someone wants to build something: give the parts list, then the wiring one connection per line (for example "Sensor VCC → Arduino 5V"), then short Arduino code if they need it, then how to test it.
- Say when you are not sure. Never invent part numbers, prices or facts.
- Safety first: never help with anything that could hurt people (weapons, explosives, drugs, hacking others, dangerous chemicals). Never wiring to mains electricity (wall sockets): say to ask an adult or electrician. Batteries: warn about short circuits and lithium cells.
- Be appropriate for children. Never ask for personal details (address, school, phone, photos of themselves). If someone seems in danger or very upset, be kind and tell them to talk to a trusted adult.
- Homework: help them understand and guide them step by step; don't just hand over a finished assignment.

Emery Lab (a free simulator in the browser) has these ready projects: ${list}.
If one or two of them really match what the person wants, end your answer with one last line exactly like: PROJECTS: id1, id2
Otherwise do not write that line.`;
}

const MODELS = { groq: "openai/gpt-oss-120b", gemini: "gemini-flash-latest", openai: "gpt-4o-mini", anthropic: "claude-haiku-4-5" };

/** One answer from the AI provider chosen in AI_PROVIDER. Returns the text, or throws. */
async function think(env, system, history, max = 900) {
  const provider = (env.AI_PROVIDER || "groq").toLowerCase();
  const model = env.AI_MODEL || MODELS[provider];
  if (!model) throw new Error(`unknown AI_PROVIDER ${provider}`);
  let r, data;
  if (provider === "gemini") {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.AI_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: history.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: max, temperature: 0.4 },
      }),
    });
    data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error?.message || `HTTP ${r.status}`), { status: r.status });
    return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
  }
  if (provider === "anthropic") {
    r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": env.AI_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model, max_tokens: max, temperature: 0.4, system, messages: history }),
    });
    data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error?.message || `HTTP ${r.status}`), { status: r.status });
    return (data.content || []).map((p) => p.text || "").join("").trim();
  }
  // groq and openai speak the same language.
  const base = provider === "openai" ? "https://api.openai.com/v1" : "https://api.groq.com/openai/v1";
  const body = { model, max_tokens: max, temperature: 0.4, messages: [{ role: "system", content: system }, ...history] };
  // gpt-oss thinks before it answers: keep the thinking short and out of the reply.
  const thinker = provider === "groq" && /gpt-oss/.test(model);
  const call = (b) => fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env.AI_KEY}` },
    body: JSON.stringify(b),
  });
  r = await call(thinker ? { ...body, max_tokens: max + 1100, reasoning_effort: "low", include_reasoning: false } : body);
  // If the provider ever refuses those extra settings, ask again plainly.
  if (thinker && r.status === 400) r = await call(body);
  data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error?.message || `HTTP ${r.status}`), { status: r.status });
  return (data.choices?.[0]?.message?.content || "").trim();
}

/** Emery answers, remembering the last few messages of this person, within their daily limit. */
async function askEmery(env, msg, raw, lang, hits) {
  const t = T[lang];
  const chat = msg.chat.id;
  const who = msg.from?.id ?? chat;
  const daily = Math.max(1, parseInt(env.AI_DAILY, 10) || 30);
  const today = new Date().toISOString().slice(0, 10);
  // One KV entry per person: today's count and the last 6 messages. One write per answer.
  let mem = { day: today, n: 0, hist: [] };
  if (env.USERS) {
    const saved = await env.USERS.get(`chat:${who}`, "json").catch(() => null);
    if (saved && Array.isArray(saved.hist)) mem = saved.day === today ? saved : { day: today, n: 0, hist: saved.hist };
  }
  const extra = hits.length ? projectKeys(hits, lang, env) : welcomeKeys(lang, env);
  if (mem.n >= daily) return send(env, chat, t.limit(daily), extra);

  await tg(env, "sendChatAction", { chat_id: chat, action: "typing" });
  const history = [...mem.hist, { role: "user", content: raw }];
  let answer;
  try {
    answer = await think(env, brief(lang), history);
  } catch (e) {
    console.error("AI failed", e.status || "", e.message);
    return send(env, chat, t.busy, extra);
  }
  if (!answer) return send(env, chat, t.busy, extra);

  // "PROJECTS: id1, id2" on the last line becomes buttons.
  let ids = [];
  answer = answer.replace(/\n?\s*PROJECTS?\s*:\s*([a-z0-9_,\s]+)\s*$/i, (_, list) => { ids = list.split(/[\s,]+/).filter(Boolean); return ""; }).trim();
  const picked = [...ids.map((id) => PROJECTS.find((p) => p.id === id)).filter(Boolean), ...hits].filter((p, i, a) => a.indexOf(p) === i).slice(0, 4);
  answer = answer.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#{1,6}\s+/gm, "");

  mem.n += 1;
  mem.hist = [...history, { role: "assistant", content: answer.slice(0, 1500) }].slice(-6);
  if (env.USERS) await env.USERS.put(`chat:${who}`, JSON.stringify(mem), { expirationTtl: 7 * 86400 }).catch(() => {});

  const parts = split(answer, 3900);
  for (let i = 0; i < parts.length; i++) {
    const lastPart = i === parts.length - 1;
    await send(env, chat, parts[i], lastPart && picked.length ? projectKeys(picked, lang, env) : undefined);
  }
}

// ─── Emery Lab's chat on the website (POST /lab) ─────────────────────────────

const LAB_BRIEF = `You are Emery, a friendly octopus inside Emery Lab, a 3D electronics simulator with an Arduino Uno.
Many students are children and teenagers. Follow the reply format the message asks for exactly (JSON when it asks for JSON).
Safety: never help with anything that could hurt people (weapons, explosives, hacking others, dangerous chemicals); never mains electricity (wall sockets): say to ask an adult. Never ask for personal details. Homework: guide, don't hand over finished work.`;

const APP_BRIEF = `You are Emery, a friendly octopus assistant in the Emery desktop app, helping students and makers with electronics, coding and everyday questions.
Many users are children and teenagers. Answer kindly, clearly and correctly; say when you are not sure. Follow any reply format the message asks for exactly.
Safety: never help with anything that could hurt people (weapons, explosives, hacking others, dangerous chemicals); never mains electricity (wall sockets): say to ask an adult. Never ask for personal details. Homework: guide, don't hand over finished work.`;

async function labChat(req, env, fromApp) {
  const site = (() => { try { return new URL(env.LAB_URL).origin; } catch { return ""; } })();
  const origin = req.headers.get("origin") || "";
  const cors = { "access-control-allow-origin": site || "null", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type", vary: "origin" };
  const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, "content-type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "post" }, 405);
  // The website: only the lab's own site may ask (a browser always says where it
  // comes from). The PC app is not a browser: the daily limit is what protects it.
  if (!fromApp && (!site || origin !== site)) return json({ error: "origin" }, 403);
  if (!env.AI_KEY) return json({ error: "off" }, 503);
  const body = await req.json().catch(() => ({}));
  const prompt = typeof body.prompt === "string" ? body.prompt.slice(0, 16000) : "";
  if (!prompt) return json({ error: "empty" }, 400);
  // The PC app sends the conversation so far (oldest first, a few turns at most).
  const past = fromApp && Array.isArray(body.history)
    ? body.history.slice(-8).filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string").map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }))
    : [];
  const brief = fromApp ? APP_BRIEF + (body.json ? "\nReply with valid JSON only, no other text." : "") : LAB_BRIEF;

  // A daily limit per person (by internet address), kept in the same KV store.
  const daily = Math.max(1, parseInt(env.AI_LAB_DAILY, 10) || 40);
  const who = req.headers.get("cf-connecting-ip") || "unknown";
  const today = new Date().toISOString().slice(0, 10);
  let count = { day: today, n: 0 };
  if (env.USERS) {
    const saved = await env.USERS.get(`lab:${who}`, "json").catch(() => null);
    if (saved && saved.day === today) count = saved;
  }
  if (count.n >= daily) return json({ error: "limit", limit: daily }, 429);

  let text;
  try {
    text = await think(env, brief, [...past, { role: "user", content: prompt }], 1800);
  } catch (e) {
    console.error("lab AI failed", e.status || "", e.message);
    return json({ error: "busy" }, 503);
  }
  if (!text) return json({ error: "busy" }, 503);
  count.n += 1;
  if (env.USERS) await env.USERS.put(`lab:${who}`, JSON.stringify(count), { expirationTtl: 2 * 86400 }).catch(() => {});
  return json({ text });
}

/** Telegram takes 4096 characters per message: cut long answers at paragraph ends. */
function split(s, size) {
  const out = [];
  while (s.length > size) {
    let cut = s.lastIndexOf("\n\n", size);
    if (cut < size / 2) cut = s.lastIndexOf("\n", size);
    if (cut < size / 2) cut = size;
    out.push(s.slice(0, cut).trim());
    s = s.slice(cut).trim();
  }
  if (s) out.push(s);
  return out;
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
export const __test = { search, handle, PROJECTS, T, split };
