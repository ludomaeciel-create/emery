// The Arduino helper's eyes: which microcontroller boards are plugged in.
//
// Windows keeps the list of serial ports in the registry
// (HKLM\HARDWARE\DEVICEMAP\SERIALCOMM); reading it is cheap, so a small loop
// checks it every few seconds while the helper is on. Only when that list
// changes does Emery ask Windows for the details (USB vendor and product ids,
// and whether the driver works), which says what the board is: an official
// Uno, a CH340 clone, an ESP32, a Raspberry Pi Pico…
//
// Read-only: Emery never opens a port, so it can never get in the way of an
// upload or the Serial Monitor.

use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use crate::island::WINDOW_LABEL;
use crate::{log, Shared};

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Board {
    /// "COM5", or "" when Windows has no working driver for it.
    pub port: String,
    /// What it most likely is: "Arduino Uno", "CH340 board (Nano / Uno clone)"…
    pub name: String,
    /// Windows' own name for the device.
    pub device: String,
    pub vid: String,
    pub pid: String,
    /// True when the device is there but its driver is missing or broken.
    pub driver_problem: bool,
}

/// USB vendor:product → what students call it. Vendor alone when the product varies.
fn identify(vid: &str, pid: &str) -> Option<&'static str> {
    let vid = vid.to_uppercase();
    let pid = pid.to_uppercase();
    let exact = match (vid.as_str(), pid.as_str()) {
        ("2341", "0043") | ("2341", "0001") | ("2341", "0243") | ("2A03", "0043") => Some("Arduino Uno"),
        ("2341", "0042") | ("2341", "0010") | ("2A03", "0042") => Some("Arduino Mega 2560"),
        ("2341", "8036") | ("2341", "0036") => Some("Arduino Leonardo"),
        ("2341", "8037") | ("2341", "0037") => Some("Arduino Micro"),
        ("2341", "0058") => Some("Arduino Nano Every"),
        ("2341", "0069") | ("2341", "1002") => Some("Arduino Uno R4 Minima"),
        ("2341", "1069") | ("2341", "006D") => Some("Arduino Uno R4 WiFi"),
        ("2341", "8057") | ("2341", "0057") => Some("Arduino Nano 33 IoT"),
        ("1A86", "7523") | ("1A86", "5523") => Some("CH340 board (Nano / Uno clone, many ESP boards)"),
        ("1A86", "55D4") => Some("CH9102 board (often ESP32)"),
        ("10C4", "EA60") => Some("CP210x board (often ESP32 / ESP8266)"),
        ("0403", "6001") | ("0403", "6015") => Some("FTDI board (older Arduino / Nano)"),
        ("2E8A", "0005") | ("2E8A", "000A") | ("2E8A", "0003") => Some("Raspberry Pi Pico"),
        _ => None,
    };
    exact.or(match vid.as_str() {
        "2341" | "2A03" => Some("Arduino board"),
        "303A" => Some("ESP32 (native USB: S2 / S3 / C3)"),
        "239A" => Some("Adafruit board"),
        "1B4F" => Some("SparkFun board"),
        "2E8A" => Some("Raspberry Pi Pico / RP2040"),
        "16C0" => Some("Teensy"),
        "0483" => Some("STM32 board"),
        _ => None,
    })
}

/// Pulls VID and PID out of a Windows device id ("USB\\VID_2341&PID_0043\\…").
fn ids(device_id: &str) -> (String, String) {
    let up = device_id.to_uppercase();
    let grab = |key: &str| {
        up.find(key)
            .map(|i| up[i + key.len()..].chars().take_while(|c| c.is_ascii_hexdigit()).take(4).collect::<String>())
            .unwrap_or_default()
    };
    (grab("VID_"), grab("PID_"))
}

/// "USB-SERIAL CH340 (COM5)" → "COM5"
fn port_in(name: &str) -> String {
    name.rfind("(COM")
        .and_then(|i| {
            let rest = &name[i + 1..];
            rest.find(')').map(|j| rest[..j].to_string())
        })
        .unwrap_or_default()
}

/// Builds the board list from Windows' device lines: "status|name|device id".
fn parse(lines: &str) -> Vec<Board> {
    let mut boards = Vec::new();
    for line in lines.lines() {
        let mut parts = line.splitn(3, '|');
        let (Some(status), Some(name), Some(id)) = (parts.next(), parts.next(), parts.next()) else { continue };
        let (vid, pid) = ids(id);
        let port = port_in(name);
        let known = identify(&vid, &pid);
        // Ports with no known board stay out (Bluetooth, modems…), unless named like one.
        let looks_like_board = known.is_some() || name.to_lowercase().contains("arduino");
        if !looks_like_board {
            continue;
        }
        let board = Board {
            port: port.clone(),
            name: known.unwrap_or("Arduino board").to_string(),
            device: name.trim().to_string(),
            vid,
            pid,
            driver_problem: !status.trim().eq_ignore_ascii_case("OK") || port.is_empty(),
        };
        if !boards.contains(&board) {
            boards.push(board);
        }
    }
    boards
}

