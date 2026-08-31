// ============================================================
// tests/features.test.mjs -- 阶段 5 功能测试：障碍物与特殊食物
// 运行：node --test tests/  或  node --test tests/features.test.mjs
// ============================================================

import { test } from 'node:test';
import assert from 'node:assert';

import { Game, Phase } from '../src/game.js';
import { Food } from '../src/food.js';
import { countReachable } from '../src/board.js';
import { CONFIG } from '../src/config.js';

const { COLS, ROWS } = CONFIG.GRID;

const onCells = (cells, p) => cells.some((c) => c.x === p.x && c.y === p.y);

function newGame(options) {
  const g = new Game(options);
  g.start();
  g.obstacles = []; // 场景测试清空随机障碍物以保证确定性
  return g;
}

// ------------------------------------------------------------

// 阶段 5：障碍物与特殊食物
// ------------------------------------------------------------

test('障碍物：困难难度开局 20 次全部连通、不与蛇重叠（规格 3.2）', () => {
  for (let round = 0; round < 20; round++) {
    const g = new Game({ difficulty: 'hard' });
    g.start();

    assert.equal(g.obstacles.length, CONFIG.DIFFICULTY.hard.obstacles);
    for (const o of g.obstacles) {
      assert.ok(!onCells(g.snake.body, o), '障碍物不能与蛇初始位置重叠');
    }
    // flood fill：从蛇头可达的格子数 == 全部非障碍格子（没有封死的区域）
    assert.equal(
      countReachable(g.obstacles, g.snake.head),
      COLS * ROWS - g.obstacles.length,
      '障碍物不能封死任何区域',
    );
  }
});

test('进食事件：eatSeq 递增且 lastEat 记录位置与类型（粒子定位用）', () => {
  const g = newGame();
  g.snake.body = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }];
  g.snake.direction = 'right';
  g.food.position = { x: 6, y: 5, type: 'normal' };
  g.food.special = null;

  assert.equal(g.eatSeq, 0);
  g.tick();
  assert.equal(g.eatSeq, 1);
  assert.deepEqual(g.lastEat, { x: 6, y: 5, type: 'normal' });

  // 特殊食物同样记录
  g.food.special = { x: 8, y: 5, type: 'golden', expiresAtMs: null };
  g.food.position = { x: 0, y: 10, type: 'normal' };
  g.tick();
  g.tick(); // 头到 (8,5) 吃金果
  assert.equal(g.eatSeq, 2);
  assert.deepEqual(g.lastEat, { x: 8, y: 5, type: 'golden' });
});

test('障碍物：撞障碍判定死亡，原因为"撞障碍"', () => {
  const g = newGame();
  g.obstacles = [{ x: 7, y: 5 }];
  g.snake.body = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }];
  g.snake.direction = 'right';
  g.food.position = { x: 0, y: 0, type: 'normal' };

  g.tick(); // 到 (6,5)
  assert.equal(g.phase, Phase.PLAYING);
  g.tick(); // 到 (7,5) 撞障碍
  assert.equal(g.phase, Phase.GAME_OVER);
  assert.equal(g.deathReason, '撞障碍');
});

test('难度：各难度的初始速度 / 障碍数 / 加速幅度生效（规格 3.2）', () => {
  for (const [key, def] of Object.entries(CONFIG.DIFFICULTY)) {
    const g = new Game({ difficulty: key });
    g.start();
    assert.equal(g.baseTickMs, def.tickMs, `${key} 初始 tickMs`);
    assert.equal(g.obstacles.length, def.obstacles, `${key} 障碍物数量`);
    assert.equal(g.speedupMs, def.speedupMs, `${key} 加速幅度`);
    // 吃 5 个食物后按难度幅度提速
    for (let i = 0; i < 5; i++) g.onEat({ type: 'normal' });
    assert.equal(g.baseTickMs, Math.max(CONFIG.TIMING.MIN_TICK_MS, def.tickMs - def.speedupMs));
  }
});

test('特殊食物：生成不落在占用格上，且场上最多 1 个', () => {
  const food = new Food();
  for (let trial = 0; trial < 100; trial++) {
    const occupied = [];
    for (let i = 0; i < 40; i++) {
      occupied.push({
        x: Math.floor(Math.random() * COLS),
        y: Math.floor(Math.random() * ROWS),
      });
    }
    assert.ok(food.spawnSpecial(occupied, 0), '仍有空格时应生成成功');
    assert.ok(!onCells(occupied, food.special), '特殊食物不能落在占用格上');
    assert.ok(['golden', 'slow', 'phase'].includes(food.special.type), '类型必须是三种之一');
    // 已存在时不再生成
    assert.equal(food.spawnSpecial(occupied, 0), false, '场上最多 1 个特殊食物');
    food.special = null;
  }
});

test('金果：+50 分，10 秒后未被吃则消失', () => {
  const g = newGame();
  g.snake.body = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }];
  g.snake.direction = 'right';

  // 吃金果：+50 分、长度 +1
  g.food.special = { x: 6, y: 5, type: 'golden', expiresAtMs: null };
  g.food.position = { x: 0, y: 10, type: 'normal' };
  g.tick();
  assert.equal(g.score, 50);
  assert.equal(g.snake.body.length, 4);

  // 另一颗金果 10 秒未被吃 -> 消失
  const startMs = g.elapsedMs;
  g.food.special = {
    x: 9, y: 9, type: 'golden',
    expiresAtMs: startMs + CONFIG.FOODS.golden.lifetimeMs,
  };
  g.food.position = { x: 0, y: 10, type: 'normal' };

  g.elapsedMs = startMs + CONFIG.FOODS.golden.lifetimeMs - 1;
  g.tick();
  assert.ok(g.food.special, '到期前金果应在场');

  g.elapsedMs += 1;
  g.tick();
  assert.equal(g.food.special, null, '10 秒后金果应消失');
});

test('穿墙道具：经典模式下 8 秒内可穿墙，到期恢复撞墙', () => {
  const g = newGame(); // 默认 classic
  g.snake.body = [
    { x: COLS - 2, y: 5 },
    { x: COLS - 3, y: 5 },
    { x: COLS - 4, y: 5 },
  ];
  g.snake.direction = 'right';
  g.food.position = { x: 0, y: 10, type: 'normal' };
  g.food.special = { x: COLS - 1, y: 5, type: 'phase', expiresAtMs: null };

  // 吃到穿墙道具
  g.tick();
  assert.equal(g.score, 10);
  assert.ok(g.phaseUntilMs !== null, '穿墙效果应生效');

  // 下一步 x = COLS -> 0，不死
  g.tick();
  assert.deepEqual(g.snake.head, { x: 0, y: 5 });
  assert.equal(g.phase, Phase.PLAYING);

  // 道具到期：经典模式恢复，向右走到边界撞墙死
  g.elapsedMs += CONFIG.FOODS.phase.phaseDurationMs;
  g.tick();
  assert.equal(g.phaseUntilMs, null, '8 秒后穿墙效果应失效');

  for (let i = 0; i < COLS + 2 && g.phase === Phase.PLAYING; i++) {
    g.food.position = { x: 0, y: 10, type: 'normal' }; // 防止路上误吃干扰
    g.food.special = null;
    g.tick();
  }
  assert.equal(g.phase, Phase.GAME_OVER);
  assert.equal(g.deathReason, '撞墙');
});
