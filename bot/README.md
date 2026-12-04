# Emery Lab on Telegram

A Telegram bot for students who only have a phone. First version, with no AI yet:

- **/start**: a welcome, with buttons to open the lab, see the projects, or change the language.
- **/projects**: all 27 ready projects. Each button opens that project in Emery Lab, in the student's language.
- **Any text**: finds the matching projects. "robot car", "voiture robot" and "gari roboti" all find the robot car.
- **A question or a photo**: the bot says honestly that this is coming soon.
- **A link that opens one project**: `https://t.me/<your bot>?start=p_robot_car`. A teacher can share it.

It speaks English, French and Kiswahili. It starts in the phone's language, and a student can change it with /language.

The bot is one file, `bot/worker.js`. It runs on a free Cloudflare Worker, which is always on, so your PC doesn't need to be.
It only talks to Telegram. It keeps no messages, and keeps nothing else except each student's chosen language (if you add the store in step 4).

## Set it up (about 15 minutes, once)

### 1. Create the bot in Telegram
1. In Telegram, open **@BotFather** and send `/newbot`.
2. Give it a name (for example `Emery Lab`) and a username ending in `bot` (for example `EmeryLabBot`).
3. BotFather gives you a **token** like `123456:ABC-...`. Keep it secret. Anyone with it controls the bot.

### 2. Create the Worker
1. Sign up (free) at <https://dash.cloudflare.com>.
2. Go to **Workers & Pages** → **Create** → **Create Worker** (the "Hello World" one). Name it `emery-bot`, then **Deploy**.
3. Click **Edit code**. Delete everything, then paste the whole of `bot/worker.js`. Click **Deploy**.

### 3. Add its settings
In the Worker, go to **Settings** → **Variables and Secrets** and add:

| Name | Type | Value |
|---|---|---|
| `BOT_TOKEN` | Secret | the token from BotFather |
| `SETUP_KEY` | Secret | a long random word you make up: 20+ letters and digits, no spaces |
| `LAB_URL` | Text | your Emery Lab web address, for example `https://emery-lab.netlify.app/` |

Deploy again.

### 4. (Optional) Remember each student's language
**Storage & Databases** → **KV** → create a namespace `emery-bot-users`.
Then in the Worker: **Settings** → **Bindings** → **Add** → **KV namespace**. Name it `USERS` and pick `emery-bot-users`.
Without this, the bot uses the phone's language each time.

### 5. Connect it to Telegram
Open this address in your browser once (use your Worker's address and your `SETUP_KEY`):

```
https://emery-bot.<your-name>.workers.dev/setup?key=<SETUP_KEY>
```

It should say `Webhook: OK` and `Commands … OK`. Now send `/start` to your bot.

### 6. Update the lab on Netlify
The project buttons open `LAB_URL?p=robot_car&lang=fr`. Only the new version of the lab understands that, so rebuild it and upload it again:

```
npm run lab:web
```

Then upload the `dist-web` folder to Netlify, the same way as before.

## Change the bot later
Edit `bot/worker.src.js`, never `worker.js`. Then run:

```
npm run bot:build      # makes bot/worker.js (with the project list from the lab)
node bot/test.mjs      # checks it with a pretend Telegram
```

Paste the new `worker.js` into the Worker and deploy. You don't need to do step 5 again.

## Give the bot a brain (AI answers)

With an AI key, Emery answers any question on Telegram, remembers the last few
messages of each person, and adds buttons for the matching Lab projects.
Without one, the bot keeps working as before (it only finds projects).

### 1. Get a free Groq key
1. Sign up at <https://console.groq.com> (free, no card).
2. **API Keys** → **Create API Key**. Copy it. Never paste it in a chat or in the code.

Why Groq first: its free plan does not use your messages to train its AI. Gemini's
free plan does, and people at Google may read them: not good for a bot that children use.

### 2. Add it to the Worker
**Settings** → **Variables and Secrets** → **Add**:

| Name | Type | Value |
|---|---|---|
| `AI_KEY` | **Secret** | the Groq key |
| `AI_DAILY` | Text (optional) | questions per person per day. Default `30` |

The KV store from step 4 above (`USERS`) is **needed** for the brain: it holds each
person's daily count and their last few messages (deleted after 7 days).

### 3. Paste the new code
Paste the new `bot/worker.js` into the Worker and **Deploy**. Then open the setup
link once more (step 5): it adds the new `/new` command to the menu.

### Limits of the free plan
Groq's free plan allows about 1,000 requests and 200,000 words-pieces (tokens) a day
for the whole bot. One answer uses roughly 1,000–2,000 tokens, so expect around
**100–200 answers a day** in total. When the day's quota is used up, the bot says
"try again in a minute" and still shows the projects. Check your real numbers in the
Groq console under **Limits**.

### Switch to a paid AI later (one setting)

| `AI_PROVIDER` | `AI_KEY` from | Default `AI_MODEL` |
|---|---|---|
| `groq` (default) | console.groq.com | `openai/gpt-oss-120b` |
| `anthropic` (Claude) | console.anthropic.com | `claude-haiku-4-5` |
| `openai` | platform.openai.com | `gpt-4o-mini` |
| `gemini` | aistudio.google.com | `gemini-flash-latest` |

Change `AI_PROVIDER` and `AI_KEY`, deploy, done. Model names change: if the provider
says a model is unknown, set `AI_MODEL` to a current name from its website.
With a paid key, also set a **monthly spending limit** in that provider's console.
