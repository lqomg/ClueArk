import { Global, Module } from '@nestjs/common';
import { WinstonModule } from 'nest-winston';
import * as winston from 'winston';
import { LoggerService } from './logger.service';
import {
  LOG_LEVEL,
  consoleFormat,
  createRotateFileTransport,
  resolveProcessRole,
} from './logger.config';

const processRole = resolveProcessRole();
const rotateTransport = createRotateFileTransport(processRole);

@Global()
@Module({
  imports: [
    WinstonModule.forRoot({
      levels: {
        error: 0,
        warn: 1,
        info: 2,
        http: 3,
        verbose: 4,
        debug: 5,
      },
      transports: [
        new winston.transports.Console({
          level: LOG_LEVEL,
          format: consoleFormat,
        }),
        rotateTransport,
      ],
      exceptionHandlers: [rotateTransport],
      rejectionHandlers: [rotateTransport],
    }),
  ],
  providers: [LoggerService],
  exports: [WinstonModule, LoggerService],
})
export class LoggerModule {}
