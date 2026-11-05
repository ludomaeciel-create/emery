// Loaded before the island's own code, as a separate script, so that if that
// code fails to load or crashes at startup the reason still reaches Emery's log
// (a transparent window that never draws gives no other clue).

type Internals = { invoke?: (cmd: string, args?: unknown) => Promise<unknown> };

export function uiLog(line: string) {
  try {
    void (window as unknown as { __TAURI_INTERNALS__?: Internals }).__TAURI_INTERNALS__?.invoke?.("log_ui", { line: line.slice(0, 1500) })?.catch(() => {});
  } catch {
    // Nothing more we can do.
  }
}

window.addEventListener(
  "error",
  (e) => {
    const target = e.target as { src?: string } | null;
    if (target && target !== (window as unknown) && target.src) uiLog(`could not load ${target.src}`);
    else uiLog(`error: ${e.message} (${e.filename}:${e.lineno})${e.error?.stack ? "\n" + e.error.stack : ""}`);
  },
  true,
);
window.addEventListener("unhandledrejection", (e) => {
  const r = e.reason as { stack?: string } | string;
  uiLog(`unhandled: ${typeof r === "string" ? r : r?.stack ?? String(r)}`);
});
uiLog(`page start: ${location.pathname}`);
