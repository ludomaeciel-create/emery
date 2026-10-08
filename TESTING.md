# Before launch: test everything

Tick each line once it works on a real PC. Anything that fails: screenshot it
and send it with what you did.

## Already confirmed working
- [x] Emery builds and starts, always on top
- [x] Gemini chat, "Look at my screen"
- [x] Gemini CLI hooks, and the CLI running on Flash-Lite
- [x] Dropping a picture; "click to choose a file"
- [x] Telegram both ways (status, questions, notes)

## Coding helper
- [ ] Claude Code hooks: Settings → Install hooks, then run Claude Code (dot turns green)
- [ ] An agent command fails → Emery explains the error
- [ ] "Fix it" sends the fix back to Claude Code and to Gemini CLI
- [ ] Allow / Deny a permission on the island, and from Telegram
- [ ] Gemini CLI key box in Settings (separate key from the chat)
- [ ] Dropping a PDF from File Explorer (known problem — click to choose works)

## Safety net (danger meter, secret guard, undo)
- [ ] Approval card shows 🟢 / 🟠 / 🔴 with one plain line, on the island and on Telegram
- [ ] Ask the agent to run `rm -rf build` → paused, reason shown, you decide
- [ ] Put a fake key `AIza…` in a file, ask the agent to commit → paused with the file name
- [ ] A `.env` not in .gitignore → paused before commit
- [ ] Gemini CLI: paused step → "Allow once" → agent retries and it goes through
- [ ] Ask the agent to change files → finished card shows "↩ Undo (n files)" → click twice → files back
- [ ] "Redo" brings the agent's version back
- [ ] Settings → Safety net → recent snapshots → Restore
- [ ] Your own git (git status / git log) is unchanged after undo

## Teacher (level, recap, stuck detector)
- [ ] Settings → Safety net → "Explain things for": Beginner / Student / Developer — explanations change
- [ ] After an agent finishes: "💡 What happened?" → plain recap with the real changes, file by file
- [ ] Make the agent fail the same way 3 times → "🌀 seems stuck" card (and Telegram when away)
- [ ] "💡 Find a way out" → root cause + new approach → "Fix it" sends it to the agent

## Error journal and quiz
- [ ] An agent step fails → explained → Settings → Error journal lists it
- [ ] The agent fixes it → the journal shows "✓ fixed by: …"
- [ ] The same (or a similar) error later, even in another project → "📓 You've seen this error before" + what fixed it
- [ ] Finished card → "🧠 Quiz me" → 3 questions on what was built → score saved in the journal stats
- [ ] Settings → Error journal → Clear the journal (two clicks)

## Prompt coach and project map
- [ ] Ask the agent just "fix it" → "💬 A tip for your request" card (not shown for Developer level)
- [ ] "✍️ Help me say it better" → clearer request in the chat → "Send it to Claude Code" → the agent follows it
- [ ] Settings → Safety net → turn the tips off
- [ ] Chat → 🗺 → explains the project the agent works in (or asks you to pick a folder)
- [ ] Try 🗺 on an Arduino / PlatformIO folder: it reads the .ino sketch

## Arduino & robotics
- [ ] Plug in an Arduino → "🔌 Arduino Uno plugged in on COM5" (try a clone and an ESP32 too)
- [ ] A clone with no driver → "⚠️ … no working driver" card
- [ ] Settings → Arduino & robotics lists the boards plugged in
- [ ] Arduino IDE upload with the Serial Monitor open → "Look at my screen" → explains the port is busy
- [ ] A missing library / missing ; / ESP32 "Wrong boot mode" → the explanation gives the real fix
- [ ] Ask an agent to compile/upload with arduino-cli or PlatformIO and fail → hardware-aware explanation

## Project Builder (tray → "Build a project…", 🛠 in the chat, or Settings → Arduino)
- [ ] Write a goal + add 2–3 photos of real parts (drag them in, or "Add a photo") → Emery names what it sees
- [ ] It asks questions if needed, then shows the plan: safety box first, parts (🛒 = to buy), wiring diagram, steps, code
- [ ] Tick the steps; "Save & open in Arduino IDE" → the sketch opens; "Show folder" → Documents\Emery Projects
- [ ] Wire it, add a photo of the breadboard → "Check my wiring" → it says what is right and what to move
- [ ] Try in another language (French / Arabic) — the plan comes back in that language
- [ ] Ask for something with wall power (230 V) → Emery refuses the wiring and explains why

## Voice and shortcuts
- [ ] Ctrl+Alt+Space opens and closes the chat
- [ ] Ctrl+Alt+V: "open YouTube and play lofi", "find my CV", "take a note …"
- [ ] Ctrl+Alt+D dictation: types where the cursor is; "… make it shorter" at the end
- [ ] Changing a shortcut in Settings

## Everyday actions (preview card first)
- [ ] Contacts: add Mum with phone (+country code) and email
- [ ] "Write to Mum that I'm late" → card → Shorter / More polite → Open in WhatsApp
- [ ] Email: Settings → Email (Gmail app password) → "Send me a test"
- [ ] "Email Ana that …" → Send (real send) and "Open in mail app"
- [ ] "Call Ana" → Phone Link places the call (Android, then iPhone)
- [ ] "Add dentist Friday at 3" → Google Calendar opens filled in
- [ ] "Remind me in 2 minutes to drink water" → shows on Emery, "Got it" closes it
- [ ] Reminder while away → arrives on Telegram

## WhatsApp messages
- [ ] Settings → WhatsApp messages → Watch + Allow in Windows (biggest unknown)
- [ ] A message from Mum shows on Emery while working in VS Code
- [ ] 🎤 Reply (or Ctrl+Alt+V) with "Send right away" OFF → written, you press Enter
- [ ] Same with "Send right away" ON → sent, "✓ Sent to Mum"
- [ ] Away from the PC → message arrives on Telegram → Telegram "Reply" answers it
- [ ] "reply to Mum: …" and "reply: …" from Telegram
- [ ] Telegram "alerts on / away / off"

## Look and feel
- [ ] The 5 languages (Settings → Language), Arabic right-to-left
- [ ] Wardrobe: colours and outfits, "auto" by season
- [ ] Opening: ink puff, glow ripples and bubbles in Emery's colour (no white flash) — try 2 colours
- [ ] Dropping a file: Emery floats under it, then jets up head first with a bubble trail, hugs it, drifts down, swims along the bar
- [ ] OpenAI as chat provider (needs an OpenAI key)
- [ ] Notion pill (Integrations → Notion, page shared with the integration)

## Still to build before launch
- [ ] Installer, auto-update, welcome screen
- [ ] Reddit (after the questions about how clients use it)
- [ ] Danger guard, error journal, voice auto-stop
- [ ] Emery Plus (paid tier through our own server — never ship our API keys)
