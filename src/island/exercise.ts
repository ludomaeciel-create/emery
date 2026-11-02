// "✍️ Your turn": picks a few lines the agent just wrote and hides them, so the
// student writes them back. Works without any AI: the lines come straight from
// the agent's real diff, and the check compares code, not wording.

export interface Exercise {
  file: string;
  /** Lines shown above the gap. */
  before: string;
  /** The hidden lines (what the agent wrote). */
  answer: string;
  /** Lines shown below the gap. */
  after: string;
}

const CODE_EXT = /\.(js|mjs|cjs|jsx|ts|tsx|py|ino|c|cc|cpp|h|hpp|java|kt|cs|go|rs|rb|php|swift|html|css|scss|vue|svelte|lua|dart|sh|ps1)$/i;

/** Languages where a line starting with # is a comment (in CSS it's a style rule, in C a directive). */
const HASH_COMMENTS = /\.(py|sh|rb|ps1|r|pl|toml|ya?ml)$/i;

/** A line worth hiding: real code, not a brace, a blank, an import or a comment. */
export function meaningful(line: string, file = ""): boolean {
  const s = line.trim();
  if (s.length < 6) return false;
  if (/^[{}()[\];,]+$/.test(s)) return false;
  if (/^(\/\/|\/\*|\*|<!--|--)/.test(s)) return false;
  if (s.startsWith("#") && HASH_COMMENTS.test(file)) return false;
  if (/^(import|from|using|package|#include|require\(|export \{)/.test(s)) return false;
  if (/^<\/?[a-z0-9]+>$/i.test(s)) return false;
  return true;
}

interface Hunk {
  file: string;
  /** The new version of the hunk: [text, added?] */
  lines: [string, boolean][];
}

export function parseDiff(diff: string): Hunk[] {
  const hunks: Hunk[] = [];
  let file = "";
  let cur: Hunk | null = null;
  for (const raw of diff.split(/\r?\n/)) {
    if (raw.startsWith("+++ ")) {
      file = raw.slice(4).replace(/^b\//, "").trim();
      cur = null;
    } else if (raw.startsWith("--- ") || raw.startsWith("diff ") || raw.startsWith("index ")) {
      cur = null;
    } else if (raw.startsWith("@@")) {
      cur = { file, lines: [] };
      hunks.push(cur);
    } else if (cur) {
      if (raw.startsWith("+")) cur.lines.push([raw.slice(1), true]);
      else if (raw.startsWith(" ")) cur.lines.push([raw.slice(1), false]);
      else if (raw === "") cur.lines.push(["", false]);
      // "-" lines are gone from the new version; "\ No newline" is ignored.
    }
  }
  return hunks.filter((h) => CODE_EXT.test(h.file) && h.lines.some(([, added]) => added));
}

/** Common indentation removed, so the snippet reads cleanly. */
function dedent(lines: string[]): string[] {
  const widths = lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)![0].length);
  const cut = widths.length ? Math.min(...widths) : 0;
  return lines.map((l) => l.slice(Math.min(cut, l.match(/^\s*/)![0].length)));
}

/**
 * The exercise: in the hunk with the most new code, the most meaningful run
 * of added lines; 1 to 3 lines from its middle are hidden. Null when the turn
 * wrote no code worth practising on. `skip` picks another one ("new exercise").
 */
export function pickExercise(diff: string, skip = 0): Exercise | null {
  type Cand = { hunk: Hunk; start: number; len: number; score: number };
  const cands: Cand[] = [];
  for (const hunk of parseDiff(diff)) {
    let i = 0;
    while (i < hunk.lines.length) {
      if (!hunk.lines[i][1]) {
        i++;
        continue;
      }
      let j = i;
      while (j < hunk.lines.length && hunk.lines[j][1]) j++;
      const run = hunk.lines.slice(i, j).map(([t]) => t);
      const score = run.filter((l) => meaningful(l, hunk.file)).length;
      if (score > 0) cands.push({ hunk, start: i, len: j - i, score });
      i = j;
    }
  }
  if (cands.length === 0) return null;
  cands.sort((a, b) => b.score - a.score);
  const c = cands[skip % cands.length];
  // Hide 1–3 meaningful lines from the middle of the run.
  const idx: number[] = [];
  for (let k = c.start; k < c.start + c.len; k++) if (meaningful(c.hunk.lines[k][0], c.hunk.file)) idx.push(k);
  const take = Math.min(idx.length >= 6 ? 3 : idx.length >= 3 ? 2 : 1, idx.length);
  // Another try on the same block moves the gap along it.
  const room = idx.length - take + 1;
  const shift = Math.floor(skip / cands.length) * take;
  const mid = (Math.max(0, Math.floor((idx.length - take) / 2)) + shift) % room;
  // A contiguous block: from the first chosen meaningful line to the last.
  const from = idx[mid];
  const to = idx[mid + take - 1];
  const all = c.hunk.lines.map(([t]) => t);
  const before = all.slice(Math.max(0, from - 8), from);
  const answer = all.slice(from, to + 1);
  const after = all.slice(to + 1, to + 6);
  const clean = dedent([...before, ...answer, ...after]);
  return {
    file: c.hunk.file,
    before: clean.slice(0, before.length).join("\n").replace(/^\n+/, ""),
    answer: clean.slice(before.length, before.length + answer.length).join("\n"),
    after: clean.slice(before.length + answer.length).join("\n").replace(/\n+$/, ""),
  };
}

/** Code compared without spaces, quote style or trailing semicolons. */
export function sameCode(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .replace(/'/g, '"')
      .replace(/`/g, '"')
      .split(/\r?\n/)
      .map((l) => l.trim().replace(/;+$/, ""))
      .join("")
      .replace(/\s+/g, "");
  return norm(a) === norm(b) && norm(a).length > 0;
}
