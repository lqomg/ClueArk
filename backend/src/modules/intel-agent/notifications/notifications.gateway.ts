import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Server, Socket } from 'socket.io';
import IORedis from 'ioredis';
import { Model, Types } from 'mongoose';
import { Notification, NotificationDocument } from './schemas/notification.schema';
import { REDIS_CHANNEL_NOTIFICATION } from './notifications.constants';
import { userNotificationRoom } from '../../devices/device.constants';

export type NotificationCreatedPayload = {
  notificationId: string;
  monitorId: string;
  alertId: string;
  /** Notification primary body (event content) */
  title: string;
  /** Secondary note; realtime overlay may show monitor name */
  body: string;
  monitorTitle: string;
  createdAt: string;
  /** Ops admin "replay realtime" true → desktop full background alert (Toast + flash) */
  replayed?: boolean;
};

/**
 * WebSocket realtime notification gateway.
 *
 * - namespace: /notifications
 * - Auth: JWT in handshake (auth.token or Authorization header)
 * - After connect, join room user:<userId>; server only allows the socket to join its own user room
 * - Subscribe to Redis channel `clueark:notification`; on event push notification.created to the user room
 *
 * Multi-instance: each API instance subscribes to Redis pub/sub and pushes to its own connected sockets;
 * fanout works correctly without socket.io-redis-adapter.
 */
@WebSocketGateway({
  namespace: 'notifications',
  cors: { origin: true, credentials: true },
})
export class NotificationsGateway
  implements OnGatewayInit, OnGatewayConnection, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(NotificationsGateway.name);
  private sub: IORedis | null = null;

  @WebSocketServer()
  server: Server | undefined;

  constructor(
    @InjectModel(Notification.name) private readonly notificationModel: Model<NotificationDocument>,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    const url = this.config.get<string>('REDIS_URL')?.trim();
    if (!url) {
      this.logger.warn('REDIS_URL 未配置，WebSocket 实时通知将无法跨进程投递');
      return;
    }
    // Separate duplicate connection for subscribe to avoid blocking the shared BullMQ connection
    this.sub = new IORedis(url, { maxRetriesPerRequest: null });
    this.sub.subscribe(REDIS_CHANNEL_NOTIFICATION).catch((e) => {
      this.logger.error(`订阅 ${REDIS_CHANNEL_NOTIFICATION} 失败: ${e instanceof Error ? e.message : String(e)}`);
    });
    this.sub.on('message', (_ch, raw) => {
      void this.handleRedisMessage(raw);
    });
    this.logger.log(`已订阅 Redis 频道 ${REDIS_CHANNEL_NOTIFICATION}`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.sub?.quit();
    this.sub = null;
  }

  afterInit(server: Server): void {
    this.server = server;
  }

  async handleConnection(client: Socket): Promise<void> {
    const token = this.extractToken(client);
    if (!token) {
      this.logger.warn(`event=ws_reject reason=no_token socketId=${client.id}`);
      client.disconnect(true);
      return;
    }
    let userId: string;
    try {
      const payload = this.jwtService.verify<{ sub: string }>(token);
      userId = payload.sub;
    } catch (e) {
      this.logger.warn(
        `event=ws_reject reason=invalid_token socketId=${client.id} err=${e instanceof Error ? e.message : String(e)}`,
      );
      client.disconnect(true);
      return;
    }
    // Do not trust client-supplied userId; only allow joining the socket's own user room
    client.data.userId = userId;
    void client.join(userNotificationRoom(userId));
    this.logger.log(`event=ws_connected userId=${userId} socketId=${client.id}`);
    client.emit('connected', { userId });
  }

  @SubscribeMessage('ping')
  onPing(@ConnectedSocket() _client: Socket): { ok: true; at: string } {
    return { ok: true, at: new Date().toISOString() };
  }

  private extractToken(client: Socket): string | null {
    const auth = (client.handshake.auth ?? {}) as { token?: string };
    if (auth.token && typeof auth.token === 'string') return auth.token.trim();
    const header = client.handshake.headers?.authorization;
    if (typeof header === 'string' && header.toLowerCase().startsWith('bearer ')) {
      return header.slice(7).trim();
    }
    return null;
  }

  private async handleRedisMessage(raw: string): Promise<void> {
    let event: { notificationId?: string; userId?: string; replayed?: boolean };
    try {
      event = JSON.parse(raw) as { notificationId?: string; userId?: string; replayed?: boolean };
    } catch {
      this.logger.warn(`event=ws_redis_bad_payload raw=${raw.slice(0, 200)}`);
      return;
    }
    const { notificationId, userId, replayed } = event;
    if (!notificationId || !userId || !Types.ObjectId.isValid(notificationId)) return;
    if (!this.server) return;

    const payload = await this.buildPayload(notificationId, replayed === true);
    if (!payload) return;

    // Push only to that user's room; no broadcast to other users
    this.server.to(userNotificationRoom(userId)).emit('notification.created', payload);
  }

  private async buildPayload(
    notificationId: string,
    replayed = false,
  ): Promise<NotificationCreatedPayload | null> {
    const doc = await this.notificationModel
      .findById(notificationId)
      .select('monitorId alertId title body monitorTitle createdAt')
      .lean()
      .exec();
    if (!doc) return null;
    const monitorTitle = (doc.monitorTitle ?? '').trim() || 'ClueArk';
    const storedTitle = String((doc as { title?: string }).title ?? '').trim();
    const storedBody = String((doc as { body?: string }).body ?? '').trim();
    const alertId = String((doc as { alertId?: Types.ObjectId }).alertId ?? '');
    const createdAtRaw = (doc as unknown as { createdAt?: Date }).createdAt;
    return {
      notificationId: String(doc._id),
      monitorId: String(doc.monitorId),
      alertId,
      title: storedTitle || storedBody || monitorTitle,
      body: storedBody,
      monitorTitle,
      createdAt: createdAtRaw ? new Date(createdAtRaw).toISOString() : new Date().toISOString(),
      ...(replayed ? { replayed: true } : {}),
    };
  }
}
