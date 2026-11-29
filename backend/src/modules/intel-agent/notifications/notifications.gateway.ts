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
  /** 通知主文（事件内容） */
  title: string;
  /** 次要说明；实时浮层可放监控名 */
  body: string;
  monitorTitle: string;
  createdAt: string;
  /** 运营后台「重放实时」为 true，桌面端走完整后台提醒（Toast + 闪烁） */
  replayed?: boolean;
};

/**
 * WebSocket 实时通知网关。
 *
 * - namespace: /notifications
 * - 鉴权：handshake 中带 JWT（auth.token 或 Authorization header）
 * - 连接成功后加入 room: user:<userId>，服务端只允许 socket 加入自己的 user room
 * - 订阅 Redis `clueark:notification` 频道，收到事件后向对应 user room 推送 notification.created
 *
 * 多实例部署：每个 API 实例都订阅 Redis pub/sub，各自向自己连接的 socket 推送，
 * 不依赖 socket.io-redis-adapter 也能正确 fanout。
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
    // 独立 duplicate 连接做 subscribe，避免阻塞 BullMQ 共享连接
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
    // 不信任客户端传入的 userId；只允许加入自己的 user room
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

    // 仅向该用户的 room 推送；不向其他用户广播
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
