# Emery

A free pal that lives at the top of your Windows screen. Emery the octopus
watches your coding agents, lets you approve what they want to run, explains
what they did, and — soon — handles everyday tasks by voice.

> Version 2.0 — in development.

## Run it on your PC (development build)

You need **Node.js 20+**, **Rust**, **Git** and the **Microsoft C++ Build Tools**.

```powershell
git clone https://github.com/ludomaeciel-create/emery.git
cd emery
npm install
npm run tauri dev
```

The first run compiles everything and can take 5–15 minutes. After that it
starts in seconds. Emery appears at the top centre of your screen; hover the
top edge to wake it. Quit from the octopus icon in the system tray.

To get updates later:

```powershell
cd emery
git pull
npm install
npm run tauri dev
```

### Connect Claude Code

Tray icon → **Settings…** → **Install hooks**. Emery backs up
`~/.claude/settings.json`, shows exactly what changes, and writes only after
you confirm. If Emery is closed, Claude Code keeps working as normal.

## What's inside

| Folder | What |
|---|---|
| `src/pal/` | The octopus: `octopus.ts` draws it, `engine.ts` animates it |
| `src/core/lofi.ts` | Lofi music generated live while an agent works |
| `src/island/`, `src/views/` | The island at the top of the screen and its views |
| `src-tauri/` | Rust side: window, hook pipe, settings, integrations |
| `hook/` | `emery-hook.exe`, the relay Claude Code calls |
| `sounds/` | Emery's 28 sound effects, made by `npm run sounds` |
| `scripts/` | Icon and sound generators, installer packing |

## Scripts

- `npm run tauri dev` — run Emery with live reload
- `npm run pack` — build the Windows installer into `release/`
- `npm run icons` — redraw the app icon
- `npm run sounds` — regenerate the sound effects

## Licence

MIT, see [LICENSE](LICENSE). Third-party notices are in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). Emery's octopus, icon and
sounds are drawn and synthesised in this repository.
