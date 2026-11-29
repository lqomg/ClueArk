import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { I18nService } from 'nestjs-i18n';
import { Notification, NotificationDocument } from '../intel-agent/notifications/schemas/notification.schema';
import { Job, JobDocument } from './schemas/job.schema';
import { JobSchedulerService } from './job-scheduler.service';
import type { EnqueueResult, SendPushPayload } from './job.types';

@Injectable()
export class AdminPushReplayService {
  constructor(
    @InjectModel(Job.name) private readonly jobModel: Model<JobDocument>,
    @InjectModel(Notification.name) private readonly notificationModel: Model<NotificationDocument>,
    private readonly scheduler: JobSchedulerService,
    private readonly i18n: I18nService,
  ) {}

  async replayFromJob(jobId: string): Promise<EnqueueResult & { sourceJobId: string }> {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new NotFoundException(this.i18n.t('error.job_not_found'));
    }
    const job = await this.jobModel.findById(jobId).select({ type: 1, payload: 1 }).lean().exec();
    if (!job) {
      throw new NotFoundException(this.i18n.t('error.job_not_found'));
    }
    if (job.type !== 'send_push') {
      throw new BadRequestException(this.i18n.t('error.job_replay_push_invalid_type'));
    }
    const { userId, notificationId } = this.parseSendPushPayload(job.payload);
    const result = await this.enqueueReplay(userId, notificationId);
    return { ...result, sourceJobId: jobId };
  }

  async replayFromNotification(notificationId: string): Promise<EnqueueResult> {
    if (!Types.ObjectId.isValid(notificationId)) {
      throw new NotFoundException(this.i18n.t('error.notification_not_found'));
    }
    const notif = await this.notificationModel.findById(notificationId).select('userId').lean().exec();
    if (!notif) {
      throw new NotFoundException(this.i18n.t('error.notification_not_found'));
    }
    return this.enqueueReplay(String(notif.userId), notificationId);
  }

  private parseSendPushPayload(payload: unknown): SendPushPayload {
    const p = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
    const userId = typeof p.userId === 'string' ? p.userId.trim() : '';
    const notificationId = typeof p.notificationId === 'string' ? p.notificationId.trim() : '';
    if (!userId || !Types.ObjectId.isValid(userId) || !notificationId || !Types.ObjectId.isValid(notificationId)) {
      throw new BadRequestException(this.i18n.t('error.job_replay_push_invalid_payload'));
    }
    return { userId, notificationId };
  }

  private async enqueueReplay(userId: string, notificationId: string): Promise<EnqueueResult> {
    const notif = await this.notificationModel
      .findById(notificationId)
      .select('userId')
      .lean()
      .exec();
    if (!notif) {
      throw new NotFoundException(this.i18n.t('error.notification_not_found'));
    }
    if (String(notif.userId) !== userId) {
      throw new BadRequestException(this.i18n.t('error.job_replay_push_user_mismatch'));
    }
    return this.scheduler.enqueue({
      type: 'send_push',
      payload: { userId, notificationId },
      trigger: 'manual',
      dedupeKey: `push:${notificationId}`,
    });
  }
}
