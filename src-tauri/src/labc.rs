// Emery Lab: compile the student's own Arduino code, on this computer, offline.
//
//   • The compiler is Arduino's official avr-gcc. Emery uses one it finds (its
//     own copy in %LOCALAPPDATA%\Emery\avr-gcc, an Arduino IDE install, or one
//     on PATH), or downloads Arduino's package once when the student clicks
//     "Install the compiler" (≈ 52 MB, checked against Arduino's SHA-256).
//   • The code is built against Emery's own small Arduino core (MIT, lab-core/),
//     embedded in this binary, so what runs in the lab is what was compiled.
//   • Nothing is sent anywhere; the build happens in a temporary folder.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter};

/// Arduino's own toolchain package for Windows (from its package_index).
const AVR_GCC_URL: &str = "https://downloads.arduino.cc/tools/avr-gcc-7.3.0-atmel3.6.1-arduino7-i686-w64-mingw32.zip";
const AVR_GCC_SHA256: &str = "a54f64755fff4cb792a1495e5defdd789902a2a3503982e81b898299cf39800e";
const AVR_GCC_SIZE: u64 = 52_519_412;

/// The lab's Arduino core, compiled with every sketch.
const CORE: &[(&str, &str)] = &[
    ("Arduino.h", include_str!("../../lab-core/Arduino.h")),
    ("lab_internal.h", include_str!("../../lab-core/lab_internal.h")),
    ("Print.h", include_str!("../../lab-core/Print.h")),
    ("print.cpp", include_str!("../../lab-core/print.cpp")),
    ("abi.cpp", include_str!("../../lab-core/abi.cpp")),
    ("labfont.h", include_str!("../../lab-core/labfont.h")),
    ("Adafruit_GFX.h", include_str!("../../lab-core/Adafruit_GFX.h")),
    ("gfx.cpp", include_str!("../../lab-core/gfx.cpp")),
    ("Adafruit_SSD1306.h", include_str!("../../lab-core/Adafruit_SSD1306.h")),
    ("ssd1306.cpp", include_str!("../../lab-core/ssd1306.cpp")),
    ("SPI.h", include_str!("../../lab-core/SPI.h")),
    ("spi.cpp", include_str!("../../lab-core/spi.cpp")),
    ("tone.cpp", include_str!("../../lab-core/tone.cpp")),
    ("winterrupts.cpp", include_str!("../../lab-core/winterrupts.cpp")),
    ("WString.h", include_str!("../../lab-core/WString.h")),
    ("wstring.cpp", include_str!("../../lab-core/wstring.cpp")),
    ("pitches.h", include_str!("../../lab-core/pitches.h")),
    ("core.cpp", include_str!("../../lab-core/core.cpp")),
    ("Servo.h", include_str!("../../lab-core/Servo.h")),
    ("servo.cpp", include_str!("../../lab-core/servo.cpp")),
    ("Wire.h", include_str!("../../lab-core/Wire.h")),
    ("wire.cpp", include_str!("../../lab-core/wire.cpp")),
    ("LiquidCrystal_I2C.h", include_str!("../../lab-core/LiquidCrystal_I2C.h")),
    ("lcd.cpp", include_str!("../../lab-core/lcd.cpp")),
    ("DHT.h", include_str!("../../lab-core/DHT.h")),
    ("dht.cpp", include_str!("../../lab-core/dht.cpp")),
    ("Adafruit_BMP280.h", include_str!("../../lab-core/Adafruit_BMP280.h")),
    ("bmp280.cpp", include_str!("../../lab-core/bmp280.cpp")),
    ("TM1637Display.h", include_str!("../../lab-core/TM1637Display.h")),
    ("tm1637.cpp", include_str!("../../lab-core/tm1637.cpp")),
    ("LedControl.h", include_str!("../../lab-core/LedControl.h")),
    ("ledcontrol.cpp", include_str!("../../lab-core/ledcontrol.cpp")),
    ("Keypad.h", include_str!("../../lab-core/Keypad.h")),
    ("keypad.cpp", include_str!("../../lab-core/keypad.cpp")),
    ("Stepper.h", include_str!("../../lab-core/Stepper.h")),
    ("stepper.cpp", include_str!("../../lab-core/stepper.cpp")),
    ("IRremote.h", include_str!("../../lab-core/IRremote.h")),
    ("IRremote.hpp", include_str!("../../lab-core/IRremote.hpp")),
    ("irremote.cpp", include_str!("../../lab-core/irremote.cpp")),
    ("lab_i2c.h", include_str!("../../lab-core/lab_i2c.h")),
    ("Adafruit_Sensor.h", include_str!("../../lab-core/Adafruit_Sensor.h")),
    ("BH1750.h", include_str!("../../lab-core/BH1750.h")),
    ("Adafruit_MPU6050.h", include_str!("../../lab-core/Adafruit_MPU6050.h")),
    ("Adafruit_INA219.h", include_str!("../../lab-core/Adafruit_INA219.h")),
    ("VL53L0X.h", include_str!("../../lab-core/VL53L0X.h")),
    ("Adafruit_SHT31.h", include_str!("../../lab-core/Adafruit_SHT31.h")),
    ("Adafruit_AHTX0.h", include_str!("../../lab-core/Adafruit_AHTX0.h")),
    ("Adafruit_MLX90614.h", include_str!("../../lab-core/Adafruit_MLX90614.h")),
    ("Adafruit_BME280.h", include_str!("../../lab-core/Adafruit_BME280.h")),
];

