//! macOS 原生通知权限（UNUserNotificationCenter）。
//!
//! **注意**：`tauri dev` / `cargo run` 产出的是裸二进制，没有 `.app` bundle；
//! 此时调用 `UNUserNotificationCenter::currentNotificationCenter()` 会直接 crash
//!（`bundleProxyForCurrentProcess is nil`）。dev 模式须跳过 UN API，由前端 WebView 兜底。
//! 正式 `tauri build` 打包后才有完整 bundle，可走原生授权与通知。

use std::ptr::NonNull;
use std::sync::{Arc, Condvar, Mutex};
use std::time::Duration;

use block2::RcBlock;
use objc2::runtime::Bool;
use objc2_foundation::{NSBundle, NSError};
use objc2_user_notifications::{
    UNAuthorizationOptions, UNAuthorizationStatus, UNNotificationSettings,
    UNUserNotificationCenter,
};

/// UNUserNotificationCenter 仅在有正式 app bundle 时可用（`tauri build` 产物）。
pub fn is_native_available() -> bool {
    if cfg!(debug_assertions) {
        return false;
    }
    NSBundle::mainBundle().bundleIdentifier().is_some()
}

fn center() -> objc2::rc::Retained<UNUserNotificationCenter> {
    UNUserNotificationCenter::currentNotificationCenter()
}

fn map_auth_status(status: UNAuthorizationStatus) -> &'static str {
    match status {
        UNAuthorizationStatus::Authorized
        | UNAuthorizationStatus::Provisional
        | UNAuthorizationStatus::Ephemeral => "granted",
        UNAuthorizationStatus::Denied => "denied",
        UNAuthorizationStatus::NotDetermined => "default",
        _ => "default",
    }
}

fn wait_mutex<T>(pair: &Arc<(Mutex<Option<T>>, Condvar)>, timeout: Duration) -> Option<T> {
    let (lock, cvar) = &**pair;
    let mut guard = lock.lock().ok()?;
    let deadline = std::time::Instant::now() + timeout;
    while guard.is_none() {
        let remaining = deadline.saturating_duration_since(std::time::Instant::now());
        if remaining.is_zero() {
            return None;
        }
        guard = cvar.wait_timeout(guard, remaining).ok()?.0;
    }
    guard.take()
}

/// 当前授权状态：`granted` | `denied` | `default` | `unsupported`
pub fn permission_state() -> String {
    if !is_native_available() {
        // dev：返回 default，前端继续走 WebView Notification API
        return "default".to_string();
    }

    let pair = Arc::new((Mutex::new(None::<String>), Condvar::new()));
    let pending = Arc::clone(&pair);
    let center = center();
    center.getNotificationSettingsWithCompletionHandler(&RcBlock::new(
        move |settings: NonNull<UNNotificationSettings>| {
            let status = unsafe { settings.as_ref().authorizationStatus() };
            let value = map_auth_status(status).to_string();
            if let Ok(mut guard) = pending.0.lock() {
                *guard = Some(value);
                pending.1.notify_one();
            }
        },
    ));
    wait_mutex(&pair, Duration::from_secs(5)).unwrap_or_else(|| "unsupported".to_string())
}

/// 弹出 macOS 系统通知授权框；已授权/已拒绝时不会重复弹窗。
pub fn request_permission() -> Result<bool, String> {
    if !is_native_available() {
        return Err(
            "UNUserNotificationCenter unavailable in dev build; use WebView fallback".to_string(),
        );
    }

    let state = permission_state();
    if state == "granted" {
        return Ok(true);
    }
    if state == "denied" {
        return Ok(false);
    }

    let pair = Arc::new((Mutex::new(None::<bool>), Condvar::new()));
    let pending = Arc::clone(&pair);
    let center = center();
    center.requestAuthorizationWithOptions_completionHandler(
        UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound | UNAuthorizationOptions::Badge,
        &RcBlock::new(move |ok: Bool, _err: *mut NSError| {
            if let Ok(mut guard) = pending.0.lock() {
                *guard = Some(ok.is_true());
                pending.1.notify_one();
            }
        }),
    );

    wait_mutex(&pair, Duration::from_secs(120))
        .ok_or_else(|| "notification permission request timed out".to_string())
}
