// The Project Builder: "here is my goal, here are photos of my parts — how do
// I build it?" One conversation with Gemini (the user's own key) that sees the
// photos, asks what it needs to know, then answers with a plan: parts, wires
// (pin to pin, which the window draws as a diagram), steps, the Arduino code,
// and warnings. "Check my wiring" sends a photo of the breadboard against the
// plan.
//
// Safety is part of the prompt, not an afterthought: no mains voltage ever,
// logic levels (5 V parts on a 3.3 V board), resistors for LEDs, separate
// power for motors. The window always shows the warnings first.
//
// Saving writes the sketch into Documents\Emery Projects\<name>\<name>.ino
// (Arduino IDE needs the folder and the file to share a name) with the plan
// next to it; "Open in Arduino IDE" only ever opens a file inside that folder.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::{platform, voice};

/// Photos Emery reads per message, and how big each may be.
const MAX_IMAGES: usize = 4;
const MAX_IMAGE_BYTES: u64 = 7 * 1024 * 1024;
/// All photos in one request, before base64 (which adds a third). Gemini
/// refuses inline requests over 20 MB in total.
const MAX_REQUEST_IMAGE_BYTES: u64 = 13 * 1024 * 1024;

#[derive(Deserialize)]
pub struct Turn {
    /// "user" or "model".
    pub role: String,
    pub text: String,
    /// Photo paths (user turns only).
    #[serde(default)]
    pub images: Vec<String>,
}

const RULES: &str = r#"You are Emery, a patient senior electronics engineer and teacher helping a student build a hardware project with a microcontroller (Arduino, ESP32, Raspberry Pi Pico…). You can see the photos they send of their parts and wiring.

SAFETY RULES — never break them:
- Never give wiring that touches mains electricity (110/230 V wall power). If the project needs it, say it must be done by a qualified adult with a ready-made certified module (like a relay board with an enclosure), and don't detail it.
- Always check logic levels: ESP32 / Pico / Uno R4 WiFi pins are 3.3 V. A 5 V signal into them (HC-SR04 echo, 5 V sensors) needs a voltage divider or level shifter — say so.
- LEDs need a resistor (220–330 Ω). Never power motors, servos or LED strips from a board pin: use a driver/transistor and a separate supply, with the grounds connected.
- Batteries: no shorting, the right voltage for the board's VIN; Li-ion/LiPo only with a protection/charging board.
- If unsure what a part is from the photo, ask — never guess a pinout. Read the labels printed on the board in the photo.
- Be honest about limits: a student prototype is for learning, not a certified safety or rescue device.

