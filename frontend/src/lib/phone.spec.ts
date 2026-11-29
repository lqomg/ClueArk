import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeCnMobile, sanitizeCnMobileInput } from './phone';

describe('sanitizeCnMobileInput', () => {
  it('keeps 11-digit mainland numbers', () => {
    assert.equal(sanitizeCnMobileInput('13800138000'), '13800138000');
  });

  it('strips +86 / 0086 and non-digits', () => {
    assert.equal(sanitizeCnMobileInput('+86 138 0013 8000'), '13800138000');
    assert.equal(sanitizeCnMobileInput('008613800138000'), '13800138000');
  });

  it('caps at 11 digits', () => {
    assert.equal(sanitizeCnMobileInput('138001380001234'), '13800138000');
  });
});

describe('normalizeCnMobile', () => {
  it('accepts pasted +86 numbers', () => {
    assert.equal(normalizeCnMobile('+86 13912345678'), '13912345678');
  });

  it('rejects incomplete numbers', () => {
    assert.equal(normalizeCnMobile('1380013'), null);
  });
});
