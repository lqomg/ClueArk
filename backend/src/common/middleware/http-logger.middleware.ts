import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { LoggerService } from '../../modules/logger/logger.service';

@Injectable()
export class HttpLoggerMiddleware implements NestMiddleware {
  private readonly logger: LoggerService;

  constructor(loggerService: LoggerService) {
    this.logger = loggerService.createLogger('HTTP');
  }

  use(req: Request, res: Response, next: NextFunction) {
    const { method, originalUrl, ip } = req;
    const userAgent = req.get('user-agent') || '';
    const startTime = Date.now();

    // Log when the request starts
    this.logger.http(`⬆️  ${method} ${originalUrl} - ${ip}`);

    // Log when the response completes
    res.on('finish', () => {
      const { statusCode } = res;
      const responseTime = Date.now() - startTime;
      const contentLength = res.get('content-length') || '-';

      // Pick log level from HTTP status
      if (statusCode >= 500) {
        this.logger.error({
          message: `⬇️  ${method} ${originalUrl} ${statusCode} ${responseTime}ms - ${contentLength}`,
          method,
          url: originalUrl,
          statusCode,
          responseTime,
          ip,
          userAgent,
        });
      } else if (statusCode >= 400) {
        this.logger.error({
          message: `⬇️  ${method} ${originalUrl} ${statusCode} ${responseTime}ms - ${contentLength}`,
          method,
          url: originalUrl,
          statusCode,
          responseTime,
          ip,
          userAgent,
        });
      } else {
        this.logger.http( `⬇️  ${method} ${originalUrl} ${statusCode} ${responseTime}ms `);
      }
    });

    next();
  }
}
