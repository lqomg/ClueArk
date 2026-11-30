import { BadRequestException, HttpException, HttpStatus, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomUUID } from 'crypto';
import { LoggerService } from '../logger/logger.service';
import { maskCnMobile } from '../../common/utils/phone.utils';

const DYPNS_ENDPOINT = 'https://dypnsapi.aliyuncs.com/';
const DYPNS_VERSION = '2017-05-25';
const REQUEST_TIMEOUT_MS = 10_000;

function percentEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(/!/g, '%21')
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29')
    .replace(/\*/g, '%2A');
}

function signRpcParams(params: Record<string, string>, accessKeySecret: string): string {
  const canonical = Object.keys(params)
    .sort()
    .map((key) => `${percentEncode(key)}=${percentEncode(params[key])}`)
    .join('&');
  const stringToSign = `POST&${percentEncode('/')}&${percentEncode(canonical)}`;
  return createHmac('sha1', `${accessKeySecret}&`).update(stringToSign).digest('base64');
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

@Injectable()
export class PhoneSmsVerifyService {
  private readonly logger: LoggerService;

  constructor(
    private readonly config: ConfigService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(PhoneSmsVerifyService.name);
  }

  isConfigured(): boolean {
    return Boolean(
      this.readConfig().accessKeyId &&
        this.readConfig().accessKeySecret &&
        this.readConfig().signName &&
        this.readConfig().templateCode,
    );
  }

  assertConfigured(): void {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException('phone_sms_not_configured');
    }
  }

  async sendVerifyCode(phone: string): Promise<void> {
    this.assertConfigured();
    const cfg = this.readConfig();
    const body = await this.call('SendSmsVerifyCode', {
      PhoneNumber: phone,
      SignName: cfg.signName,
      TemplateCode: cfg.templateCode,
      TemplateParam: cfg.templateParam,
      CountryCode: '86',
      Interval: String(cfg.intervalSeconds),
      ValidTime: String(cfg.validSeconds),
      // Alibaba default CodeLength=4; product email OTP and client copy use 6 digits—align explicitly.
      CodeLength: String(cfg.codeLength),
      CodeType: String(cfg.codeType),
      ReturnVerifyCode: 'false',
    });
    if (String(body.Code ?? '') !== 'OK') {
      throw this.mapSendError(String(body.Code ?? ''), String(body.Message ?? ''), phone);
    }
    this.logger.log(`phone_sms_sent phone=${maskCnMobile(phone)} requestId=${String(body.RequestId ?? '')}`);
  }

  async checkVerifyCode(phone: string, code: string): Promise<boolean> {
    this.assertConfigured();
    const body = await this.call('CheckSmsVerifyCode', {
      PhoneNumber: phone,
      VerifyCode: code.trim(),
      CountryCode: 'cn',
    });
    if (String(body.Code ?? '') !== 'OK') {
      this.logger.warn(
        `phone_sms_check_rejected phone=${maskCnMobile(phone)} code=${String(body.Code ?? '')} requestId=${String(body.RequestId ?? '')}`,
      );
      return false;
    }
    const model = asRecord(body.Model);
    const result = String(model.VerifyResult ?? body.VerifyResult ?? '').toUpperCase();
    return result === 'PASS';
  }

  private readConfig() {
    const templateParam =
      this.config.get<string>('ALIYUN_SMS_VERIFY_TEMPLATE_PARAM')?.trim() ||
      JSON.stringify({ code: '##code##', min: '5' });
    const intervalRaw = Number(this.config.get<string>('ALIYUN_SMS_VERIFY_INTERVAL_SECONDS') ?? '60');
    const validRaw = Number(this.config.get<string>('ALIYUN_SMS_VERIFY_VALID_SECONDS') ?? '300');
    const codeLengthRaw = Number(this.config.get<string>('ALIYUN_SMS_VERIFY_CODE_LENGTH') ?? '6');
    const codeTypeRaw = Number(this.config.get<string>('ALIYUN_SMS_VERIFY_CODE_TYPE') ?? '1');
    const codeLength = Number.isFinite(codeLengthRaw)
      ? Math.min(8, Math.max(4, Math.floor(codeLengthRaw)))
      : 6;
    const codeType = Number.isFinite(codeTypeRaw)
      ? Math.min(7, Math.max(1, Math.floor(codeTypeRaw)))
      : 1;
    return {
      accessKeyId: this.config.get<string>('ALIBABA_CLOUD_ACCESS_KEY_ID')?.trim() ?? '',
      accessKeySecret: this.config.get<string>('ALIBABA_CLOUD_ACCESS_KEY_SECRET')?.trim() ?? '',
      signName: this.config.get<string>('ALIYUN_SMS_VERIFY_SIGN_NAME')?.trim() ?? '',
      templateCode: this.config.get<string>('ALIYUN_SMS_VERIFY_TEMPLATE_CODE')?.trim() ?? '',
      templateParam,
      intervalSeconds: Number.isFinite(intervalRaw) ? Math.max(30, Math.floor(intervalRaw)) : 60,
      validSeconds: Number.isFinite(validRaw) ? Math.max(60, Math.floor(validRaw)) : 300,
      codeLength,
      codeType,
    };
  }

  private async call(action: string, extra: Record<string, string>): Promise<Record<string, unknown>> {
    const cfg = this.readConfig();
    const params: Record<string, string> = {
      Action: action,
      Version: DYPNS_VERSION,
      Format: 'JSON',
      AccessKeyId: cfg.accessKeyId,
      SignatureMethod: 'HMAC-SHA1',
      SignatureVersion: '1.0',
      SignatureNonce: randomUUID(),
      Timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      ...extra,
    };
    params.Signature = signRpcParams(params, cfg.accessKeySecret);
    const body = new URLSearchParams(params).toString();
    let res: Response;
    try {
      res = await fetch(DYPNS_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.error(`phone_sms_http_failed action=${action} err=${msg}`);
      throw new ServiceUnavailableException('phone_sms_send_failed');
    }
    let parsed: unknown;
    try {
      parsed = await res.json();
    } catch {
      this.logger.error(`phone_sms_bad_json action=${action} status=${res.status}`);
      throw new ServiceUnavailableException('phone_sms_send_failed');
    }
    return asRecord(parsed);
  }

  private mapSendError(code: string, message: string, phone: string): HttpException {
    const upper = `${code} ${message}`.toUpperCase();
    this.logger.warn(`phone_sms_send_rejected phone=${maskCnMobile(phone)} code=${code}`);
    if (upper.includes('BUSINESS_LIMIT') || upper.includes('FREQUENCY') || upper.includes('LIMIT_CONTROL')) {
      return new HttpException('phone_sms_rate_limited', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (upper.includes('AMOUNT_NOT_ENOUGH') || upper.includes('INSUFFICIENT')) {
      return new ServiceUnavailableException('phone_sms_quota_exceeded');
    }
    if (upper.includes('MOBILE_NUMBER_ILLEGAL') || upper.includes('INVALID_NUMBER')) {
      return new BadRequestException('invalid_phone_number');
    }
    return new ServiceUnavailableException('phone_sms_send_failed');
  }
}
