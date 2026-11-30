import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { LoggerService } from '../logger';
import { HengAgentService } from './heng-agent.service';
import { Monitor, MonitorDocument } from '../monitors/schemas/monitor.schema';
import { MonitorSubscriptionsService } from '../monitor-subscriptions/monitor-subscriptions.service';
import type { HengActivity, HengStreamEvent } from './heng-stream.util';
import type { HengQuestion } from './heng-questions.util';
import {
  HengSession,
  HengSessionDocument,
} from './schemas/heng-session.schema';
import { UserPreferencesService } from '../users/user-preferences.service';

function notDeletedMonitorFilter(): Record<string, unknown> {
  return { $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] };
}

@Injectable()
export class HengSessionService {
  private readonly logger: ReturnType<LoggerService['createLogger']>;

  constructor(
    @InjectModel(HengSession.name)
    private readonly sessionModel: Model<HengSessionDocument>,
    @InjectModel(Monitor.name)
    private readonly monitorModel: Model<MonitorDocument>,
    private readonly subscriptions: MonitorSubscriptionsService,
    private readonly agent: HengAgentService,
    private readonly userPreferences: UserPreferencesService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(HengSessionService.name);
  }

  /** Owned or subscribed official monitors may attach to a Heng session. */
  private async resolveLinkableMonitorId(
    userId: string,
    monitorIdRaw: string,
  ): Promise<Types.ObjectId | null> {
    if (!Types.ObjectId.isValid(monitorIdRaw) || !Types.ObjectId.isValid(userId)) {
      return null;
    }
    const oid = new Types.ObjectId(monitorIdRaw);
    const uid = new Types.ObjectId(userId);
    const mon = await this.monitorModel
      .findOne({ _id: oid, ...notDeletedMonitorFilter() })
      .select({ userId: 1, isOfficial: 1 })
      .lean()
      .exec();
    if (!mon) return null;
    if (String(mon.userId) === userId) return oid;
    if (Boolean(mon.isOfficial) && (await this.subscriptions.isSubscribed(monitorIdRaw, userId))) {
      return oid;
    }
    return null;
  }

  private serialize(doc: HengSessionDocument | Record<string, unknown>) {
    const d = doc as Record<string, unknown>;
    const messages = Array.isArray(d.messages) ? d.messages : [];
    return {
      id: String(d._id),
      status: String(d.status ?? 'active'),
      monitorId: d.monitorId ? String(d.monitorId) : null,
      monitorPreview: null as HengMonitorPreview | null,
      messages: messages.map((message) => {
        const row = message as Record<string, unknown>;
        const activities = Array.isArray(row.activities) ? row.activities : [];
        return {
          role: String(row.role),
          text: String(row.text ?? ''),
          activities: activities.map((activity) => this.serializeActivity(activity)),
          questions: this.serializeQuestions(row.questions),
          createdAt:
            row.createdAt instanceof Date
              ? row.createdAt.toISOString()
              : null,
        };
      }),
      lastError: String(d.lastError ?? ''),
      turnRunning: Boolean(d.turnRunning),
      baselineProgress: Array.isArray(d.baselineProgress)
        ? d.baselineProgress.map((line) => String(line ?? '').trim()).filter(Boolean).slice(-8)
        : [],
      createdAt:
        d.createdAt instanceof Date ? d.createdAt.toISOString() : null,
      updatedAt:
        d.updatedAt instanceof Date ? d.updatedAt.toISOString() : null,
    };
  }

  private async serializeWithPreview(
    doc: HengSessionDocument | Record<string, unknown>,
  ) {
    const base = this.serialize(doc);
    base.monitorPreview = await this.loadMonitorPreview(base.monitorId);
    return base;
  }

  private async loadMonitorPreview(
    monitorId: string | null,
  ): Promise<HengMonitorPreview | null> {
    if (!monitorId || !Types.ObjectId.isValid(monitorId)) return null;
    const monitor = await this.monitorModel
      .findById(monitorId)
      .select({
        title: 1,
        coverImageUrl: 1,
        productStatus: 1,
        baselineStatus: 1,
        deletedAt: 1,
      })
      .lean()
      .exec();
    if (!monitor) return null;
    const deleted = monitor.deletedAt != null;
    return {
      id: String(monitor._id),
      title: String(monitor.title ?? ''),
      coverImageUrl: deleted ? '' : String(monitor.coverImageUrl ?? ''),
      productStatus: deleted ? 'deleted' : String(monitor.productStatus ?? ''),
      baselineStatus: deleted ? '' : String(monitor.baselineStatus ?? ''),
      deleted,
    };
  }

