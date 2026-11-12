// Compiles every answer of the course's code exercises (src/lab/course-code.json)
// into the HEX files the simulator runs (src/lab/course/<id>_<n>.hex), so a
// student can try each answer on a phone too, where nothing can be compiled.
// Needs avr-gcc, like build-lab-hex.mjs. The .hex files are committed.
//   node scripts/build-course-hex.mjs
import { execFileSync } from "node:child_process";
import { readdirSync, mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

const root = resolve(import.meta.dirname, "..");
const core = join(root, "lab-core");
const out = join(root, "src/lab/course");
const flags = ["-mmcu=atmega328p", "-DF_CPU=16000000UL", "-Os", "-std=gnu++11", "-fno-exceptions", "-ffunction-sections", "-fdata-sections", `-I${core}`];

const lib = mkdtempSync(join(tmpdir(), "emery-core-"));
const sources = readdirSync(core).filter((f) => f.endsWith(".cpp"));
execFileSync("avr-g++", [...flags, "-c", ...sources.map((f) => join(core, f))], { cwd: lib, stdio: "inherit" });
execFileSync("avr-ar", ["rcs", "libcore.a", ...sources.map((f) => f.replace(/\.cpp$/, ".o"))], { cwd: lib, stdio: "inherit" });

for (const f of readdirSync(out).filter((f) => f.endsWith(".hex"))) rmSync(join(out, f));
const all = JSON.parse(readFileSync(join(root, "src/lab/course-code.json"), "utf8"));
for (const [id, ex] of Object.entries(all)) {
  ex.options.forEach((opt, n) => {
    const tmp = mkdtempSync(join(tmpdir(), "emery-course-"));
    const cpp = join(tmp, "sketch.cpp");
    writeFileSync(cpp, `#include "Arduino.h"\n#line 1 "sketch.ino"\n` + ex.template.replaceAll("___", opt));
    const elf = join(tmp, "sketch.elf");
    execFileSync("avr-g++", [...flags, "-Wl,--gc-sections", cpp, `-L${lib}`, "-lcore", "-o", elf], { stdio: "inherit" });
    execFileSync("avr-objcopy", ["-O", "ihex", "-R", ".eeprom", elf, join(out, `${id}_${n}.hex`)]);
    rmSync(tmp, { recursive: true });
    console.log(`${id}_${n}: ${opt}`);
  });
}
rmSync(lib, { recursive: true });
