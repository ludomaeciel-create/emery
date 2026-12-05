// Offline test of the bot: a fake Telegram records what the bot would send.
//   node bot/test.mjs   (after npm run bot:build)
import worker, { __test } from "./worker.js";
const sent = [];
// A pretend AI too: each provider gets its own answer shape, and the test can make it fail.
const aiCalls = [];
let aiReply = "Hello! Use an LED and a 220 ohm resistor.\nPROJECTS: traffic_light";
let aiFail = 0;
globalThis.fetch = async (url, opt) => {
  const u = String(url);
  if (!u.startsWith("https://api.telegram.org/")) {
    aiCalls.push({ url: u, headers: opt.headers, body: JSON.parse(opt.body) });
    if (aiFail) return new Response(JSON.stringify({ error: { message: "rate limit" } }), { status: aiFail });
    if (u.includes("generativelanguage")) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: aiReply }] } }] }));
    if (u.includes("anthropic")) return new Response(JSON.stringify({ content: [{ type: "text", text: aiReply }] }));
    return new Response(JSON.stringify({ choices: [{ message: { content: aiReply } }] }));
  }
  const method = u.split("/").pop();
  sent.push({ method, body: JSON.parse(opt.body) });
  return new Response(JSON.stringify({ ok: true }));
};
const kv = new Map();
const env = { BOT_TOKEN: "TEST", SETUP_KEY: "test_secret_key_123456", LAB_URL: "https://emery-lab.netlify.app/", USERS: { get: async (k, type) => (kv.has(k) ? (type === "json" ? JSON.parse(kv.get(k)) : kv.get(k)) : null), put: async (k, v) => void kv.set(k, v) } };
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

console.log("— with an AI key —");
Object.assign(env, { AI_KEY: "test-ai-key", AI_DAILY: "3" });
kv.delete("lang:42");
await post(msg("how do I make an LED blink?"));
ok(aiCalls.length === 1 && aiCalls[0].url === "https://api.groq.com/openai/v1/chat/completions" && aiCalls[0].body.model === "openai/gpt-oss-120b", "Groq (gpt-oss-120b) is the default");
ok(aiCalls[0].body.reasoning_effort === "low", "it thinks briefly, so answers come fast");
ok(aiCalls[0].headers.authorization === "Bearer test-ai-key", "the key goes in the header, nowhere else");
ok(/You are Emery/.test(aiCalls[0].body.messages[0].content) && /Reply in English/.test(aiCalls[0].body.messages[0].content), "Emery's brief, in the person's language");
ok(sent.some((x) => x.method === "sendChatAction"), "shows 'typing…' while thinking");
ok(/220 ohm/.test(last().text) && !/PROJECTS/.test(last().text), "the answer is sent, without the PROJECTS line");
ok(buttons(last())[0]?.url.includes("p=traffic_light"), "the PROJECTS line became a project button");
aiReply = "Yes: the same LED, pin 13.";
await post(msg("and faster?"));
const hist = aiCalls[1].body.messages.map((m) => m.role).join(",");
ok(hist === "system,user,assistant,user", `remembers the conversation (${hist})`);
await post(msg("/new"));
await post(msg("new topic"));
ok(aiCalls[2].body.messages.length === 2, "/new forgets the conversation");
await post(msg("one more"));
ok(aiCalls.length === 3 && /questions/.test(last().text) && /tomorrow/.test(last().text), "daily limit (3): the 4th question waits for tomorrow, no AI call");
ok(JSON.parse(kv.get("chat:42")).n === 3, "/new did not reset the daily count");
kv.delete("chat:42");
aiFail = 429; await post(msg("hello")); aiFail = 0;
ok(/overloaded/.test(last().text), "AI busy or down → a kind 'try again', never an error");
aiReply = ("A long paragraph. ".repeat(120) + "\n\n").repeat(3);
await post(msg("tell me everything"));
const longs = sent.slice(-3).filter((x) => x.method === "sendMessage");
ok(longs.length >= 2 && longs.every((x) => x.body.text.length <= 4096), `a long answer is cut into Telegram-sized messages (${longs.length})`);
kv.delete("chat:42"); aiReply = "Bonjour !";
Object.assign(env, { AI_PROVIDER: "gemini" });
await post(msg("salut", "fr"));
let c = aiCalls[aiCalls.length - 1];
ok(c.url.includes("generativelanguage.googleapis.com") && c.headers["x-goog-api-key"] === "test-ai-key" && /Reply in French/.test(c.body.systemInstruction.parts[0].text), "switch to Gemini with one setting");
ok(last().text === "Bonjour !", "Gemini's answer is read");
kv.delete("chat:42");
Object.assign(env, { AI_PROVIDER: "anthropic" });
await post(msg("hi"));
c = aiCalls[aiCalls.length - 1];
ok(c.url === "https://api.anthropic.com/v1/messages" && c.headers["x-api-key"] === "test-ai-key" && c.body.model === "claude-haiku-4-5", "switch to Claude with one setting");
Object.assign(env, { AI_PROVIDER: "openai", AI_MODEL: "my-model" });
kv.delete("chat:42");
await post(msg("hi"));
c = aiCalls[aiCalls.length - 1];
ok(c.url === "https://api.openai.com/v1/chat/completions" && c.body.model === "my-model", "OpenAI, and AI_MODEL picks the model");


