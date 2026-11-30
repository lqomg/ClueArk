import { ArgumentsHost, Catch } from '@nestjs/common';
import { I18nContext, I18nValidationException, I18nValidationExceptionFilter } from 'nestjs-i18n';
import type { Response } from 'express';

type I18nValidationFilterOptions = ConstructorParameters<typeof I18nValidationExceptionFilter>[0];

/**
 * Without full I18n context, default I18nValidationExceptionFilter may crash the process; fall back to plain validation errors.
 */
@Catch(I18nValidationException)
export class SafeI18nValidationExceptionFilter extends I18nValidationExceptionFilter {
  constructor(options?: I18nValidationFilterOptions) {
    super(options);
  }

  catch(exception: I18nValidationException, host: ArgumentsHost) {
    if (this.shouldUsePlainValidationResponse(host)) {
      return this.respondPlain(exception, host);
    }
    try {
      return super.catch(exception, host);
    } catch {
      return this.respondPlain(exception, host);
    }
  }

  private shouldUsePlainValidationResponse(host: ArgumentsHost): boolean {
    if (host.getType() !== 'http') {
      return true;
    }
    return !I18nContext.current(host);
  }

  private respondPlain(exception: I18nValidationException, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    response.status(exception.getStatus()).json({
      statusCode: exception.getStatus(),
      message: exception.message,
      errors: exception.errors,
    });
    return exception;
  }
}
