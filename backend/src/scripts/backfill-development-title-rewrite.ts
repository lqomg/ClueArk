/**
 * Rewrite truncated or polluted development titles (optionally fix summary).
 *
 * Run in backend/worker container (built):
 *   node dist/scripts/backfill-development-title-rewrite.js [--dry-run] [--limit=N] [--delay-ms=400]
 *   node dist/scripts/backfill-development-title-rewrite.js --ids=id1,id2
 */
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from '../worker.module';
import { DevelopmentsTitleRewriteService } from '../modules/intel-agent/developments/developments-title-rewrite.service';

function parseArgs(argv: string[]) {
  const out: {
    dryRun: boolean;
    limit: number;
    delayMs: number;
    ids: string[];
  } = { dryRun: false, limit: 0, delayMs: 400, ids: [] };
  for (const a of argv) {
    if (a === '--dry-run') out.dryRun = true;
    else if (a.startsWith('--limit=')) out.limit = Math.max(0, parseInt(a.slice(8), 10) || 0);
    else if (a.startsWith('--delay-ms=')) {
      out.delayMs = Math.max(0, parseInt(a.slice(11), 10) || 0);
    } else if (a.startsWith('--ids=')) {
      out.ids = a
        .slice(6)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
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
    const svc = app.get(DevelopmentsTitleRewriteService);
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
