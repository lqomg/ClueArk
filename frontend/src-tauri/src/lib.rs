use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use image::{ImageFormat, Rgba, RgbaImage};
use serde::Serialize;
use tauri::{
    image::Image,
    AppHandle, Manager, State, UserAttentionType,
    menu::{Menu, MenuItem},
    tray::{MouseButton, TrayIconBuilder, TrayIconEvent},
};
use uuid::Uuid;

#[cfg(target_os = "macos")]
mod macos_notifications;
mod desktop_toast;

const BASE_TRAY_ICON: &[u8] = include_bytes!("../icons/32x32.png");

/// 桌面端稳定设备信息，供前端注册 user_devices 使用
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopDeviceInfo {
    pub device_id: String,
    pub platform: String,
    pub app_version: String,
    pub os_version: String,
}

/// 持久化设备 ID 的最小状态。第一次启动生成 UUID 并落盘，
/// 后续启动读取同一文件，保证同一安装实例 deviceId 稳定。
#[derive(Default)]
pub struct DesktopState {
    tray_flash_cancel: AtomicBool,
    tray_flash_running: AtomicBool,
    /// 闪动期间记录的未读数（闪动时不画红点，停止后由前端同步）
    tray_flash_unread: Mutex<i32>,
}

impl DesktopState {
    fn device_id_file_path(&self, app: &AppHandle) -> Result<PathBuf, String> {
        let dir = app
            .path()
            .app_config_dir()
            .map_err(|e| format!("resolve app_config_dir failed: {e}"))?;
        fs::create_dir_all(&dir).map_err(|e| format!("create app_config_dir failed: {e}"))?;
        Ok(dir.join("device-id.txt"))
    }

    fn read_or_create_device_id(&self, app: &AppHandle) -> Result<String, String> {
        let path = self.device_id_file_path(app)?;
        if let Ok(id) = fs::read_to_string(&path) {
            let trimmed = id.trim();
            if !trimmed.is_empty() {
                return Ok(trimmed.to_string());
            }
        }
        let new_id = Uuid::new_v4().to_string();
        fs::write(&path, &new_id).map_err(|e| format!("write device-id failed: {e}"))?;
        Ok(new_id)
    }
}

fn tray_tooltip(count: i32) -> String {
    if count > 0 {
        let label = if count > 99 { "99+".to_string() } else { count.to_string() };
        format!("ClueArk ({label} 条未读)")
    } else {
        "ClueArk".to_string()
    }
}

/// 圆角托盘底图（启动时处理一次，避免每次闪动重复计算）
fn base_tray_rgba() -> &'static RgbaImage {
    static BASE: std::sync::OnceLock<RgbaImage> = std::sync::OnceLock::new();
    BASE.get_or_init(|| {
        let decoded = image::load_from_memory(BASE_TRAY_ICON).expect("tray icon decode");
        let mut rgba = decoded.to_rgba8();
        let radius = (rgba.width().min(rgba.height()) as f32) * 0.22;
        apply_rounded_corners(&mut rgba, radius);
        rgba
    })
}

fn inside_rounded_rect(x: f32, y: f32, w: f32, h: f32, radius: f32) -> bool {
    let left = radius;
    let right = w - radius;
    let top = radius;
    let bottom = h - radius;
    if x >= left && x <= right {
        return true;
    }
    if y >= top && y <= bottom {
        return true;
    }
    let (cx, cy) = if x < left && y < top {
        (left, top)
    } else if x > right && y < top {
        (right, top)
    } else if x < left && y > bottom {
        (left, bottom)
    } else {
        (right, bottom)
    };
    let dx = x - cx;
    let dy = y - cy;
    dx * dx + dy * dy <= radius * radius
}

fn apply_rounded_corners(img: &mut RgbaImage, radius: f32) {
    let w = img.width();
    let h = img.height();
    if w == 0 || h == 0 {
        return;
    }
    let r = radius.min(w.min(h) as f32 / 2.0);
    let wf = w as f32;
    let hf = h as f32;
    for y in 0..h {
        for x in 0..w {
            if !inside_rounded_rect(x as f32 + 0.5, y as f32 + 0.5, wf, hf, r) {
                img.put_pixel(x, y, Rgba([0, 0, 0, 0]));
            }
        }
    }
}

fn draw_badge_dot(img: &mut RgbaImage) {
    let w = img.width();
    let h = img.height();
    if w == 0 || h == 0 {
        return;
    }
    let cx = w.saturating_sub(8) as i32;
    let cy = 8i32;
    let r = 6i32;
    let r2 = r * r;
    for y in 0..h {
        for x in 0..w {
            let dx = x as i32 - cx;
            let dy = y as i32 - cy;
            if dx * dx + dy * dy <= r2 {
                img.put_pixel(x, y, Rgba([239, 68, 68, 255]));
            }
        }
    }
}

