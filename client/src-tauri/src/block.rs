//! What happens to a window that matches a block rule. A blocked website has
//! its tab closed and the rest of the browser stays open; a blocked program is
//! closed.

use std::sync::atomic::Ordering;
use std::thread::sleep;
use std::time::Duration;

use rdev::{simulate, EventType, Key};

use crate::activity;

/// Browser program names, without the file extension.
const BROWSERS: &[&str] = &[
    "chrome", "msedge", "firefox", "brave", "opera", "vivaldi", "chromium", "arc", "safari",
    "google chrome", "microsoft edge", "brave browser",
];

#[derive(Debug, PartialEq)]
pub enum Action {
    CloseTab,
    CloseApp,
}

/// `None` when no rule matches. A rule that names the browser itself (for
/// example "firefox") closes the whole program, not one tab at a time.
pub fn action(blocklist: &[String], title: &str, app_name: &str, program: &str) -> Option<Action> {
    let (title, app_name, program) = (title.to_lowercase(), app_name.to_lowercase(), program.to_lowercase());
    let text = format!("{title} {app_name}");
    let mut matched = blocklist
        .iter()
        .map(|pattern| pattern.to_lowercase())
        .filter(|pattern| !pattern.is_empty() && text.contains(pattern.as_str()))
        .peekable();
    matched.peek()?;
    let names_the_program = matched.any(|pattern| app_name.contains(&pattern) || program.contains(&pattern));
    if BROWSERS.contains(&program.as_str()) && !names_the_program {
        Some(Action::CloseTab)
    } else {
        Some(Action::CloseApp)
    }
}

fn send(event: EventType) {
    if simulate(&event).is_err() {
        eprintln!("[block] Could not send a key press");
    }
    sleep(Duration::from_millis(20));
}

/// Presses the "close tab" shortcut in the window that has focus.
pub fn close_tab() {
    let modifier = if cfg!(target_os = "macos") { Key::MetaLeft } else { Key::ControlLeft };
    // These presses are ours, so they must not count as the person's activity.
    activity::IGNORE_INPUT.store(true, Ordering::SeqCst);
    // With Shift held, the same shortcut would close the whole window.
    send(EventType::KeyRelease(Key::ShiftLeft));
    send(EventType::KeyRelease(Key::ShiftRight));
    send(EventType::KeyPress(modifier));
    send(EventType::KeyPress(Key::KeyW));
    send(EventType::KeyRelease(Key::KeyW));
    send(EventType::KeyRelease(modifier));
    sleep(Duration::from_millis(100));
    activity::IGNORE_INPUT.store(false, Ordering::SeqCst);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check(rule: &str, title: &str, app: &str, program: &str) -> Option<Action> {
        action(&[rule.to_string()], title, app, program)
    }

    #[test]
    fn a_blocked_site_closes_only_the_tab() {
        let got = check("TikTok", "TikTok - Make Your Day - Google Chrome", "Google Chrome", "chrome");
        assert_eq!(got, Some(Action::CloseTab));
    }

    #[test]
    fn a_blocked_program_is_closed() {
        assert_eq!(check("discord", "#general - Discord", "Discord", "Discord"), Some(Action::CloseApp));
        assert_eq!(check("firefox", "News - Mozilla Firefox", "Firefox", "firefox"), Some(Action::CloseApp));
        assert_eq!(check("chrome", "News - Google Chrome", "Google Chrome", "chrome"), Some(Action::CloseApp));
    }

    #[test]
    fn other_windows_are_left_alone() {
        assert_eq!(check("tiktok", "Inbox - Google Chrome", "Google Chrome", "chrome"), None);
        assert_eq!(check("", "Inbox", "Mail", "mail"), None);
    }
}
