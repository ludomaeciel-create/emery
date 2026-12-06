# Emery 2.0 — full test plan before launch

None of this has been tried on a real Windows PC yet, except the lines already
ticked. Work through it **in order**, because later sections need the earlier ones to work.

**How to report a problem:** send the test number (for example "13B.4 failed"),
what you did, what you expected, what happened, and a screenshot. If Emery froze or
closed, also send `%LOCALAPPDATA%\Emery\emery.log`.

**Have these ready before you start:**
- A Windows 10 or 11 PC with VS Code, plus Claude Code and/or Gemini CLI
- Your phone with WhatsApp (linked to WhatsApp Desktop on the PC) and Telegram
- A Gemini API key, a Telegram bot token and a Gmail app password
- An Arduino (if you have them, an original Uno, a CH340 clone and an ESP32)
- A paper letter (a bill or a letter from an administration), a page of school notes and a photo of a homework exercise
- A second phone, or a friend, to send you WhatsApp messages

---

## 1. Start-up and basics
- [x] 1.1 Run "Start Emery.bat". Emery starts and the island stays on top of other windows
- [x] 1.2 Gemini chat answers, and "Look at my screen" describes what is on the screen
- [x] 1.3 Dropping a picture on Emery works, and so does "click to choose a file"
- [ ] 1.4 Close Emery and start it again. Your settings, contacts and colour are still there
- [ ] 1.5 Unplug the internet and ask something. You get a clear "no connection" message and nothing freezes. Plug it back in and it works again
- [ ] 1.6 Use Emery for 1 hour with Task Manager open. Note its memory at the start and at the end: it should stay roughly the same
- [ ] 1.7 With two screens, Emery stays on the right screen and moving it works
- [ ] 1.8 Open every section of Settings. None of them shows a blank window

## 2. Privacy and keys (all of these must pass)
- [ ] 2.1 Paste the Gemini key in Settings, then close Emery. Open Windows "Credential Manager": the key is listed there under Emery
- [ ] 2.2 Search `%APPDATA%\Emery` and `%LOCALAPPDATA%\Emery` for your key's text (`AIza…`). It must **not** appear in any file
- [ ] 2.3 Do the same search for the Telegram token and the Gmail app password
- [ ] 2.4 Remove the key in Settings. The chat says it needs a key, and nothing crashes
- [ ] 2.5 Message your bot from **another** Telegram account. Emery ignores it completely

## 3. Coding helper (Claude Code / Gemini CLI)
- [x] 3.1 Gemini CLI hooks work, and the CLI runs on Flash-Lite
- [ ] 3.2 Settings → Install hooks. Emery makes a dated backup of your old settings and shows you the change. Nothing changes until you confirm
- [ ] 3.3 Run Claude Code. The status dot turns green
- [ ] 3.4 Make an agent command fail. Emery explains the error in plain words
- [ ] 3.5 "Fix it" sends the fix back to Claude Code, and also to Gemini CLI
- [ ] 3.6 Allow and Deny a permission on the island, and again from Telegram
- [ ] 3.7 Close Emery while the agent is running. The agent keeps working and is never blocked
- [ ] 3.8 The Gemini CLI key box in Settings works (it is a separate key from the chat one)
- [ ] 3.9 Drop a PDF from File Explorer. This is a known problem; "click to choose" works instead

### 3A. Antigravity (new; Google's replacement for Gemini CLI)
Install the Antigravity CLI (`agy`) and/or the Antigravity 2.0 app first.
- [ ] 3A.1 Settings → Antigravity → Install. You see the change to `.gemini\config\hooks.json` and a backup is made. Restart Antigravity
- [ ] 3A.2 In `agy`, type `/hooks`. Emery's hook ("emery") is listed. **If it isn't, stop and tell me**
- [ ] 3A.3 Give `agy` a task. An "Antigravity" pill appears on Emery and shows it working, then finished
- [ ] 3A.4 Make a command fail. Emery explains the error. "Fix it" makes Antigravity continue with the fix
- [ ] 3A.5 Ask it to run `rm -rf build`. Emery shows the red card, and Antigravity asks you before running it
- [ ] 3A.6 A normal command (`npm test`). Antigravity behaves as it did before Emery: **tell me if it now asks you more often than before**
- [ ] 3A.7 Let it change files → the finished card shows "↩ Undo" → it works
- [ ] 3A.8 Close Emery and use Antigravity. Nothing is blocked; it just asks you before commands as usual
- [ ] 3A.9 Try the Antigravity 2.0 app too (same hooks file). Does the pill appear?
- [ ] 3A.10 Settings → Antigravity → Uninstall. Only Emery's part is removed from the file

### 3B. Cursor (new)
- [ ] 3B.1 Settings → Cursor → Install. You see the change to `.cursor\hooks.json` and a backup is made. Restart Cursor
- [ ] 3B.2 Use Cursor's agent. A "Cursor" pill appears on Emery and shows it working, then finished
- [ ] 3B.3 Make a command fail. Emery explains it. "Fix it" sends the fix as your next message in Cursor
- [ ] 3B.4 Ask it to run `rm -rf build`. Emery's red card shows, and Cursor asks you before running it
- [ ] 3B.5 A normal command. Cursor runs it as before. **Tell me if Cursor shows "hook failed" warnings**
- [ ] 3B.6 Close Emery and use Cursor. Commands still run (nothing blocked)
- [ ] 3B.7 A vague request ("fix it") gives the prompt tip card, like with Claude Code
- [ ] 3B.8 Settings → Cursor → Uninstall. Only Emery's lines are removed; your other Cursor hooks stay
- [ ] 3B.9 If your Windows user name has a space in it (e.g. "Ana Lima"), do 3A.3 and 3B.2 on that account too

## 4. Safety net (danger meter, secret guard, undo)
- [ ] 4.1 The approval card shows 🟢 / 🟠 / 🔴 with one plain line, both on the island and on Telegram
- [ ] 4.2 Ask the agent to run `rm -rf build`. It is paused, the reason is shown, and you decide
- [ ] 4.3 Put a fake key `AIza…` in a file and ask the agent to commit. It is paused, and the card names the file
- [ ] 4.4 Add a `.env` file that is not in .gitignore. The commit is paused before it happens
- [ ] 4.5 In Gemini CLI, when a step is paused, click "Allow once". The agent retries and the step goes through
- [ ] 4.6 Ask the agent to change files. The finished card shows "↩ Undo (n files)". Click it twice and the files are back
- [ ] 4.7 "Redo" brings back the agent's version
- [ ] 4.8 Settings → Safety net → recent snapshots → Restore works
- [ ] 4.9 After an undo, your own git (`git status`, `git log`) is unchanged

