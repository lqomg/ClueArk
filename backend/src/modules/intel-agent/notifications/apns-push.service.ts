import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import { ApnsClient, ApnsError, Errors, Host, Notification } from 'apns2';
import { DevicesService, type PushTarget } from '../../devices/devices.service';
import { LoggerService } from '../../logger';
import { isPermanentPushTokenError } from './notification-delivery.util';

export type ApnsPushPayload = {
  title: string;
  body: string;
  data: Record<string, string>;
};

type ApnsSendResult = { sent: boolean; error?: string };

@Injectable()
export class ApnsPushService {
  private readonly logger: LoggerService;
  private client: ApnsClient | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly devicesService: DevicesService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(ApnsPushService.name);
    this.initClient();
  }

  get isReady(): boolean {
    return this.client != null;
  }

  private initClient(): void {
    const keyPath = this.config.get<string>('APNS_KEY_PATH')?.trim();
    const keyId = this.config.get<string>('APNS_KEY_ID')?.trim();
    const teamId = this.config.get<string>('APNS_TEAM_ID')?.trim();
    const bundleId = this.config.get<string>('APNS_BUNDLE_ID')?.trim();
    if (!keyPath || !keyId || !teamId || !bundleId) {
      this.logger.warn('APNs 未配置（APNS_KEY_PATH / KEY_ID / TEAM_ID / BUNDLE_ID），跳过 iOS 直连推送');
      return;
    }
    if (!fs.existsSync(keyPath)) {
      this.logger.error(`APNs 密钥文件不存在：${keyPath}`);
      return;
    }
    try {
      const signingKey = fs.readFileSync(keyPath);
      const production = this.config.get<string>('APNS_PRODUCTION') !== 'false';
      this.client = new ApnsClient({
        team: teamId,
        keyId,
        signingKey,
        defaultTopic: bundleId,
        host: production ? Host.production : Host.development,
      });
      this.logger.log(
        `APNs 客户端已初始化 (topic=${bundleId}, host=${production ? 'production' : 'sandbox'})`,
      );
    } catch (e) {
      this.logger.error(
        `APNs 初始化失败: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  async sendToTarget(target: PushTarget, payload: ApnsPushPayload): Promise<ApnsSendResult> {
    if (!this.client) {
      return { sent: false, error: 'apns_not_configured' };
    }
    const deviceToken = normalizeApnsDeviceToken(target.token);
    if (!deviceToken) {
      return { sent: false, error: 'invalid_apns_token' };
    }
    try {
      const notification = new Notification(deviceToken, {
        alert: { title: payload.title, body: payload.body },
        sound: 'default',
        badge: 1,
        data: payload.data,
      });
      await this.client.send(notification);
      return { sent: true };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const reason = e instanceof ApnsError ? e.reason : '';
      this.logger.warn(
        `event=apns_send_failed deviceRecordId=${target._id} reason=${reason || msg}`,
      );
      const errText = reason || msg;
      if (
        reason === Errors.badDeviceToken ||
        reason === Errors.unregistered ||
        reason === Errors.deviceTokenNotForTopic ||
        isPermanentPushTokenError(errText)
      ) {
        try {
          await this.devicesService.markTokenInvalid(target._id, errText.slice(0, 200));
        } catch {
          /* Mark failure does not affect the main flow */
        }
      }
      return { sent: false, error: errText };
    }
  }
}

/** APNs device token: strip spaces and angle brackets; normalize to lowercase hex. */
export function normalizeApnsDeviceToken(raw: string): string {
  const trimmed = raw.trim().replace(/[<>\s]/g, '');
  if (!trimmed || !/^[0-9a-fA-F]+$/.test(trimmed)) return '';
  return trimmed.toLowerCase();
}