fn tray_icon_bytes(opacity: f32, show_badge: bool) -> Result<Vec<u8>, String> {
    let base = base_tray_rgba();
    let mut rgba = base.clone();
    if show_badge {
        draw_badge_dot(&mut rgba);
    }
    let factor = opacity.clamp(0.0, 1.0);
    if factor < 1.0 {
        for pixel in rgba.pixels_mut() {
            pixel[3] = ((pixel[3] as f32) * factor).round() as u8;
        }
    }
    let mut out = Vec::new();
    let mut cursor = std::io::Cursor::new(&mut out);
    RgbaImage::from_raw(rgba.width(), rgba.height(), rgba.into_raw())
        .ok_or_else(|| "invalid tray icon buffer".to_string())?
        .write_to(&mut cursor, ImageFormat::Png)
        .map_err(|e| e.to_string())?;
    Ok(out)
}

fn tray_icon_image(show_badge: bool) -> Result<Image<'static>, String> {
    let bytes = tray_icon_bytes(1.0, show_badge)?;
    Image::from_bytes(&bytes).map_err(|e| e.to_string())
}

/// 后台提醒闪动：圆角整图标明暗交替（不叠加红点）。
fn tray_flash_icon_image(lit: bool) -> Result<Image<'static>, String> {
    let opacity = if lit { 1.0 } else { 0.18 };
    let bytes = tray_icon_bytes(opacity, false)?;
    Image::from_bytes(&bytes).map_err(|e| e.to_string())
}

/// 同步托盘 tooltip 与图标；仅在有未读时显示托盘红点（不闪任务栏 overlay / Dock 数字）。
#[tauri::command]
fn set_desktop_unread_badge(app: AppHandle, count: i32) -> Result<(), String> {
    let safe_count = count.max(0);
    let show_badge = safe_count > 0;

    if let Some(tray) = app.tray_by_id("main") {
        tray.set_tooltip(Some(tray_tooltip(safe_count)))
            .map_err(|e| e.to_string())?;
        let icon = tray_icon_image(show_badge)?;
        tray.set_icon(Some(icon)).map_err(|e| e.to_string())?;
    }

    if let Some(window) = app.get_webview_window("main") {
        #[cfg(target_os = "macos")]
        {
            window.set_badge_label(None).map_err(|e| e.to_string())?;
            window
                .set_badge_count(None)
                .map_err(|e| e.to_string())?;
        }

        #[cfg(target_os = "windows")]
        {
            window.set_overlay_icon(None).map_err(|e| e.to_string())?;
        }
    }

    Ok(())
}

