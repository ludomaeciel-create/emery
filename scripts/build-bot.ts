// Builds bot/worker.js: the Emery Lab Telegram bot as ONE file, ready to paste
// into a Cloudflare Worker (see bot/README.md). It holds the list of ready
// projects in the three languages, taken from the lab itself.
//
//   npm run bot:build
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { __dicts } from "../src/lab/i18n";

const root = resolve(import.meta.dirname, "..");
const dicts = __dicts as unknown as Record<"EN" | "FR" | "SW", Record<string, string>>;
const src = readFileSync(resolve(root, "src/lab/projects.ts"), "utf8");
const levelOf = (id: string) => new RegExp(`id: "${id}",\\s*level: "(\\w+)"`).exec(src)?.[1] ?? "beginner";

const ids = Object.keys(dicts.EN)
  .filter((k) => /^lab\.p\.[a-z0-9_]+\.title$/.test(k))
  .map((k) => k.split(".")[2]);
const projects = ids.map((id) => ({
  id,
  level: levelOf(id),
  en: [dicts.EN[`lab.p.${id}.title`], dicts.EN[`lab.p.${id}.learn`] ?? ""],
  fr: [dicts.FR[`lab.p.${id}.title`], dicts.FR[`lab.p.${id}.learn`] ?? ""],
  sw: [dicts.SW[`lab.p.${id}.title`], dicts.SW[`lab.p.${id}.learn`] ?? ""],
}));

const body = readFileSync(resolve(root, "bot/worker.src.js"), "utf8");
const out = body.replace("/*PROJECTS*/ []", JSON.stringify(projects, null, 1));
writeFileSync(resolve(root, "bot/worker.js"), `// Built by "npm run bot:build" from bot/worker.src.js. Do not edit: edit worker.src.js.\n${out}`);
console.log(`bot/worker.js: ${projects.length} projects`);
