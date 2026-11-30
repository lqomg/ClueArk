import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  MonitorTuningProfile,
  MonitorTuningProfileDocument,
} from './schemas/monitor-tuning-profile.schema';

export type MonitorTuningUpdateInput = {
  extraEntities?: unknown;
  extraKeywords?: unknown;
  vectorAddendum?: unknown;
};

export type AdminMonitorTuningProfileDto = {
  monitorId: string;
  version: number;
  extraEntities: string[];
  extraKeywords: string[];
  vectorAddendum: string;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type EffectiveMonitorTuning = {
  version: number;
  vectorTuning: {
    extraEntities: string[];
    extraKeywords: string[];
    vectorAddendum: string;
  };
};

/** Retired field: authorDevelopment no longer reads; $unset on write */
const OBSOLETE_TUNING_FIELDS = {
  bootstrapPromptAddendum: '' as const,
  extractPromptAddendum: '' as const,
  notificationPolicyNote: '' as const,
};

function normalizeText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function normalizeList(value: unknown, maxItems: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value) {
    const text = normalizeText(raw, 80);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

function isoDate(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function hasOwn(input: MonitorTuningUpdateInput, key: keyof MonitorTuningUpdateInput): boolean {
  return Object.prototype.hasOwnProperty.call(input, key);
}

@Injectable()
export class MonitorTuningService {
  constructor(
    @InjectModel(MonitorTuningProfile.name)
    private readonly profileModel: Model<MonitorTuningProfileDocument>,
  ) {}

  emptyDto(monitorId: string): AdminMonitorTuningProfileDto {
    return {
      monitorId,
      version: 0,
      extraEntities: [],
      extraKeywords: [],
      vectorAddendum: '',
      updatedBy: null,
      createdAt: null,
      updatedAt: null,
    };
  }

  async getForAdmin(monitorId: string): Promise<AdminMonitorTuningProfileDto> {
    if (!Types.ObjectId.isValid(monitorId)) throw new BadRequestException('invalid_monitor_id');
    const row = await this.profileModel
      .findOne({ monitorId: new Types.ObjectId(monitorId) })
      .lean()
      .exec();
    return row ? this.toDto(row) : this.emptyDto(monitorId);
  }

  async updateForAdmin(
    monitorId: string,
    adminUserId: string,
    input: MonitorTuningUpdateInput,
  ): Promise<AdminMonitorTuningProfileDto> {
    if (!Types.ObjectId.isValid(monitorId)) throw new BadRequestException('invalid_monitor_id');
    if (!Types.ObjectId.isValid(adminUserId)) throw new BadRequestException('invalid_admin_user_id');
    const monitorOid = new Types.ObjectId(monitorId);
    const adminOid = new Types.ObjectId(adminUserId);
    const existing = await this.profileModel.findOne({ monitorId: monitorOid }).lean().exec();
    const version = Math.max(1, Number(existing?.version ?? 0) + 1);
    const existingDto = existing ? this.toDto(existing) : this.emptyDto(monitorId);
    const patch = {
      monitorId: monitorOid,
      version,
      extraEntities: hasOwn(input, 'extraEntities')
        ? normalizeList(input.extraEntities, 30)
        : existingDto.extraEntities,
      extraKeywords: hasOwn(input, 'extraKeywords')
        ? normalizeList(input.extraKeywords, 30)
        : existingDto.extraKeywords,
      vectorAddendum: hasOwn(input, 'vectorAddendum')
        ? normalizeText(input.vectorAddendum, 2000)
        : existingDto.vectorAddendum,
      updatedBy: adminOid,
    };
    const row = await this.profileModel
      .findOneAndUpdate(
        { monitorId: monitorOid },
        {
          $set: patch,
          $unset: OBSOLETE_TUNING_FIELDS,
          $setOnInsert: { createdAt: new Date() },
        },
        { upsert: true, new: true },
      )
      .lean()
      .exec();
    return this.toDto(row);
  }

  async getEffectiveForMonitor(monitorId: string): Promise<EffectiveMonitorTuning> {
    if (!Types.ObjectId.isValid(monitorId)) return this.emptyEffective();
    const row = await this.profileModel
      .findOne({ monitorId: new Types.ObjectId(monitorId) })
      .lean()
      .exec();
    if (!row) return this.emptyEffective();
    const dto = this.toDto(row);
    return {
      version: dto.version,
      vectorTuning: {
        extraEntities: dto.extraEntities,
        extraKeywords: dto.extraKeywords,
        vectorAddendum: dto.vectorAddendum,
      },
    };
  }

  private emptyEffective(): EffectiveMonitorTuning {
    return {
      version: 0,
      vectorTuning: {
        extraEntities: [],
        extraKeywords: [],
        vectorAddendum: '',
      },
    };
  }

  private toDto(row: Record<string, unknown>): AdminMonitorTuningProfileDto {
    return {
      monitorId: String(row.monitorId ?? ''),
      version: Number(row.version ?? 0),
      extraEntities: normalizeList(row.extraEntities, 30),
      extraKeywords: normalizeList(row.extraKeywords, 30),
      vectorAddendum: normalizeText(row.vectorAddendum, 2000),
      updatedBy: row.updatedBy ? String(row.updatedBy) : null,
      createdAt: isoDate(row.createdAt),
      updatedAt: isoDate(row.updatedAt),
    };
  }
}