console.log("— Emery Lab's chat on the website —");
Object.assign(env, { AI_PROVIDER: "groq", AI_MODEL: "", AI_LAB_DAILY: "2", LAB_URL: "https://emery-lab.netlify.app/" });
const lab = (prompt, origin = "https://emery-lab.netlify.app", ip = "1.2.3.4") => worker.fetch(new Request("https://bot.example/lab", { method: "POST", headers: { origin, "content-type": "application/json", "cf-connecting-ip": ip }, body: JSON.stringify({ prompt }) }), env);
aiReply = '{"answer": "Your LED needs a resistor."}';
let res = await lab("why is my LED off?");
let out = await res.json();
ok(res.status === 200 && out.text === aiReply, "the lab gets Emery's answer");
ok(res.headers.get("access-control-allow-origin") === "https://emery-lab.netlify.app", "only the lab's site may read it (CORS)");
ok(aiCalls[aiCalls.length - 1].body.messages[1].content === "why is my LED off?" && /Emery Lab/.test(aiCalls[aiCalls.length - 1].body.messages[0].content), "the lab's own question and format go to the AI");
ok((await lab("hi", "https://evil.example")).status === 403, "another website is refused");
const pre = await worker.fetch(new Request("https://bot.example/lab", { method: "OPTIONS", headers: { origin: "https://emery-lab.netlify.app" } }), env);
ok(pre.status === 204, "the browser's pre-check passes");
await lab("two");
const before = aiCalls.length;
res = await lab("three");
ok(res.status === 429 && (await res.json()).limit === 2 && aiCalls.length === before, "daily limit per person (2): the 3rd waits, no AI call");
ok((await lab("other person", undefined, "5.6.7.8")).status === 200, "another person still has their questions");
aiFail = 429; res = await lab("busy?", undefined, "9.9.9.9"); aiFail = 0;
ok(res.status === 503 && (await res.json()).error === "busy", "AI busy → 'busy', never a crash");
console.log("— the PC app without its own key —");
const app = (body, ip = "7.7.7.7") => worker.fetch(new Request("https://bot.example/app", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip }, body: JSON.stringify(body) }), env);
aiReply = "Hi from Emery";
res = await app({ prompt: "and in French?", history: [{ role: "user", content: "say hi" }, { role: "assistant", content: "hi" }, { role: "system", content: "evil" }], json: true });
out = await res.json();
c = aiCalls[aiCalls.length - 1];
ok(res.status === 200 && out.text === "Hi from Emery", "the app gets an answer without an Origin (it isn't a browser)");
ok(c.body.messages.map((m) => m.role).join(",") === "system,user,assistant,user", "the conversation comes along; a fake 'system' turn is dropped");
ok(/desktop app/.test(c.body.messages[0].content) && /JSON only/.test(c.body.messages[0].content), "the app's own brief, and 'JSON only' when asked");
await app({ prompt: "2" }); 
res = await app({ prompt: "3" });
ok(res.status === 429, "the app shares the same daily limit per person (2)");
delete env.AI_KEY;
ok((await lab("no key", undefined, "8.8.8.8")).status === 503, "no AI key → 'off'");

console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