  private serializeActivity(raw: unknown) {
    const row = (raw ?? {}) as Record<string, unknown>;
    const links = Array.isArray(row.links) ? row.links : [];
    const entities = Array.isArray(row.entities) ? row.entities : [];
    return {
      id: String(row.id ?? ''),
      tool: String(row.tool ?? ''),
      phase: row.phase === 'start' ? 'start' : 'done',
      query: String(row.query ?? ''),
      url: String(row.url ?? ''),
      links: links.map((link) => {
        const item = link as Record<string, unknown>;
        return {
          title: String(item.title ?? ''),
          url: String(item.url ?? ''),
        };
      }),
      entities: entities.map((entity) => {
        const item = entity as Record<string, unknown>;
        return {
          id: String(item.id ?? ''),
          label: String(item.label ?? ''),
          avatarUrl: String(item.avatarUrl ?? ''),
          kind: String(item.kind ?? ''),
        };
      }),
      summary: String(row.summary ?? ''),
      ok: row.ok !== false,
    };
  }

  private serializeQuestions(raw: unknown): HengQuestion[] {
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((item) => {
      const row = (item ?? {}) as Record<string, unknown>;
      const selection = row.selection === 'multi' ? 'multi' : row.selection === 'single' ? 'single' : '';
      if (!selection) return [];
      const options = Array.isArray(row.options) ? row.options : [];
      return [{
        id: String(row.id ?? ''),
        prompt: String(row.prompt ?? ''),
        hint: String(row.hint ?? ''),
        selection,
        options: options.map((option) => {
          const choice = option as Record<string, unknown>;
          return {
            id: String(choice.id ?? ''),
            label: String(choice.label ?? ''),
            detail: String(choice.detail ?? ''),
          };
        }),
      }];
    });
  }

  /**
   * Create a Heng session. Optional monitorId: bind-source entry on a monitor page, attach to an owned monitor.
   * Reuse the latest non-deleted session for that monitor when one exists (prefer sessions with messages).
   */
  async create(userId: string, opts?: { monitorId?: string | null }) {
    const uid = new Types.ObjectId(userId);
    const monitorIdRaw = String(opts?.monitorId ?? '').trim();
    let monitorOid: Types.ObjectId | null = null;
    if (monitorIdRaw) {
      monitorOid = await this.resolveLinkableMonitorId(userId, monitorIdRaw);
      if (monitorOid) {
        const existing = await this.sessionModel
          .findOne({
            userId: uid,
            monitorId: monitorOid,
            ...notDeletedSessionFilter(),
          })
          .sort({ updatedAt: -1 })
          .exec();
        if (existing) {
          return this.serializeWithPreview(existing);
        }
      }
    }

    const doc = await this.sessionModel.create({
      userId: uid,
      status: 'active',
      messages: [],
      monitorId: monitorOid,
      lastError: '',
      deletedAt: null,
    });
    return this.serializeWithPreview(doc);
  }

  async list(userId: string, limit = 30) {
    const take = Math.min(Math.max(1, Math.floor(limit) || 30), 50);
    const docs = await this.sessionModel
      .find({
        userId: new Types.ObjectId(userId),
        'messages.0': { $exists: true },
        ...notDeletedSessionFilter(),
      })
      .select({
        status: 1,
        monitorId: 1,
        createdAt: 1,
        updatedAt: 1,
        messages: { $slice: 8 },
      })
      .sort({ updatedAt: -1 })
      .limit(take)
      .lean()
      .exec();
    return docs.map((doc) => this.serializeSummary(doc));
  }

  async get(userId: string, sessionId: string) {
    return this.serializeWithPreview(await this.findOwned(userId, sessionId));
  }

  /** Soft-delete session; does not delete linked monitor */
  async softDelete(userId: string, sessionId: string): Promise<{ ok: true }> {
    const doc = await this.findOwned(userId, sessionId);
    doc.deletedAt = new Date();
    await doc.save();
    this.logger.log(
      `event=heng_session_soft_delete sessionId=${sessionId} userId=${userId}`,
    );
    return { ok: true };
  }

  private serializeSummary(doc: Record<string, unknown>) {
    const messages = Array.isArray(doc.messages) ? doc.messages : [];
    let preview = '';
    for (const message of messages) {
      const row = message as Record<string, unknown>;
      if (row.role !== 'user') continue;
      const text = String(row.text ?? '').trim();
      if (!text) continue;
      preview = text.length > 48 ? `${text.slice(0, 48)}…` : text;
      break;
    }
    return {
      id: String(doc._id),
      status: String(doc.status ?? 'active'),
      monitorId: doc.monitorId ? String(doc.monitorId) : null,
      preview: preview || '…',
      createdAt:
        doc.createdAt instanceof Date ? doc.createdAt.toISOString() : null,
      updatedAt:
        doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : null,
    };
  }

