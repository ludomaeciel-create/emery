// Who Emery is explaining to. Every explanation (failed step, recap, stuck
// agent, screen) is written for this reader, in their language.

import { State } from "./state";
import { promptLanguage } from "./i18n";

export type Level = "beginner" | "student" | "pro";

const READER: Record<Level, string> = {
  beginner:
    "The reader is a beginner learning to code (it may be a teenager or someone new to programming). " +
    "Use very simple words. Explain any technical word in a few words the first time. Short sentences. " +
    "One everyday comparison if it really helps. Be encouraging, never condescending.",
  student:
    "The reader is a student who knows the basics of programming. Use the correct technical terms, " +
    "and explain anything advanced in one short sentence.",
  pro: "The reader is an experienced developer. Be concise and precise; skip the basics.",
};

/** The reader and the language, for the end of any explanation prompt. */
export function forReader(): string {
  const level = (State.settings.learnerLevel as Level) ?? "beginner";
  return `${READER[level] ?? READER.beginner} Answer in ${promptLanguage()}.`;
}
