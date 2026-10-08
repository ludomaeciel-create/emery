// Coding agents Emery listens to, by the name their hook passes (--agent).
// No name means Claude Code.

const NAMES: Record<string, string> = {
  gemini: "Gemini CLI",
  antigravity: "Antigravity",
  cursor: "Cursor",
};

/** Pill colours for agents we know; others get one from their name. */
export const AGENT_COLORS: Record<string, string> = {
  antigravity: "#60A5FA",
  cursor: "#D4D4D8",
};

/** "gemini" → "Gemini CLI"; empty → "Claude Code". */
export function agentDisplayName(agent?: string | null): string {
  if (!agent) return "Claude Code";
  return NAMES[agent] ?? agent;
}

/** By pill id: "agent_cursor" → "Cursor"; anything else is Claude Code. */
export function agentNameById(id: string): string {
  return id.startsWith("agent_") ? agentDisplayName(id.slice(6)) : "Claude Code";
}