  async *messageStream(userId: string, sessionId: string, text: string) {
    const doc = await this.findOwned(userId, sessionId);
    // completed = monitor created; conversation may continue for tweaks (create/adjust)
    if (doc.status === 'failed') {
      throw new ConflictException('heng_session_closed');
    }
    if (doc.turnRunning) {
      const updatedAtRaw = (doc as { updatedAt?: Date }).updatedAt;
      const updatedAt =
        updatedAtRaw instanceof Date ? updatedAtRaw.getTime() : 0;
      // Crash may leave dirty flag; allow retry after 15 minutes
      if (Date.now() - updatedAt < 15 * 60 * 1000) {
        throw new ConflictException('heng_turn_in_progress');
      }
    }
    if (doc.status === 'completed') {
      doc.status = 'active';
    }
    const input = String(text ?? '').trim();
    if (!input) throw new BadRequestException('heng_message_required');
    if (input.length > 5000) {
      throw new BadRequestException('heng_message_too_long');
    }
    const history = doc.messages.map((m) => ({
      role: m.role,
      text: m.text,
    }));
    doc.messages.push({
      role: 'user',
      text: input,
      activities: [],
      questions: [],
      createdAt: new Date(),
    });
    doc.turnRunning = true;
    doc.lastError = '';
    await doc.save();
    yield { type: 'user' as const, text: input };

    const activities: HengActivity[] = [];
    let questions: HengQuestion[] = [];
    try {
      const linkedMonitorId = doc.monitorId ? String(doc.monitorId) : null;
      const linkedPreview = await this.loadMonitorPreview(linkedMonitorId);
      const locale = await this.userPreferences.getLocaleOrDefault(userId);
      const turn = this.agent.streamSessionTurn({
        userId,
        sessionId,
        monitorId: linkedMonitorId,
        linkedMonitorDeleted: Boolean(linkedPreview?.deleted),
        linkedMonitorTitle: linkedPreview?.title ?? '',
        history,
        userText: input,
        locale,
      });
      let step = await turn.next();
      while (!step.done) {
        const event = step.value as HengStreamEvent;
        if (event.type === 'questions') questions = event.questions;
        if (event.type === 'activity' && event.activity.phase === 'done') {
          const index = activities.findIndex((row) => row.id === event.activity.id);
          if (index >= 0) activities[index] = event.activity;
          else activities.push(event.activity);
        }
        yield event;
        step = await turn.next();
      }
      const result = step.value as { assistantText: string; monitorId: string | null };
      doc.messages.push({
        role: 'assistant',
        text: result.assistantText,
        activities: activities.filter((row) => row.phase === 'done'),
        questions,
        createdAt: new Date(),
      });
      if (result.monitorId && Types.ObjectId.isValid(result.monitorId)) {
        doc.monitorId = new Types.ObjectId(result.monitorId);
      }
      doc.lastError = '';
      doc.baselineProgress = [];
      doc.turnRunning = false;
      if (doc.monitorId) {
        const monitor = await this.monitorModel
          .findById(doc.monitorId)
          .select({ sourceIds: 1 })
          .lean()
          .exec();
        if ((monitor?.sourceIds?.length ?? 0) > 0) doc.status = 'completed';
      }
      await doc.save();
      yield {
        type: 'done' as const,
        session: await this.serializeWithPreview(doc),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      doc.lastError = message.slice(0, 500);
      doc.turnRunning = false;
      await doc.save();
      this.logger.warn(
        `event=heng_turn_failed sessionId=${sessionId} err=${message.slice(0, 200)}`,
      );
      const code = classifyHengTurnError(error, message);
      yield { type: 'error' as const, message: code.slice(0, 300) };
    }
  }

  private async findOwned(userId: string, sessionId: string) {
    if (!Types.ObjectId.isValid(sessionId)) {
      throw new NotFoundException('heng_session_not_found');
    }
    const doc = await this.sessionModel
      .findOne({
        _id: sessionId,
        userId: new Types.ObjectId(userId),
        ...notDeletedSessionFilter(),
      })
      .exec();
    if (!doc) throw new NotFoundException('heng_session_not_found');
    return doc;
  }
}

function notDeletedSessionFilter(): Record<string, unknown> {
  return { $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] };
}

type HengMonitorPreview = {
  id: string;
  title: string;
  coverImageUrl: string;
  productStatus: string;
  baselineStatus: string;
  /** Linked monitor soft-deleted; session keeps monitorId */
  deleted: boolean;
};

function classifyHengTurnError(error: unknown, message: string): string {
  if (error instanceof ServiceUnavailableException) return message;
  if (/rate limit|\b429\b/i.test(message)) return 'heng_rate_limited';
  return 'heng_agent_failed';
}
