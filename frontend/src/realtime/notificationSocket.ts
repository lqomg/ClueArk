import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '@/stores/authStore';
import { resolveNotificationSocketOrigin } from '@/lib/api-base';

export type NotificationCreatedPayload = {
  notificationId: string;
  monitorId: string;
  alertId: string;
  /** 通知主文（事件内容） */
  title: string;
  /** 次要说明；实时浮层可放监控名 */
  body: string;
  monitorTitle?: string;
  severity?: string;
  createdAt: string;
  /** 运营后台「重放实时」为 true */
  replayed?: boolean;
};

export type NotificationSocketHandlers = {
  onCreated?: (payload: NotificationCreatedPayload) => void;
  onConnect?: () => void;
  onDisconnect?: (reason: string) => void;
  onReconnect?: (attempt: number) => void;
};

/**
 * 计算 Socket.IO 连接地址（namespace `/notifications`）。
 *
 * 必须用 http(s) 协议：若写成 `ws://host/notifications`，客户端会把 `/notifications`
 * 当成 engine path，请求落到 `/notifications/socket.io/` 导致 404。
 * Engine 固定 path 为 `/socket.io`；namespace 由 URL 末段 `/notifications` 指定。
 */
function resolveNotificationSocketUrl(): string {
  return `${resolveNotificationSocketOrigin()}/notifications`;
}

/**
 * WebSocket 通知客户端：负责连接、鉴权、自动重连、事件分发。
 *
 * 重连策略：socket.io 内置 backoff；额外在 reconnect_attempt 时回调通知 runtime。
 */
export class NotificationSocket {
  private socket: Socket | null = null;
  private handlers: NotificationSocketHandlers = {};
  private started = false;

  start(handlers: NotificationSocketHandlers): void {
    if (this.started) return;
    const token = useAuthStore.getState().token;
    if (!token) return;
    this.handlers = handlers;
    this.started = true;

    this.socket = io(resolveNotificationSocketUrl(), {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      auth: { token },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
    });

    this.socket.on('connect', () => this.handlers.onConnect?.());
    this.socket.on('disconnect', (reason: string) => this.handlers.onDisconnect?.(reason));
    this.socket.io.on('reconnect', (attempt: number) => this.handlers.onReconnect?.(attempt));
    this.socket.on('notification.created', (payload: NotificationCreatedPayload) => {
      if (payload && typeof payload.notificationId === 'string') {
        this.handlers.onCreated?.(payload);
      }
    });
  }

  stop(): void {
    if (!this.socket) return;
    this.socket.removeAllListeners();
    this.socket.disconnect();
    this.socket = null;
    this.started = false;
  }

  isStarted(): boolean {
    return this.started;
  }
}

/**
 * 进程级单例：整个应用只持有一个 WebSocket 连接。
 */
let singleton: NotificationSocket | null = null;

export function getNotificationSocket(): NotificationSocket {
  if (!singleton) singleton = new NotificationSocket();
  return singleton;
}
