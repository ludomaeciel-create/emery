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

/**
 * The page's own code failed to load (usually a stale cached copy while the dev
 * server was changing files): reload, at most 3 times a minute, instead of
 * staying an invisible window.
 */
function healByReloading() {
  try {
    const now = Date.now();
    const tries = (JSON.parse(sessionStorage.getItem("emery-reloads") ?? "[]") as number[]).filter((t) => now - t < 60_000);
    if (tries.length >= 3) {
      uiLog("still failing after 3 reloads: giving up for a minute");
      return;
    }
    tries.push(now);
    sessionStorage.setItem("emery-reloads", JSON.stringify(tries));
    uiLog(`reloading the page (try ${tries.length} of 3)`);
    setTimeout(() => location.reload(), 1200);
  } catch {
    // No session storage: don't loop.
  }
}

let ready = false;
/** Called by the page once its code started; failures after that don't reload. */
export function markReady() {
  ready = true;
}

window.addEventListener(
  "error",
  (e) => {
    const target = e.target as { src?: string } | null;
    if (target && target !== (window as unknown) && target.src) {
      uiLog(`could not load ${target.src}`);
      if (!ready) healByReloading();
    } else if (!ready && e.message?.includes("SyntaxError")) {
      uiLog(`error: ${e.message} (${e.filename}:${e.lineno})`);
      healByReloading();
    }
    else uiLog(`error: ${e.message} (${e.filename}:${e.lineno})${e.error?.stack ? "\n" + e.error.stack : ""}`);
  },
  true,
);
window.addEventListener("unhandledrejection", (e) => {
  const r = e.reason as { stack?: string } | string;
  uiLog(`unhandled: ${typeof r === "string" ? r : r?.stack ?? String(r)}`);
});
uiLog(`page start: ${location.pathname}`);
