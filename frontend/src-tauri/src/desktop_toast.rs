//! Windows 原生 Toast：notify-rust 监听点击并派发 Tauri 事件。
//! Tauri 通知插件在桌面端不触发 `onAction`，且 polyfill 的 Notification 无 onclick。

#[cfg(target_os = "windows")]
use notify_rust::NotificationResponse;
#[cfg(target_os = "windows")]
use std::os::windows::ffi::OsStrExt;
#[cfg(target_os = "windows")]
use tauri::{AppHandle, Emitter};

/// 开发态也使用 ClueArk AUMID，避免 Toast 显示为 PowerShell。
#[cfg(target_os = "windows")]
pub fn init_app_user_model_id(identifier: &str) {
    let wide: Vec<u16> = std::ffi::OsStr::new(identifier)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    unsafe {
        windows_sys::Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID(wide.as_ptr());
    }
}

#[cfg(target_os = "windows")]
pub fn show_toast_with_click_handler(
    app: AppHandle,
    app_id: String,
    title: String,
    body: String,
    notification_id: String,
) {
    std::thread::spawn(move || {
        let mut notification = notify_rust::Notification::new();
        notification
            .app_id(&app_id)
            .summary(&title)
            .body(&body)
            .auto_icon();

        let handle = match notification.show() {
            Ok(h) => h,
            Err(e) => {
                eprintln!("[desktop_toast] show failed: {e}");
                return;
            }
        };

        let _ = handle.wait_for_response(move |response: &NotificationResponse| {
            if !matches!(response, &NotificationResponse::Default) {
                return;
            }
            let app_emit = app.clone();
            let notification_id = notification_id.clone();
            let _ = app.run_on_main_thread(move || {
                if let Err(e) = app_emit.emit(
                    "desktop-notification-activated",
                    serde_json::json!({ "notificationId": notification_id }),
                ) {
                    eprintln!("[desktop_toast] emit failed: {e}");
                }
            });
        });
    });
}

#[cfg(not(target_os = "windows"))]
pub fn init_app_user_model_id(_identifier: &str) {}
