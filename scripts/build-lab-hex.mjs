// Compiles the lab's ready projects (lab-projects/*.ino) against the Emery Lab
// mini core into Intel HEX files the simulator runs (src/lab/projects/*.hex).
// Needs avr-gcc (Linux: apt install gcc-avr avr-libc). The .hex files are
// committed, so building Emery itself does not need avr-gcc.
//   node scripts/build-lab-hex.mjs
import { execFileSync } from "node:child_process";
import { readdirSync, mkdtempSync, copyFileSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join, resolve, basename } from "node:path";
import { tmpdir } from "node:os";

const root = resolve(import.meta.dirname, "..");
const core = join(root, "lab-core");
const out = join(root, "src/lab/projects");
// The PC app carries its own copy of the core (src-tauri/src/labc.rs, CORE):
// a file missing there would build here but fail for students. Stop if so.
const labc = readFileSync(join(root, "src-tauri/src/labc.rs"), "utf8");
const missing = readdirSync(core).filter((f) => /\.(h|cpp)$/.test(f) && !labc.includes(`("${f}", include_str!("../../lab-core/${f}"))`));
if (missing.length) throw new Error(`Add to CORE in src-tauri/src/labc.rs: ${missing.join(", ")}`);

const flags = ["-mmcu=atmega328p", "-DF_CPU=16000000UL", "-Os", "-std=gnu++11", "-fno-exceptions", "-ffunction-sections", "-fdata-sections", `-I${core}`];

// The core and its libraries go into one library file first; each program is
// linked against it and takes only the parts it uses (like the real Arduino
// core, and like the PC app's compiler in labc.rs).
const lib = mkdtempSync(join(tmpdir(), "emery-core-"));
const sources = readdirSync(core).filter((f) => f.endsWith(".cpp"));
execFileSync("avr-g++", [...flags, "-c", ...sources.map((f) => join(core, f))], { cwd: lib, stdio: "inherit" });
execFileSync("avr-ar", ["rcs", "libcore.a", ...sources.map((f) => f.replace(/\.cpp$/, ".o"))], { cwd: lib, stdio: "inherit" });

for (const f of readdirSync(join(root, "lab-projects")).filter((f) => f.endsWith(".ino"))) {
  const name = basename(f, ".ino");
  const tmp = mkdtempSync(join(tmpdir(), "emery-lab-"));
  const cpp = join(tmp, `${name}.cpp`);
  writeFileSync(cpp, `#include "Arduino.h"\n#line 1 "${f}"\n` + readFileSync(join(root, "lab-projects", f), "utf8"));
  const elf = join(tmp, `${name}.elf`);
  execFileSync("avr-g++", [...flags, "-Wl,--gc-sections", cpp, `-L${lib}`, "-lcore", "-o", elf], { stdio: "inherit" });
  execFileSync("avr-objcopy", ["-O", "ihex", "-R", ".eeprom", elf, join(out, `${name}.hex`)]);
  copyFileSync(join(root, "lab-projects", f), join(out, f));
  const size = execFileSync("avr-size", [elf]).toString().trim().split("\n").pop();
  console.log(`${name}: ${size}`);
  rmSync(tmp, { recursive: true, force: true });
}
rmSync(lib, { recursive: true, force: true });
