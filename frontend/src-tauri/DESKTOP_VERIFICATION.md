# 桌面端（Tauri 2）集成验收清单

本文件记录 ClueArk 桌面端（macOS / Windows）推送通知方案的实现范围、
自动验证结果与仍需人工执行的验收步骤。

## 一、实现范围

### 后端（`backend/`）

| 模块 | 改动 |
|------|------|
| `modules/devices/` | 新增 `UserDevice` schema、`DevicesService`、`DevicesController`，提供 `/devices/register\|:id\|:id/heartbeat\|:id/disable`，支持多设备/多平台/多通道 |
| `modules/users/users.controller.ts` | `POST /users/me/device-token` 兼容老接口：写旧 `User.fcmToken` 的同时 upsert 到 `user_devices` |
| `modules/notifications/push-notification.service.ts` | 改为按 `DevicesService.findPushTargets()` 多设备发送 FCM；单设备失败隔离并 `markTokenInvalid` |
| `modules/notifications/notifications.gateway.ts` | 新增 Socket.IO Gateway（namespace `/notifications`），JWT 鉴权，按 `user:<id>` room 推 `notification.created`；订阅 Redis `clueark:notification` |
| `modules/notifications/notifications.service.ts` | `listForUser` 增加 `unreadOnly` 过滤，用于桌面启动补偿 |
| `modules/notifications/notifications.controller.ts` | `GET /notifications?unreadOnly=true` |
| `app.module.ts` | 注册 `DevicesModule` |

### 前端（`frontend/`，Web 与 Desktop 共用）

| 文件 | 作用 |
|------|------|
| `src/lib/platform.ts` | `isTauri()` / `detectPlatform()` / `detectChannel()` |
| `src/lib/authStorage.ts` | 登录态存储抽象（默认 localStorage，可切换 Keychain） |
| `src/realtime/notificationSocket.ts` | Socket.IO 单例客户端，JWT 鉴权 + 自动重连 |
| `src/desktop/tauriBridge.ts` | Tauri 原生能力桥（动态 import，不进 Web bundle） |
| `src/notifications/notificationRuntime.ts` | 通知运行时：连接 WS、未读补偿、桌面原生通知、窗口聚焦跳转 |
| `src/api/devices.ts` | 设备注册/心跳/禁用 API |
| `src/api/notifications.ts` | 新增 `listUnreadNotifications` |
| `src/stores/authStore.ts` | 改用 `authStorage` 抽象 |
| `src/hooks/useNotificationUnread.ts` | 订阅 runtime 事件即时刷新未读，轮询兜底 |
| `src/pages/app/notifications.tsx` | 支持 `?notificationId=` 自动打开详情 |
| `src/App.tsx` | 根挂 `NotificationRuntimeBootstrap` |

### 桌面壳（`frontend/src-tauri/`）

- `tauri.conf.json` — 窗口、bundle、CSP、autostart 插件配置
- `Cargo.toml` — 依赖：tauri 2 + notification / autostart / single-instance / store 插件
- `capabilities/default.json` — 权限白名单
- `src/lib.rs` — 托盘菜单、关闭到托盘、单实例、`get_desktop_device_info` 命令、持久化 deviceId
- `src/main.rs` — 入口
- `README.md` — 构建/图标/运行说明

## 二、自动验证（已通过）

- 后端：`npm run build`（nest build）✅
- 后端单测：`npx jest` → 9 suites / 42 tests passed ✅
- 前端：`npm run build`（vite build）✅，`tauriBridge` 独立 1.53KB chunk，未污染 Web 主包
- 前端类型：`npx tsc --noEmit` 无新增错误 ✅
- Tauri 配置：`npx tauri info` schema 校验通过 ✅

## 三、待人工验收（需 Rust 工具链）

> 当前环境未安装 Rust。以下命令需在安装 Rust 后执行：
> `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`

### 1. 图标生成（首次）

```bash
cd frontend
npx tauri icon ../app/assets/images/icon.png
```

### 2. 桌面端本地开发

```bash
cd frontend
# 确保 backend 已起（本地或 .env 指向远程）
npm run tauri:dev
```

验收点：
- [ ] 窗口正常加载 `http://localhost:5173`
- [ ] 系统托盘出现 ClueArk 图标，右键菜单含 显示/隐藏/退出
- [ ] 关闭窗口 → 隐藏到托盘（不退出进程）
- [ ] 再次启动 → 单实例：聚焦已有窗口

### 3. 登录与设备注册

- [ ] 桌面端登录后，MongoDB `user_devices` 出现一条 `platform=macos|windows`、`channel=desktop_ws` 记录
- [ ] `lastSeenAt` 每 5 分钟更新一次
- [ ] 登出后 WebSocket 断开、心跳停止

### 4. 实时推送

- [ ] 后端触发一条通知（例如监控命中），桌面端 ≤2s 内弹出系统通知
- [ ] 未读角标即时 +1
- [ ] 通知页列表自动刷新出现新条目
- [ ] 点击系统通知 → 窗口聚焦 → 自动打开对应通知详情

### 5. 启动未读补偿

- [ ] 桌面端关闭期间后端产生若干通知；重新启动桌面端登录后，
      未读角标立即反映正确数量，通知页 `?unreadOnly` 拉到错过的条目

### 6. 断线重连

- [ ] 断网 → WebSocket 自动重连；恢复后无需手动刷新即可继续收推送

### 7. 生产构建

```bash
cd frontend
npm run tauri:build
```

- [ ] macOS 产出 `src-tauri/target/release/bundle/dmg/ClueArk_*.dmg`
- [ ] Windows 产出 `src-tauri/target/release/bundle/msi/*.msi` 或 NSIS `*.exe`
- [ ] NSIS `.exe` 在资源管理器中显示 ClueArk 图标（非默认 NSIS 地球图标）
- [ ] 安装后启动正常，开机自启默认关闭（可在设置中开启）

### 8. 移动端回归

- [ ] iOS/Android `POST /users/me/device-token` 仍能写入 `user_devices`
- [ ] 同一账号在手机 + 桌面同时登录时，两端都能收到推送（多设备并行）

## 四、已知限制 / 后续

1. **JWT 存储**：当前 Web 与桌面均用 localStorage。`authStorage` 抽象已就绪，
   后续可在桌面端 `notificationRuntime.start()` 中调用 `setAuthStorage(...)`
   切换到 `@tauri-apps/plugin-store`（`tauriBridge.secureStorageGet/Set` 已实现）。
2. **通知点击**：当前通过「窗口 focus 事件 + pendingNotificationId」实现跳转，
   依赖用户点击通知后系统会聚焦窗口。若需更精细的点击回调，
   可在 Rust 侧用 `NotificationBuilder::show()` + 平台特定 handler 派发
   `notification-click` 事件（`tauriBridge.onDesktopNotificationClick` 已预留监听）。
3. **Web 端 WebSocket**：基础设施已就绪（`notificationSocket`、`notificationRuntime`
   不区分 Web/Desktop），Web 端默认也会建立 WS 连接走实时推送。
   如需让 Web 继续走纯轮询，可在 `notificationRuntime.start()` 中加 `if (isTauri())` 守卫。
4. **图标**：`src-tauri/icons/` 当前为占位 PNG，正式发布前必须用 `npx tauri icon` 重新生成。
