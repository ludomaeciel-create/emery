// Emery runs without a console window: Emery is the whole UI.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    emery_lib::run()
}
