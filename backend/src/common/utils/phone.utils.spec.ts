import { isDuplicateKeyError, maskCnMobile, normalizeCnMobile } from './phone.utils';

describe('normalizeCnMobile', () => {
  it('accepts 11-digit mainland numbers', () => {
    expect(normalizeCnMobile('13800138000')).toBe('13800138000');
    expect(normalizeCnMobile(' 19912345678 ')).toBe('19912345678');
  });

  it('strips +86 / 86 / 0086 and separators', () => {
    expect(normalizeCnMobile('+86 138-0013-8000')).toBe('13800138000');
    expect(normalizeCnMobile('8613800138000')).toBe('13800138000');
    expect(normalizeCnMobile('008613800138000')).toBe('13800138000');
  });

  it('rejects landlines, short numbers, and non-CN prefixes', () => {
    expect(normalizeCnMobile('01012345678')).toBeNull();
    expect(normalizeCnMobile('12345')).toBeNull();
    expect(normalizeCnMobile('12012345678')).toBeNull();
    expect(normalizeCnMobile('')).toBeNull();
  });
});

describe('maskCnMobile', () => {
  it('masks middle four digits', () => {
    expect(maskCnMobile('13800138000')).toBe('138****8000');
  });
});

describe('isDuplicateKeyError', () => {
  it('detects Mongo duplicate key', () => {
    expect(isDuplicateKeyError({ code: 11000 })).toBe(true);
    expect(isDuplicateKeyError(new Error('nope'))).toBe(false);
  });
});
