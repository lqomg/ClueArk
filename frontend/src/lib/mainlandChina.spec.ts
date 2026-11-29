import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isMainlandChinaTimeZone } from './mainlandChina';

describe('isMainlandChinaTimeZone', () => {
  it('accepts Shanghai and Urumqi', () => {
    assert.equal(isMainlandChinaTimeZone('Asia/Shanghai'), true);
    assert.equal(isMainlandChinaTimeZone('Asia/Urumqi'), true);
  });

  it('accepts deprecated mainland aliases', () => {
    assert.equal(isMainlandChinaTimeZone('Asia/Chongqing'), true);
    assert.equal(isMainlandChinaTimeZone('PRC'), true);
  });

  it('rejects HK / Taipei / overseas and empty', () => {
    assert.equal(isMainlandChinaTimeZone('Asia/Hong_Kong'), false);
    assert.equal(isMainlandChinaTimeZone('Asia/Taipei'), false);
    assert.equal(isMainlandChinaTimeZone('America/Los_Angeles'), false);
    assert.equal(isMainlandChinaTimeZone('UTC'), false);
    assert.equal(isMainlandChinaTimeZone(''), false);
    assert.equal(isMainlandChinaTimeZone(null), false);
  });
});