fn exe(name: &str) -> String {
    if cfg!(windows) {
        format!("{name}.exe")
    } else {
        name.to_string()
    }
}

fn own_dir() -> PathBuf {
    crate::platform::local_dir().join("avr-gcc")
}

/// The folder holding avr-g++, and where it came from.
fn find_toolchain() -> Option<(PathBuf, &'static str)> {
    let has = |bin: &Path| bin.join(exe("avr-g++")).is_file() && bin.join(exe("avr-objcopy")).is_file() && bin.join(exe("avr-ar")).is_file();
    for bin in [own_dir().join("avr").join("bin"), own_dir().join("bin")] {
        if has(&bin) {
            return Some((bin, "emery"));
        }
    }
    // An Arduino IDE install (1.x and 2.x keep tools here).
    let mut roots = Vec::new();
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        roots.push(PathBuf::from(local).join("Arduino15"));
    }
    roots.push(crate::platform::home_dir().join(".arduino15"));
    for root in roots {
        let tools = root.join("packages").join("arduino").join("tools").join("avr-gcc");
        if let Ok(rd) = fs::read_dir(&tools) {
            let mut versions: Vec<PathBuf> = rd.flatten().map(|e| e.path().join("bin")).filter(|b| has(b)).collect();
            versions.sort();
            if let Some(bin) = versions.pop() {
                return Some((bin, "arduino"));
            }
        }
    }
    // On PATH.
    if let Some(path) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path) {
            if has(&dir) {
                return Some((dir, "path"));
            }
        }
    }
    None
}

#[derive(Serialize)]
pub struct CompilerStatus {
    found: bool,
    /// "emery", "arduino" or "path".
    source: Option<&'static str>,
    download_mb: u64,
}

#[tauri::command]
pub fn lab_compiler_status() -> CompilerStatus {
    let t = find_toolchain();
    CompilerStatus { found: t.is_some(), source: t.map(|t| t.1), download_mb: AVR_GCC_SIZE / 1_000_000 }
}

#[derive(Clone, Serialize)]
struct Progress {
    done: u64,
    total: u64,
    stage: &'static str,
}

