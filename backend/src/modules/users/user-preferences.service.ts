import { Injectable } from '@nestjs/common';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { FALLBACK_APP_TIME_ZONE, isValidIanaTimeZone } from '../../common/utils/timezone.utils';
import {
  normalizeLocale,
  resolveAppDefaultLocale,
  type SupportedLocale,
} from '../../common/utils/locale.utils';
import { User, UserDocument } from './schemas/user.schema';

/** Read-only user timezone/locale for Monitors, Notifications, etc.; avoids UsersModule import */
@Injectable()
export class UserPreferencesService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly systemSettings: SystemSettingsService,
  ) {}

  async getTimeZoneOrDefault(userId: string): Promise<string> {
    const raw = this.systemSettings.getCached().app.defaultTimezone?.trim();
    const fromEnv = raw && isValidIanaTimeZone(raw) ? raw : FALLBACK_APP_TIME_ZONE;
    const u = await this.userModel.findById(userId).select('timeZone').lean().exec();
    if (!u) return fromEnv;
    const tz = typeof u.timeZone === 'string' ? u.timeZone.trim() : '';
    if (tz && isValidIanaTimeZone(tz)) return tz;
    return fromEnv;
  }

  async getLocaleOrDefault(userId: string): Promise<SupportedLocale> {
    const fromEnv = resolveAppDefaultLocale(this.systemSettings.getCached().app.defaultLocale);
    const u = await this.userModel.findById(userId).select('locale').lean().exec();
    if (!u) return fromEnv;
    const loc = typeof u.locale === 'string' ? u.locale.trim() : '';
    return loc ? normalizeLocale(loc) : fromEnv;
  }

  async getLocalesOrDefault(userIds: string[]): Promise<Map<string, SupportedLocale>> {
    const fromEnv = resolveAppDefaultLocale(this.systemSettings.getCached().app.defaultLocale);
    const unique = [...new Set(userIds.map((id) => String(id ?? '').trim()).filter(Boolean))];
    const out = new Map<string, SupportedLocale>();
    if (!unique.length) return out;
    const oids = unique.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
    const rows = oids.length
      ? await this.userModel.find({ _id: { $in: oids } }).select({ locale: 1 }).lean().exec()
      : [];
    const byId = new Map(rows.map((row) => [String(row._id), row] as const));
    for (const id of unique) {
      const loc = typeof byId.get(id)?.locale === 'string' ? String(byId.get(id)?.locale).trim() : '';
      out.set(id, loc ? normalizeLocale(loc) : fromEnv);
    }
    return out;
  }
}
