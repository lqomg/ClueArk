import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { PhoneSmsVerifyService } from './phone-sms-verify.service';
import { UsersService } from '../users/users.service';

function createService(overrides?: {
  findByPhone?: jest.Mock;
  createFromPhone?: jest.Mock;
}) {
  const users = {
    findByPhone: overrides?.findByPhone ?? jest.fn(),
    createFromPhone: overrides?.createFromPhone ?? jest.fn(),
    touchLastSeen: jest.fn(),
  };
  const phoneSms = {
    sendVerifyCode: jest.fn(),
    checkVerifyCode: jest.fn(),
  };
  const jwt = { sign: jest.fn().mockReturnValue('token') };
  const service = new AuthService(
    users as unknown as UsersService,
    jwt as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    phoneSms as unknown as PhoneSmsVerifyService,
    { createLogger: () => ({ log: jest.fn(), warn: jest.fn(), error: jest.fn() }) } as never,
  );
  return { service, users, phoneSms, jwt };
}

describe('AuthService phone login', () => {
  it('rejects invalid numbers before calling Aliyun', async () => {
    const { service, phoneSms } = createService();
    await expect(service.sendPhoneLoginCode('01012345678')).rejects.toBeInstanceOf(BadRequestException);
    expect(phoneSms.sendVerifyCode).not.toHaveBeenCalled();
  });

  it('sends after normalizing +86 numbers', async () => {
    const { service, phoneSms } = createService();
    phoneSms.sendVerifyCode.mockResolvedValue(undefined);
    await expect(service.sendPhoneLoginCode('+86 138-0013-8000')).resolves.toEqual({ ok: true });
    expect(phoneSms.sendVerifyCode).toHaveBeenCalledWith('13800138000');
  });

  it('logs in existing users after a valid code', async () => {
    const user = {
      _id: 'u1',
      phone: '13800138000',
      username: 'u8000',
      isActive: true,
      role: 'user',
      timeZone: 'Asia/Shanghai',
      locale: 'zh-CN',
      toObject() {
        return this;
      },
    };
    const { service, users, phoneSms, jwt } = createService({
      findByPhone: jest.fn().mockResolvedValue(user),
    });
    phoneSms.checkVerifyCode.mockResolvedValue(true);
    const res = await service.loginWithPhone('13800138000', '123456');
    expect(phoneSms.checkVerifyCode).toHaveBeenCalledWith('13800138000', '123456');
    expect(users.createFromPhone).not.toHaveBeenCalled();
    expect(jwt.sign).toHaveBeenCalled();
    expect(res.user.phone).toBe('13800138000');
  });

  it('registers a new user when the phone is unknown', async () => {
    const created = {
      _id: 'u2',
      phone: '13800138000',
      username: 'u8000',
      isActive: true,
      role: 'user',
      timeZone: 'Asia/Shanghai',
      locale: 'zh-CN',
      toObject() {
        return this;
      },
    };
    const { service, users, phoneSms } = createService({
      findByPhone: jest.fn().mockResolvedValue(null),
      createFromPhone: jest.fn().mockResolvedValue(created),
    });
    phoneSms.checkVerifyCode.mockResolvedValue(true);
    const res = await service.loginWithPhone('13800138000', '654321');
    expect(users.createFromPhone).toHaveBeenCalledWith(
      expect.objectContaining({ phone: '13800138000' }),
    );
    expect(res.user.id).toBe('u2');
  });

  it('rejects invalid codes without creating a user', async () => {
    const { service, users, phoneSms } = createService();
    phoneSms.checkVerifyCode.mockResolvedValue(false);
    await expect(service.loginWithPhone('13800138000', '000000')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(users.createFromPhone).not.toHaveBeenCalled();
  });
});
