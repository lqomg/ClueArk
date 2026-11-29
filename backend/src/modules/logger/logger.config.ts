import DailyRotateFile from 'winston-daily-rotate-file';
import * as winston from 'winston';
import { join } from 'path';

export type ProcessRole = 'api' | 'worker';

const LOG_DIR = process.env.LOG_DIR || join(process.cwd(), 'logs');
export const LOG_LEVEL = process.env.LOG_LEVEL?.trim() || 'http';

export function resolveProcessRole(): ProcessRole {
  const explicit = process.env.PROCESS_ROLE?.trim().toLowerCase();
  if (explicit === 'api' || explicit === 'worker') return explicit;

  const entry = (process.argv[1] ?? '').replace(/\\/g, '/').toLowerCase();
  if (entry.includes('worker')) return 'worker';
  return 'api';
}

export function getLogFilePrefix(role: ProcessRole = resolveProcessRole()): string {
  return role;
}

export function getLogFilePattern(role: ProcessRole = resolveProcessRole()): string {
  return join(LOG_DIR, `${getLogFilePrefix(role)}-%DATE%.log`);
}

const logFormat = winston.format.combine(
  winston.format.timestamp({ format: () => new Date().toISOString() }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.printf(({ timestamp, level, message, context, trace, ...metadata }) => {
    let msg = `${timestamp} [${level.toUpperCase()}] ${context ? `[${context}]` : ''} ${message}`;
    if (Object.keys(metadata).length > 0) {
      msg += ` ${JSON.stringify(metadata)}`;
    }
    if (trace) {
      msg += `\n${trace}`;
    }
    return msg;
  }),
);

export const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: () => new Date().toISOString() }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.printf(({ timestamp, level, message, context, trace, ...metadata }) => {
    let msg = `${timestamp} ${level} ${context ? `[${context}]` : ''} ${message}`;
    if (Object.keys(metadata).length > 0) {
      msg += ` ${JSON.stringify(metadata)}`;
    }
    if (trace) {
      msg += `\n${trace}`;
    }
    return msg;
  }),
);

export function createRotateFileTransport(role: ProcessRole = resolveProcessRole()): DailyRotateFile {
  return new DailyRotateFile({
    filename: getLogFilePattern(role),
    datePattern: 'YYYY-MM-DD',
    zippedArchive: true,
    maxSize: '50m',
    maxFiles: '30d',
    level: LOG_LEVEL,
    format: logFormat,
  });
}
