/* eslint-disable no-undef */
const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { loadEnvSigning } = require('./build-version-desktop.cjs');

const SIGNING_KEYS = [
  'APPLE_SIGNING_IDENTITY',
  'APPLE_ID',
  'APPLE_PASSWORD',
  'APPLE_TEAM_ID',
];

const saved = {};

const resetSigningEnv = () => {
  for (const key of SIGNING_KEYS) {
    delete process.env[key];
  }
};

beforeEach(() => {
  for (const key of SIGNING_KEYS) {
    saved[key] = process.env[key];
  }
  resetSigningEnv();
});

afterEach(() => {
  for (const key of SIGNING_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe('loadEnvSigning', () => {
  it('loads Apple signing vars from .env.signing without overwriting exports', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clueark-signing-'));
    fs.writeFileSync(
      path.join(dir, '.env.signing'),
      'APPLE_TEAM_ID=TEAM123\nAPPLE_ID=dev@example.com\n',
    );
    process.env.APPLE_ID = 'already@example.com';

    loadEnvSigning(dir);

    assert.equal(process.env.APPLE_TEAM_ID, 'TEAM123');
    assert.equal(process.env.APPLE_ID, 'already@example.com');
  });

  it('is a no-op when .env.signing is absent', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clueark-signing-'));
    loadEnvSigning(dir);
    assert.equal(process.env.APPLE_TEAM_ID, undefined);
  });
});