#[cfg(windows)]
fn powershell(script: &str) -> Option<String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let utf16: Vec<u8> = script.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
    let encoded = crate::claude::base64_for(&utf16);
    let out = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", &encoded])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    Some(String::from_utf8_lossy(&out.stdout).into_owned())
}

/// Every microcontroller board Windows can see right now.
#[cfg(windows)]
pub fn list() -> Vec<Board> {
    // Serial ports, plus USB devices from board makers that have no working
    // driver yet (they get no COM port, which is exactly the problem to report).
    const SCRIPT: &str = r#"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Get-CimInstance Win32_PnPEntity |
  Where-Object { $_.Name -match '\(COM\d+\)' -or $_.DeviceID -match 'VID_(2341|2A03|1A86|10C4|0403|2E8A|303A|239A|1B4F|16C0|0483)' } |
  ForEach-Object { "$($_.Status)|$($_.Name)|$($_.DeviceID)" }
"#;
    powershell(SCRIPT).map(|s| parse(&s)).unwrap_or_default()
}

/// The COM ports Windows lists right now: cheap, for noticing changes.
#[cfg(windows)]
fn ports_fingerprint() -> String {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    std::process::Command::new("reg.exe")
        .args(["query", r"HKLM\HARDWARE\DEVICEMAP\SERIALCOMM"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map(|o| {
            let mut ports: Vec<String> = String::from_utf8_lossy(&o.stdout)
                .split_whitespace()
                .filter(|w| w.to_uppercase().starts_with("COM"))
                .map(str::to_string)
                .collect();
            ports.sort();
            ports.join(",")
        })
        .unwrap_or_default()
}

#[cfg(not(windows))]
pub fn list() -> Vec<Board> {
    let mut boards = Vec::new();
    if let Ok(dir) = std::fs::read_dir("/dev") {
        for e in dir.flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            if n.starts_with("ttyACM") || n.starts_with("ttyUSB") {
                boards.push(Board {
                    port: format!("/dev/{n}"),
                    name: "Serial board".into(),
                    device: n,
                    vid: String::new(),
                    pid: String::new(),
                    driver_problem: false,
                });
            }
        }
    }
    boards
}

#[cfg(not(windows))]
fn ports_fingerprint() -> String {
    list().iter().map(|b| b.port.clone()).collect::<Vec<_>>().join(",")
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct BoardsChanged {
    boards: Vec<Board>,
    added: Vec<Board>,
    removed: Vec<Board>,
}

/// Watches for boards being plugged in or out while the helper is on.
pub fn start(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last_ports = String::new();
        let mut last: Vec<Board> = Vec::new();
        let mut primed = false;
        // A board with a driver problem has no port; look for those now and then.
        let mut slow_tick = 0u32;
        loop {
            let on = app.state::<Shared>().settings.lock().unwrap().arduino_helper;
            if !on {
                primed = false;
                std::thread::sleep(Duration::from_secs(5));
                continue;
            }
            let ports = ports_fingerprint();
            slow_tick += 1;
            if !primed || ports != last_ports || slow_tick >= 15 {
                slow_tick = 0;
                let boards = list();
                if primed && boards != last {
                    let added: Vec<Board> = boards.iter().filter(|b| !last.contains(b)).cloned().collect();
                    let removed: Vec<Board> = last.iter().filter(|b| !boards.contains(b)).cloned().collect();
                    if !added.is_empty() || !removed.is_empty() {
                        log::line(format!("boards: {} added, {} removed", added.len(), removed.len()));
                        let _ = app.emit_to(WINDOW_LABEL, "boards", BoardsChanged { boards: boards.clone(), added, removed });
                    }
                }
                last = boards;
                last_ports = ports;
                primed = true;
            }
            std::thread::sleep(Duration::from_secs(4));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn boards_are_recognised() {
        let lines = "OK|Arduino Uno (COM3)|USB\\VID_2341&PID_0043\\8573\n\
OK|USB-SERIAL CH340 (COM5)|USB\\VID_1A86&PID_7523\\5&2A\n\
Error|USB2.0-Serial|USB\\VID_1A86&PID_7523\\5&3B\n\
OK|Standard Serial over Bluetooth link (COM4)|BTHENUM\\{0000}\n\
OK|Silicon Labs CP210x USB to UART Bridge (COM7)|USB\\VID_10C4&PID_EA60\\0001";
        let b = parse(lines);
        assert_eq!(b.len(), 4, "{b:?}");
        assert_eq!(b[0].name, "Arduino Uno");
        assert_eq!(b[0].port, "COM3");
        assert!(b[1].name.starts_with("CH340"));
        assert!(b[2].driver_problem && b[2].port.is_empty());
        assert!(b[3].name.contains("ESP32"));
        assert!(!b.iter().any(|x| x.device.contains("Bluetooth")));
    }
}
