import { NestFactory } from '@nestjs/core';
import type { INestApplicationContext } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { WINSTON_MODULE_NEST_PROVIDER } from 'nest-winston';
import { WorkerModule } from './worker.module';
import { LoggerService } from './modules/logger/logger.service';
import { getLogFilePattern } from './modules/logger/logger.config';
import {
  assertRequiredEnv,
  assertRedisReachable,
  failBootstrapAndExit,
} from './bootstrap/platform-bootstrap';
async function bootstrap(): Promise<void> {
  let app: INestApplicationContext | undefined;
  try {
    app = await NestFactory.createApplicationContext(WorkerModule, {
      bufferLogs: true,
    });
    app.enableShutdownHooks();
    app.useLogger(app.get(WINSTON_MODULE_NEST_PROVIDER));
    const logger = app.get(LoggerService).createLogger('Worker');

    assertRequiredEnv();

    const connection = app.get<Connection>(getConnectionToken());
    await connection.asPromise();
    logger.log('MongoDB 连接成功');

    const redisUrl = process.env.REDIS_URL!.trim();
    const probe = await assertRedisReachable(redisUrl);
    await probe.quit();
    logger.log('Redis 连接成功');

    logger.log('ClueArk worker 已启动（Job Center 消费者 + 定时调度）');
    logger.log(`日志文件: ${getLogFilePattern().replace('%DATE%', '*')}`);
  } catch (e) {
    if (app) {
      await app.close().catch(() => undefined);
    }
    failBootstrapAndExit(e);
  }
}

void bootstrap();
