/**
 * 将「进展证据」中已有 imageUrl、尚未转存 R2（无 imageKey）的条目补转存。
 *
 * 在 backend/worker 容器内执行（需已 build）：
 *   node dist/scripts/backfill-evidence-image-rehost.js [--dry-run] [--limit=N] [--delay-ms=250]
 */
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from '../worker.module';
import { EvidenceImageRehostBackfillService } from '../modules/feed-items/evidence-image-rehost-backfill.service';

function parseArgs(argv: string[]) {
  const out = { dryRun: false, limit: 0, delayMs: 250 };
  for (const a of argv) {
    if (a === '--dry-run') out.dryRun = true;
    else if (a.startsWith('--limit=')) out.limit = Math.max(0, parseInt(a.slice(8), 10) || 0);
    else if (a.startsWith('--delay-ms=')) {
      out.delayMs = Math.max(0, parseInt(a.slice(11), 10) || 0);
    }
  }
  return out;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const svc = app.get(EvidenceImageRehostBackfillService);
    const result = await svc.run(opts);
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ ok: true, ...opts, ...result }));
  } finally {
    await app.close();
  }
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});
