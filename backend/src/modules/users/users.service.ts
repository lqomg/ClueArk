import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { VectorStoreService } from '../vector-store/vector-store.service';
import { DevicesService } from '../devices/devices.service';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { User, UserDocument, type UserRole } from './schemas/user.schema';
import { USER_ROLE } from './user-role';
import { isValidIanaTimeZone, resolveUserTimeZoneForSignup } from '../../common/utils/timezone.utils';
import { normalizeLocale, resolveAppDefaultLocale } from '../../common/utils/locale.utils';
import { touchUserLastSeen } from './user-last-seen';

export interface CreateUserInput {
  email: string;
  password: string;
  username?: string;
  locale?: string;
  timeZone?: string;
}

export interface CreateGoogleUserInput {
  email: string;
  googleSub: string;
  locale?: string;
  timeZone?: string;
}

export interface CreateAppleUserInput {
  email: string;
  appleSub: string;
  locale?: string;
  timeZone?: string;
}

export interface CreatePhoneUserInput {
  phone: string;
  locale?: string;
  timeZone?: string;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly systemSettings: SystemSettingsService,
    private readonly vectorStore: VectorStoreService,
    private readonly devicesService: DevicesService,
  ) {}

  async create(input: CreateUserInput): Promise<UserDocument> {
    const email = input.email.trim().toLowerCase();
    const exists = await this.userModel.exists({ email }).exec();
    if (exists) {
      throw new ConflictException('email_already_exists');
    }
    const username = (input.username?.trim() || (await this.generateUsernameFromEmail(email))).trim();
    const hashed = await bcrypt.hash(input.password, 10);
    const defaultLocale = resolveAppDefaultLocale(this.systemSettings.getCached().app.defaultLocale);
    const locale = input.locale != null ? normalizeLocale(input.locale) : defaultLocale;
    const timeZone = this.resolveTimeZoneForNewUser(input.timeZone);
    const doc = new this.userModel({
      email,
      username,
      password: hashed,
      locale,
      timeZone,
    });
    return doc.save();
  }

  private resolveTimeZoneForNewUser(clientTimeZone?: string): string {
    return resolveUserTimeZoneForSignup(
      clientTimeZone,
      this.systemSettings.getCached().app.defaultTimezone,
    );
  }

  private async generateUsernameFromEmail(email: string): Promise<string> {
    const local = (email.split('@')[0] || 'user').replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 32) || 'user';
    const base = local;
    let candidate = base;
    let n = 0;
    while (await this.userModel.exists({ username: candidate }).exec()) {
      n += 1;
      candidate = `${base}_${n}`;
    }
    return candidate;
  }

  private async generateUsernameFromPhone(phone: string): Promise<string> {
    const base = `u${phone.slice(-4)}`;
    let candidate = base;
    let n = 0;
    while (await this.userModel.exists({ username: candidate }).exec()) {
      n += 1;
      candidate = `${base}_${n}`;
    }
    return candidate;
  }

  async findByEmail(email: string): Promise<UserDocument | null> {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return null;
    return this.userModel.findOne({ email: normalized }).select('+password').exec();
  }

  async findByPhone(phone: string): Promise<UserDocument | null> {
    const normalized = phone.trim();
    if (!normalized) return null;
    return this.userModel.findOne({ phone: normalized }).exec();
  }

  async createFromPhone(input: CreatePhoneUserInput): Promise<UserDocument> {
    const phone = input.phone.trim();
    const exists = await this.userModel.exists({ phone }).exec();
    if (exists) {
      throw new ConflictException('phone_already_exists');
    }
    const username = await this.generateUsernameFromPhone(phone);
    const defaultLocale = resolveAppDefaultLocale(this.systemSettings.getCached().app.defaultLocale);
    const locale = input.locale != null ? normalizeLocale(input.locale) : defaultLocale;
    const timeZone = this.resolveTimeZoneForNewUser(input.timeZone);
    const doc = new this.userModel({
      phone,
      username,
      locale,
      timeZone,
    });
    return doc.save();
  }

  async bindPhone(userId: string, phone: string): Promise<UserDocument> {
    const normalized = phone.trim();
    const conflict = await this.userModel
      .findOne({ phone: normalized, _id: { $ne: userId } })
      .select('_id')
      .lean()
      .exec();
    if (conflict) {
      throw new ConflictException('phone_already_exists');
    }
    const updated = await this.userModel
      .findByIdAndUpdate(userId, { $set: { phone: normalized } }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('user_not_found');
    return updated;
  }

  async bindEmail(userId: string, email: string): Promise<UserDocument> {
    const normalized = email.trim().toLowerCase();
    const conflict = await this.userModel
      .findOne({ email: normalized, _id: { $ne: userId } })
      .select('_id')
      .lean()
      .exec();
    if (conflict) {
      throw new ConflictException('email_already_exists');
    }
    const updated = await this.userModel
      .findByIdAndUpdate(userId, { $set: { email: normalized } }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('user_not_found');
    return updated;
  }

  async ensureIdentityIndexes(): Promise<void> {
    const col = this.userModel.collection;
    const indexes = await col.indexes();
    const emailIdx = indexes.find((idx) => idx.name === 'email_1');
    if (emailIdx && !emailIdx.sparse) {
      await col.dropIndex('email_1');
    }
    await col.createIndex({ email: 1 }, { unique: true, sparse: true, background: true });
    await col.createIndex({ phone: 1 }, { unique: true, sparse: true, background: true });
  }

  async findByGoogleSub(googleSub: string): Promise<UserDocument | null> {
    const sub = googleSub.trim();
    if (!sub) return null;
    return this.userModel.findOne({ googleSub: sub }).exec();
  }

  async createFromGoogle(input: CreateGoogleUserInput): Promise<UserDocument> {
    const email = input.email.trim().toLowerCase();
    const googleSub = input.googleSub.trim();
    const exists = await this.userModel.exists({ email }).exec();
    if (exists) {
      throw new ConflictException('email_already_exists');
    }
    const subTaken = await this.userModel.exists({ googleSub }).exec();
    if (subTaken) {
      throw new ConflictException('google_account_conflict');
    }
    const username = await this.generateUsernameFromEmail(email);
    const defaultLocale = resolveAppDefaultLocale(this.systemSettings.getCached().app.defaultLocale);
    const locale = input.locale != null ? normalizeLocale(input.locale) : defaultLocale;
    const timeZone = this.resolveTimeZoneForNewUser(input.timeZone);
    const doc = new this.userModel({
      email,
      username,
      googleSub,
      locale,
      timeZone,
    });
    return doc.save();
  }

  async bindGoogleSub(userId: string, googleSub: string): Promise<UserDocument> {
    const sub = googleSub.trim();
    const conflict = await this.userModel
      .findOne({ googleSub: sub, _id: { $ne: userId } })
      .select('_id')
      .lean()
      .exec();
    if (conflict) {
      throw new ConflictException('google_account_conflict');
    }
    const updated = await this.userModel
      .findByIdAndUpdate(userId, { $set: { googleSub: sub } }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('user_not_found');
    return updated;
  }

  async findByAppleSub(appleSub: string): Promise<UserDocument | null> {
    const sub = appleSub.trim();
    if (!sub) return null;
    return this.userModel.findOne({ appleSub: sub }).exec();
  }

  async createFromApple(input: CreateAppleUserInput): Promise<UserDocument> {
    const email = input.email.trim().toLowerCase();
    const appleSub = input.appleSub.trim();
    const exists = await this.userModel.exists({ email }).exec();
    if (exists) {
      throw new ConflictException('email_already_exists');
    }
    const subTaken = await this.userModel.exists({ appleSub }).exec();
    if (subTaken) {
      throw new ConflictException('apple_account_conflict');
    }
    const username = await this.generateUsernameFromEmail(email);
    const defaultLocale = resolveAppDefaultLocale(this.systemSettings.getCached().app.defaultLocale);
    const locale = input.locale != null ? normalizeLocale(input.locale) : defaultLocale;
    const timeZone = this.resolveTimeZoneForNewUser(input.timeZone);
    const doc = new this.userModel({
      email,
      username,
      appleSub,
      locale,
      timeZone,
    });
    return doc.save();
  }

  async bindAppleSub(userId: string, appleSub: string): Promise<UserDocument> {
    const sub = appleSub.trim();
    const conflict = await this.userModel
      .findOne({ appleSub: sub, _id: { $ne: userId } })
      .select('_id')
      .lean()
      .exec();
    if (conflict) {
      throw new ConflictException('apple_account_conflict');
    }
    const updated = await this.userModel
      .findByIdAndUpdate(userId, { $set: { appleSub: sub } }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('user_not_found');
    return updated;
  }

  async findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  async updateProfile(
    userId: string,
    patch: { username?: string; timeZone?: string; locale?: string },
  ): Promise<{ user: UserDocument; localeChanged: boolean }> {
    const $set: Record<string, string> = {};
    let localeChanged = false;
    const existing = await this.findById(userId);
    if (!existing) throw new NotFoundException('user_not_found');
    const prevLocale = normalizeLocale((existing as UserDocument & { locale?: string }).locale);
    if (patch.username != null && patch.username.trim()) {
      $set.username = patch.username.trim();
    }
    if (patch.timeZone != null) {
      const t = patch.timeZone.trim();
      if (!isValidIanaTimeZone(t)) {
        throw new BadRequestException('invalid_time_zone');
      }
      $set.timeZone = t;
    }
    if (patch.locale != null) {
      const next = normalizeLocale(patch.locale);
      if (next !== prevLocale) localeChanged = true;
      $set.locale = next;
    }
    if (!Object.keys($set).length) {
      return { user: existing, localeChanged: false };
    }
    const updated = await this.userModel.findByIdAndUpdate(userId, { $set }, { new: true }).exec();
    if (!updated) throw new NotFoundException('user_not_found');
    return { user: updated, localeChanged };
  }

  async validatePassword(plain: string, hashed: string): Promise<boolean> {
    return bcrypt.compare(plain, hashed);
  }

  /**
   * No password yet (phone / Google / Apple, etc.): set new password directly.
   * Existing password: verify oldPassword before update.
   */
  async updatePassword(
    userId: string,
    oldPassword: string | undefined,
    newPassword: string,
  ): Promise<UserDocument> {
    const user = await this.userModel.findById(userId).select('+password').exec();
    if (!user) throw new NotFoundException('user_not_found');
    const existing = (user as UserDocument & { password?: string }).password;
    if (existing) {
      if (!oldPassword) throw new BadRequestException('old_password_required');
      const ok = await this.validatePassword(oldPassword, existing);
      if (!ok) throw new UnauthorizedException('invalid_old_password');
    }
    const hashed = await bcrypt.hash(newPassword, 10);
    // Record change time to invalidate old JWTs
    await this.userModel
      .updateOne({ _id: userId }, { $set: { password: hashed, passwordChangedAt: new Date() } })
      .exec();
    return user;
  }

  /** Profile API: includes hasPassword, never returns password */
  async findByIdForMe(userId: string): Promise<(UserDocument & { hasPassword: boolean }) | null> {
    const user = await this.userModel.findById(userId).select('+password').exec();
    if (!user) return null;
    const hasPassword = !!(user as UserDocument & { password?: string }).password;
    user.set('password', undefined, { strict: false });
    return Object.assign(user, { hasPassword });
  }

  async setPasswordByEmail(email: string, newPassword: string): Promise<void> {
    const normalized = email.trim().toLowerCase();
    const hashed = await bcrypt.hash(newPassword, 10);
    // Record change time to invalidate old JWTs
    const res = await this.userModel
      .updateOne({ email: normalized }, { $set: { password: hashed, passwordChangedAt: new Date() } })
      .exec();
    if (res.matchedCount === 0) throw new NotFoundException('user_not_found');
  }

  async countByRole(role: UserRole): Promise<number> {
    return this.userModel.countDocuments({ role }).exec();
  }

  /**
   * Bootstrap seed: insert only when no admin exists; throw if email is taken by a non-admin (logged upstream).
   */
  async createSuperAdminIfMissing(email: string, plainPassword: string): Promise<void> {
    const normalized = email.trim().toLowerCase();
    const exists = await this.userModel.findOne({ email: normalized }).exec();
    if (exists) {
      if (exists.role === USER_ROLE.Admin) return;
      throw new ConflictException('admin_email_taken_by_user');
    }
    const hashed = await bcrypt.hash(plainPassword, 10);
    const username = await this.generateUsernameFromEmail(normalized);
    await this.userModel.create({
      email: normalized,
      username,
      password: hashed,
      role: USER_ROLE.Admin,
      isActive: true,
    });
  }

  /**
   * Official monitor owner: cannot log in (isActive=false); ensured idempotently at startup.
   * Default email system@clueark.local; override with SYSTEM_USER_EMAIL.
   */
  async ensureSystemUser(emailRaw?: string): Promise<string> {
    const email = (emailRaw || 'system@clueark.local').trim().toLowerCase();
    const existing = await this.userModel.findOne({ email }).exec();
    if (existing) {
      if (existing.isActive !== false) {
        existing.isActive = false;
        await existing.save();
      }
      return String(existing._id);
    }
    const randomPassword = `sys_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const hashed = await bcrypt.hash(randomPassword, 10);
    const username = await this.generateUsernameFromEmail(email);
    const doc = await this.userModel.create({
      email,
      username,
      password: hashed,
      role: USER_ROLE.User,
      isActive: false,
      locale: 'en',
      timeZone: 'UTC',
    });
    return String(doc._id);
  }

  async getSystemUserId(emailRaw?: string): Promise<string | null> {
    const email = (emailRaw || 'system@clueark.local').trim().toLowerCase();
    const row = await this.userModel.findOne({ email }).select({ _id: 1 }).lean().exec();
    return row ? String(row._id) : null;
  }

  /** Admin creates user; email unique. */
  async createUserByAdmin(input: {
    email: string;
    password: string;
    username?: string;
    role: UserRole;
  }): Promise<UserDocument> {
    const email = input.email.trim().toLowerCase();
    const exists = await this.userModel.exists({ email }).exec();
    if (exists) {
      throw new ConflictException('email_already_exists');
    }
    const username = (input.username?.trim() || (await this.generateUsernameFromEmail(email))).trim();
    const hashed = await bcrypt.hash(input.password, 10);
    const doc = new this.userModel({
      email,
      username,
      password: hashed,
      role: input.role,
      isActive: true,
    });
    return doc.save();
  }

  async findByIdForAuth(
    id: string,
  ): Promise<{ _id: unknown; email?: string; phone?: string; isActive: boolean; role: UserRole } | null> {
    return this.userModel.findById(id).select('email phone isActive role').lean().exec() as Promise<{
      _id: unknown;
      email?: string;
      phone?: string;
      isActive: boolean;
      role: UserRole;
    } | null>;
  }

  /** Throttled user activity update; fire-and-forget; failures do not block main flow */
  touchLastSeen(userId: string, opts?: { force?: boolean; lastSeenAt?: Date | null }): void {
    if (!Types.ObjectId.isValid(userId)) return;
    touchUserLastSeen(this.userModel, userId, opts);
  }

  async findManyByIds(ids: string[]): Promise<Array<{ id: string; email: string; username: string }>> {
    const oids = ids.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
    if (!oids.length) return [];
    const rows = await this.userModel
      .find({ _id: { $in: oids } })
      .select('email username')
      .lean()
      .exec();
    return rows.map((r) => ({
      id: String(r._id),
      email: String(r.email ?? ''),
      username: String(r.username ?? ''),
    }));
  }

  async findIdsByEmailSearch(emailPart: string): Promise<string[]> {
    const q = emailPart.trim();
    if (!q) return [];
    const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const phoneDigits = q.replace(/\D/g, '');
    const rows = await this.userModel
      .find({
        $or: [
          { email: new RegExp(esc, 'i') },
          ...(phoneDigits.length >= 4 ? [{ phone: new RegExp(phoneDigits.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }] : []),
        ],
      })
      .select('_id')
      .lean()
      .exec();
    return rows.map((r) => String(r._id));
  }

  async listUsersForAdmin(
    page: number,
    pageSize: number,
    opts?: { search?: string; role?: string; isActive?: boolean },
  ): Promise<{ items: Record<string, unknown>[]; total: number; page: number; pageSize: number }> {
    const safePage = Math.max(1, page);
    const safeSize = Math.min(100, Math.max(1, pageSize));
    const skip = (safePage - 1) * safeSize;
    const q = (opts?.search ?? '').trim();
    const filter: Record<string, unknown> = {};
    if (q) {
      const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const phoneDigits = q.replace(/\D/g, '');
      filter.$or = [
        { email: new RegExp(esc, 'i') },
        { username: new RegExp(esc, 'i') },
        ...(phoneDigits.length >= 4
          ? [{ phone: new RegExp(phoneDigits.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }]
          : []),
      ];
    }
    if (opts?.role === USER_ROLE.User || opts?.role === USER_ROLE.Admin) {
      filter.role = opts.role;
    }
    if (typeof opts?.isActive === 'boolean') {
      filter.isActive = opts.isActive;
    }

    const [rawItems, total] = await Promise.all([
      this.userModel
        .find(filter)
        .select('+password')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeSize)
        .lean()
        .exec(),
      this.userModel.countDocuments(filter).exec(),
    ]);

    const userIds = rawItems.map((u) => String(u._id));
    const [monitorCounts, deviceCounts] = await Promise.all([
      this.countMonitorsByUserIds(userIds),
      this.devicesService.countEnabledByUserIds(userIds),
    ]);

    const items = rawItems.map((u) => {
      const id = String(u._id);
      const password = typeof (u as { password?: string }).password === 'string'
        ? (u as { password?: string }).password
        : '';
      const googleSub =
        typeof (u as { googleSub?: string }).googleSub === 'string'
          ? (u as { googleSub?: string }).googleSub!.trim()
          : '';
      const phone =
        typeof (u as { phone?: string }).phone === 'string' ? (u as { phone?: string }).phone!.trim() : '';
      const { password: _pw, ...rest } = u as Record<string, unknown>;
      return {
        ...rest,
        _id: u._id,
        id,
        hasPassword: !!password,
        hasGoogle: !!googleSub,
        hasPhone: !!phone,
        monitorCount: monitorCounts.get(id) ?? 0,
        deviceCount: deviceCounts.get(id) ?? 0,
      };
    });

    return { items, total, page: safePage, pageSize: safeSize };
  }

  async getUserDetailForAdmin(userId: string): Promise<Record<string, unknown>> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new NotFoundException('user_not_found');
    }
    const u = await this.userModel.findById(userId).select('+password').lean().exec();
    if (!u) throw new NotFoundException('user_not_found');
    const id = String(u._id);
    const password = typeof (u as { password?: string }).password === 'string'
      ? (u as { password?: string }).password
      : '';
    const googleSub =
      typeof (u as { googleSub?: string }).googleSub === 'string'
        ? (u as { googleSub?: string }).googleSub!.trim()
        : '';
    const phone =
      typeof (u as { phone?: string }).phone === 'string' ? (u as { phone?: string }).phone!.trim() : '';
    const [monitorCounts, devices] = await Promise.all([
      this.countMonitorsByUserIds([id]),
      this.devicesService.listDevicesForAdmin(id),
    ]);
    const { password: _pw, ...rest } = u as Record<string, unknown>;
    return {
      ...rest,
      _id: u._id,
      id,
      hasPassword: !!password,
      hasGoogle: !!googleSub,
      hasPhone: !!phone,
      monitorCount: monitorCounts.get(id) ?? 0,
      deviceCount: devices.filter((d) => d.enabled).length,
      devices,
    };
  }

  async setUserRole(requesterId: string, targetUserId: string, role: UserRole): Promise<UserDocument> {
    if (requesterId === targetUserId) {
      throw new BadRequestException('cannot_change_own_role');
    }
    if (role !== USER_ROLE.User && role !== USER_ROLE.Admin) {
      throw new BadRequestException('invalid_role');
    }
    const updated = await this.userModel
      .findByIdAndUpdate(targetUserId, { $set: { role } }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('user_not_found');
    return updated;
  }

  async adminResetPassword(targetUserId: string, newPassword: string): Promise<void> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw new NotFoundException('user_not_found');
    }
    const target = await this.userModel
      .findById(targetUserId)
      .select({ role: 1 })
      .lean()
      .exec();
    if (!target) throw new NotFoundException('user_not_found');
    if (String(target.role) === USER_ROLE.Admin) {
      throw new ForbiddenException('admin_password_reset_forbidden');
    }
    const hashed = await bcrypt.hash(newPassword, 10);
    const res = await this.userModel
      .updateOne(
        { _id: new Types.ObjectId(targetUserId) },
        { $set: { password: hashed, passwordChangedAt: new Date() } },
      )
      .exec();
    if (res.matchedCount === 0) throw new NotFoundException('user_not_found');
  }

  private async countMonitorsByUserIds(userIds: string[]): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    const oids = userIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (!oids.length) return out;
    const rows = await this.connection
      .collection('monitors')
      .aggregate<{ _id: Types.ObjectId; n: number }>([
        {
          $match: {
            userId: { $in: oids },
            $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }],
          },
        },
        { $group: { _id: '$userId', n: { $sum: 1 } } },
      ])
      .toArray();
    for (const row of rows) {
      out.set(String(row._id), row.n);
    }
    return out;
  }

  async setUserActive(requesterId: string, targetUserId: string, isActive: boolean): Promise<UserDocument> {
    if (requesterId === targetUserId && !isActive) {
      throw new BadRequestException('cannot_deactivate_self');
    }
    const updated = await this.userModel.findByIdAndUpdate(targetUserId, { $set: { isActive } }, { new: true }).exec();
    if (!updated) throw new NotFoundException('user_not_found');
    return updated;
  }

  /**
   * Delete the user and related data (monitors, notifications, developments, gate decisions, vectors, etc.).
   * Used for account deletion.
   */
  async deleteUserAndRelatedData(userId: string): Promise<void> {
    const userObjectId = new Types.ObjectId(userId);

    // Load all monitorIds for user to purge Qdrant vectors
    const monitors = await this.connection
      .collection('monitors')
      .find({ userId: userObjectId }, { projection: { _id: 1 } })
      .toArray();
    const monitorIds = monitors.map((m) => String(m._id));

    // Delete related MongoDB data in parallel
    await Promise.all([
      this.connection.collection('monitors').deleteMany({ userId: userObjectId }),
      this.connection.collection('monitor_subscriptions').deleteMany({ userId: userObjectId }),
      this.connection.collection('monitor_alerts').deleteMany({ userId: userObjectId }),
      this.connection.collection('monitor_developments').deleteMany({ userId: userObjectId }),
      this.connection.collection('monitor_gate_decisions').deleteMany({ userId: userObjectId }),
      this.connection.collection('notifications').deleteMany({ userId: userObjectId }),
      this.connection.collection('jobs').deleteMany({ userId: userObjectId }),
      this.connection.collection('llm_call_logs').deleteMany({ userId: userObjectId }),
      this.connection.collection('user_devices').deleteMany({ userId: userObjectId }),
    ]);

    // Purge Qdrant vectors for all user monitors
    await Promise.all(monitorIds.map((id) => this.vectorStore.deleteMonitor(id)));

    // Finally delete the user document
    await this.userModel.findByIdAndDelete(userId).exec();
  }
}