/// Download Arduino's avr-gcc once (the student clicked "Install"), check its
/// SHA-256, unpack it into %LOCALAPPDATA%\Emery\avr-gcc.
#[tauri::command]
pub async fn lab_compiler_install(app: AppHandle) -> Result<(), String> {
    if find_toolchain().is_some() {
        return Ok(());
    }
    let base = crate::platform::local_dir();
    fs::create_dir_all(&base).map_err(|e| e.to_string())?;
    let zip = base.join("avr-gcc-download.zip");
    let client = reqwest::Client::builder().timeout(Duration::from_secs(900)).build().map_err(|e| e.to_string())?;
    let mut resp = client.get(AVR_GCC_URL).send().await.map_err(|e| format!("Could not reach downloads.arduino.cc: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("downloads.arduino.cc answered {}", resp.status()));
    }
    let mut file = fs::File::create(&zip).map_err(|e| e.to_string())?;
    let mut hash = Sha256::new();
    let mut done: u64 = 0;
    let mut last = Instant::now();
    use std::io::Write;
    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        done += chunk.len() as u64;
        if done > AVR_GCC_SIZE + 1_000_000 {
            let _ = fs::remove_file(&zip);
            return Err("The download is bigger than expected; stopped.".into());
        }
        hash.update(&chunk);
        file.write_all(&chunk).map_err(|e| e.to_string())?;
        if last.elapsed() > Duration::from_millis(250) {
            last = Instant::now();
            let _ = app.emit_to("lab", "lab-compiler-progress", Progress { done, total: AVR_GCC_SIZE, stage: "download" });
        }
    }
    drop(file);
    let got: String = hash.finalize().iter().map(|b| format!("{b:02x}")).collect();
    if got != AVR_GCC_SHA256 {
        let _ = fs::remove_file(&zip);
        return Err("The downloaded file is not Arduino's original (checksum mismatch); it was deleted.".into());
    }
    let _ = app.emit_to("lab", "lab-compiler-progress", Progress { done, total: AVR_GCC_SIZE, stage: "unpack" });
    let dest = own_dir();
    let tmp = base.join("avr-gcc-unpacking");
    let _ = fs::remove_dir_all(&tmp);
    fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
    // Windows 10 and later ship tar (bsdtar), which reads .zip files.
    let mut cmd = Command::new(if cfg!(windows) { "tar.exe" } else { "unzip" });
    if cfg!(windows) {
        cmd.arg("-xf").arg(&zip).arg("-C").arg(&tmp);
    } else {
        cmd.arg("-q").arg(&zip).arg("-d").arg(&tmp);
    }
    hide_window(&mut cmd);
    let ok = cmd.status().map_err(|e| format!("Could not unpack: {e}"))?.success();
    let _ = fs::remove_file(&zip);
    if !ok {
        return Err("Unpacking the compiler failed.".into());
    }
    let _ = fs::remove_dir_all(&dest);
    fs::rename(&tmp, &dest).map_err(|e| e.to_string())?;
    if find_toolchain().map(|t| t.1) != Some("emery") {
        return Err("The compiler was unpacked but avr-g++ is missing.".into());
    }
    let _ = app.emit_to("lab", "lab-compiler-progress", Progress { done, total: AVR_GCC_SIZE, stage: "done" });
    Ok(())
}

#[cfg(windows)]
fn hide_window(cmd: &mut Command) {
    use std::os::windows::process::CommandExt;
    cmd.creation_flags(0x0800_0000);
}
#[cfg(not(windows))]
fn hide_window(_cmd: &mut Command) {}

#[derive(Serialize, Debug, PartialEq)]
pub struct Diagnostic {
    line: u32,
    col: u32,
    /// "error" or "warning".
    kind: String,
    message: String,
}

#[derive(Serialize)]
pub struct CompileResult {
    ok: bool,
    hex: String,
    /// Flash used, bytes (of 32 256).
    size: u32,
    diagnostics: Vec<Diagnostic>,
    /// Raw compiler output, for the curious.
    log: String,
}

/// gcc messages about the sketch: "sketch.ino:12:5: error: 'x' was not declared".
fn parse_diagnostics(out: &str) -> Vec<Diagnostic> {
    let mut list = Vec::new();
    for line in out.lines() {
        let Some(rest) = line.strip_prefix("sketch.ino:") else { continue };
        let mut parts = rest.splitn(4, ':');
        let (Some(l), Some(c), Some(kind), Some(msg)) = (parts.next(), parts.next(), parts.next(), parts.next()) else { continue };
        let kind = kind.trim();
        if kind != "error" && kind != "warning" && kind != "fatal error" {
            continue;
        }
        if let (Ok(line), Ok(col)) = (l.parse(), c.parse()) {
            list.push(Diagnostic { line, col, kind: if kind == "warning" { "warning".into() } else { "error".into() }, message: msg.trim().to_string() });
        }
    }
    list
}

fn run(cmd: &mut Command, limit: Duration) -> Result<(bool, String), String> {
    hide_window(cmd);
    let mut child = cmd.stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(|e| e.to_string())?;
    let start = Instant::now();
    loop {
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            let out = child.wait_with_output().map_err(|e| e.to_string())?;
            let text = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
            return Ok((status.success(), text));
        }
        if start.elapsed() > limit {
            let _ = child.kill();
            return Err("The compiler took too long and was stopped.".into());
        }
        std::thread::sleep(Duration::from_millis(30));
    }
}

/// Compile a sketch. `prototypes` are declarations of the sketch's own
/// functions (Arduino adds these so a function can be used before it is written).
#[tauri::command]
pub async fn lab_compile(source: String, prototypes: String) -> Result<CompileResult, String> {
    if source.len() > 200_000 || prototypes.len() > 20_000 {
        return Err("This program is too long.".into());
    }
    tauri::async_runtime::spawn_blocking(move || compile(&source, &prototypes)).await.map_err(|e| e.to_string())?
}

