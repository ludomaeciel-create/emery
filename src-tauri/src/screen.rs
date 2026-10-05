// "Look at my screen": captures the window you are working in (or the whole
// screen under the mouse) so Emery can explain what it sees, errors first.
//
// On Windows the capture is done by Windows' own System.Drawing through a short
// PowerShell script: no extra dependency, DPI-aware, and nothing leaves the
// machine except to the chat provider the user chose. The image lands in the
// inbox like a dropped file and is swept after a week.

use std::path::Path;

use crate::files::{self, DroppedFile};
use crate::settings;

#[cfg(windows)]
const SCRIPT: &str = r#"
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class EmeryWin {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int size);

  // The window the user was working in: the top-most real window in Z order
  // that is not Emery's own (Emery's island takes focus when it is clicked).
  public static IntPtr Pick(uint self) {
    IntPtr found = IntPtr.Zero;
    EnumWindows(delegate (IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h) || IsIconic(h)) return true;
      uint pid;
      GetWindowThreadProcessId(h, out pid);
      if (pid == self) return true;
      int cloaked = 0;
      DwmGetWindowAttribute(h, 14, out cloaked, 4);
      if (cloaked != 0) return true;
      StringBuilder t = new StringBuilder(512);
      GetWindowText(h, t, 512);
      if (t.Length == 0) return true;
      StringBuilder c = new StringBuilder(256);
      GetClassName(h, c, 256);
      string cls = c.ToString();
      if (cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd" || cls == "Progman" || cls == "WorkerW") return true;
      RECT r;
      GetWindowRect(h, out r);
      if (r.R - r.L < 200 || r.B - r.T < 150) return true;
      found = h;
      return false;
    }, IntPtr.Zero);
    return found;
  }
}
"@
[EmeryWin]::SetProcessDPIAware() | Out-Null
$h = [EmeryWin]::Pick([uint32]SELFPID)
$r = New-Object EmeryWin+RECT
$ok = $false
$title = ''
if ($h -ne [IntPtr]::Zero) {
  $ok = [EmeryWin]::GetWindowRect($h, [ref]$r)
  $sb = New-Object System.Text.StringBuilder 512
  [EmeryWin]::GetWindowText($h, $sb, 512) | Out-Null
  $title = $sb.ToString()
}
if ($ok -and (($r.R - $r.L) -lt 200 -or ($r.B - $r.T) -lt 150)) { $ok = $false }
if ($ok) {
  $x = $r.L; $y = $r.T; $w = $r.R - $r.L; $hh = $r.B - $r.T
} else {
  $s = [System.Windows.Forms.Screen]::FromPoint([System.Windows.Forms.Cursor]::Position).Bounds
  $x = $s.X; $y = $s.Y; $w = $s.Width; $hh = $s.Height; $title = 'Screen'
}
$bmp = New-Object System.Drawing.Bitmap $w, $hh
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($x, $y, 0, 0, $bmp.Size)
$g.Dispose()
$max = 1600
if ($w -gt $max) {
  $nh = [int]($hh * $max / $w)
  $small = New-Object System.Drawing.Bitmap $bmp, $max, $nh
  $bmp.Dispose()
  $bmp = $small
}
$bmp.Save('OUTPATH', [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output $title
"#;

/// Captures the active window into the inbox and returns it like a dropped file.
pub fn look() -> Result<DroppedFile, String> {
    let dir = files::inbox_dir();
    crate::platform::ensure_private_dir(&settings::local_dir()).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let path = dir.join(format!("screen-{stamp}.png"));
    let title = capture(&path)?;
    let size = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
    let label = if title.trim().is_empty() { "Screen".to_string() } else { title.trim().to_string() };
    Ok(DroppedFile {
        name: format!("Screenshot · {}", shorten(&label, 48)),
        path: path.to_string_lossy().to_string(),
        size,
    })
}

fn shorten(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        return s.to_string();
    }
    let cut: String = s.chars().take(max - 1).collect();
    format!("{cut}…")
}

#[cfg(windows)]
fn capture(out: &Path) -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    let script = SCRIPT
        .replace("OUTPATH", &out.display().to_string().replace('\'', "''"))
        .replace("SELFPID", &std::process::id().to_string());
    let utf16: Vec<u8> = script.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
    let encoded = crate::claude::base64_for(&utf16);

    let output = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", &encoded])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("Could not start PowerShell: {e}"))?;

    if !output.status.success() || !out.exists() {
        let err = String::from_utf8_lossy(&output.stderr);
        let first = err.lines().find(|l| !l.trim().is_empty()).unwrap_or("").trim().to_string();
        crate::log::line(format!("screen capture failed: {first}"));
        return Err("Emery couldn't take a screenshot. Try again, or drop a screenshot on the island.".into());
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

#[cfg(not(windows))]
fn capture(_out: &Path) -> Result<String, String> {
    Err("Look at my screen works on Windows for now.".into())
}
