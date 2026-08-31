// ============================================================
// tests/storage.test.mjs -- 持久化封装测试
// Node 环境没有 localStorage，正好验证「降级为内存变量，
// 游戏照常运行」的兜底路径（规格 3.6）。
// ============================================================

import { test } from 'node:test';
import assert from 'node:assert';

import { Storage } from '../src/storage.js';
import { CONFIG } from '../src/config.js';

test('降级：Node 下无 localStorage，走内存且不抛异常', () => {
  const s = new Storage();
  assert.equal(s.available, false);
  // 各种读写都不抛异常
  assert.deepEqual(s.getHighScores(), { casual: 0, normal: 0, hard: 0 });
  s.setHighScore('normal', 100);
  assert.equal(s.getHighScore('normal'), 100);
});

test('默认值：难度 / 边界 / 音效 / 局数', () => {
  const s = new Storage();
  assert.equal(s.getLastDifficulty(), 'normal');
  assert.equal(s.getBoundaryMode(), CONFIG.BOUNDARY.DEFAULT_MODE);
  assert.equal(s.getSoundEnabled(), true);
  assert.equal(s.getTotalGames(), 0);
});

test('最高分：分难度记录，只升不降', () => {
  const s = new Storage();
  s.setHighScore('hard', 200);
  s.setHighScore('hard', 150); // 更低分不覆盖
  s.setHighScore('casual', 90);
  assert.deepEqual(s.getHighScores(), { casual: 90, normal: 0, hard: 200 });

  const s2 = new Storage(); // 新实例（模拟刷新后同一内存域）
  s2.setHighScore('normal', 50);
  assert.equal(s2.getHighScore('hard'), 0, '各实例互不串扰（localStorage 场景）');
});

test('非法值被忽略：难度 / 边界', () => {
  const s = new Storage();
  s.setLastDifficulty('impossible');
  s.setBoundaryMode('no-wall');
  assert.equal(s.getLastDifficulty(), 'normal');
  assert.equal(s.getBoundaryMode(), 'classic');

  // 损坏数据（存了非法 JSON 无法在这里模拟，但非法枚举能验证防御）
  s.setLastDifficulty('hard');
  assert.equal(s.getLastDifficulty(), 'hard');
});

test('音效开关与局数累计', () => {
  const s = new Storage();
  s.setSoundEnabled(false);
  assert.equal(s.getSoundEnabled(), false);
  s.setSoundEnabled(true);
  assert.equal(s.getSoundEnabled(), true);

  s.incrementTotalGames();
  s.incrementTotalGames();
  s.incrementTotalGames();
  assert.equal(s.getTotalGames(), 3);
});