/// Where builds happen. In tests: the system's temp folder (another test points
/// the home folder elsewhere for a moment, and the app's own folder lives there).
fn build_root() -> PathBuf {
    if cfg!(test) {
        std::env::temp_dir().join("emery-lab-build-test")
    } else {
        crate::platform::local_dir().join("lab-build")
    }
}

fn compile(source: &str, prototypes: &str) -> Result<CompileResult, String> {
    let (bin, _) = find_toolchain().ok_or("No compiler yet: install it first.")?;
    // A folder of its own for each build: two builds at once (Run pressed twice) must not share files.
    static NEXT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    let n = NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let dir = build_root().join(format!("b{}-{n}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    for (name, text) in CORE {
        fs::write(dir.join(name), text).map_err(|e| e.to_string())?;
    }
    let sketch = format!("#include \"Arduino.h\"\n{prototypes}\n#line 1 \"sketch.ino\"\n{source}\n");
    fs::write(dir.join("sketch.cpp"), sketch).map_err(|e| e.to_string())?;
    let elf = dir.join("sketch.elf");
    let flags = [
        "-Os", "-mmcu=atmega328p", "-DF_CPU=16000000UL", "-DARDUINO=10819", "-std=gnu++11", "-fno-exceptions",
        "-fno-threadsafe-statics", "-ffunction-sections", "-fdata-sections", "-Wall", "-I.",
    ];
    // 1. The core and its libraries, into one library file (libcore.a). Like the
    // real Arduino core, only the parts a program uses are built into it: a
    // sketch with its own ISR(INT0_vect) or timer interrupt still links.
    let sources: Vec<&str> = CORE.iter().map(|(name, _)| *name).filter(|name| name.ends_with(".cpp")).collect();
    let mut cc = Command::new(bin.join(exe("avr-g++")));
    cc.current_dir(&dir).args(flags).arg("-c").args(&sources);
    let (core_ok, core_log) = run(&mut cc, Duration::from_secs(90))?;
    if !core_ok {
        let _ = fs::remove_dir_all(&dir);
        return Err(format!("The lab's Arduino core did not build: {}", core_log.lines().find(|l| l.contains("error")).unwrap_or("").trim()));
    }
    let objects: Vec<String> = sources.iter().map(|s| s.replace(".cpp", ".o")).collect();
    let mut ar = Command::new(bin.join(exe("avr-ar")));
    ar.current_dir(&dir).arg("rcs").arg("libcore.a").args(&objects);
    let (ar_ok, ar_log) = run(&mut ar, Duration::from_secs(30))?;
    if !ar_ok {
        let _ = fs::remove_dir_all(&dir);
        return Err(format!("Could not pack the lab's Arduino core: {ar_log}"));
    }
    // 2. The sketch, linked with what it needs from libcore.a.
    let mut gpp = Command::new(bin.join(exe("avr-g++")));
    gpp.current_dir(&dir).args(flags).args(["-Wl,--gc-sections", "sketch.cpp", "-L.", "-lcore", "-o", "sketch.elf"]);
    let (ok, log) = run(&mut gpp, Duration::from_secs(90))?;
    let mut diagnostics = parse_diagnostics(&log);
    if !ok {
        if diagnostics.is_empty() {
            diagnostics.push(Diagnostic { line: 0, col: 0, kind: "error".into(), message: log.lines().find(|l| l.contains("error")).unwrap_or("The program could not be built.").trim().to_string() });
        }
        let _ = fs::remove_dir_all(&dir);
        return Ok(CompileResult { ok: false, hex: String::new(), size: 0, diagnostics, log });
    }
    let hex_path = dir.join("sketch.hex");
    let mut objcopy = Command::new(bin.join(exe("avr-objcopy")));
    objcopy.args(["-O", "ihex", "-R", ".eeprom"]).arg(&elf).arg(&hex_path);
    let (ok2, log2) = run(&mut objcopy, Duration::from_secs(30))?;
    if !ok2 {
        let _ = fs::remove_dir_all(&dir);
        return Err(format!("Could not make the .hex: {log2}"));
    }
    let hex = fs::read_to_string(&hex_path).map_err(|e| e.to_string())?;
    let size = hex_bytes(&hex);
    let _ = fs::remove_dir_all(&dir);
    Ok(CompileResult { ok: true, hex, size, diagnostics, log })
}

/// Bytes of program in an Intel HEX file (data records only).
fn hex_bytes(hex: &str) -> u32 {
    hex.lines()
        .filter(|l| l.len() > 9 && &l[7..9] == "00")
        .filter_map(|l| u32::from_str_radix(&l[1..3], 16).ok())
        .sum()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_gcc_messages() {
        let out = "sketch.ino: In function 'void loop()':\nsketch.ino:7:3: error: 'digitalWrit' was not declared in this scope\nsketch.ino:9:1: warning: unused variable 'x' [-Wunused-variable]\ncore.cpp:3:1: error: not ours\n";
        let d = parse_diagnostics(out);
        assert_eq!(d.len(), 2);
        assert_eq!(d[0], Diagnostic { line: 7, col: 3, kind: "error".into(), message: "'digitalWrit' was not declared in this scope".into() });
        assert_eq!(d[1].kind, "warning");
    }

    #[test]
    fn counts_hex_bytes() {
        assert_eq!(hex_bytes(":100000000C9434000C9446000C9446000C9446006A\n:00000001FF\n"), 16);
    }

    #[test]
    fn compiles_blink_when_a_compiler_is_here() {
        if find_toolchain().is_none() {
            return;
        }
        let r = compile("void setup(){pinMode(13,OUTPUT);}\nvoid loop(){digitalWrite(13,HIGH);delay(500);digitalWrite(13,LOW);delay(500);}", "").unwrap();
        assert!(r.ok, "{}", r.log);
        assert!(r.size > 200);
        let bad = compile("void setup(){}\nvoid loop(){ digitalWrit(13, HIGH); }", "").unwrap();
        assert!(!bad.ok);
        assert_eq!(bad.diagnostics[0].line, 2);
        // A function used before it is written works with the prototypes,
        // and line numbers still match the student's code.
        let two = "void setup(){ blinkTimes(3); }\nvoid loop(){ x++; }\nvoid blinkTimes(int n) { }\n";
        let r2 = compile(two, "void blinkTimes(int n);").unwrap();
        assert!(!r2.ok);
        assert_eq!(r2.diagnostics.iter().filter(|d| d.kind == "error").map(|d| d.line).collect::<Vec<_>>(), vec![2]);
        let r3 = compile("#include <Servo.h>\nServo s;\nvoid setup(){ s.attach(9); go(); }\nvoid loop(){}\nvoid go(){ s.write(90); }", "void go();").unwrap();
        assert!(r3.ok, "{}", r3.log);
        // Every library of the core builds (the PC app once forgot some), with String,
        // print in HEX and the libraries' own classes.
        let libs = "#include <TM1637Display.h>\n#include <LedControl.h>\n#include <Keypad.h>\n#include <Stepper.h>\n#include <IRremote.hpp>\n#include <LiquidCrystal_I2C.h>\n#include <DHT.h>\n#include <Adafruit_GFX.h>\n#include <Adafruit_SSD1306.h>\n#include <SPI.h>\nAdafruit_SSD1306 oled(128, 64, &Wire, -1);\n\
            TM1637Display d(2, 3);\nLedControl lc(12, 11, 10, 1);\nchar keys[1][1] = {{'1'}};\nbyte r[1] = {4}, c[1] = {5};\nKeypad pad(makeKeymap(keys), r, c, 1, 1);\nStepper m(2048, 6, 8, 7, 9);\nString s = \"x\";\n\
            void setup(){ Serial.begin(9600); oled.begin(SSD1306_SWITCHCAPVCC, 0x3C); oled.println(3.5); oled.display(); IrReceiver.begin(A0); d.showNumberDec(12); lc.shutdown(0, false); m.setSpeed(10); s += 5; Serial.println(s); Serial.println(255, HEX); }\n\
            void loop(){ if (pad.getKey()) m.step(1); if (IrReceiver.decode()) IrReceiver.resume(); }";
        let r4 = compile(libs, "").unwrap();
        assert!(r4.ok, "{}", r4.log);
        // A sketch with its own interrupt handlers links, as on a real Uno: the core's
        // tone, attachInterrupt and IR parts are only built in when used.
        let own = "volatile int n;\nISR(PCINT0_vect){ n++; }\nISR(INT0_vect){ n++; }\nISR(TIMER2_COMPA_vect){ n++; }\nvoid setup(){ PCICR |= 1; }\nvoid loop(){}";
        let r5 = compile(own, "").unwrap();
        assert!(r5.ok, "{}", r5.log);
    }
}
