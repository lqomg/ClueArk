/**
 * Delete creation baseline developments for monitors (mergeScopeKey=bl:*), then run CreationBaselineService.build.
 *
 * Run in backend container (built):
 *   node dist/scripts/rebuild-creation-baseline.js <monitorId> [monitorId...]
 *   node dist/scripts/rebuild-creation-baseline.js --locale=en <monitorId>
 */
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { WorkerModule } from '../worker.module';
import { CreationBaselineService } from '../modules/intel-agent/alert/creation-baseline.service';
import {
  MonitorDevelopment,
  type MonitorDevelopmentDocument,
} from '../modules/intel-agent/developments/schemas/monitor-development.schema';
import {
  DevelopmentTranslation,
  type DevelopmentTranslationDocument,
} from '../modules/intel-agent/developments/schemas/development-translation.schema';
import { MonitorsService } from '../modules/monitors/monitors.service';
import { Monitor, type MonitorDocument } from '../modules/monitors/schemas/monitor.schema';
import { FALLBACK_APP_LOCALE, normalizeLocale } from '../common/utils/locale.utils';

function parseArgs(argv: string[]) {
  let locale = FALLBACK_APP_LOCALE;
  const ids: string[] = [];
  for (const a of argv) {
    if (a.startsWith('--locale=')) {
      locale = normalizeLocale(a.slice('--locale='.length));
      continue;
    }
    if (Types.ObjectId.isValid(a)) ids.push(a);
  }
  return { locale, ids };
}

async function rebuildOne(
  monitorId: string,
  locale: string,
  deps: {
    baseline: CreationBaselineService;
    monitors: MonitorsService;
    monitorModel: Model<MonitorDocument>;
    developmentModel: Model<MonitorDevelopmentDocument>;
    translationModel: Model<DevelopmentTranslationDocument>;
  },
) {
  const oid = new Types.ObjectId(monitorId);
  const old = await deps.developmentModel
    .find({ monitorId: oid, mergeScopeKey: { $regex: /^bl:/ } })
    .select({ _id: 1 })
    .lean()
    .exec();
  const oldIds = old.map((row) => row._id);
  if (oldIds.length) {
    await deps.translationModel.deleteMany({ developmentId: { $in: oldIds } }).exec();
    await deps.developmentModel.deleteMany({ _id: { $in: oldIds } }).exec();
  }
  await deps.monitorModel
    .updateOne({ _id: oid, deletedAt: null }, { $set: { baselineStatus: 'pending' } })
    .exec();

  const result = await deps.baseline.build(monitorId, undefined, { locale });
  await deps.monitors.markBaselineAfterRematch(monitorId, {
    rematchCandidates: result.admitted,
    rematchEnqueued: result.developments,
  });
  return {
    monitorId,
    clearedBaselineDevelopments: oldIds.length,
    admitted: result.admitted,
    developments: result.developments,
  };
}

async function main() {
  const { locale, ids } = parseArgs(process.argv.slice(2));
  if (!ids.length) {
    // eslint-disable-next-line no-console
    console.error('usage: node dist/scripts/rebuild-creation-baseline.js [--locale=en] <monitorId>...');
    process.exit(2);
  }

  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const baseline = app.get(CreationBaselineService);
    const monitors = app.get(MonitorsService);
    const monitorModel = app.get<Model<MonitorDocument>>(getModelToken(Monitor.name));
    const developmentModel = app.get<Model<MonitorDevelopmentDocument>>(
      getModelToken(MonitorDevelopment.name),
    );
    const translationModel = app.get<Model<DevelopmentTranslationDocument>>(
      getModelToken(DevelopmentTranslation.name),
    );
    const results = [];
    for (const id of ids) {
      // eslint-disable-next-line no-console
      console.log(JSON.stringify({ event: 'rebuild_start', monitorId: id, locale }));
      const row = await rebuildOne(id, locale, {
        baseline,
        monitors,
        monitorModel,
        developmentModel,
        translationModel,
      });
      results.push(row);
      // eslint-disable-next-line no-console
      console.log(JSON.stringify({ event: 'rebuild_done', ...row }));
    }
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ ok: true, locale, results }));
  } finally {
    await app.close();
  }
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});
