// Which window you're in right now (title and program), for the focus
// guardian: "you said 40 minutes of revision, and that's YouTube". Read-only,
// asked every few seconds only while a focus session runs.

use serde::Serialize;

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ActiveWindow {
    pub title: String,
    /// The program's file name, lower-case ("chrome.exe").
    pub exe: String,
}

#[cfg(windows)]
pub fn active_window() -> ActiveWindow {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_FORMAT, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId};
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.0.is_null() {
            return ActiveWindow::default();
        }
        let mut buf = [0u16; 512];
        let n = GetWindowTextW(hwnd, &mut buf);
        let title = String::from_utf16_lossy(&buf[..n.max(0) as usize]);
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        let mut exe = String::new();
        if pid != 0 {
            if let Ok(process) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
                let mut path = [0u16; 1024];
                let mut len = path.len() as u32;
                if QueryFullProcessImageNameW(process, PROCESS_NAME_FORMAT(0), PWSTR(path.as_mut_ptr()), &mut len).is_ok() {
                    let full = String::from_utf16_lossy(&path[..len as usize]);
                    exe = full.rsplit(['\\', '/']).next().unwrap_or("").to_lowercase();
                }
                let _ = CloseHandle(process);
            }
        }
        ActiveWindow { title, exe }
    }
}

#[cfg(not(windows))]
pub fn active_window() -> ActiveWindow {
    ActiveWindow::default()
}
