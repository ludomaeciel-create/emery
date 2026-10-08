// The Arduino helper's knowledge: the errors students hit most with Arduino,
// ESP32 and other boards, and what they really mean. A match gives the AI the
// real cause up front (so "exit status 1" becomes "the Serial Monitor is
// holding the port"), and the boards plugged in right now tell it which port
// and board the student actually has. The AI then explains it in the student's
// language, at their level, with hardware steps (cable, port, buttons).

import { Bridge, onEvent } from "./bridge";
import { State } from "./state";

export interface Board {
  port: string;
  name: string;
  device: string;
  vid: string;
  pid: string;
  driverProblem: boolean;
}

export interface KnownIssue {
  key: string;
  /** The real cause and the fix, in English, for the AI. */
  hint: string;
}

const RULES: { key: string; test: RegExp; hint: string }[] = [
  {
    key: "notResponding",
    test: /programmer is not responding|stk500_(recv|getsync|disable)|not in sync|attempt \d+ of 10/i,
    hint: "The upload failed because the board didn't answer. Usual causes, most likely first: the wrong board or port is selected (Tools → Board, Tools → Port); the Serial Monitor/Plotter or another program holds the port; a charge-only USB cable; for Nano clones, Tools → Processor → 'ATmega328P (Old Bootloader)'; something wired to pins 0/1 (RX/TX).",
  },
  {
    key: "portBusy",
    test: /access is denied|port busy|resource busy|ser_open\(\): can't open|could not open port.*(denied|busy)|PermissionError.*COM/i,
    hint: "The COM port is being used by another program — usually the Serial Monitor/Plotter, a second IDE window, a 3D-printer app like Cura, or a previous upload still running. Close it and upload again.",
  },
  {
    key: "portGone",
    test: /could not open (port )?\S*(COM\d+|\/dev\/tty\S*).*(doesn'?t exist|not exist|FileNotFound|cannot find)|could not open port.*(FileNotFound|cannot find)|no such file or directory.*(COM\d|\/dev\/tty)|port .* not found|No upload port|Port monitor error/i,
    hint: "That port doesn't exist (any more): the board was unplugged, or Windows gave it a new COM number. Re-select Tools → Port.",
  },
  {
    key: "noBoard",
    test: /board .*not (found|available)|no device found|no boards? found|serial port not selected/i,
    hint: "No board was found: check the USB cable (many are charge-only), the driver (CH340/CP210x clones need one), and select the port.",
  },
  {
    key: "missingLibrary",
    test: /fatal error: [\w./-]+\.h: No such file or directory|[\w./-]+\.h: No such file|cannot open source file/i,
    hint: "A library is missing. Install it in Arduino IDE with Sketch → Include Library → Manage Libraries (search the .h name), or add it to lib_deps in platformio.ini. Check the exact name/case of the #include.",
  },
  {
    key: "notDeclared",
    test: /was not declared in this scope|undeclared identifier|is not declared/i,
    hint: "A name is used that the compiler doesn't know: a typo or wrong capital letter, a missing #include, a variable declared inside another function or {} block, or a pin name the selected board doesn't have.",
  },
  {
    key: "semicolon",
    test: /expected ['"‘]?;['"’]? before|expected ['"‘]?;['"’]? at end/i,
    hint: "A semicolon ; is missing — usually at the end of the line ABOVE the one the error points to.",
  },
  {
    key: "braces",
    test: /expected ['"‘]?\}['"’]? at end of input|expected declaration before ['"‘]?\}|expected unqualified-id before/i,
    hint: "Curly braces don't match: a { has no closing }, or there is one } too many. Use Tools → Auto Format to see the structure.",
  },
  {
    key: "tooBig",
    test: /sketch too big|text section exceeds available space|region [`'"]?\w+[`'"]? overflowed|will not fit in region/i,
    hint: "The program doesn't fit in the board's memory. Remove unused libraries and Serial prints, keep texts in flash with F(\"…\"), or use a bigger board (Mega, ESP32).",
  },
  {
    key: "lowRam",
    test: /low memory available, stability problems may occur|Global variables use (9\d|100)%/i,
    hint: "RAM is almost full, so the board may crash or behave strangely. Big arrays and String objects use it up; put texts in F(\"…\"), shrink arrays.",
  },
  {
    key: "espBoot",
    test: /Failed to connect to ESP(32|8266)|Wrong boot mode|Timed out waiting for packet header|No serial data received/i,
    hint: "The ESP board isn't in upload mode. Hold the BOOT (IO0) button while the upload starts and release it when 'Connecting…' moves on; check the port; try a lower Upload Speed.",
  },
  {
    key: "redefinition",
    test: /redefinition of|multiple definition of/i,
    hint: "Something is defined twice: two tabs/files each with setup() or loop(), a function written twice, or a library installed in two versions.",
  },
  {
    key: "conversion",
    test: /invalid conversion from|cannot convert ['"‘]?\w/i,
    hint: "A value of one type is used where another type is expected (for example a String where a char* or int is needed).",
  },
  {
    key: "brownout",
    test: /brownout detector was triggered|brownout/i,
    hint: "The board's power dropped and it reset. Motors, servos or LED strips draw too much from USB: power them separately and connect the grounds (GND) together.",
  },
  {
    key: "picoMount",
    test: /no drive to deploy|RPI-RP2|could not find.*uf2/i,
    hint: "The Pico isn't in upload mode: unplug it, hold BOOTSEL, plug it back in, then upload.",
  },
];

/** The known Arduino problem behind this error text, if any. */
export function knownIssue(text: string): KnownIssue | null {
  const rule = RULES.find((r) => r.test.test(text));
  return rule ? { key: rule.key, hint: rule.hint } : null;
}

/** True for a command or a project that is about a microcontroller. */
export function isHardware(text: string): boolean {
  return /\b(arduino-cli|platformio|pio |avrdude|esptool|bossac|picotool|\.ino\b|mpremote|ampy)/i.test(text);
}

export function boardsLine(): string {
  const boards = State.boards ?? [];
  if (boards.length === 0) return "No microcontroller board is plugged in right now.";
  return "Boards plugged in right now: " +
    boards.map((b) => `${b.name}${b.port ? ` on ${b.port}` : " (no COM port: driver missing or not working)"}`).join("; ") + ".";
}

/**
 * Extra context for an explanation, when it is about Arduino or another board
 * (or "" when it isn't).
 */
export function hardwareContext(errorOrScreen: string, command = ""): string {
  if (!State.settings.arduinoHelper) return "";
  const issue = knownIssue(errorOrScreen);
  const hardware = issue || isHardware(command) || isHardware(errorOrScreen) || isHardware(State.lastCwd);
  if (!hardware) return "";
  return (
    "\n\nThis is a microcontroller (Arduino / ESP32 / Pico) project. " +
    (issue ? `Known cause of this kind of error: ${issue.hint} ` : "") +
    `${boardsLine()} ` +
    "Give concrete hardware steps where they matter (cable, Tools → Board / Port, buttons, power, wiring) " +
    "and say which menu to click in Arduino IDE.\n"
  );
}

/** The screen question gets the boards too, in case Arduino IDE is on screen. */
export function screenContext(): string {
  if (!State.settings.arduinoHelper || (State.boards ?? []).length === 0) return "";
  return (
    ` If this is Arduino IDE or another microcontroller tool, read its output panel carefully: ` +
    `${boardsLine()} Match what you see against the selected board and port.`
  );
}

export interface BoardsChanged {
  boards: Board[];
  added: Board[];
  removed: Board[];
}

/** Keeps State.boards current and tells the island what was plugged in. */
export function registerBoards(onChange: (e: BoardsChanged) => void) {
  void Bridge.boardsList().then((b) => {
    State.boards = b ?? [];
  });
  void onEvent<BoardsChanged>("boards", (e) => {
    State.boards = e.boards;
    onChange(e);
  });
}