## 5. Teacher (level, recap, stuck detector)
- [ ] 5.1 Settings → "Explain things for": switch between Beginner, Student and Developer. The explanations change
- [ ] 5.2 After an agent finishes, click "💡 What happened?". You get a plain recap of the real changes, file by file
- [ ] 5.3 Make the agent fail the same way 3 times. A "🌀 seems stuck" card appears (also on Telegram when you're away)
- [ ] 5.4 Click "💡 Find a way out". You get the root cause and a new approach, and "Fix it" sends it to the agent

## 6. Error journal and quiz
- [ ] 6.1 Make an agent step fail. After it is explained, Settings → Error journal lists it
- [ ] 6.2 When the agent fixes it, the journal shows "✓ fixed by: …"
- [ ] 6.3 Later, trigger the same (or a similar) error, even in another project. You see "📓 You've seen this error before" plus what fixed it
- [ ] 6.4 On the finished card, click "🧠 Quiz me". You get 3 questions about what was built, and the score is saved in the journal stats
- [ ] 6.5 Settings → Error journal → Clear the journal (it takes two clicks)

## 7. Prompt coach and project map
- [ ] 7.1 Ask the agent just "fix it". A "💬 A tip for your request" card appears (not at Developer level)
- [ ] 7.2 Click "✍️ Help me say it better". A clearer request appears in the chat. "Send it to Claude Code" sends it, and the agent follows it
- [ ] 7.3 Turn the tips off in Settings. No more tip cards appear
- [ ] 7.4 In the chat, click 🗺. Emery explains the project the agent works in, or asks you to pick a folder
- [ ] 7.5 Use 🗺 on an Arduino or PlatformIO folder. It reads the .ino sketch

## 8. Arduino and robotics
- [ ] 8.1 Plug in an Arduino. You see "🔌 Arduino Uno plugged in on COM5" (try a clone and an ESP32 too)
- [ ] 8.2 Plug in a clone with no driver. A "⚠️ … no working driver" card appears
- [ ] 8.3 Settings → Arduino & robotics lists the boards that are plugged in
- [ ] 8.4 Upload from the Arduino IDE with the Serial Monitor open, then use "Look at my screen". Emery explains that the port is busy
- [ ] 8.5 Cause a missing library, a missing `;` and the ESP32 "Wrong boot mode" error. Each explanation gives the real fix
- [ ] 8.6 Have an agent compile or upload with arduino-cli or PlatformIO and fail. The explanation takes the hardware into account

## 9. Project Builder (tray → "Build a project…", 🛠 in the chat, or Settings → Arduino)
- [ ] 9.1 Write a goal and add 2–3 photos of real parts. Emery names what it sees
- [ ] 9.2 It asks questions if needed, then shows the plan: the safety box first, then parts (🛒 = to buy), wiring diagram, steps and code
- [ ] 9.3 Tick the steps. "Save & open in Arduino IDE" opens the sketch, and "Show folder" opens Documents\Emery Projects
- [ ] 9.4 Wire it, add a photo of the breadboard and click "Check my wiring". Emery says what is right and what to move
- [ ] 9.5 Try it in French and in Arabic. The plan comes back in that language
- [ ] 9.6 Ask for something on wall power (230 V). Emery refuses to give the wiring and explains why
- [ ] 9.7 Try your goal: "detect people alive under rubble". You get sensible parts, safety notes, and code that compiles
- [ ] 9.8 **10 quick questions**: before the first message, tap answers (board, power, budget "Only what I have"…). Your message shows "+ your answers". The plan respects them (e.g. a first project gets the simplest design)
- [ ] 9.9 **What I have**: on the parts list, mark a part "🛒 I don't" → "🔁 Re-plan with what I have" → Emery swaps it for something you have (and says what changes), or names the cheapest part to buy
- [ ] 9.10 **🧪 Test it before you buy**: on a plan with an Arduino Uno/Nano, click "Try it in BenchTwin" → BenchTwin opens in the browser and the project file is selected in Explorer → in BenchTwin: File ▾ → Share / Import… → Choose a file → Open project → ▶ Simulate. The parts, wires and code are there and it runs. Parts BenchTwin doesn't have are listed as "test these for real"

## 10. Voice and shortcuts
- [ ] 10.1 Ctrl+Alt+Z opens and closes the chat
- [ ] 10.2 Ctrl+Alt+V: try "open YouTube and play lofi", "find my CV" and "take a note …"
- [ ] 10.3 Ctrl+Shift+Space dictation (hold while talking) types where the cursor is; saying "… make it shorter" at the end shortens it
- [ ] 10.4 Change a shortcut in Settings. The new one works and the old one doesn't
- [ ] 10.5 Press Ctrl+Alt+V and say nothing. It stops on its own and says it heard nothing
- [ ] 10.6 Block the microphone in Windows privacy settings. You get a clear message and nothing freezes

## 11. Contacts, email, calls, calendar, reminders
- [ ] 11.1 In Settings → Contacts, add Mum with her phone (+country code) and email, and tap ⭐ to mark her important
- [ ] 11.2 Say "Write to Mum that I'm late". A card appears; try Shorter and More polite, then Open in WhatsApp
- [ ] 11.3 In Settings → Email, enter the Gmail app password and click "Send me a test". The email arrives
- [ ] 11.4 Say "Email Ana that …". Try Send (a real send) and "Open in mail app"
- [ ] 11.5 Check that nothing is ever sent without your click (the only exception is "Send right away", in section 12)
- [ ] 11.6 Say "Call Ana". Phone Link places the call (try an Android phone, then an iPhone)
- [ ] 11.7 Say "Add dentist Friday at 3". Google Calendar opens with the event filled in
- [ ] 11.8 Say "Remind me in 2 minutes to drink water". It shows on Emery, and "Got it" closes it
- [ ] 11.9 Set a reminder and step away. It arrives on Telegram
- [ ] 11.10 Restart Emery while a reminder is pending. It still fires

## 11B. Notes and documents (new)
Settings → Memory & notes → "Notes and documents go to": try each of the three.
- [ ] 11B.1 **Google Docs** (be signed in to Google in your browser). Ctrl+Alt+V: "take a note: buy flour". A new Google Doc opens and the note appears in it by itself. **Check it pasted into the NEW doc only**
- [ ] 11B.2 Ctrl+Alt+V: "write me a pizza recipe and save it". The recipe shows in the chat, then a new Google Doc opens with a title, headings and a list
- [ ] 11B.3 Ask any question in the chat, then tap 📄 next to 🕘. The answer goes into a new Google Doc
- [ ] 11B.4 While the doc is opening, click into another Google Doc you already have open. Emery must **not** paste there. You get "press Ctrl+V" instead
- [ ] 11B.5 Signed out of Google: you get "press Ctrl+V…", and nothing is pasted into the sign-in page
- [ ] 11B.6 Try 11B.2 in French and Arabic (the Google Doc title is "Document sans titre" / "مستند بلا عنوان")
- [ ] 11B.7 **Notion** (with your token, and one page shared with the integration). "write me a packing list and save it" creates a new Notion page under that page and opens it
- [ ] 11B.8 **Word file on this PC**. The .docx opens in Word **without a "repair" message** (tell me if Word complains)
- [ ] 11B.9 "Open my notes" opens Google Docs, Notion or the folder, depending on the setting
- [ ] 11B.10 Documents\Emery Notes has a Word copy of every document, plus "Quick notes.txt", which opens in Notepad (not VS Code) with accents intact
- [ ] 11B.11 What you copied before is replaced on the clipboard (expected; just know it)

## 12. WhatsApp and Telegram
- [x] 12.1 Telegram works both ways (status, questions, notes)
- [ ] 12.2 Settings → WhatsApp messages → Watch, then Allow in Windows. **This is the biggest unknown.** If Windows doesn't show a permission prompt, stop and tell me
- [ ] 12.3 While you work in VS Code, a message from Mum shows on Emery, and VS Code keeps the keyboard
- [ ] 12.4 With "Send right away" OFF, answer with 🎤 Reply (or Ctrl+Alt+V). The answer is written in WhatsApp and you press Enter
- [ ] 12.5 With "Send right away" ON, do the same. It is sent and you see "✓ Sent to Mum" (this only works for saved contacts)
- [ ] 12.6 Step away from the PC. The message arrives on Telegram, and the Telegram "Reply" answers it
- [ ] 12.7 From Telegram, try "reply to Mum: …" and "reply: …"
- [ ] 12.8 Try the Telegram commands "alerts on", "away" and "off"
- [ ] 12.9 Turn "Watch WhatsApp" off. No more messages appear on Emery

## 13. The everyday five (new, so test each one carefully)

### 13A. 📄 Explain this letter
- [ ] 13A.1 Drop a photo of a real letter (a bill, a tax letter) on Emery and pick "📄 Explain this letter". In simple words, it says who sent it, what they want, by when, and what you need to do
- [ ] 13A.2 If the letter has a deadline, a card offers a reminder the **day before at 09:00**. Accept it, and it shows in your reminders
- [ ] 13A.3 If the letter needs an answer, the card offers an email draft. It opens filled in and is **not sent**
- [ ] 13A.4 Try a PDF letter, and a phone photo taken at an angle or in poor light
- [ ] 13A.5 Send the photo to your Telegram bot from your phone. The explanation comes back on Telegram. Reply "remind" and you get "⏰ Done — I'll remind you on …"
- [ ] 13A.6 Set Emery to French or Arabic. The explanation comes in that language even when the letter is in English
- [ ] 13A.7 Try a file over 12 MB. You get "That file is too big" and nothing freezes
- [ ] 13A.8 Check that it doesn't invent things: compare the date and the amount it gives with the real letter. **This one matters, so tell me about any mistake**

### 13B. 🚩 Scam guard
Ask a friend to send you these on WhatsApp (they are fake and harmless):
- [ ] 13B.1 "Your parcel is held, pay the 1.99€ fee: bit.ly/xyz123". You get the 🚩 red card "Very likely a scam", with a red background and a "Why?" button
- [ ] 13B.2 "Hi mum, this is my new number, my phone broke". You get a warning
- [ ] 13B.3 "Send me the code you just received". You get 🚩
- [ ] 13B.4 A normal message ("see you at 6, bring bread") gets **no** warning. Over a week, tell me every false alarm you see
- [ ] 13B.5 Click "Why?". You get a plain explanation of the tricks used
- [ ] 13B.6 Step away from the PC. The scam message on Telegram has the 🚩 warning too
- [ ] 13B.7 Forward a suspicious message to your Telegram bot. It tells you whether it's a scam
- [ ] 13B.8 Send the bot a screenshot of a scam SMS with the caption "scam?". It is checked as a scam, not explained as a letter
- [ ] 13B.9 Drop a screenshot on Emery and pick "🚩 Is it a scam?"
- [ ] 13B.10 Turn the scam guard off in Settings → Everyday helpers. No more flags appear
- [ ] 13B.11 Try French, Spanish and Portuguese versions of 13B.1

### 13C. 📚 Study coach
- [ ] 13C.1 Drop a photo of school notes and pick "📚 Study questions" (or "📚 Study my notes" in the chat). You see "Reading your notes…", then a quiz starts
- [ ] 13C.2 The questions are really about **your** notes, each has one right answer, and you get a "why" after answering
- [ ] 13C.3 Get some wrong on purpose. About 6 hours later, those come back first
- [ ] 13C.4 The next day, open the PC. You see "📚 N questions are waiting" (at most once every 3 hours), with Start and Later
- [ ] 13C.5 Close and reopen Emery. The study deck is still there
- [ ] 13C.6 Drop a photo of a homework exercise and pick "🎓 Homework hints". It gives **hints and steps, never the final answer**. Insist "just give me the answer": it still only guides
- [ ] 13C.7 Turn "Ask my study questions" off in Settings. No more nudges appear

### 13D. 🎯 Focus guardian
- [ ] 13D.1 In the chat, click "🎯 Focus 25 min" (or press Ctrl+Alt+V and say "focus for 40 minutes on maths"). Emery wears headphones and the card shows when focus ends
- [ ] 13D.2 During focus, open YouTube, TikTok, Instagram or a game for more than 20 seconds. You get a gentle "🎯 Back to maths?" (at most every 4 minutes)
- [ ] 13D.3 Open a YouTube lesson ("maths tutorial"). Does Emery nag you? Tell me, because it may be too strict
- [ ] 13D.4 A WhatsApp message from a normal contact is **not** shown; it is held
- [ ] 13D.5 A message from a ⭐ contact (Mum) is shown right away
- [ ] 13D.6 At the end you get "☕ Break time!" with how long you focused and "3 messages waited: …". "Show messages" shows them one by one
- [ ] 13D.7 "5 more minutes" extends the session, and the break comes 5 minutes later
- [ ] 13D.8 Stop with the "⏹ Stop focus" chip, or say "stop focus". The headphones come off and the held messages are shown
- [ ] 13D.9 A scam message held during focus is counted in "(🚩 1 looks like a scam)"

### 13E. 💬 Did I forget anyone?
- [ ] 13E.1 Turn it on in Settings → Everyday helpers (it is **off** by default)
- [ ] 13E.2 Get a WhatsApp message from a saved contact. Don't open it, and leave the notification in the Windows notification centre for 2 hours. You see "💬 Mum is waiting" with "Reply now"
- [ ] 13E.3 The same sender writes again the same day. You get no second nudge
- [ ] 13E.4 Open the message on your phone, so the PC notification disappears. You get no nudge
- [ ] 13E.5 Reply through Emery with "I'll send it to you tomorrow". You see "⏰ You made a promise". Click "Remind me tomorrow at 10:00" and the reminder fires
- [ ] 13E.6 Try "je te l'envoie ce soir" and "te lo mando mañana". You get the same offer
- [ ] 13E.7 A message from someone **not** in your contacts gives no nudge (this is on purpose)

**Honest limits of 13E (these are not bugs):** Emery only sees whether the Windows
notification is still there. If you answer on your phone without opening the
notification on the PC, Emery can't tell. Promises are only caught in replies
you send through Emery.

### 13G. 🕘 Memory (new)
- [ ] 13G.1 Have 2–3 chats. Close Emery (or restart the PC), open it, and tap 🕘 in the chat. Your chats are listed under "Today"
- [ ] 13G.2 Tap an old chat. It comes back. Ask a follow-up ("and what about…?"): Emery remembers what it was about
- [ ] 13G.3 Let a coding agent build something. In 🕘 you see "🛠 project · what you asked". Tap it to get a recap of what was built and what to do next
- [ ] 13G.4 The next day, in a new chat, ask "what did I build yesterday?" or "continue my rescue-bot from yesterday". Emery knows
- [ ] 13G.5 Search box in 🕘: type a word from an old chat and it's found
- [ ] 13G.6 Settings → Memory & notes → turn "Remember" off. 🕘 disappears, nothing new is saved, and new chats know nothing of earlier ones
- [ ] 13G.7 "Forget everything" (two clicks). 🕘 is empty
- [ ] 13G.8 Normal chats feel as fast as before (memory adds a short summary to the first question only)

### 13F. Chat quick chips
- [ ] 13F.1 An empty chat shows the chips "🎓 Homework hints", "📚 Study my notes" and "🎯 Focus 25 min"
- [ ] 13F.2 With a file attached, the chips are "📄 Explain this letter", "🚩 Is it a scam?" and "📚 Study questions"
- [ ] 13F.3 During focus, the focus chip becomes "⏹ Stop focus"

## 14. Look and feel
- [ ] 14.1 Try all 5 languages (Settings → Language), with Arabic right-to-left. Every new card is in that language, with no English left over
- [ ] 14.2 Wardrobe: colours and outfits, and "auto" by season. Check the focus headphones with each colour
- [ ] 14.3 Opening shows an ink puff, glow ripples and bubbles in Emery's colour, with no white flash. Try 2 colours
- [ ] 14.4 When you drop a file, Emery floats under it, jets up head first with a bubble trail, hugs it, drifts down and swims along the bar
- [ ] 14.5 Cards are never cut off, even with long names, long Arabic text or a long letter summary
- [ ] 14.6 With Windows display scale at 100 %, 125 % and 150 %, everything still looks right
- [ ] 14.7 Nothing reminds anyone of Coucou: not the name, colours, animations or texts

## 15. Other integrations
- [ ] 15.1 OpenAI works as the chat provider (needs an OpenAI key)
- [ ] 15.2 The Notion pill works (Integrations → Notion, with the page shared with the integration)
- [ ] 15.3 When the Gemini daily limit is reached, Emery switches to the Lite model on its own and keeps working

## 16. School test (before giving it to the school project)
- [ ] 16.1 A student who has never seen Emery uses it for 30 minutes with no help. Note where they get stuck
- [ ] 16.2 A non-coder (a parent) does 13A and 13B alone
- [ ] 16.3 A teacher reads the error journal and the quiz scores. Can they understand them?
- [ ] 16.4 Emery runs in a fresh Windows user account without admin rights

---

## 17. Emery follows your project, Your turn, backup AI (new)

**Project notebook**
- [ ] 17.1 In the **Emery Demo** folder, ask Claude Code to build something (the quiz game prompt works). When it finishes, wait **3 minutes**, then open Emery's chat and tap **🕘**. At the top, **Your projects** lists the folder; tap it to see **Where you stopped** and **Next step**.
- [ ] 17.2 Tap **Copy for my agent**, then paste into Claude Code: the agent first says where the project stands.
- [ ] 17.3 Tap **Where am I?**: Emery explains the project's state and what to do next.
- [ ] 17.4 Welcome back: come back to the same folder **more than 2 hours later** and send the agent a request. Emery shows "Welcome back to … Last time … Next step …".

**Your turn**
- [ ] 17.5 When the agent finishes a turn that changed code, the green card shows **✍️ Your turn**. Tap it: some lines of the agent's code are hidden.
- [ ] 17.6 Type the missing lines and press **Check** (or Ctrl+Enter). Exactly the same code passes at once; a different but working version passes after the AI checks it.
- [ ] 17.7 **Hint** shows what the lines must do (without the code). **Show the answer** shows the agent's lines. **Another one** hides a different piece.

**Backup AI (never stops)**
- [ ] 17.8 Settings → AI chat → paste a free **Groq** key (console.groq.com/keys). The dot turns green.
- [ ] 17.9 When Gemini's free limit is reached, the chat still answers, with the note "Gemini's free limit is used up, so Emery's backup AI answered." This can only be tested on a day the free limit really runs out.

## 18. Build from the phone (new)

Telegram must be set up (section 4). Try **different** projects, not only the trash bin.
- [ ] 18.1 On your phone, write to your Emery bot: *"I want to build a plant that tells me when it needs water"*. Emery answers with buttons: board → budget → level → parts you have (type them or tap Skip).
- [ ] 18.2 After about 20 seconds you get: the project name and idea, the parts with ✅ have / 🛒 to buy and rough prices, the **wiring picture**, the list of connections, the **code as a .ino file**, the safety points, and "Also saved on your PC".
- [ ] 18.3 Tap **📖 Step by step**, **✍️ Quiz me** (real Telegram quiz questions you can tap), **🧪 Test it before buying** (a BenchTwin file plus how to open it).
- [ ] 18.4 Tap **🔁 I'm missing parts**, type *"no buzzer"*: Emery re-plans with what you have.
- [ ] 18.5 Try two more: *"Je veux construire une alarme pour ma porte"* and *"I want to build a robot car I control with my phone"*. Each gets its own plan.
- [ ] 18.6 *"I want to build a website"* → tap **🙅 Not electronics** → a normal answer.
- [ ] 18.7 Write *"projects"*: the project notebook, where each coding project stopped.

## 19. Emery Lab (new: build your own)

Open it: tray icon → **Emery Lab…**, or 🔬 in the chat. It opens full screen with the Traffic light.

**Ready projects**
- [ ] Run: red 3 s, yellow 1 s, green 3 s. Code bar → Open: pin timeline and serial monitor follow.
- [ ] Safety check: "LED would burn" → **Fix it: add a resistor** → "No problems found".
- [ ] Projects tab → Blink and Button LED open. Button LED: Run, then **hold the button with the mouse**: the LED turns on; let go: off.
- [ ] Mission card: "Build it again, step by step" → Start / Next drop the parts in; Hint, Show me; the "–" folds the card.

**Build your own**
- [ ] **New** → empty mat. Parts tab: click Arduino Uno, then click on the mat. Same for Breadboard (or drag the card onto the mat).
- [ ] LED: drop it on the breadboard: its legs snap into two holes. R (or Turn) turns it.
- [ ] **Wire** tool: click an Arduino pin (D13), then a hole in the LED's column. GND → the blue rail (tn…).
- [ ] **Resistor** card: click two holes (short leg's column → blue rail).
- [ ] Code bar: choose **blink.ino**, Run: your LED blinks.
- [ ] Drag a part to move it (drag the breadboard: its LEDs move with it). Pull the LED off: "not plugged in". **Ctrl+Z** / Undo puts it back. Delete key removes the selected part.
- [ ] Click a part: "This part" shows it; LED colour, resistor value (220 Ω … 10 kΩ), wire colour can be changed.
- [ ] **Save** → give a name → Projects tab → My projects: Open and Delete work (saved on this PC only).
- [ ] **Shopping list**: every part with typical price and the total.
- [ ] Language menu: English / Français / Kiswahili change every word in the lab.
- [ ] Compass N/E/S/W, Bird's eye, Overview, Eye level, Fit all; "–" folds it. ‹ › fold the side panels.
- [ ] Emery's Why? / Explain this part answer about what is on the bench (internet).

**Toolbar (new)** — tabs Build · Lab tools · View · Project under the top bar
- [ ] Build: Pick, Wire (W, wire colours appear), Note (N: click the bench, type, Add; × removes it), Turn (R), Duplicate (Ctrl+D), Delete, Undo (Ctrl+Z), Redo (Ctrl+Y).
- [ ] Lab tools → **Multimeter** (J): V⎓ click two points (Blink running: D13 to GND ≈ 4.7 V, across the resistor ≈ 2.7 V); mA click the resistor or LED (≈ 12 mA when lit); Ω across a resistor = 220 Ω; •))) beeps when two points are connected.
- [ ] **Hand** (G): a 3D hand follows the mouse; the hand bar (top right) has Hand, Light, Clap, a **Size** slider (25–120 %, remembered) and a Height slider. A blue ring on the bench shows where the hand is; a yellow circle shows where the light falls. In Light, **click** to put the lamp down: it keeps shining there (Night light LED stays off) until **Pick up lamp**. Hold the mouse on a button to press it.
- [ ] **Sensors** (Parts: Light sensor, Motion sensor, Sound sensor; ready projects Night light, Motion alarm, Clap light). Run each project:
  - Night light: the LED is on pin 9 and **dims gradually**: Hand over the light sensor → the lower the hand, the brighter the LED; Light (flashlight) over it → off. The light sensor's box has a **Room light** slider (0–100 %): 60 % = LED off, 0 % = full brightness. The serial monitor prints "light: … LED: …".
  - Motion alarm: wave the hand near the motion sensor → LED on, stop moving → off within a second.
  - Clap light: Clap → LED on, Clap again → off.
  - Test Bench (T) passes 4 of 4 on each.
