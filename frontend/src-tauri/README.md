# ClueArk 桌面端（Tauri 2）

复用 `frontend/` 的 Vite + React 产物，通过 Tauri 2 提供 macOS / Windows 桌面壳：
托盘常驻、开机自启、单实例、原生系统通知。

## 目录

- `src/lib.rs` — Tauri 应用入口：插件注册、托盘、关闭到托盘、`get_desktop_device_info` 命令
- `src/main.rs` — 调用 `lib::run()`
- `tauri.conf.json` — 应用配置（窗口、图标、bundle）
- `capabilities/default.json` — 权限白名单
- `icons/` — 应用图标（见下方生成说明）

## 前置依赖

1. Node 20+（frontend 已有）
2. Rust 工具链：`curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
3. macOS：Xcode Command Line Tools（`xcode-select --install`）
4. Windows：Microsoft C++ Build Tools + WebView2 runtime

## 图标生成

`icons/` 下当前是占位 PNG。生产构建前请用源图重新生成所有平台格式：

```bash
cd frontend
npx tauri icon ../app/assets/images/icon.png
```

该命令会生成 `32x32.png`、`128x128.png`、`128x128@2x.png`、`icon.icns`、`icon.ico` 等。

## 本地开发

```bash
cd frontend
npm run tauri:dev
```

Tauri 会先执行 `npm run dev`（Vite），再启动桌面窗口加载 `http://localhost:5173`。

## 生产构建

```bash
cd frontend
npm run build:desktop
```

等同于 `tauri build`，并会：

- 自动递增 `package.json` / `tauri.conf.json` / `Cargo.toml` 的 patch 版本
- 递增 `desktop-build-meta.json` 中的 `buildNumber`
- 在默认产物同目录复制带版本号的安装包，例如：
  - macOS：`ClueArk-desktop-v0.1.1-1.dmg`、`ClueArk-desktop-v0.1.1-1.app`
  - Windows：`ClueArk-desktop-v0.1.1-1.msi`、`ClueArk-desktop-v0.1.1-1.exe`

仅执行原生 Tauri 构建（不 bump、不复制版本化文件名）：

```bash
npm run tauri:build
```

产物在 `src-tauri/target/release/bundle/`：
- macOS：`.app` / `.dmg`
- Windows：`.msi` / `.exe`（NSIS）

新版本通过官网下载页分发；本壳不再做应用内更新。

## 与后端的连接
桌面端通过 HTTP API 与后端通信（含登录、监控、推送等）。

| 场景 | API 地址 |
|------|----------|
| `tauri:dev`（开发） | 相对 `/api`，由 Vite 代理到 `http://127.0.0.1:3000` |
| `tauri:build`（打包安装） | **必须**使用绝对 URL；未配置时默认 `https://api.clueark.com/api` |

本地联调 backend 时可在 `frontend/.env` 设置：

```bash
# 仅影响打包后的桌面端（tauri:build）
VITE_DESKTOP_API_BASE=http://127.0.0.1:3000/api
```

或构建时一次性传入：

```bash
VITE_DESKTOP_API_BASE=http://127.0.0.1:3000/api npm run tauri:build
```

WebSocket 实时通知连接到 `${apiOrigin}/notifications` namespace，鉴权用 JWT。
JWT 当前沿用 `localStorage`；后续可切换到 `@tauri-apps/plugin-store` 安全存储
（`tauriBridge.ts` 已预留 `secureStorageGet/Set`）。

## 设备注册

桌面端启动后，`notificationRuntime` 调用 `get_desktop_device_info` 命令获取稳定
`deviceId`（持久化在 `app_config_dir/device-id.txt`），然后 `POST /api/devices/register`
上报 `platform=macos|windows`、`channel=desktop_ws`。每 5 分钟心跳一次。
