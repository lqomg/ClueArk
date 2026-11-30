/* eslint-disable no-undef */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { resolveTauriCliInvocation } = require('./build-production-desktop.cjs');

const makeDir = (relatives) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clueark-tauri-cli-'));
  for (const rel of relatives) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, '');
  }
  return dir;
};

describe('resolveTauriCliInvocation', () => {
  it('prefers local tauri.js via current node on Windows', () => {
    const dir = makeDir([path.join('node_modules', '@tauri-apps', 'cli', 'tauri.js')]);
    try {
      const cli = resolveTauriCliInvocation(dir, 'win32');
      assert.equal(cli.command, process.execPath);
      assert.deepEqual(cli.argsPrefix, [path.join(dir, 'node_modules', '@tauri-apps', 'cli', 'tauri.js')]);
      assert.equal(cli.shell, false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('falls back to tauri.cmd with shell on Windows when tauri.js is missing', () => {
    const rel = path.join('node_modules', '.bin', 'tauri.cmd');
    const dir = makeDir([rel]);
    try {
      const cli = resolveTauriCliInvocation(dir, 'win32');
      assert.equal(cli.command, path.join(dir, rel));
      assert.deepEqual(cli.argsPrefix, []);
      assert.equal(cli.shell, true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('does not use bare npx on Windows', () => {
    const dir = makeDir([]);
    try {
      const cli = resolveTauriCliInvocation(dir, 'win32');
      assert.equal(cli.command, 'npx.cmd');
      assert.deepEqual(cli.argsPrefix, ['tauri']);
      assert.equal(cli.shell, true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