- [ ] **New multimeter**: drag it by its top; big screen; V⎓ / mA / Ω / •))) buttons; red and black probe rows with **Move**; red/black probe pens appear on the pins; **Swap probes**; **Show on scope**; one plain sentence explains the result ("About 5 V: full power reaches here", "Not connected"…). Continuity beeps.
- [ ] **Make PCB** (Lab tools, or P): perfboard plan of the breadboard (blue solder lines, jumpers, resistors, labelled pads to the Arduino) and a Wiring list. **Save plan** puts a PNG in Pictures\Emery Lab; **Print** prints only the plan.
- [ ] **Scope**: opens the pin timeline; "+ pin" adds any pin, a pin chip removes it.
- [ ] **Charts** (K): Ohm's law, LED resistor (5 V, 2 V, 15 mA → 200 Ω → use 220 Ω), resistor colour bands.
- [ ] View: X-ray (boards see-through), Shadows on/off, Full screen (F, again to leave), Fit all (H), mat colours (navy, green, grey, bare wood).
- [ ] Project: New, Open, Save (Ctrl+S), Shopping list, **Test Bench** (T: ✓/✗ tests; Traffic light fails only the safety test until Fix it), **Save picture** (goes to Pictures\Emery Lab), Shortcuts (?).
- [ ] Space starts and stops the code.
- [ ] **Parts shelf** (left, Parts tab): search box (try "10k", "rouge", "motion"), category chips with counts (All, Recent, Boards, Lights, Inputs, Sensors, Resistors, Sound, Wires), 20 parts, each with a picture rendered from its 3D model, category, SIMULATED tag and typical price. Recent remembers the last parts you used.
- [ ] **New parts**: Buzzer (beeps and shows sound rings when its + leg gets a HIGH pin and − goes to GND; ~27 mA) and Potentiometer (10 kΩ; turn the knob in the This part panel; with ends on 5V and GND and the middle on A0, A0 follows the knob). Resistors now show their real colour bands (220 Ω = red red brown gold).
- [ ] **New parts and ready projects** (29 parts on the shelf; open each project, press Run):
  - **RGB colours**: the RGB LED cycles red, green, blue, yellow, cyan, magenta, white; Serial names each.
  - **LED on a battery** (no Arduino): green LED lights from the 9 V battery through 1 kΩ (~6.8 mA) without Run. A battery wired to the Arduino's 5V shows a red "breaks the board" warning; + joined to − shows "short-circuited".
  - **Thermometer**: Serial prints the temperature (24.8 °C at 25 °C: the ADC's 5 mV steps); raise the room temperature above 30 °C in This part (or hold the Hand over the sensor) and the red LED comes on.
  - **Knob servo**: select the knob, move its slider: the servo arm follows (0–180°); This part shows the angle and D9.
  - **Motor fan**: the fan spins 3 s, stops 2 s (~334 mA from the 9 V battery through the transistor). Wiring a motor straight to a pin shows a warning.
  - **Distance alarm**: Serial shows the distance (set it in This part, or move the Hand in front of the sensor); under 20 cm the buzzer beeps.
  - **Hello screen**: the 16×2 screen lights up and shows "Hello, Emery!" and a seconds counter. Move SDA off A4: the screen goes blank and the check says SDA/SCL must be on A4/A5.
- [ ] **Your own code**: open the code panel (Open ▴), pick a program, click **✎ Edit a copy** (or choose "✎ my_code.ino" in the list).
  - First time, if no Arduino IDE is installed: "Install the compiler" downloads Arduino's compiler (≈ 52 MB, once) with a progress bar, then works offline. With the Arduino IDE installed it says it uses that one.
  - Edit (Tab indents, Enter keeps the indent), then **▶ Check & upload** (or Ctrl+Enter): it builds on this PC, shows "Uploaded: x KB of 32 KB" and runs the new code on the bench.
  - Make a mistake (e.g. `digitalWrit`): the error shows with its line number (the line turns red in the margin), plus a plain-words hint; click it to jump there.
  - Functions can be used before they are written (like in Arduino). `#include <Servo.h>`, `<Wire.h>`, `<LiquidCrystal_I2C.h>` work.
  - Save the project: the code is saved with it and comes back on Open; Export/Import keeps it too.
- [ ] **PWM (analogWrite)**: open **Fade**, Run: the blue LED smoothly brightens and dims; the meter on D9 shows the average voltage rising and falling. In Motor fan, analogWrite on pin 3 would change the fan speed (average current).
- [ ] **Schematic** (Project tab, File / ⋯ menu, Build it for real → Wiring steps, or E): the Arduino on the left with the pins in use, each part as a symbol (LED, resistor, button, sensor box) on the right, one coloured line per net (5V red, GND black with ⏚, others coloured, dots where lines join, "nc" on unconnected pins). Traffic light shows the Green LED − straight on GND (the built-in mistake). Wiring list tab lists each net. Save schematic (.svg) and Wiring list (.csv) go to Documents\Emery Lab; Save as picture (.png) to Pictures\Emery Lab; Print prints only the drawing.
- [ ] **Wireframe** (View tab, ⋯ menu, or I): every part turns into its skeleton of edges; works together with X-ray and Shadows; press again to go back.
- [ ] **Browser** (top right of the bench, or B): "Browser · N items" opens a list grouped by Boards, Lights, Buttons, Sensors, Resistors, Wires with counts; each row shows where it is plugged (e13 · e14, D13 → c13), an eye to hide/show it on the bench (also per group), a ! on parts with a problem; clicking a row selects it and the camera looks at it; footer "N things to build this" opens the Shopping list.
- [ ] **⋯ menu** (top right): Undo/Redo, Shortcuts, Lessons, My projects, Build it for real, Export, Make PCB, Charts; View toggles (Parts panel, Info panel, Code panel, Shadows, X-ray: each shows on/off), Full screen; Language (English / Français / Kiswahili, ✓ on the current one); Lab settings.
- [ ] **Build it for real** (top bar): Shopping list (typical prices, packs, Amazon / AliExpress / Video links open the browser, total), Wiring steps (tick boxes, holes in plain words), Code to upload (Copy the code + 4 upload steps), Check (problems, or "safe to build"). Traffic light shows "1 problem to fix first" until Fix it.
- [ ] **Multimeter, checked against hand maths**: Blink D13→GND 4.69 V; resistor 2.70 V, 12.3 mA; mA on the D13 wire 12.3 mA (new); Ω on a resistor 220 Ω; two empty holes OL (was 1000 MΩ); pressed button 0 Ω and beep, released OL. A coloured ring shows which pin the next probe will touch. The panel no longer rebuilds while the code runs, so its buttons don't miss clicks.
- [ ] **File menu** (next to "Emery Lab"): New project, Open my projects, Start from a ready project (list), Save, Save as a copy, Import a project file, Export → Project file (goes to Documents\Emery Lab\*.emerylab.json), Save picture, Make PCB, Shopping list, Recent projects, Test Bench, Charts, Shortcuts, Lab settings (language, mat, shadows). Export a project, New project, then Import that file: the circuit comes back. Esc or a click outside closes the menu.

## 20. Emery Lab on a phone (new)

On the PC, in the emery folder: `npm run lab:phone`. It prints a "Network" address such as `http://192.168.1.20:5174/`. Open that address on a phone on the same Wi-Fi.

- [ ] **Layout**: top bar shows the octopus, File, the project name, Run and ⋯. A bar at the bottom has Parts, Bench, This part, Code.
- [ ] **Parts**: tap Parts, the list slides in. Tap a part: the list closes and a message says to tap the bench. Tap the bench: the part is placed.
- [ ] **This part**: after selecting a part, a pink dot shows on This part. Tap it: the part's panel and Emery slide in from the right. Tap the dark area to close.
- [ ] **Projects**: Parts → Projects → Open: the project opens and the list closes.
- [ ] **Wires**: Wire tool, tap a pin, tap another pin. Pins are easier to hit with a finger than with a mouse. Long-press a wire to remove it.
- [ ] **Code**: tap Code: the code and serial monitor open as a sheet. It says changing and building code needs the Emery app on a PC; the ready programs run.
- [ ] **Test room, drone** (Quadcopter project → Lab tools → Test room): two thumb pads and an Arm button. Arm, hold the left ▲: it climbs. Right pad: forward, back, sideways. Left ⟲ ⟳: turn.
- [ ] **Offline**: only works from an https address (see below), not from the Wi-Fi address. Open it once online, turn on airplane mode, reload: the lab still opens.

To put it online for everyone (and get offline mode): `npm run lab:web` makes the folder `dist-web`. Any static host works (Netlify, Cloudflare Pages, GitHub Pages on a public repo). On the phone, browser menu → "Add to Home screen" gives it an icon.

## 21. Kit modules (new: 25 boards from the starter and sensor kits)

Parts → Sensors / Inputs / Lights / Motors / Sound: tilt, reed, Hall, touch, knock, vibration, IR obstacle, line, flame, thermistor, water level, soil, rain, MQ-2, MQ-135, light module, force sensor, joystick, relay, laser, two-colour LED, 7-colour LED, traffic-light module, buzzer module, vibration motor. Plus resistors 10 Ω to 1 MΩ and 3 V / 3.7 V batteries (78 shelf items).

- [ ] **Plug in**: drop a module on the breadboard; its pins land in holes. Wire VCC to 5V, GND to GND, the signal pin to an Arduino pin. Unpowered, the safety check says so.
- [ ] **Sensors**: click the module. "This part" shows its control (a switch, a hold button or a slider) and the live voltage of each pin. Moving it changes what digitalRead / analogRead get.
- [ ] **Joystick**: two sliders (X, Y) and a hold button; SW needs INPUT_PULLUP.
- [ ] **Relay**: S HIGH → click sound, red light, COM joins NO. A circuit wired through COM and NO (5V → COM, NO → resistor → LED → GND) lights only while the relay is on.
- [ ] **Outputs**: laser shows a beam while its pin is HIGH; traffic module lights each colour; the 7-colour LED changes colour by itself; the buzzer module beeps.
- [ ] **Project Builder**: a plan with "soil moisture sensor", "relay module", "joystick"… places the right modules ("Build it for me").
- [ ] **Shopping list** and **schematic** include the modules.

## 22. Chips and displays (new)

Each one checked in the lab with compiled code; try them yourself:

- [ ] **74HC595** (Chips): sits across the breadboard's middle. VCC and MR to 5V, GND and OE to GND, DS / SHCP / STCP to three pins, Q0–Q7 to LEDs with resistors. `shiftOut(DS, SHCP, MSBFIRST, b)` then a pulse on STCP lights the LEDs. Two chips chained (Q7S → DS of the second) give 16 outputs. MR or OE left loose: the safety check says so.
- [ ] **7-segment display** (Screens): across the middle; both COM to GND, each segment through a 220 Ω resistor. Digits light as the code sets the pins (directly or through a 74HC595).
- [ ] **4-digit display TM1637** (Screens): CLK and DIO to two pins. `#include <TM1637Display.h>`; `display.setBrightness(7); display.showNumberDec(1234);` `showNumberDecEx(1230, 0b01000000)` lights the colon.
- [ ] **LED matrix 8×8 MAX7219** and **32×8 (4 in 1)** (Screens): `#include <LedControl.h>`; it starts asleep: `lc.shutdown(0, false)`. setLed / setRow / setColumn / setIntensity. The 4 in 1 sits on the mat and takes wires on its pins.
- [ ] **Keypad 4×4** (Inputs): on the mat, 8 wires (R1–R4, C1–C4). `#include <Keypad.h>`; `pad.getKey()`. While the code runs, click a key on the bench (it sinks and glows) or hold one in "This part": the serial monitor prints it.

- [ ] **Stepper motor + ULN2003** (Motors): on the mat; IN1–IN4 to 8–11, GND and VCC to the Uno. `#include <Stepper.h>`, `Stepper motor(2048, 8, 10, 9, 11); motor.setSpeed(10); motor.step(512);` turns the pointer a quarter turn in 1.5 s; lights A–D show the coils. With `(2048, 8, 9, 10, 11)` it only shakes, and above about 18 turns a minute it stalls: "This part" says why.

- [ ] **IR receiver + remote** (Inputs): plug it in, S to pin 11, VCC and GND. Click it: the kit's 21-key remote appears in "This part". Hold a key while the code runs; the receiver glows. New way: `#include <IRremote.hpp>`, `IrReceiver.begin(11, ENABLE_LED_FEEDBACK);` then `if (IrReceiver.decode()) { IrReceiver.printIRResultShort(&Serial); IrReceiver.resume(); }` → `Command=0x45` for CH-. Old way (kit tutorials): `IRrecv irrecv(11); decode_results results;` → `FFA25D` for CH-, `FF30CF` for 1, `FFFFFFFF` while a key is held.

- [ ] **OLED screen 0.96"** (Lights): plug it in; GND, VCC to 5V, SCL to A5, SDA to A4. The usual tutorial (`#include <Adafruit_GFX.h>`, `<Adafruit_SSD1306.h>`, `display.begin(SSD1306_SWITCHCAPVCC, 0x3C)`, `setTextSize`, `println`, `drawRect`, `fillCircle`, `drawBitmap`… then `display.display()`) shows on the glass, crisp. `display.write(247)` is the degree sign. With address 0x3D "This part" says "nothing received"; with `SSD1306_EXTERNALVCC` it says the charge pump is off (both like the real screen: it stays black).
- [ ] **LCD**: `lcd.print((char)223)` shows °; `lcd.print(23.456)` shows 23.46 (2 decimals, like the real library); `lcd.print(255, HEX)` shows FF.

## 23. Arduino language in the lab (new)

The lab's compiler now knows what beginner programs use every day. Each line below compiles and prints what a real Uno prints:

- [ ] **String**: `String s = "Hi"; s += ' '; s += 42; s = s + "!" + 3.5;` → `Hi 42!3.50`. Also length, indexOf, substring, toInt, toFloat, trim, replace, toUpperCase, equals, startsWith…
- [ ] **Print bases**: `Serial.println(255, HEX)` → `FF`, `(5, BIN)` → `101`; a `byte` prints as a number; `Serial.println(F("text"))` works.
- [ ] **Reading text**: `Serial.readStringUntil('\n')`, `readString()`, `parseFloat()`.
- [ ] **isDigit, isAlpha…**, `word`, `bitToggle`, `PROGMEM`.
- [ ] **new / delete** work (the Uno's small heap), as on a real Uno.
- [ ] **attachInterrupt**: a button on pin 2 counted with `attachInterrupt(digitalPinToInterrupt(2), count, FALLING)` counts each press once.
- [ ] **Your own interrupts and registers**: `ISR(PCINT0_vect)`, `ISR(TIMER2_COMPA_vect)`, `PORTB |= 1`, `DDRD` compile (the lab's libraries are only built into a program that uses them, like the real Arduino core).
- [ ] **Keypad door code**: keypad R1–R4 on 9, 8, 7, 6 and C1–C4 on 5, 4, 3, 2; a program that collects keys in a String and opens on `1234#` lights pin 13.
- [ ] **On the PC app**: programs using TM1637Display, LedControl or Keypad now build (before, the app forgot to compile those libraries).


## 24. The lab remembers (new)

- [ ] Start a new project and add one part. Wait 5 seconds: **My projects** (File menu → Open my projects) lists "My project 1" with a picture. You never pressed Save.
- [ ] Add another part, then close the lab right away (or pull the phone's charger and let it die). Open it again: "Welcome back!" and both parts are there.
- [ ] Open a ready project, change something, then open another ready project. A toast says your changes are kept as "<project> - mine", and it is in My projects.
- [ ] In My projects: Rename, Copy, Delete (asks "Delete for good?" first) each work.
- [ ] Download a project. On a phone it goes to Downloads; on the PC Emery says where the file is.
- [ ] Upload that file (on another phone, or the PC): it opens exactly as it was, and is added to My projects.
- [ ] Upload a file that is not a project (any other .json): "That file is not an Emery Lab project." Nothing changes.
- [ ] People: in My projects press 👤 People → Add a person. Give your own name and a new person (with a 4-number PIN). The lab switches to the new person: an empty bench and no projects.
- [ ] Close and open the lab: "Who is working?" shows both names. The PIN person asks for the PIN; a wrong PIN says so; the right one opens their work where they left it.
- [ ] Each person sees only their own projects.

## 25. The course, units 1–5 (new)

- [ ] Left panel → **Course**. Only lesson 1.1 is open; the others show a lock. Tapping a locked one says which lesson to finish first.
- [ ] Open 1.1: read **Learn**, press "take the quiz". Answer badly: you get the score, each wrong answer shows why, and "Try again" brings the questions in a new order. 3 of 5 is not enough; 4 of 5 passes.
- [ ] After passing the quiz, **Lab test** → Start. The task appears on the bench. "Check my work" before doing it gives a hint; do the task and it says "Passed! It works."
- [ ] "Next lesson" opens 1.2, and the Course tab shows 1.1 with ✓.
- [ ] Lesson 4.2: wire the button yourself (pin 2 and GND); 4.4: press the button 3 times and the serial monitor shows 1, 2, 3.
- [ ] Code lessons (3.2 to 5.4): pick a line from the list inside the code. A wrong line gets a hint; the right one passes. Works on a phone too.
- [ ] Switch language (… menu): the lessons, quizzes and hints change language.
- [ ] Two people on one device: each one's course progress is their own.
- [ ] Quiz on a phone: scroll down to question 4 and pick an answer. The page stays where it is (it does not jump to the top).
- [ ] Course tab → bottom → **🔒 Teacher mode**. The first time it asks to make a teacher PIN (typed twice; two different PINs are refused). Then every lesson opens. Untick it: back to normal. Tick it again: it asks for the PIN, a wrong PIN is refused.
- [ ] In teacher mode, a quiz shows the right answers marked in yellow (the answer key); the Lab test tab shows the answer of code tests; "Show me" works at once, without failing first.
- [ ] A student on the same device ticking Teacher mode is asked for the teacher PIN.
- [ ] A lab test starts close up, from above, with the compass folded: the Arduino's pins and the breadboard holes are big enough to click.
- [ ] With the Wire tool, move over a pin or hole: a yellow label says what it is ("5V (+)", "Pin 13", "+ rail", "Hole c14 · column 14").
- [ ] Press "Check my work" 3 times without doing the task: a **🖼 Show me (30 s)** button appears. It shows a picture of the finished work in the corner, counting down from 30, then it disappears. Click the picture to make it bigger. Your own work is not changed.
- [ ] In a code test (3.2), "Show me" marks the right line with ✓ in the list for 30 seconds.
- [ ] Please have a French and a Swahili speaker read the lessons: tell me any wording that is wrong or hard.

## 26. The drone's big world (new)

Open the Quadcopter project → Run → Lab tools → Test room.

- [ ] Take off and fly up (↑, and B for fast; F is full screen again). From high up you see the city, green hills with forests, snowy mountains to the north, the beach and the sea to the south. The sea mirrors the sky and the clouds (on a PC).
- [ ] **📍 Go to…** menu: try each place. The drone appears there, landed and ready: the tallest tower (helipad), the village church tower, the farm, the mountain hut (1,750 m up), the pier, a boat, the big island. The status line says what it stands on.
- [ ] Land gently on a roof, a car, the pier, a boat: it stays landed ("on a roof"…). Landing too fast or tipped over is a crash. Landing on the water: "Splash!".
- [ ] Animals: cows and deer on the hills, sheep and horses in the farm field (they walk and stop to eat), dolphins jumping off the beach, a whale further out (it blows every 20 seconds).
- [ ] Cameras: Chase, Far, Film. Drag the mouse on the view to look around the drone; let go and after 2 seconds it comes back behind. The mouse wheel brings it closer or further.
- [ ] Fly far: the status shows "… m from home". Past 10 km: "Too far".
- [ ] On a phone it stays smooth (simpler sea, fewer trees and clouds). Tell me if it is slow.

## 27. Build guides (new)
- [ ] Robot car → 🎬 Watch the build guide: its own screen; 00 shows every part with its name and a parts list to tick.
- [ ] Steps 01–05: parts fly to their place, wires draw themselves, both ends glow; the matching "Do this" line lights up. Click a line to see it again. Pause, speed, replay work.
- [ ] Last step "On the car": the parts come together on the chassis, then the car drives and turns away from the boxes. "Run the real code in the Test room" opens the room.
- [ ] Quadcopter → the same; last step: the props spin up, it takes off and flies a circle.
- [ ] ← Back to my lab (or Esc): your bench is exactly as you left it.

## 28. My class: teacher PC + students' phones (new)
Needs: the teacher's PC and the phones on the same Wi-Fi, or on the teacher's phone hotspot. No internet.
- [ ] Course → teacher mode on (PIN) → 🏫 My class → name → Create the class. A class code appears (like K7Q-2MX).
- [ ] ▶ Open to the room. Windows may ask to allow Emery on the network: allow it for private networks.
- [ ] A QR code and an address (http://<PC>:4747/lab.html?join=…) appear.
- [ ] Phone: scan the QR → Emery Lab opens from the PC → "Join 5B…" → type a name → Join → "Waiting for the teacher".
- [ ] PC: the name appears under "Waiting for you" → ✓ Let in. Within ~6 s the phone shows "In the class ✓".
- [ ] Phone: pass a quiz or a lab test → within a few seconds the PC shows it (lessons done, quiz average, "now at").
- [ ] Phone with cleared data: scan again, same name → teacher lets them in → their earlier progress comes back.
- [ ] ✗ removes a student; Close stops phones from reaching the PC; Delete this class asks first.
- [ ] **Progress table** tab: students × lessons 1.1–5.x: green ✓ = lab test passed, yellow = quiz passed, pink = quiz under 4/5; class quizzes at the end (📝1…).
- [ ] **My quizzes** → New quiz: title, questions, 2–4 answers, tick the right one, why → Save. Hidden until you click "Hidden" → "Open ✓".
- [ ] Phone: Course → "Quizzes from your teacher" → the quiz on the blackboard → Send my answers → score + right answers + why. A second try shows the same result (one try only).
- [ ] PC: the quiz shows "n of N answered · average"; the table shows each score.
- [ ] **This week**: from lesson, to lesson, date, note → Give to the class. Phone: "📌 From your teacher: lessons 2.1 to 2.4 · by …" at the top of Course. The table highlights those lessons; "x of N students have passed every lesson of this week".

## Parked (finish later)

- **Dictation typing into other apps** (10.3): the voice part works, but typing the text into Notepad is still unreliable (menu letters, key repeats). Tried so far: releasing only held keys, a menu-mask key, Escape before pasting in Notepad/Office, moving the shortcut to Ctrl+Shift+Space and ignoring key repeats. Next idea to try: type the text with Windows' own text input (SendInput Unicode) instead of the clipboard and Ctrl+V, and test it in Notepad, Word, Google Docs and WhatsApp.
- Antigravity, Cursor, section 8 (Arduino board), section 16 (school pilot): see their sections.

## Still to build before launch
- [ ] Installer, auto-update and welcome screen (next)
- [ ] Voice auto-stop
- [ ] Reddit (after your answers on how clients use it)
- [ ] Emery Plus (a paid tier through our own server, which never ships our API keys)
- [ ] **Reminder (asked on 21 Nov):** student Telegram bot, always on (a server, not the PC): separate from the personal Emery bot; answers students and sends an "▶ Open it in the lab" link. Step 1: the lab opens a project from a link. Step 2: the bot on Cloudflare/Vercel (needs a new @BotFather bot and a server-only AI key).
- [ ] Classes, next: exam mode (timed, no hints), printable report per student / class, teacher's own lab tests, lock/unlock lessons for the class.

### Sonar radar (new)
- [ ] Parts shelf: search "sonar" shows **Sonar turret** (~$4.50); the new **Objects** category has a **Box**.
- [ ] Projects → **Sonar radar** → Open: the turret stands behind the boards, two boxes on the desk. Safety check: no problems.
- [ ] Run: the turret sweeps 15°–165° and back; the **Radar screen** (bottom left of the bench) draws a green sweep and red marks where the boxes are (one around 30–75°, ~8 cm; one around 105–145°, ~11 cm).
- [ ] Drag a box while it runs: the red mark moves. Hold the Hand low in front of the sensor: it shows up too.
- [ ] Radar range select (20–200 cm) rescales the rings. The screen only draws what the code prints ("angle,distance" lines): change the code's Serial.print and it stops drawing.
- [ ] Click the turret: angle, signal pin and "Sees" distance update. Build it for real lists it as SG90 + HC-SR04 + bracket; the schematic shows its 7 wires.
- [ ] Own code: `constrain`, `min`, `max`, `abs`, `sq`, `PI`, `radians`, `sin`/`cos` now compile.

### Weather station (new)
- [ ] Parts: **Temperature & humidity sensor** (DHT22) and **Air pressure sensor** (BMP280) under Sensors.
- [ ] Projects → **Weather station** → Open: DHT22 on D2, BMP280 and the 16×2 screen on A4/A5. Safety check: no problems.
- [ ] Run: the screen shows "24.0 C  60 %" and "1013 hPa"; the serial monitor prints the same every 2 s.
- [ ] Click the DHT22: change temperature (−10…50 °C) and humidity; the screen follows within 2 s. Hand on it: warmer and damper.
- [ ] Click the BMP280: change the pressure (850–1060 hPa); the screen follows.
- [ ] Pull the BMP280's SDA wire: the check says the I2C wires are wrong; the code prints "BMP280 not found".
- [ ] Own code: `#include <DHT.h>` and `#include <Adafruit_BMP280.h>` compile (same use as the real libraries).

### Robot car + Test room (new)
- [ ] Parts: **Gear motor with wheel**, **Motor driver (L298N)** under Motors; **6 V battery (4×AA)** under Power.
- [ ] Projects → **Robot car that avoids obstacles** → Open: 25 parts, Safety check "No problems".
- [ ] Run: both wheels on the bench turn; click a wheel: about 2.8 V, "forwards", "left wheel"/"right wheel".
- [ ] Lab tools → **Test room**: the car drives across the tiled room, and turns away when the sensor sees a wall or a box under 25 cm. Drag a box in its way. "Follow the car" chases it; "Reset car" puts it back.
- [ ] Pull the wire between the driver's GND and the Arduino's GND: the check says the GNDs are not joined, the wheels stop.
- [ ] Unwire ENA: the left wheel runs full speed (the board's jumper), as on a real L298N.

### Drone motor test stand (new)
- [ ] Parts: **Drone ESC**, **Brushless motor on a thrust stand** (Motors), **3S LiPo** (Power).
- [ ] Projects → **Drone motor test stand** → Open → Run: after ~1 s two beeps, the ESC box says "armed".
- [ ] After the 3 s start, select the knob and turn it: the prop spins up, the scale shows grams (≈ 225 g at half, ≈ 900 g at full), the motor whines higher.
- [ ] Turn the knob up *before* pressing Run: the serial monitor says "Turn the knob back to zero to start" and the motor stays still.
- [ ] Swap two motor wires (e.g. A and B): it turns the other way. Remove one: the check says not all three wires go to the ESC.
- [ ] Pull the ESC's brown SGND wire: the check says its GND is not joined to the Arduino's.

### Quadcopter: build it and fly it (new)
- [ ] Parts: **Quadcopter frame (F450 kit)** (Motors), **Flight controller** (Boards), **Radio receiver** (Inputs).
- [ ] Projects → **Quadcopter** → Open: frame with the LiPo under it, controller and receiver on the top plate, 11 wires. No problems.
- [ ] Click the flight controller: M1 front-right ✓, M2 rear-left ✓, M3 front-left ✓, M4 rear-right ✓, Radio ✓.
- [ ] Lab tools → **Test room**: a grass field with a landing pad. Space arms, hold ↑ to take off, W A S D lean, Q E turn, ↓ to land. The badge shows Armed / Flying · height / Crashed.
- [ ] Swap two motor wires (e.g. M1 and M3): the controller box shows ✗; on take-off it flips and crashes within ~2 s. R resets.
- [ ] Remove the receiver's SIG wire: the check flags it; the drone won't arm ("No radio signal").

### Everyday Arduino lessons (new)
- [ ] **Blink without delay()**: red blinks every 1 s, green every 0.3 s, at the same time.
- [ ] **Button that toggles**: click → LED stays on, click → off; serial says "LED on/off".
- [ ] **Binary counter**: each click counts up on 3 LEDs (green 1, yellow 2, red 4), 0–7 then back to 0.
- [ ] **Pedestrian crossing**: green until the button; then yellow 2 s, red 5 s ("you can cross"), green again.
- [ ] **Dim an LED with a knob**: turning the knob dims the LED; serial shows knob and brightness.
- [ ] **Smooth a jumpy reading**: move the Hand fast over the light sensor; "raw" jumps, "smooth" and the LED follow gently.
- [ ] Emery, while an LED is on a PWM pin: "dimmed … on N % of the time" (not "HIGH").

### Kit parts and lessons: melody, serial commands, DHT11 (new)
- [ ] Parts → Sound: **Passive buzzer** (green board underneath) next to the active **Buzzer**. Sensors: **DHT11** (blue).
- [ ] Projects → **Play a melody** → Open, Run: you hear Twinkle Twinkle; click the buzzer, "Playing" shows the Hz and note (C4, G4, A4…). Serial lists each note.
- [ ] Put the passive buzzer on a pin that is only HIGH (e.g. Blink): it stays silent (a passive one needs tone()).
- [ ] Projects → **Talk to the board** → Open, Run, open the code panel: type 1 then Enter (LED on), - (dimmer), 0 (off), b (blinks 3 times), x ("Unknown command"). Typing while stopped says "Press Run first".
- [ ] Your own code with `#include "pitches.h"` and `tone(8, NOTE_A4)` compiles and plays an A (440 Hz).
- [ ] A DHT11 with `DHT dht(pin, DHT11);` reads whole numbers; with DHT22 in the code the numbers are wrong (like the real thing).

### Test room fixes
- [ ] Robot car → Test room (without pressing Run): the code starts by itself and the car drives.
- [ ] With the Test room open, open Night light: the room closes. Clicking Test room on Night light / Traffic light shows a message (the room is for the car and the drones) instead of opening the car.
- [ ] With the room open on the car, open Quadcopter: the room turns into the drone field; back to Robot car: the car room again, car at the start, driving.

### Test room: cameras, drone race field, radar room
- [ ] Every room has 4 cameras in the bar (keys 1–4): **Orbit** (drag to turn around it; it follows), **Chase** (behind it), **FPV** (from its own eyes / the drone's nose camera), **Top** (from above).
- [ ] Drone field: trees, a shed, cones by the pad and 5 race gates on a mown loop. Gate 1 is pink (next); fly through it and the timer starts, the badge shows "Gate 2/5 · 3.4 s"; through gate 5 it shows "Lap … s (best … s)". Hitting a gate frame, a tree or the shed crashes. Flying under a gate doesn't count.
- [ ] Sonar radar → Test room: an outdoor yard (concrete pad, sandbags behind the turret, fence, distance marks every 50 cm with labels at 1–4 m). The radar screen stays on top. Nothing comes back from the open ground, so only the things show.
- [ ] Drag the ball or the crate right up to the sensor: the radar shows 2–4 cm (it used to show nothing).
- [ ] Press **▶ Approach**: the person, the RC car, the little drone and the FPV drone come in from 3–4 m, step round each other and stop in front of the turret. With the screen on 200 cm they appear only once they're closer than 2 m. **■ Stop them** stops them; drag any of them anywhere.
- [ ] Radar screen range now goes to 300 and 400 cm (the sensor's limit).
- [ ] Put things back resets them.

### Test room: city park, living room, street
- [ ] Quadcopter → Test room: a city park (lawn, paths, plaza with a landing pad, round trees, lamps, benches, parked cars, buildings all round, sky). Five striped hoops on a loop; the next one is pink. Flying through the middle counts; the ring and its pole are solid.
- [ ] Robot car → Test room: a 5 × 4 m living room (sofa, armchair, coffee table — only its legs are in the way —, bookshelf, TV, plant, rug) and 5 coloured toy boxes to drag. The car drives round it and its sensor sees the furniture.
- [ ] Traffic light (or Pedestrian crossing) → Test room: a street with a zebra crossing; its lights follow your LEDs. **▶ Send cars**: 5 cars one way, 3 the other; they stop at the line on red (and on yellow if they can), queue 2 m apart, go on green. People wait at the kerb, cross while the cars have red, and cars never drive into them.
- [ ] Pedestrian crossing: people press the button themselves (the bench button goes down for a moment) and the serial says "Red: you can cross". Notice the cars get very little green if people keep pressing: a real crossing has a minimum green time — try adding one in the code.
- [ ] Street lights are clearly red / yellow / green (a dim coloured lamp when off, bright with a glow when on); a second light hangs over each lane. Waiting and braking cars show red brake lights; STOP is painted before each line.
- [ ] A card top-left of the street shows the light now (a small traffic light) and what it means: RED — cars stop, people cross · YELLOW — stop if you can · GREEN — cars go, people wait · NOT RUNNING — press Run.

### Project Builder → Emery Lab, Emery chat in the lab, Telegram
- [ ] Project Builder: make a plan (e.g. "a parking sensor that beeps"). Under the plan: **🔬 Try it in Emery Lab → Open in Emery Lab**. The lab comes to the front with a card "From the Project Builder": the title, how many parts and steps, and notes (parts not in the lab yet, libraries the lab can't compile, wire ends it didn't understand).
- [ ] **Build it for me**: the Uno and breadboard with every part plugged in, GND/5V on the rails, jumpers and resistors in place, the plan's code in the editor; with the compiler installed it compiles and runs by itself. The safety check should say no problems.
- [ ] **Guide me**: an empty mat; Start / Next adds the board, then one part at a time; the hint stays open and says what each pin goes to ("• A → D13").
- [ ] Emery card → **💬 Chat**: a chat window. For a project from the builder it says it remembers that conversation. Ask "make the LED blink faster": Emery answers with code and a **Use this code** button (nothing changes until you click). Ask "add a buzzer on pin 8": **Rebuild with this circuit** opens the same Build/Guide card. Quick buttons: Why isn't it working? · Fix my code · Explain the code. Without internet it says so; the lab still works.
- [ ] Telegram builder: after a plan, the buttons include **🔬 Open in Emery Lab**; pressing it opens the lab on the PC with the plan (the PC must be on with Emery running) and the chat answers that it's open.

### Project Builder memory, easier Guide me, burning out, Test room offer
- [ ] Project Builder: write a message, get an answer, close the window (or restart Emery), open it again: the conversation and the plan are still there, and so is a half-typed message. **📁 My projects** lists every project (title, date, messages, "plan ready"): **Open** brings one back, **Reuse** starts a copy to change, 🗑 deletes it (asks first). **＋ New project** starts fresh (the old one stays in the list).
- [ ] Guide me (from a plan): the bench starts empty and a **picture card** opens next to the mission: a drawing of the breadboard from above with this step's parts and wires bright (holes named, Uno pins named) and a list like "Take the red LED. Put its long leg (+) in hole e5…", "Take a wire (red). One end in the Arduino's 5V pin, the other end in the red + line at the top". Click the picture for a big version.
- [ ] Build the step yourself, then **✓ Check my work**: missing parts, wrong pins ("Connect Push button (2a) to the Arduino's D2 pin"), things joined that shouldn't be, a missing or wrong resistor. Any hole in the same strip counts. When it's right: "All correct" and **Next**. **Do this step for me** places it.
- [ ] Any ready project: **📷 Picture** in the mission card shows the same picture and list; **I'll build it myself** switches to building it yourself from that step.
- [ ] Burning out: Traffic light (its green LED has no resistor) → Run: when green comes on, the LED flashes, pops, smokes and turns black; a card explains (about 88 mA, an LED takes about 20 mA) and how to fix it. It stays dead until **🔧 Replace it with a new one**.
- [ ] While the code runs on a project with a Test room (car, drone, radar, traffic lights), a pill at the bottom offers **🧪 Try it in the Test room**.

### Moving and removing wires
- [ ] Click a wire (easy now: it has a wide invisible grab zone): pink dots appear on both ends, and the panel says how to move or remove it.
- [ ] Drag a wire's end (or a resistor's leg) to another hole or pin: the target turns green; let go and it's plugged there ("Plugged into c13"). Let go on nothing: it stays where it was. Undo works.
- [ ] Two wires on the same hole: click the one you want first; dragging from that hole moves the selected one (otherwise the newest).
- [ ] Right-click a wire or a resistor: it's pulled out ("Undo puts it back"). Delete / the "Pull this wire out" button do the same.

## 29. Student or teacher (first open)

1. Open the lab on a new phone or a fresh browser → "Welcome to Emery Lab!" asks Student or Teacher.
2. Pick **Student** → Course has no 🔒 Teacher mode switch and no "My class" button.
3. Reload → it does not ask again.
4. ⋯ → **Student or teacher…** → pick **Teacher** → asks for the PIN (or makes one) → teacher mode on. On the PC the class window opens; on a phone a note says classes run from the PC app.
5. A phone that joined from a teacher's QR code is a student's phone automatically (Teacher is greyed out while it is in a class).

## 30. Appearance (dark / light / colours)

1. ⋯ → **Appearance…** (also in Settings).
2. **Light** → the whole lab turns light; the code stays on a dark panel so the colours stay readable.
3. **Automatic** → follows the phone or PC setting, and changes when that setting changes.
4. Pick an accent (pink, olive, dark green, blue, orange, purple) → buttons, highlights and Emery's card change colour.
5. Room and mat colours change the 3D bench. Close and reopen the lab → everything is remembered on this device.
6. **Back to default** → dark, pink, navy mat.

## 31. Robot kits on the shelf

1. Parts → **Robots** chip → the menu shows: Every robot kit, Robot car parts, FTC (REV, goBILDA), FRC, VEX V5, VEX IQ, LEGO SPIKE.
2. Robot car parts mixes **SIMULATED** parts (TT motor, L298N, sonar, servo, line sensor, batteries…) with **3D MODEL** parts (chassis plates, caster, standoffs, metal block…).
3. Place a few kit parts → they sit on the mat, turn with R, and show in the Browser under Robots.
4. Click one → "This part" says what it does, which kit, and that it is a 3D model (not simulated).
5. Build it for real → kit parts are on the shopping list with a typical price.
6. Search works across kits: try "mecanum", "swerve", "SPIKE", "goBILDA".

## 32. Legged robots and Drones shelves

1. Parts → **Legged robots** → menu: Bodies, Brackets and hardware, Controllers and drivers, Leg parts (servos and brackets), Power. The servo, Uno and 7.4 V battery appear there too (simulated).
2. Parts → **Drones** → menu: Frames, Motors and propellers, Flight electronics, Radio/video/GPS, Power. The simulated F450, flight controller, ESC, receiver, brushless motor and 3S LiPo appear there too.
3. Place a few new parts → they sit on the mat; "This part" says they are 3D models.

## Semiconductors shelf (904 parts)

1. Parts → **Semiconductors**. The menu lists 16 families (Zener, TVS, Rectifier, Fast recovery, Schottky, Signal, Bridge, NPN, PNP, Darlington, N-MOSFET, P-MOSFET, IGBT, JFET, Optocoupler, SCR/triac/diac) with counts.
2. Open the ready project **Fan with a transistor**, swap the 2N2222 for these and watch the motor:
   - 2N2222A in the same holes → motor runs (~330 mA).
   - BC547 in the same holes → motor stops (its legs are C-B-E, not E-B-C).
   - TIP120 / IRLZ44N one hole right, with the 3rd leg to ground → motor runs.
   - IRFZ44N → runs but warns "only half on (5 V / 10 V on the gate)".
   - IGBT (IRG4BC30UD) → stays off and warns: it needs 15 V on the gate.
3. Click a part: the right panel shows its current, its state (off / on / half on / latched) and the gate voltage.
4. Pass more current than the part allows → "carries too much current" warning.

## Motors shelf (127 new motors and servos)

1. Parts → **Motors**. The menu has: DC motors, Gear motors, Servos, 360° servos, Vibration, Coreless, Stepper, Brushless and drones, Drivers and relays.
2. Open **Fan with a transistor**, put an IRLZ44N in place of the 2N2222 (one hole right, 3rd leg to ground), then swap the motor's kind:
   - 130 (6 V) → ~0.4 A, spins fast.
   - 130 (3 V) on 9 V → warning "gets too many volts (8.0 V / 3 V)".
   - N20 100 rpm → the red hub turns slowly (true speed); the right panel shows volts / rated volts and rpm.
   - 540 → pulls ~4 A and the 9 V battery sags to ~4.8 V (real 9 V batteries can't give that).
3. Open **Knob servo** and change the servo to MG996R → it still moves, with the warning "needs more current than the Arduino can give (2.5 A)". FS90R (360°) → the knob sets speed and direction instead of an angle.

## Language switch is live everywhere

1. Open the robot car project, open the Test room and the Emery chat.
2. ⋯ (More) → Français: the room's bar, its hint and camera buttons, the chat, the mission, the shelf and the right panel all switch at once, with nothing to close or reopen.
3. File → Lab settings → Langue → Kiswahili: the settings window itself switches too.
4. A pop-up message shown in the old language is cleared rather than left behind.

## Sensors and Modules shelves (≈350 new boards)

1. Parts → **Sensors**: a type menu with 12 families (Current and power, Distance and presence, Gas and air quality, Light and colour, Magnetic, Motion and tilt (IMU), Pressure and weather, Soil and water, Sound, Temperature and humidity, Touch/force/bend, Heart and body). Parts → **Modules**: 8 families (Wireless, Time/memory/storage, Power, Audio, Interface and I/O, Relays, Drivers, Controls).
2. Badges: **SIMULATED** = readings simulated; **WIRING** = the lab checks the wiring (and an I2C part answers a scanner) but does not simulate its readings yet.
3. Eight I2C sensors are emulated register by register, with an Emery library of the same name and API: MPU6050 (Adafruit_MPU6050), BME280, BH1750, VL53L0X (Pololu API), INA219, SHT30/31/35, AHT10/20/21 (Adafruit_AHTX0), MLX90614. Check: one sketch reading all eight on A4/A5 prints exactly the slider values (30° tilt → ax −4.90 m/s²; INA219 on 5 V through 100 Ω → 49.9 mA, 4.99 V).
4. Current/voltage sensors measure the real circuit: ACS712 5A in series with 100 Ω on 5 V → OUT 2.509 V → analogRead 513.
5. Analog sensors follow their datasheet curve: LM35 at 25 °C → analogRead 51; Sharp GP2Y0A21 at 10 cm ≈ 2.4 V.
6. An I2C scanner finds WIRING-badge I2C parts at their real address (CCS811 0x5A, DS3231 0x68).

## Everyday parts (≈430 new)

Type menus now on Power, Resistors and capacitors, Chips, Lights and Inputs.

1. Resistors: E12 values from 1 Ω to 10 MΩ. Capacitors: ceramic, electrolytic, film, supercaps (badge WIRING: they block steady current, charging is not simulated).
2. Voltage regulators: L7805CV from a 9 V battery holds 5 V (LED + 220 Ω ≈ 13.6 mA); from 6 V it drops out to ≈ 4 V (≈ 9.2 mA). Also 78xx 6–24 V, 78L05/78L33, LM2940, LD1117, MCP1700, LP2950, L4940.
3. Batteries and supplies with their real internal resistance: AA/AAA/C/D, NiMH, packs, coin cells (CR2032 ≈ 15 Ω: a 130 motor gets 127 mA instead of 312 mA from 2×AA), 18650/21700/26650, LiPo 1S–6S, LiFePO4, lead-acid, wall adapters, USB, power bank, small solar panel.
4. Logic chips compute: 74HC08 with A = B = 5 V lights an LED on 1Y; with B on GND the LED goes off. 74HC/74LS/74HCT 00, 02, 04, 08, 14, 32, 86 and CD4001/4011/4069/4070/4071/4077/4081/4093/40106. Other DIP chips (555, op-amps, L293D, ULN2003, 74HC165/138/161, CD4017/4511/4051, ATmega328P, ATtiny85…) have their real pinouts and a wiring check.
5. LEDs in 13 colours × 3, 5 and 10 mm (each colour with its forward voltage); coloured 12 mm buttons; potentiometers and trimmers from 100 Ω to 1 MΩ (the solver uses the real total resistance).
6. Sound: active/passive buzzers, piezo discs, 4 Ω and 8 Ω speakers (an 8 Ω speaker straight on a pin is flagged).
7. Motors: cooling fans, pumps, solenoids (pull in above 60 % of their volts) and linear actuators. Displays and LED strips (20×4 LCD, OLED variants, TFTs, e-paper, 7-segment, HUB75, NeoPixel rings and strips) as wiring checks.

## Bug sweep (29 Nov)

1. Build it for real with new parts plugged in (74HC08, 7805, ceramic capacitor, BME280, 10 mm LED, coin cell, 1 kΩ pot, speaker, coloured button): the Wiring steps tab lists every leg and hole (it used to stop on parts without VCC/GND/OUT), and the shopping list shows every part with its own name and price (buttons, pots and speakers used to vanish; batteries were merged by voltage).
2. Switch to Français or Kiswahili: part names switch too ("Capteur de sol FC-28", "Ventilateur 80 mm 12 V", "Haut-parleur 8 Ω…"); part numbers stay.
3. Open the All shelf: it appears at once and only the pictures in view are drawn (scroll to draw more).
4. Search "MG996R", "servo", "capacitor 100", "condensateur", "regulator 5": the closest names come first; resistors no longer match "capacitor".
5. A 1 MΩ resistor shows as 1 MΩ (not 1000 kΩ).

## More boards and a NEMA 17 (1 Dec)

1. Parts → **Boards** (10): Arduino Uno, **Arduino Nano**, **Arduino Uno + Sensor Shield v5.0**, Breadboard, flight controller, and five WIRING boards (ESP32 DevKit V1, NodeMCU ESP8266, Raspberry Pi Pico, Arduino Mega 2560, ESP32-CAM). Only one Arduino at a time on the bench.
2. Nano: same chip as the Uno, same code. An LED from D3 through 220 Ω to GND blinks with `digitalWrite(3, …)`; the Nano's own L light follows pin 13.
3. Sensor Shield: every pin has G, V, S. An LED from S on pin 3 to G on pin 3 (with 220 Ω) blinks; a pot on VA0 / A0 / GA0 reads ≈ 512 at the middle. All G pins are GND and all V pins are 5 V (12.3 mA / 13.6 mA in the netlist test, same as the Uno). Build it for real says "Arduino pin 3 S", "pin 13 G (GND)".
4. WIRING boards: they sit on the mat with their pins up; wires can be drawn and checked, the code does not run (the panel says so).
5. Motors → Stepper motors: **NEMA 17 + A4988**. STEP on D3, DIR on D4: 50 pulses with DIR HIGH then 25 with DIR LOW = 25 steps, 45°; the pointer on the shaft turns; faster than 1,000 steps a second shows "too fast".
6. A Nano's shopping list asks for a mini-USB / USB-C cable instead of A-to-B.

## Telegram bot, first version (1 Dec)

1. `npm run bot:build` then `node bot/test.mjs`: 23 checks with a pretend Telegram, including the 27 projects as buttons, search in 3 languages, the language memory, the secret check and the setup.
2. In Telegram, after the setup in `bot/README.md`:
   - `/start` → welcome in the phone's language.
   - `/projects` → 27 buttons.
   - Write "voiture robot" → one button. Tap it: Emery Lab opens on the robot car, in French.
3. Lab link: `lab.html?p=sonar_radar&lang=fr` opens Radar sonar in French; the address bar is tidied to `lab.html`, so a reload doesn't reopen it. The work that was on the bench is kept in My projects.
4. Write a question ("why does my LED not light?") → "I can't answer questions yet" plus the LED projects. Send a photo → "coming soon".

## Phones: radar and zoom (2 Dec)

1. Phone held upright, open `lab.html?p=sonar_radar`:
   - The radar screen is small in the bottom-left corner, not over the bench.
   - Tap its title (or −) to fold it to one line, which shows the last angle and distance. Tap + to open it again.
   - In the test room it sits in the same corner.
2. Phone held upright, open `lab.html?p=quad_f450`: the whole drone fits on the screen, and pinching out goes further back than before. The haze no longer hides it from far away.
3. A Telegram link to a project opens that project without the "Welcome back" message about the previous one.

## Every screen size (3 Dec)

Checked with an automatic sweep at 7 sizes (small phone 360×740, iPhone 390×844,
phone sideways 844×390, iPad 820×1180, iPad sideways 1180×820, laptop 1440×900,
big screen 1920×1080) across the lab, the tabs, the course, the menus, the dialogs,
the test room, the radar, the build guide and the "Build it for real" list.

- Phone sideways now uses the phone layout (bottom bar, slide-in panels) in a compact
  form, instead of the squeezed desktop layout.
- iPad held upright uses the phone layout too, so the bench is no longer a thin strip.
- The Browser panel moves below the mission card when they would overlap.
- "Build it for real" shows each part as a card on phones (no cut-off columns).
- Floating tools (multimeter, guide, radar) never run off the top or bottom.
- The build guide shows the 3D view and the step side by side on a sideways phone.

## Sideways phones, drone pads, radar, speed (4 Dec)

- Sideways phone: the tool row folds away (tap a tab to open it, picking a tool closes it).
- Test room on a sideways phone fills the screen under the top bar; "Close" brings the lab back.
- "⛶ Full screen" hides the phone's browser bars (Android; iPhones don't allow it for pages).
- Drone pads: smaller on sideways and narrow phones, Arm and Fast stacked in the middle.
- Radar screen: drag its title to move it anywhere; − and + make it smaller or bigger.
- Fixed: a traffic-light card showed in the drone and radar rooms; the radar status said "Infinity cm".
- Speed on phones: sharper-than-needed rendering cut (pixel ratio 1.25), plain shadows redrawn every
  third frame, and a reversed depth buffer instead of the slow log one where the phone supports it.

## Emery 2.0.1: WhatsApp, Email and Contacts removed (5 Dec)

- Removed: reading WhatsApp messages (and the island message card, the scam guard on arriving
  messages, "Did I forget anyone?", messages held during focus), Emery sending email itself
  (Settings → Email, the saved mailbox password is deleted at start), and Settings → Contacts.
- Kept: voice drafts ("write a WhatsApp to…", "email…") open your own WhatsApp or mail app with
  the text; you pick the person and press Send. "Is this a scam?" on a file or a forwarded
  Telegram message still works. Focus mode still notices distractions and calls the break.
- Dictation starts off for new installs: Settings → General → Dictation → "Turn on".
- Checked: cargo check and the 42 Rust tests on Linux, tsc, both builds, the Settings page
  (15 sections, no WhatsApp/Contacts/Email, no errors); Windows build on GitHub Actions.

## Emery 2.0.2: chat works without a key (5 Dec)

- No AI key at all → text questions go to Emery's free AI (the bot's Worker, POST /app,
  daily limit per person shared with the website chat). Covers the island chat, the Lab
  chat, the Builder, quizzes and helpers, and the personal Telegram bot on the PC.
  Never files, screenshots or audio. Settings → AI chat → "Use Emery's free AI when I have
  no key" (on by default) switches it off; the privacy line says so.
- Fixed: the Groq backup used two models Groq shut down on 16 Aug 2026; now gpt-oss-120b /
  gpt-oss-20b (short thinking, retried plainly if Groq refuses the extra settings).
- Checked: cargo check, 44 Rust tests (2 new for the prompt conversion), tsc, both builds,
  46 bot tests (4 new for /app), Settings → AI chat screenshot. Not checked from here: a
  real call from the installed app to the live Worker.

## Emery 2.0.3: the Lab no longer opens zoomed far out in the PC app (5 Dec)

- The PC app's Lab window is a few pixels wide for a moment while it opens; the camera
  measured then and stayed miles away. Now tiny sizes are ignored, the "fit" distance never
  assumes a window thinner than 0.35:1, and while nobody has moved the camera it re-frames
  when the window changes size (choosing Overview / Fit all turns that back on).
- Checked in a browser started at 30×20 px then 1600×900, then 1100×900: framed both times.
- "Needs internet" line under Emery now says only Emery's answers use the internet.

## "Install the app" on phones (5 Dec)

- Phones and tablets (not computers, not the PC app, not once installed): "📲 Install the app
  on this phone" in the ••• menu, and after a minute of use a small bar (again at most every
  14 days after "Not now"). Android/Chrome: one tap opens Chrome's own install box. iPhone/iPad:
  shows Safari's Share → Add to Home Screen steps. Other browsers: their ⋮ menu steps.
- Checked with an Android and an iPhone phone in Playwright: bar shown, Chrome's prompt called
  on Android, Safari steps on iPhone, menu item present, no errors.

## "My AI key" in the web Lab, and "new version ready" (6 Dec)

- ••• → 🔑 My AI key (web only; the PC app has Settings → AI chat): Gemini or Groq (free
  keys), Claude or OpenAI (pay per use). The key is tested before it is saved, kept only in
  this browser (localStorage), and the Lab then calls that company directly: no daily limit
  from Emery, nothing through Emery's server. Refused key → not saved; a key at its limit is
  saved (it works again later). The free limit message now points to it.
- Offline copy: when a new version takes over while an older one was running, a bar says
  "A new version is ready" with Reload (saves first). It also looks for a new version each
  time the app comes back to the screen.
- Checked (Playwright, phone size, Gemini pretended): wrong key refused and not saved, right
  key saved, the chat answered from the own key, the free AI never called, no errors.
  Not checked from here: real calls to each company from a browser (Groq's browser support
  in particular).
