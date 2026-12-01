// Offline test of the bot: a fake Telegram records what the bot would send.
//   node bot/test.mjs   (after npm run bot:build)
import worker, { __test } from "./worker.js";
const sent = [];
globalThis.fetch = async (url, opt) => {
  const method = String(url).split("/").pop();
  sent.push({ method, body: JSON.parse(opt.body) });
  return new Response(JSON.stringify({ ok: true }));
};
const kv = new Map();
const env = { BOT_TOKEN: "TEST", SETUP_KEY: "test_secret_key_123456", LAB_URL: "https://emery-lab.netlify.app/", USERS: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => void kv.set(k, v) } };
let fails = 0;
const ok = (cond, what) => { console.log(cond ? "  ok  " : "  FAIL", what); if (!cond) fails++; };
const post = (update, secret = env.SETUP_KEY) => worker.fetch(new Request("https://bot.example/telegram", { method: "POST", headers: { "X-Telegram-Bot-Api-Secret-Token": secret }, body: JSON.stringify(update) }), env);
const msg = (text, lang = "en", extra = {}) => ({ message: { chat: { id: 7, type: "private" }, from: { id: 42, first_name: "Ludo", language_code: lang }, text, ...extra } });
const last = () => sent[sent.length - 1].body;
const buttons = (b) => (b.reply_markup?.inline_keyboard ?? []).flat();

ok(__test.PROJECTS.length === 27, `27 projects (${__test.PROJECTS.length})`);
ok((await post(msg("/start"), "wrong")).status === 403, "a request without the secret is refused");
await post(msg("/start")); ok(/Hello Ludo/.test(last().text), "welcome in English");
ok(buttons(last())[0].url === "https://emery-lab.netlify.app/?lang=en", "Open Emery Lab link");
await post(msg("/start", "fr")); ok(/Bonjour/.test(last().text), "French from the phone's language");
await post(msg("/projects")); ok(buttons(last()).length === 27, "all 27 projects as buttons");
ok(buttons(last()).every((b) => /\?p=[a-z0-9_]+&lang=en$/.test(b.url)), "each opens ?p=<id>&lang=en");
await post(msg("traffic light")); ok(buttons(last()).length === 1, "\"traffic light\" lists only the traffic light");
for (const [q, id, lang] of [["robot car", "robot_car", "en"], ["voiture robot", "robot_car", "fr"], ["gari roboti", "robot_car", "sw"], ["radar", "sonar_radar", "en"], ["feu tricolore", "traffic_light", "fr"], ["I want to make a traffic light", "traffic_light", "en"], ["thermomètre", "thermometer", "fr"]]) {
  await post(msg(q, lang));
  ok(buttons(last())[0]?.url.includes(`p=${id}&`), `"${q}" → ${id} (got ${buttons(last()).map((b) => b.text).join(", ")})`);
}
await post(msg("why does my LED not light", "en")); ok(buttons(last()).length >= 1 && /can't answer questions yet/.test(last().text), `a question finds LED projects (${buttons(last()).map((b) => b.text).join(", ")})`);
await post(msg("xyzzy")); ok(/coming soon/.test(last().text), "nothing found → honest 'coming soon'");
await post(msg(undefined, "en", { photo: [{ file_id: "x" }] })); ok(/photo/.test(last().text), "a photo → coming soon");
await post({ callback_query: { id: "q1", from: { id: 42, language_code: "en" }, message: { chat: { id: 7 } }, data: "lang:sw" } });
ok(kv.get("lang:42") === "sw" && /Kiswahili/.test(last().text), "language button saves Kiswahili");
await post(msg("/projects", "en")); ok(/Chagua/.test(last().text) && buttons(last())[0].url.endsWith("lang=sw"), "then stays in Kiswahili");
await post(msg("/start p_sonar_radar")); ok(buttons(last())[0]?.url.includes("p=sonar_radar"), "t.me link ?start=p_sonar_radar opens that project");
const setup = await worker.fetch(new Request(`https://bot.example/setup?key=${env.SETUP_KEY}`), env);
const setupText = await setup.text();
ok(/Webhook: OK/.test(setupText) && sent.some((s) => s.method === "setWebhook" && s.body.url === "https://bot.example/telegram" && s.body.secret_token === env.SETUP_KEY), "setup sets the webhook with the secret");
ok((await worker.fetch(new Request("https://bot.example/setup?key=nope"), env)).status === 403, "setup with a wrong key is refused");
console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
