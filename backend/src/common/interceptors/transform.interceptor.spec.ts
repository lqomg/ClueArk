import { of, firstValueFrom } from 'rxjs';
import { Reflector } from '@nestjs/core';
import { TransformInterceptor } from './transform.interceptor';

function intercept(data: unknown, skip = false) {
  const reflector = {
    getAllAndOverride: jest.fn().mockReturnValue(skip),
  } as unknown as Reflector;
  const interceptor = new TransformInterceptor(reflector);
  return firstValueFrom(
    interceptor.intercept({ getHandler: () => ({}), getClass: () => ({}) } as never, {
      handle: () => of(data),
    }),
  );
}

describe('TransformInterceptor', () => {
  it('wraps payloads that already have a string code field', async () => {
    const payload = {
      code: '8daf0e0c25872e3d2169e64bc19cc2bb8298582fc752f5aadb44120cd90e161f',
      expiresInSec: 60,
      webUrl: 'https://clueark.com/impersonate#abc',
    };
    await expect(intercept(payload)).resolves.toEqual({
      code: 200,
      data: payload,
      message: 'success',
    });
  });

  it('does not re-wrap an already unified envelope', async () => {
    const envelope = { code: 200, data: { ok: true }, message: 'success' };
    await expect(intercept(envelope)).resolves.toEqual(envelope);
  });

  it('skips wrapping when SkipTransform metadata is set', async () => {
    await expect(intercept('<html>ok</html>', true)).resolves.toBe('<html>ok</html>');
  });
});