HOW TO WORK:
1. First understand the goal and identify every part in the photos (read the printed names: ESP32-WROOM-32, CH340, HC-SR04, LD2410, DHT11, MQ-2…).
2. If something essential is unknown (which board, how it's powered, what they already have), ask at most 3 short questions.
3. When you know enough, give the plan. In "wires", connect parts pin to pin (e.g. "uno.D9" to "sonar.TRIG"); a
   breadboard rail may be a node ("bb.+rail", "bb.-rail") but don't use breadboard hole numbers. Use these pin names:
   LED A/K, resistor 1/2, servo SIG/VCC/GND, HC-SR04 VCC/TRIG/ECHO/GND, PIR VCC/OUT/GND, buzzer +/-, button 1/2,
   Arduino D0–D13, A0–A5, 5V, 3V3, GND. (Then the plan can also run in a simulator.)
   EVERY part in "parts" that carries current (resistors too) must appear in "wires" with its own pins — a resistor is
   never "implied": wire it as e.g. "uno.D3"→"r1.1" and "r1.2"→"led.A". Before answering, check that each part is wired.
   Then: Suggest missing parts that would make it work (cheap, common ones) and say why.
4. The student may start with a short questionnaire ("About my project: …"). Respect it: their board, power, tools,
   experience, budget and time. A first project gets the simplest design that works. "Only what I have" means: build
   it from the parts they listed, and say plainly if that's impossible and what single cheap part would fix it.
5. Mark each part "have": true when they said or showed they have it, false when it must be bought.
6. When they tell you which parts they DON'T have, re-plan: replace each missing part with one they have if it can do
   the job (say what changes, e.g. "a button instead of the motion sensor — you press it to test"), otherwise keep it
   as "have": false with the cheapest common option.

Reply with JSON only, no markdown:
{"say": "what you tell the student, short and friendly",
 "parts_seen": ["parts you identified in the photos"],
 "questions": ["only if you need answers before planning"],
 "plan": null or {
   "title": "short project name",
   "summary": "two sentences: what it does and how",
   "parts": [{"id": "esp32", "name": "ESP32 DevKit V1", "have": true, "why": "the brain"}],
   "wires": [{"from": "esp32.3V3", "to": "radar.VCC", "color": "red", "note": "power, 3.3 V"}],
   "steps": ["one action per step, in order"],
   "code": "the complete Arduino sketch, commented for a student",
   "libraries": ["libraries to install with the Library Manager"],
   "warnings": ["the safety points that matter for THIS project"],
   "test": "how to check it works, step by step"
 }}
Use part ids in wires as "partid.PIN" with the pin names printed on the boards. Wire colors: red for power, black for ground, other colors for signals."#;

const CHECK: &str = "The student sent a photo of their wiring to check against the plan below. Compare carefully, wire by \
wire, reading pin labels in the photo. In \"say\", list what is right and EXACTLY what is wrong or missing (which wire \
goes where instead). If the photo is too unclear to be sure, say which part to photograph closer. \
Set \"plan\" to null and \"questions\" to [] unless the plan itself must change.";

fn mime_for(path: &Path) -> Option<&'static str> {
    match path.extension()?.to_str()?.to_lowercase().as_str() {
        "jpg" | "jpeg" => Some("image/jpeg"),
        "png" => Some("image/png"),
        "webp" => Some("image/webp"),
        "heic" => Some("image/heic"),
        _ => None,
    }
}

fn image_part(path: &str) -> Result<Value, String> {
    let p = Path::new(path);
    let mime = mime_for(p).ok_or("Emery reads photos (JPG, PNG, WEBP or HEIC).")?;
    let size = std::fs::metadata(p).map_err(|_| "That photo is gone.".to_string())?.len();
    if size > MAX_IMAGE_BYTES {
        return Err("That photo is too big (over 7 MB). Send a smaller one.".into());
    }
    let bytes = std::fs::read(p).map_err(|e| e.to_string())?;
    Ok(json!({ "inline_data": { "mime_type": mime, "data": crate::claude::base64_for(&bytes) } }))
}

