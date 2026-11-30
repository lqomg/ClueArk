import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '@/stores/authStore';
import { resolveNotificationSocketOrigin } from '@/lib/api-base';

export type NotificationCreatedPayload = {
  notificationId: string;
  monitorId: string;
  alertId: string;
  /** Notification headline (event body) */
  title: string;
  /** Secondary line; live overlay may show monitor name */
  body: string;
  monitorTitle?: string;
  severity?: string;
  createdAt: string;
  /** true when ops console "replay realtime" */
  replayed?: boolean;
};

export type NotificationSocketHandlers = {
  onCreated?: (payload: NotificationCreatedPayload) => void;
  onConnect?: () => void;
  onDisconnect?: (reason: string) => void;
  onReconnect?: (attempt: number) => void;
};

/**
 * Resolve Socket.IO URL (namespace `/notifications`).
 *
 * Must use http(s): `ws://host/notifications` treats `/notifications` as engine path → 404 at `/notifications/socket.io/`.
 * Engine path is `/socket.io`; namespace is the trailing `/notifications` segment.
 */
function resolveNotificationSocketUrl(): string {
  return `${resolveNotificationSocketOrigin()}/notifications`;
}

/**
 * WebSocket notification client: connect, auth, auto-reconnect, event dispatch.
 *
 * Reconnect: socket.io backoff; also callbacks to notification runtime on reconnect_attempt.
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
 * Process singleton: one WebSocket connection for the app.
 */
let singleton: NotificationSocket | null = null;

export function getNotificationSocket(): NotificationSocket {
  if (!singleton) singleton = new NotificationSocket();
  return singleton;
}
