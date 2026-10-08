// "Take a note", "write me a pizza recipe and save it", 📄 on an answer:
// the document is saved on this PC (Documents\Emery Notes, as a Word file)
// and sent where Settings → Memory & notes says: a new Google Doc (default),
// a Notion page, or the Word file itself. Rust: docs.rs.

import { Bridge } from "../core/bridge";
import { State } from "../core/state";
import { t, promptLanguage } from "../core/i18n";

function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The question that makes the chat write a document in the light format docs.rs reads. */
export function docQuery(request: string, title: string): string {
  return (
    `Write this for me as a document I will keep: ${request}\n` +
    (title ? `Title: ${title}\n` : "") +
    `Write it in ${promptLanguage()}. Format it like this, and nothing else: section headings on their own line ` +
    `starting with "## ", list items starting with "- ", plain paragraphs otherwise. No title line (I add it), ` +
    `no ** or other marks, no intro like "Here is your document".`
  );
}

/** The document as the chat shows it: headings without their marks. */
export function forChat(text: string): string {
  return text
    .split("\n")
    .map((l) => l.replace(/^#{1,6}\s+/, "").replace(/\*\*/g, ""))
    .join("\n")
    .trim();
}

/** A title from the text when none was given: its first words. */
export function titleFrom(text: string): string {
  const first = text.split("\n").map((l) => l.replace(/^[#\-*\s]+/, "").trim()).find(Boolean) ?? "";
  return first.split(/\s+/).slice(0, 7).join(" ").replace(/[.:;,!?]+$/, "") || t("notes.untitled");
}

/** Saves a document and says, in the user's words, where it went. */
export async function deliverDoc(title: string, text: string): Promise<string> {
  try {
    const r = await Bridge.docsSave(title || titleFrom(text), text, today());
    if (r.target === "notion") return t("notes.inNotion");
    if (r.target === "pc") return t("notes.onPc", { path: r.path });
    return r.pasted ? t("notes.inGoogle") : t("notes.pasteGoogle");
  } catch (err) {
    return t("notes.failed", { err: String(err).replace(/^Error:\s*/, "") });
  }
}

/** Where notes go, in words ("Google Docs"). */
export function targetName(): string {
  const target = State.settings.notesTarget ?? "google";
  return t(`notes.target.${target}`);
}