/// One round of the conversation. `mode` is "plan" (talk / plan) or "check"
/// (compare a wiring photo with `plan`). Returns Emery's JSON reply as text.
pub async fn ask(model: &str, turns: Vec<Turn>, mode: &str, plan: &str, reader: &str) -> Result<String, String> {
    if turns.is_empty() {
        return Err("Tell Emery what you want to build.".into());
    }
    let mut contents = Vec::new();
    let mut images_total = 0usize;
    let last = turns.len() - 1;
    // Which recent user turns send their photos, newest first, within the
    // request budget; older ones become "(photos sent earlier)".
    let mut send_photos = vec![false; turns.len()];
    let mut budget = MAX_REQUEST_IMAGE_BYTES;
    for (i, turn) in turns.iter().enumerate().rev() {
        if turn.role == "model" || i + 2 < last || turn.images.is_empty() {
            continue;
        }
        let size: u64 = turn.images.iter().take(MAX_IMAGES).map(|p| std::fs::metadata(p).map(|m| m.len()).unwrap_or(0)).sum();
        if size <= budget {
            budget -= size;
            send_photos[i] = true;
        } else if i == last {
            return Err("Those photos are too big to send together. Send fewer, or smaller ones (under 3 MB each works best).".into());
        }
    }
    for (i, turn) in turns.into_iter().enumerate() {
        let role = if turn.role == "model" { "model" } else { "user" };
        let mut parts = Vec::new();
        // Photos travel with the latest messages; older ones are described in the history.
        if send_photos[i] {
            for path in turn.images.iter().take(MAX_IMAGES) {
                parts.push(image_part(path)?);
                images_total += 1;
            }
        } else if !turn.images.is_empty() {
            parts.push(json!({ "text": format!("({} photo(s) sent earlier)", turn.images.len()) }));
        }
        let text: String = turn.text.chars().take(8_000).collect();
        if !text.trim().is_empty() {
            parts.push(json!({ "text": text }));
        }
        if !parts.is_empty() {
            contents.push(json!({ "role": role, "parts": parts }));
        }
    }
    if images_total > 10 {
        return Err("That's a lot of photos at once. Send up to 4 per message.".into());
    }
    let mut system = format!("{RULES}\n\n{reader}");
    if mode == "check" {
        let plan: String = plan.chars().take(12_000).collect();
        system.push_str(&format!("\n\n{CHECK}\n\nTHE PLAN:\n{plan}"));
    }
    let body = json!({
        "systemInstruction": { "parts": [{ "text": system }] },
        "contents": contents,
        "generationConfig": { "responseMimeType": "application/json", "temperature": 0.3 },
    });
    let text = voice::generate(model, &body).await?;
    let cleaned = text.trim().trim_start_matches("```json").trim_start_matches("```").trim_end_matches("```").trim();
    let value: Value = serde_json::from_str(cleaned).map_err(|_| "Emery's answer came back garbled. Try again.".to_string())?;
    if !value.is_object() {
        return Err("Emery's answer came back garbled. Try again.".into());
    }
    Ok(value.to_string())
}

/// A photo as a data URL, so the window can show what it's about to send.
pub fn preview(path: &str) -> Result<String, String> {
    let p = Path::new(path);
    let mime = mime_for(p).ok_or("Emery reads photos (JPG, PNG, WEBP or HEIC).")?;
    let size = std::fs::metadata(p).map_err(|_| "That photo is gone.".to_string())?.len();
    if size > MAX_IMAGE_BYTES {
        return Err("That photo is too big (over 7 MB). Send a smaller one.".into());
    }
    let bytes = std::fs::read(p).map_err(|e| e.to_string())?;
    Ok(format!("data:{mime};base64,{}", crate::claude::base64_for(&bytes)))
}

fn projects_dir() -> PathBuf {
    let home = platform::home_dir();
    let onedrive = home.join("OneDrive").join("Documents");
    let docs = if onedrive.is_dir() { onedrive } else { home.join("Documents") };
    docs.join("Emery Projects")
}

/// "Survivor detector!" → "survivor_detector" (Arduino likes simple names).
fn slug(title: &str) -> String {
    let mut s: String = title
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c.to_ascii_lowercase() } else { '_' })
        .collect();
    while s.contains("__") {
        s = s.replace("__", "_");
    }
    let s = s.trim_matches('_').chars().take(40).collect::<String>();
    if s.is_empty() || s.starts_with(|c: char| c.is_ascii_digit()) { format!("project_{s}") } else { s }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Saved {
    pub sketch: String,
    pub folder: String,
}

