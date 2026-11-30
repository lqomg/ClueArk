import { ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ImpersonationService } from './impersonation.service';
import { USER_ROLE } from '../users/user-role';

function buildService(overrides?: {
  findById?: jest.Mock;
  create?: jest.Mock;
  findOneAndUpdate?: jest.Mock;
  issueTokenResponse?: jest.Mock;
  webBaseUrl?: string | undefined;
}) {
  const findById = overrides?.findById ?? jest.fn();
  const create = overrides?.create ?? jest.fn().mockResolvedValue({});
  const findOneAndUpdate =
    overrides?.findOneAndUpdate ??
    jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) });
  const issueTokenResponse = overrides?.issueTokenResponse ?? jest.fn();
  const webBaseUrl = overrides?.webBaseUrl === undefined ? 'http://localhost:5173' : overrides.webBaseUrl;
  const service = new ImpersonationService(
    { findById } as never,
    { issueTokenResponse } as never,
    { get: (key?: string) => (key === 'SYSTEM_USER_EMAIL' ? undefined : webBaseUrl) } as never,
    { create, findOneAndUpdate } as never,
    { createLogger: () => ({ log: jest.fn() }) } as never,
  );
  return { service, findById, create, findOneAndUpdate, issueTokenResponse };
}

describe('ImpersonationService', () => {
  it('rejects admin and inactive targets', async () => {
    const { service, findById } = buildService();
    findById.mockResolvedValueOnce(null);
    await expect(service.issueCode('admin1', 'missing')).rejects.toBeInstanceOf(NotFoundException);

    findById.mockResolvedValueOnce({ role: USER_ROLE.Admin, isActive: true });
    await expect(service.issueCode('admin1', 'u1')).rejects.toBeInstanceOf(ForbiddenException);

    findById.mockResolvedValueOnce({ role: USER_ROLE.User, isActive: false, email: 'someone@x.com' });
    await expect(service.issueCode('admin1', 'u1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows inactive system user used for official monitors', async () => {
    const user = {
      _id: 'sys',
      role: USER_ROLE.User,
      isActive: false,
      email: 'system@clueark.local',
    };
    const { service, findById, create } = buildService();
    findById.mockResolvedValue(user);
    const issued = await service.issueCode('admin1', 'sys');
    expect(issued.code).toMatch(/^[a-f0-9]{64}$/);
    expect(create).toHaveBeenCalled();
  });

  it('issues a one-time code and exchanges it without touching lastSeen', async () => {
    const user = { _id: 'u1', role: USER_ROLE.User, isActive: true, email: 'a@b.c' };
    const { service, findById, create, findOneAndUpdate, issueTokenResponse } = buildService();
    findById.mockResolvedValue(user);
    const issued = await service.issueCode('admin1', 'u1');
    expect(issued.code).toMatch(/^[a-f0-9]{64}$/);
    expect(issued.webUrl).toBe(`http://localhost:5173/impersonate#${issued.code}`);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ targetUserId: 'u1', adminUserId: 'admin1', consumed: false }),
    );

    findOneAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ targetUserId: 'u1', adminUserId: 'admin1' }),
    });
    issueTokenResponse.mockReturnValue({ access_token: 'tok', user: { id: 'u1' } });
    const exchanged = await service.exchangeCode(issued.code);
    expect(exchanged.impersonation).toBe(true);
    expect(issueTokenResponse).toHaveBeenCalledWith(
      user,
      expect.objectContaining({
        touchLastSeen: false,
        payloadExtra: { typ: 'impersonation', impersonatedBy: 'admin1' },
      }),
    );
  });

  it('falls back to clueark.com when WEB_BASE_URL is unset', async () => {
    const user = { _id: 'u1', role: USER_ROLE.User, isActive: true, email: 'a@b.c' };
    const { service, findById } = buildService({ webBaseUrl: '' });
    findById.mockResolvedValue(user);
    const issued = await service.issueCode('admin1', 'u1');
    expect(issued.webUrl).toBe(`https://clueark.com/impersonate#${issued.code}`);
  });

  it('rejects a consumed or missing code', async () => {
    const { service, findOneAndUpdate } = buildService();
    findOneAndUpdate.mockReturnValue({ exec: jest.fn().mockResolvedValue(null) });
    await expect(service.exchangeCode('a'.repeat(64))).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
