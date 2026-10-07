// The preview card: what Emery is about to send, call, add or remember, with
// every field editable. Nothing leaves the PC until the user presses the main
// button — and for WhatsApp, the mail app and Google Calendar, they still
// press Send or Save there.

import { h } from "./dom";
import { Bridge } from "../core/bridge";
import { t, lang } from "../core/i18n";

export type CardAction = "whatsapp" | "email" | "call" | "calendar" | "reminder";
export const CARD_ACTIONS: readonly string[] = ["whatsapp", "email", "call", "calendar", "reminder"];

export interface CardHooks {
  /** The action went through (or was cancelled): show this line in the chat. */
  done(message: string, ok: boolean): void;
  /** Something failed; the card stays so it can be fixed and tried again.
   *  Returns the words to show on the card. */
  failed(err: unknown): string;
  resize(): void;
}

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

/** "2026-10-09T15:00" one hour later, in the same local format. */
function plusHour(local: string): string {
  const d = new Date(local);
  if (Number.isNaN(d.getTime())) return local;
  d.setHours(d.getHours() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Keeps only "YYYY-MM-DDTHH:MM", the format a datetime-local field takes. */
function localValue(v: string): string {
  const m = v.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  return m ? `${m[1]}T${m[2]}` : "";
}

function field(label: string, input: HTMLElement): HTMLElement {
  return h("label", { class: "act-field" }, h("span", { text: label }), input);
}

function textInput(value: string, placeholder = ""): HTMLInputElement {
  return h("input", { type: "text", value, placeholder, spellcheck: "false" }) as HTMLInputElement;
}

function when(value: string): HTMLInputElement {
  return h("input", { type: "datetime-local", value: localValue(value) }) as HTMLInputElement;
}

function area(value: string, rows = 3): HTMLTextAreaElement {
  const a = h("textarea", { rows: String(rows), spellcheck: "true" }) as HTMLTextAreaElement;
  a.value = value;
  return a;
}

export async function buildActionCard(
  action: CardAction,
  args: Record<string, unknown>,
  hooks: CardHooks,
): Promise<HTMLElement> {
  const said = str(args.contact).trim();
  const name = str(args.contactName).trim() || said || t("card.someone");
  const unknown = said !== "" && !str(args.contactName).trim();

  const fields = h("div", { class: "act-fields" });
  const buttons = h("div", { class: "act-buttons" });
  const note = h("div", { class: "act-note" });
  const card = h("div", { class: "act-card" });
  const title = h("div", { class: "act-title" });
  card.append(title, fields, note, buttons);

  // Typing in the card must not reach the island's own keys (Escape closes it).
  card.addEventListener("keydown", (e) => e.stopPropagation());

  let busy = false;
  const run = async (btn: HTMLButtonElement, job: () => Promise<string>) => {
    if (busy) return;
    busy = true;
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = t("card.sending");
    note.classList.remove("err");
    try {
      hooks.done(await job(), true);
    } catch (err) {
      note.textContent = hooks.failed(err);
      note.classList.add("err");
      hooks.resize();
    } finally {
      busy = false;
      btn.disabled = false;
      btn.textContent = label;
    }
  };
  const button = (label: string, cls: string, job: () => Promise<string>) => {
    const b = h("button", { class: `btn ${cls}`, text: label }) as HTMLButtonElement;
    b.addEventListener("click", () => void run(b, job));
    return b;
  };
  /** Shorter / More polite: rewrites the text in place. */
  const rewriter = (label: string, how: string, target: HTMLTextAreaElement) => {
    const b = h("button", { class: "btn ghost", text: label }) as HTMLButtonElement;
    b.addEventListener("click", async () => {
      if (busy || !target.value.trim()) return;
      busy = true;
      b.disabled = true;
      try {
        target.value = await Bridge.voiceRewrite(target.value, how);
      } catch (err) {
        note.textContent = hooks.failed(err);
        note.classList.add("err");
      } finally {
        busy = false;
        b.disabled = false;
      }
    });
    return b;
  };
  const cancel = h("button", { class: "btn secondary", text: t("card.cancel") });
  cancel.addEventListener("click", () => hooks.done(t("card.cancelled"), false));
  const hint = (text: string) => {
    note.textContent = text;
  };

  switch (action) {
    case "whatsapp": {
      title.textContent = `💬 ${t("card.whatsapp", { name })}`;
      const phone = textInput(str(args.phone), "+33 6 12 34 56 78");
      const text = area(str(args.text));
      fields.append(field(t("card.number"), phone), text);
      if (unknown && !phone.value) hint(t("card.notContact", { name: said }));
      buttons.append(
        button(t("card.openWhatsapp"), "primary", async () => {
          await Bridge.voiceRun("whatsapp", { phone: phone.value, text: text.value }, "", "");
          return t("card.waOpened");
        }),
        rewriter(t("card.shorter"), "shorter", text),
        rewriter(t("card.polite"), "polite", text),
        cancel,
      );
      break;
    }
    case "email": {
      title.textContent = `✉️ ${t("card.email")}${str(args.contactName) ? ` · ${name}` : ""}`;
      const to = textInput(str(args.to), "name@example.com");
      const subject = textInput(str(args.subject));
      const body = area(str(args.body), 4);
      fields.append(field(t("card.to"), to), field(t("card.subject"), subject), body);
      const ready = (await Bridge.emailReady()) ?? false;
      if (unknown && !to.value) hint(t("card.notContact", { name: said }));
      else if (!ready) hint(t("card.noEmailSetup"));
      const openMail = button(t("card.openMail"), ready ? "secondary" : "primary", async () => {
        await Bridge.voiceRun("email", { to: to.value, subject: subject.value, body: body.value }, "", "");
        return t("card.mailOpened");
      });
      if (ready) {
        buttons.append(
          button(t("card.send"), "primary", async () => {
            await Bridge.emailSend(to.value, subject.value, body.value);
            return t("card.emailSent", { to: to.value });
          }),
        );
      }
      buttons.append(openMail, rewriter(t("card.shorter"), "shorter", body), rewriter(t("card.polite"), "polite", body), cancel);
      break;
    }
    case "call": {
      title.textContent = `📞 ${t("card.call", { name })}`;
      const phone = textInput(str(args.phone), "+33 6 12 34 56 78");
      fields.append(field(t("card.number"), phone));
      hint(unknown && !phone.value ? t("card.notContact", { name: said }) : t("card.phoneHint"));
      buttons.append(
        button(t("card.callNow"), "primary", async () => {
          await Bridge.voiceRun("call", { phone: phone.value }, "", "");
          return t("card.calling", { name: str(args.contactName) || phone.value });
        }),
        cancel,
      );
      break;
    }
    case "calendar": {
      title.textContent = `📅 ${t("card.calendar")}`;
      const name_ = textInput(str(args.title));
      const start = when(str(args.start));
      const end = when(str(args.end) || plusHour(str(args.start)));
      const details = area(str(args.details), 2);
      start.addEventListener("change", () => {
        if (!end.value || end.value <= start.value) end.value = plusHour(start.value);
      });
      fields.append(field(t("card.title"), name_), h("div", { class: "act-pair" }, field(t("card.when"), start), field(t("card.until"), end)), details);
      buttons.append(
        button(t("card.addCal"), "primary", async () => {
          await Bridge.voiceRun(
            "calendar",
            { title: name_.value, start: start.value, end: end.value || plusHour(start.value), details: details.value },
            "",
            "",
          );
          return t("card.calOpened");
        }),
        cancel,
      );
      break;
    }
    case "reminder": {
      title.textContent = `⏰ ${t("card.reminder")}`;
      const text = textInput(str(args.text));
      const at = when(str(args.at));
      fields.append(text, field(t("card.when"), at));
      buttons.append(
        button(t("card.setReminder"), "primary", async () => {
          const ms = new Date(at.value).getTime();
          if (Number.isNaN(ms)) throw new Error(t("card.when"));
          await Bridge.reminderAdd(text.value, ms);
          const whenText = new Date(ms).toLocaleString(lang(), {
            weekday: "short", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short",
          });
          return t("card.reminderSet", { when: whenText, text: text.value.trim() });
        }),
        cancel,
      );
      break;
    }
  }
  queueMicrotask(hooks.resize);
  return card;
}
