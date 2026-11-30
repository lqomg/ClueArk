import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { UserDevice, UserDeviceDocument } from './schemas/user-device.schema';
import {
  isDeviceChannel,
  isDevicePlatform,
  type DeviceChannel,
  type DevicePlatform,
} from './device.constants';
import { RegisterDeviceDto, UpdateDevicePreferencesDto } from './dto';
import { LoggerService } from '../logger';

export type PushTarget = {
  _id: Types.ObjectId;
  deviceId: string;
  platform: DevicePlatform;
  channel: DeviceChannel;
  token: string;
};

@Injectable()
export class DevicesService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(UserDevice.name) private readonly deviceModel: Model<UserDeviceDocument>,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(DevicesService.name);
  }

  /**
   * Register or update a device for the current user.
   * Queries must include userId to prevent cross-user updates.
   */
  async registerOrUpdateDevice(
    userId: string,
    dto: RegisterDeviceDto,
  ): Promise<UserDeviceDocument> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new Error('invalid_user_id');
    }
    if (!isDevicePlatform(dto.platform) || !isDeviceChannel(dto.channel)) {
      throw new Error('invalid_device_payload');
    }
    const uid = new Types.ObjectId(userId);
    const token = (dto.token ?? '').trim();
    const filter = { userId: uid, deviceId: dto.deviceId };
    const update: Partial<UserDevice> = {
      platform: dto.platform,
      channel: dto.channel,
      token,
      appVersion: (dto.appVersion ?? '').trim(),
      osVersion: (dto.osVersion ?? '').trim(),
      lastSeenAt: new Date(),
      enabled: true,
      // Client reports valid token again: clear invalid flag so device is not dead
      lastPushError: '',
      tokenInvalidAt: null,
    };
    if (typeof dto.notificationEnabled === 'boolean') {
      update.notificationEnabled = dto.notificationEnabled;
    }

    const doc = await this.deviceModel
      .findOneAndUpdate(filter, { $set: update }, { upsert: true, new: true })
      .exec();
    this.logger.log(
      `event=device_registered userId=${userId} deviceId=${dto.deviceId} platform=${dto.platform} channel=${dto.channel}`,
    );
    return doc;
  }

  /**
   * Update preferences/token for a device owned by the current user; no cross-user writes.
   */
  async updatePreferences(
    userId: string,
    deviceId: string,
    dto: UpdateDevicePreferencesDto,
  ): Promise<UserDeviceDocument | null> {
    if (!Types.ObjectId.isValid(userId)) return null;
    const uid = new Types.ObjectId(userId);
    const update: Partial<UserDevice> = { lastSeenAt: new Date() };
    if (typeof dto.enabled === 'boolean') update.enabled = dto.enabled;
    if (typeof dto.notificationEnabled === 'boolean') update.notificationEnabled = dto.notificationEnabled;
    if (typeof dto.token === 'string') update.token = dto.token.trim();
    if (typeof dto.appVersion === 'string') update.appVersion = dto.appVersion.trim();
    if (typeof dto.osVersion === 'string') update.osVersion = dto.osVersion.trim();

    return this.deviceModel
      .findOneAndUpdate({ userId: uid, deviceId }, { $set: update }, { new: true })
      .exec();
  }

  /**
   * Heartbeat: update lastSeenAt only to avoid high-frequency token writes.
   */
  async heartbeat(userId: string, deviceId: string): Promise<void> {
    if (!Types.ObjectId.isValid(userId)) return;
    // Touch lastSeenAt only: heartbeat must not re-enable voided-token devices
    await this.deviceModel
      .updateOne(
        { userId: new Types.ObjectId(userId), deviceId },
        { $set: { lastSeenAt: new Date() } },
      )
      .exec();
  }

  async disable(userId: string, deviceId: string): Promise<void> {
    if (!Types.ObjectId.isValid(userId)) return;
    await this.deviceModel
      .updateOne(
        { userId: new Types.ObjectId(userId), deviceId },
        { $set: { enabled: false } },
      )
      .exec();
  }

  /**
   * List deliverable push targets for a user.
   * Project only fields needed to send; avoid full-document reads.
   */
  async findPushTargets(userId: string): Promise<PushTarget[]> {
    if (!Types.ObjectId.isValid(userId)) return [];
    const uid = new Types.ObjectId(userId);
    const docs = await this.deviceModel
      .find({ userId: uid, enabled: true, notificationEnabled: true })
      .select('_id deviceId platform channel token')
      .lean()
      .exec();
    const out: PushTarget[] = [];
    for (const d of docs) {
      if (!isDevicePlatform(d.platform) || !isDeviceChannel(d.channel)) continue;
      out.push({
        _id: d._id as Types.ObjectId,
        deviceId: d.deviceId,
        platform: d.platform,
        channel: d.channel,
        token: (d.token ?? '').trim(),
      });
    }
    return out;
  }

  /**
   * Mark push token permanently invalid: disable device, clear token, stop future delivery.
   * Does not change notificationEnabled (user preference); client re-register re-enables and writes token.
   */
  async markTokenInvalid(deviceId: Types.ObjectId, reason = 'token_invalid'): Promise<void> {
    const err = String(reason || 'token_invalid').trim().slice(0, 200) || 'token_invalid';
    const res = await this.deviceModel
      .updateOne(
        { _id: deviceId },
        {
          $set: {
            enabled: false,
            token: '',
            lastPushError: err,
            tokenInvalidAt: new Date(),
          },
        },
      )
      .exec();
    if (res.modifiedCount > 0) {
      this.logger.warn(`event=push_token_invalidated deviceRecordId=${deviceId} reason=${err}`);
    }
  }

  /**
   * Pre-delivery diagnostics: never registered / notifications off / token voided.
   */
  async diagnosePushReadiness(userId: string): Promise<{
    total: number;
    pushable: number;
    muted: number;
    tokenInvalid: number;
    disabledOther: number;
    reason: 'ok' | 'no_push_device' | 'notifications_disabled' | 'push_token_invalid' | 'devices_disabled';
  }> {
    if (!Types.ObjectId.isValid(userId)) {
      return {
        total: 0,
        pushable: 0,
        muted: 0,
        tokenInvalid: 0,
        disabledOther: 0,
        reason: 'no_push_device',
      };
    }
    const docs = await this.deviceModel
      .find({ userId: new Types.ObjectId(userId) })
      .select('enabled notificationEnabled token lastPushError tokenInvalidAt channel')
      .lean()
      .exec();
    let pushable = 0;
    let muted = 0;
    let tokenInvalid = 0;
    let disabledOther = 0;
    for (const d of docs) {
      const token = String(d.token ?? '').trim();
      const channel = String(d.channel ?? '');
      const isPushChannel = channel === 'fcm' || channel === 'apns';
      if (!isPushChannel) continue;
      const invalid =
        Boolean(d.tokenInvalidAt) ||
        Boolean(String(d.lastPushError ?? '').trim()) ||
        (d.enabled === false && !token);
      if (d.enabled !== false && d.notificationEnabled !== false && token) {
        pushable += 1;
        continue;
      }
      if (d.enabled !== false && d.notificationEnabled === false) {
        muted += 1;
        continue;
      }
      if (invalid) {
        tokenInvalid += 1;
        continue;
      }
      disabledOther += 1;
    }
    const pushChannelTotal = pushable + muted + tokenInvalid + disabledOther;
    let reason:
      | 'ok'
      | 'no_push_device'
      | 'notifications_disabled'
      | 'push_token_invalid'
      | 'devices_disabled' = 'ok';
    if (pushable > 0) reason = 'ok';
    else if (pushChannelTotal === 0) reason = 'no_push_device';
    else if (muted > 0 && tokenInvalid === 0 && disabledOther === 0) reason = 'notifications_disabled';
    else if (tokenInvalid > 0) reason = 'push_token_invalid';
    else reason = 'devices_disabled';
    return {
      total: pushChannelTotal,
      pushable,
      muted,
      tokenInvalid,
      disabledOther,
      reason,
    };
  }

  /**
   * Admin: batch count enabled devices per user (list aggregation, avoids N+1).
   */
  async countEnabledByUserIds(userIds: string[]): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    const oids = userIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (!oids.length) return out;
    const rows = await this.deviceModel
      .aggregate<{ _id: Types.ObjectId; n: number }>([
        { $match: { userId: { $in: oids }, enabled: true } },
        { $group: { _id: '$userId', n: { $sum: 1 } } },
      ])
      .exec();
    for (const row of rows) {
      out.set(String(row._id), row.n);
    }
    return out;
  }

  /**
   * Admin: list user devices (no full token in response).
   */
  async listDevicesForAdmin(userId: string): Promise<
    Array<{
      id: string;
      deviceId: string;
      platform: string;
      channel: string;
      enabled: boolean;
      notificationEnabled: boolean;
      appVersion: string;
      osVersion: string;
      hasToken: boolean;
      tokenLast4: string | null;
      lastPushError: string;
      tokenInvalidAt: Date | null;
      pushHealth: 'ok' | 'muted' | 'token_invalid' | 'disabled' | 'no_token';
      lastSeenAt: Date | null;
      createdAt?: Date;
      updatedAt?: Date;
    }>
  > {
    if (!Types.ObjectId.isValid(userId)) return [];
    const docs = await this.deviceModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ lastSeenAt: -1 })
      .limit(100)
      .lean()
      .exec();
    return docs.map((d) => {
      const token = typeof d.token === 'string' ? d.token.trim() : '';
      const enabled = d.enabled !== false;
      const notificationEnabled = d.notificationEnabled !== false;
      const lastPushError = String(d.lastPushError ?? '').trim();
      const tokenInvalidAt =
        d.tokenInvalidAt instanceof Date && !Number.isNaN(d.tokenInvalidAt.getTime())
          ? d.tokenInvalidAt
          : null;
      let pushHealth: 'ok' | 'muted' | 'token_invalid' | 'disabled' | 'no_token' = 'ok';
      if (tokenInvalidAt || lastPushError) pushHealth = 'token_invalid';
      else if (!enabled) pushHealth = 'disabled';
      else if (!notificationEnabled) pushHealth = 'muted';
      else if (!token && (d.channel === 'fcm' || d.channel === 'apns')) pushHealth = 'no_token';
      else pushHealth = 'ok';
      return {
        id: String(d._id),
        deviceId: d.deviceId,
        platform: d.platform,
        channel: d.channel,
        enabled,
        notificationEnabled,
        appVersion: d.appVersion ?? '',
        osVersion: d.osVersion ?? '',
        hasToken: token.length > 0,
        tokenLast4: token.length >= 4 ? token.slice(-4) : token || null,
        lastPushError,
        tokenInvalidAt,
        pushHealth,
        lastSeenAt: d.lastSeenAt instanceof Date ? d.lastSeenAt : null,
        createdAt: (d as { createdAt?: Date }).createdAt,
        updatedAt: (d as { updatedAt?: Date }).updatedAt,
      };
    });
  }
}