/// Saves the sketch and the plan; returns where.
pub fn save(title: &str, code: &str, plan: &str, diagram_svg: &str) -> Result<Saved, String> {
    // Saving the same project again overwrites it; a different project with
    // the same name (or a name in another alphabet) gets its own folder.
    let base = slug(title);
    let same_project = |folder: &Path| {
        std::fs::read_to_string(folder.join("plan.json"))
            .ok()
            .and_then(|text| serde_json::from_str::<Value>(&text).ok())
            .and_then(|v| v.get("title").and_then(Value::as_str).map(|t| t == title))
            .unwrap_or(false)
    };
    let mut name = base.clone();
    for n in 2..100 {
        let candidate = projects_dir().join(&name);
        if !candidate.exists() || same_project(&candidate) {
            break;
        }
        name = format!("{base}_{n}");
    }
    let folder = projects_dir().join(&name);
    std::fs::create_dir_all(&folder).map_err(|e| format!("Emery couldn't create the project folder: {e}"))?;
    let sketch = folder.join(format!("{name}.ino"));
    std::fs::write(&sketch, code).map_err(|e| e.to_string())?;
    let _ = std::fs::write(folder.join("plan.json"), plan);
    if !diagram_svg.trim().is_empty() && diagram_svg.len() < 2_000_000 {
        let _ = std::fs::write(folder.join("wiring.svg"), diagram_svg);
    }
    Ok(Saved { sketch: sketch.to_string_lossy().into(), folder: folder.to_string_lossy().into() })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SimSaved {
    pub file: String,
    pub folder: String,
}

/// "🧪 Try it in BenchTwin": saves the project as usual plus a BenchTwin
/// project file next to the sketch, opens BenchTwin in the browser and shows
/// the file in Explorer, ready for BenchTwin's File → Share / Import….
pub fn save_sim(title: &str, code: &str, plan: &str, diagram_svg: &str, sim: &str) -> Result<SimSaved, String> {
    if sim.len() > 2_000_000 {
        return Err("The simulator file is too big.".into());
    }
    let value: Value = serde_json::from_str(sim).map_err(|_| "Not a BenchTwin project.".to_string())?;
    if value.get("format").and_then(Value::as_str) != Some("benchtwin") {
        return Err("Not a BenchTwin project.".into());
    }
    let saved = save(title, code, plan, diagram_svg)?;
    let folder = PathBuf::from(&saved.folder);
    let name = folder.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "project".into());
    let file = folder.join(format!("{name}.benchtwin.json"));
    std::fs::write(&file, sim).map_err(|e| e.to_string())?;
    platform::open_url("https://benchtwin.com/#app");
    show_in_explorer(&file);
    Ok(SimSaved { file: file.to_string_lossy().into(), folder: saved.folder })
}

/// Opens Explorer on the file's folder with the file selected.
fn show_in_explorer(file: &Path) {
    #[cfg(windows)]
    {
        let _ = std::process::Command::new("explorer").arg(format!("/select,{}", file.display())).spawn();
    }
    #[cfg(not(windows))]
    {
        if let Some(dir) = file.parent() {
            platform::reveal_folder(&dir.to_string_lossy());
        }
    }
}

/// Opens a saved sketch (in Arduino IDE, the .ino default app) or its folder.
pub fn open(path: &str, folder: bool) -> Result<(), String> {
    let p = Path::new(path);
    let root = projects_dir();
    // starts_with compares components, so "…\\Emery Projects\\..\\..\\x.exe" would pass:
    // no ".." at all, and only a sketch is ever opened (open_url runs anything).
    let climbs = p.components().any(|c| matches!(c, std::path::Component::ParentDir));
    let sketch = p.extension().is_some_and(|e| e.eq_ignore_ascii_case("ino"));
    if climbs || !p.starts_with(&root) || !p.exists() || (!folder && !sketch) {
        return Err("Emery only opens projects it saved.".into());
    }
    if folder {
        platform::reveal_folder(&p.parent().unwrap_or(p).to_string_lossy());
    } else {
        platform::open_url(&p.to_string_lossy());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slugs_are_arduino_friendly() {
        assert_eq!(slug("Survivor detector!"), "survivor_detector");
        assert_eq!(slug("  ESP32 — radar v2 "), "esp32_radar_v2");
        assert_eq!(slug("3 LEDs"), "project_3_leds");
        assert_eq!(slug("ميزان"), "project_");
    }
}
