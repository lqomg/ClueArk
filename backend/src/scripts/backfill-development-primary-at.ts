/**
 * Recompute development primary timestamp from evidence publishedAt + timePrecision; fix day-precision UTC midnight pollution.
 *
 * Usage (backend dir, MONGODB_URI / local .env):
 *   npx ts-node -r tsconfig-paths/register src/scripts/backfill-development-primary-at.ts [--dry-run] [--monitor=ID] [--limit=N]
 */
import 'dotenv/config';
import mongoose, { Types } from 'mongoose';
import { buildMongoConnectionString } from '../common/config/mongo.config';
import {
  resolvePrimaryAtFromEvidence,
  type EvidenceTimePoint,
} from '../modules/intel-agent/alert/creation-baseline.util';

function parseArgs(argv: string[]) {
  const out = { dryRun: false, monitorId: '', limit: 0 };
  for (const a of argv) {
    if (a === '--dry-run') out.dryRun = true;
    else if (a.startsWith('--monitor=')) out.monitorId = a.slice(10).trim();
    else if (a.startsWith('--limit=')) out.limit = Math.max(0, parseInt(a.slice(8), 10) || 0);
  }
  return out;
}

function isUtcMidnight(d: Date): boolean {
  return (
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0
  );
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const uri = process.env.MONGODB_URI || process.env.MONGO_URL || buildMongoConnectionString();
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  if (!db) throw new Error('no db');

  const developments = db.collection('monitor_developments');
  const feeditems = db.collection('feeditems');

  const filter: Record<string, unknown> = {};
  if (opts.monitorId && Types.ObjectId.isValid(opts.monitorId)) {
    filter.monitorId = new Types.ObjectId(opts.monitorId);
  }

  const cursor = developments.find(filter).project({
    _id: 1,
    monitorId: 1,
    occurredAt: 1,
    timelineAt: 1,
    lastMeaningfulAt: 1,
    timePrecision: 1,
    evidenceItemIds: 1,
  });
  if (opts.limit > 0) cursor.limit(opts.limit);

  let scanned = 0;
  let updated = 0;
  let skipped = 0;

  for await (const doc of cursor) {
    scanned += 1;
    const evidenceIds = Array.isArray(doc.evidenceItemIds)
      ? (doc.evidenceItemIds as Types.ObjectId[]).filter((id) => Types.ObjectId.isValid(id))
      : [];
    if (!evidenceIds.length) {
      skipped += 1;
      continue;
    }

    const items = await feeditems
      .find({ _id: { $in: evidenceIds } })
      .project({ publishedAt: 1, timePrecision: 1 })
      .toArray();

    const evidenceTimes: EvidenceTimePoint[] = [];
    for (const item of items) {
      const publishedAt = item.publishedAt instanceof Date ? item.publishedAt : null;
      if (!publishedAt || Number.isNaN(publishedAt.getTime())) continue;
      let precision = item.timePrecision === 'day' ? 'day' : 'instant';
      // Legacy: missing timePrecision at UTC midnight → treat as day to avoid fake clock beating real instants
      if (item.timePrecision == null && isUtcMidnight(publishedAt)) {
        precision = 'day';
      }
      evidenceTimes.push({ publishedAt, timePrecision: precision });
    }

    const resolved = resolvePrimaryAtFromEvidence(evidenceTimes);
    if (!resolved) {
      skipped += 1;
      continue;
    }

    const oldOccurred =
      doc.occurredAt instanceof Date && !Number.isNaN(doc.occurredAt.getTime())
        ? doc.occurredAt
        : null;
    const oldPrecision = doc.timePrecision === 'day' ? 'day' : 'instant';
    const sameAt =
      oldOccurred && oldOccurred.getTime() === resolved.occurredAt.getTime();
    const samePrecision = oldPrecision === resolved.timePrecision;
    if (sameAt && samePrecision) {
      skipped += 1;
      continue;
    }

    // Also fix when lastMeaningfulAt equals old primary ts (baseline pollution)
    const oldActivity =
      doc.lastMeaningfulAt instanceof Date && !Number.isNaN(doc.lastMeaningfulAt.getTime())
        ? doc.lastMeaningfulAt
        : null;
    const syncActivity =
      Boolean(oldOccurred) &&
      Boolean(oldActivity) &&
      oldOccurred!.getTime() === oldActivity!.getTime();

    const patch: Record<string, unknown> = {
      occurredAt: resolved.occurredAt,
      timelineAt: resolved.occurredAt,
      timePrecision: resolved.timePrecision,
    };
    if (syncActivity) {
      patch.lastMeaningfulAt = resolved.occurredAt;
    }

    // eslint-disable-next-line no-console
    console.log(
      JSON.stringify({
        id: String(doc._id),
        monitorId: String(doc.monitorId),
        from: oldOccurred?.toISOString() ?? null,
        to: resolved.occurredAt.toISOString(),
        precision: resolved.timePrecision,
        syncActivity,
        dryRun: opts.dryRun,
      }),
    );

    if (!opts.dryRun) {
      await developments.updateOne({ _id: doc._id }, { $set: patch });
    }
    updated += 1;
  }

  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ ok: true, scanned, updated, skipped, ...opts }));
  await mongoose.disconnect();
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});