/// 应用在后台时请求用户注意（任务栏 / Dock 持续闪烁直至窗口激活）。
#[tauri::command]
fn request_desktop_user_attention(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window
            .request_user_attention(Some(UserAttentionType::Critical))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// 窗口回到前台后取消闪烁；托盘图标由前端同步为正常圆角图标。
#[tauri::command]
fn clear_desktop_user_attention(app: AppHandle) -> Result<(), String> {
    if let Some(state) = app.try_state::<DesktopState>() {
        state.tray_flash_cancel.store(true, Ordering::SeqCst);
        if let Ok(mut stored) = state.tray_flash_unread.lock() {
            *stored = 0;
        }
    }
    if let Some(window) = app.get_webview_window("main") {
        window
            .request_user_attention(None)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

const TRAY_FLASH_INTERVAL_MS: u64 = 500;

/// 托盘图标整体明暗闪动，直到用户再次打开/聚焦应用（`clear_desktop_user_attention`）。
#[tauri::command]
async fn flash_desktop_tray(app: AppHandle, unread_count: i32) -> Result<(), String> {
    let state = app.state::<DesktopState>();
    {
        let mut stored = state
            .tray_flash_unread
            .lock()
            .map_err(|e| e.to_string())?;
        *stored = unread_count.max(0);
    }

    if state
        .tray_flash_running
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Ok(());
    }

    state.tray_flash_cancel.store(false, Ordering::SeqCst);
    let mut lit = true;

    while !state.tray_flash_cancel.load(Ordering::SeqCst) {
        if let Some(tray) = app.tray_by_id("main") {
            let icon = tray_flash_icon_image(lit)?;
            let _ = tray.set_icon(Some(icon));
        }
        lit = !lit;
        tokio::time::sleep(std::time::Duration::from_millis(TRAY_FLASH_INTERVAL_MS)).await;
    }

    state.tray_flash_running.store(false, Ordering::SeqCst);
    Ok(())
}

/// 返回桌面端稳定设备信息。前端在 notificationRuntime.start() 中调用一次，
/// 用于向后端 POST /devices/register 上报。
#[tauri::command]
async fn get_desktop_device_info(
    app: AppHandle,
    state: State<'_, DesktopState>,
) -> Result<DesktopDeviceInfo, String> {
    let device_id = state.read_or_create_device_id(&app)?;
    let platform = if cfg!(target_os = "macos") {
        "macos".to_string()
    } else if cfg!(target_os = "windows") {
        "windows".to_string()
    } else {
        std::env::consts::OS.to_string()
    };
    let app_version = app.package_info().version.to_string();
    let os_version = std::env::consts::OS.to_string();
    Ok(DesktopDeviceInfo {
        device_id,
        platform,
        app_version,
        os_version,
    })
}

/// 查询原生通知权限：`granted` | `denied` | `default` | `unsupported`
#[tauri::command]
fn get_desktop_notification_permission_state() -> String {
    #[cfg(target_os = "macos")]
    {
        return macos_notifications::permission_state();
    }
    #[cfg(target_os = "windows")]
    {
        return "granted".to_string();
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        "unsupported".to_string()
    }
}

/// dev / 无 bundle 时为 false，前端应走 WebView Notification API。
#[tauri::command]
fn is_desktop_native_notification_available() -> bool {
    #[cfg(target_os = "macos")]
    {
        return macos_notifications::is_native_available();
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

/// 申请原生通知权限（macOS 弹出系统授权框）
#[tauri::command]
fn request_desktop_notification_permission() -> Result<bool, String> {
    #[cfg(target_os = "macos")]
    {
        return macos_notifications::request_permission();
    }
    #[cfg(target_os = "windows")]
    {
        return Ok(true);
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        Ok(false)
    }
}

fn focus_main_window(app: &AppHandle) {
    let _ = clear_desktop_user_attention(app.clone());
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        #[cfg(target_os = "windows")]
        {
            // 短暂置顶，配合 set_focus 越过 Windows 前台窃取限制
            let _ = window.set_always_on_top(true);
        }
        let _ = window.set_focus();
        #[cfg(target_os = "windows")]
        {
            let _ = window.set_always_on_top(false);
        }
    }
}

fn show_main_window(app: &AppHandle) {
    focus_main_window(app);
}

/// 系统通知点击、托盘恢复等：原生侧显示并置前主窗口（比 WebView setFocus 更可靠）
#[tauri::command]
fn show_desktop_main_window(app: AppHandle) {
    focus_main_window(&app);
}

/// Windows：弹出带点击回调的原生 Toast（notify-rust）；其它平台由前端 WebView / 插件处理。
#[tauri::command]
fn show_desktop_toast(
    app: AppHandle,
    title: String,
    body: String,
    notification_id: String,
) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let app_id = app.config().identifier.clone();
        desktop_toast::show_toast_with_click_handler(app, app_id, title, body, notification_id);
        return Ok(());
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, title, body, notification_id);
        Err("show_desktop_toast is only supported on Windows".to_string())
    }
}

fn hide_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

fn launched_via_autostart() -> bool {
    std::env::args().any(|arg| arg == "--autostart")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--autostart"]),
        ))
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .manage(DesktopState::default())
        // 单实例：再次启动时聚焦已有窗口而不是开第二个进程
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .invoke_handler(tauri::generate_handler![
            get_desktop_device_info,
            is_desktop_native_notification_available,
            get_desktop_notification_permission_state,
            request_desktop_notification_permission,
            set_desktop_unread_badge,
            request_desktop_user_attention,
            clear_desktop_user_attention,
            flash_desktop_tray,
            show_desktop_main_window,
            show_desktop_toast,
        ])
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::Focused(true) = event {
                    let _ = clear_desktop_user_attention(window.app_handle().clone());
                }
                // 关闭窗口默认隐藏到托盘，仅通过托盘菜单“退出”真正退出
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .setup(|app| {
            desktop_toast::init_app_user_model_id(&app.config().identifier);
            let show_item = MenuItem::with_id(app, "show", "显示 ClueArk", true, None::<&str>)?;
            let hide_item = MenuItem::with_id(app, "hide", "隐藏窗口", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &hide_item, &quit_item])?;

            TrayIconBuilder::with_id("main")
                .icon(tray_icon_image(false).expect("tray icon"))
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "hide" => hide_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, .. } = event {
                        show_main_window(tray.app_handle());
                    }
                })
                .build(app)?;

            if launched_via_autostart() {
                hide_main_window(app.handle());
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running ClueArk desktop");
}
