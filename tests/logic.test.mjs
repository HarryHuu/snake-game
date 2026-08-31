// ============================================================
// tests/logic.test.mjs -- 逻辑层单元测试
// 运行：node --test tests/
// 只测纯逻辑模块（game / snake / food / config），不涉及 DOM / Canvas。
// 用例编号对应规格书第 6 节。
// ============================================================

import { test } from 'node:test';
import assert from 'node:assert';

import { Game, Phase } from '../src/game.js';
import { Food } from '../src/food.js';
import { countReachable } from '../src/board.js';
import { CONFIG } from '../src/config.js';

const { COLS, ROWS } = CONFIG.GRID;
const HEAD_X = Math.floor(COLS / 2);
const HEAD_Y = Math.floor(ROWS / 2);

/** 判断格子 p 是否在 cells 中 */
const onCells = (cells, p) => cells.some((c) => c.x === p.x && c.y === p.y);

/** 开一局并返回 game（方便各用例独立造场景） */
function newGame(options) {
  const g = new Game(options);
  g.start();
  // 场景测试手动构造蛇 / 食物位置，清空随机障碍物以保证确定性
  g.obstacles = [];
  return g;
}

// ------------------------------------------------------------

test('1. 蛇向右移动时，输入"左"被忽略', () => {
  const g = newGame();
  assert.equal(g.snake.direction, 'right');

  g.handleDirection('left'); // 反向输入
  g.handleDirection('right'); // 同向输入
  g.tick();

  assert.equal(g.snake.direction, 'right');
  // 头照常前进一格，没有掉头
  assert.deepEqual(g.snake.head, { x: HEAD_X + 1, y: HEAD_Y });
});

test('2. 一个 tick 内连续输入"上、左"，两次转向依次生效', () => {
  const g = newGame();
  assert.equal(g.snake.direction, 'right');

  // 同一个 tick 内连按：先上再左
  g.handleDirection('up');
  g.handleDirection('left');

  // 第 1 个 tick：执行"上"
  g.tick();
  assert.equal(g.snake.direction, 'up');
  assert.deepEqual(g.snake.head, { x: HEAD_X, y: HEAD_Y - 1 });

  // 第 2 个 tick：执行"左"
  g.tick();
  assert.equal(g.snake.direction, 'left');
  assert.deepEqual(g.snake.head, { x: HEAD_X - 1, y: HEAD_Y - 1 });
});

test('2b. 方向队列最多缓存 2 个，且入队时做反向校验', () => {
  const g = newGame();
  // right 时连按 上、左、下：第三个到达时队列已满，被丢弃
  g.handleDirection('up');
  g.handleDirection('left');
  g.handleDirection('down');
  assert.equal(g.dirQueue.length, 2);

  // 与队列末尾相反的输入也丢弃：队尾是 up，输入 down（up 的反向）无效
  g.dirQueue.length = 0;
  g.handleDirection('up');
  g.handleDirection('down'); // 相对 up 是反向 -> 丢弃
  assert.equal(g.dirQueue.length, 1);
});

test('3. 吃到食物后长度 +1，且尾巴当帧不缩短', () => {
  const g = newGame();
  g.snake.body = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }];
  g.snake.direction = 'right';
  g.food.position = { x: 6, y: 5, type: 'normal' };

  g.tick();

  assert.equal(g.snake.body.length, 4, '长度应 +1');
  assert.deepEqual(g.snake.body[3], { x: 3, y: 5 }, '旧尾巴当帧不应被弹掉');
  assert.deepEqual(g.snake.head, { x: 6, y: 5 });
});

test('4. 撞到自身第 4 节判定为死亡', () => {
  const g = newGame();
  // 蛇形：头(5,5)，第 4 节在 (6,5)，向右移动下一步正好撞上
  g.snake.body = [
    { x: 5, y: 5 },
    { x: 5, y: 6 },
    { x: 6, y: 6 },
    { x: 6, y: 5 },
    { x: 7, y: 5 },
  ];
  g.snake.direction = 'right';
  g.food.position = { x: 0, y: 0, type: 'normal' };

  g.tick();

  assert.equal(g.phase, Phase.GAME_OVER);
  assert.equal(g.deathReason, '撞到自己');
});

test('5. 撞到尾部最后一格不判定为死亡（未吃食物时）', () => {
  const g = newGame();
  // 头(5,5)向右，下一步 (6,5) 恰是尾格；食物在远处，本 tick 不吃
  g.snake.body = [
    { x: 5, y: 5 },
    { x: 5, y: 6 },
    { x: 6, y: 6 },
    { x: 6, y: 5 },
  ];
  g.snake.direction = 'right';
  g.food.position = { x: 0, y: 0, type: 'normal' };

  g.tick();

  assert.equal(g.phase, Phase.PLAYING);
  assert.deepEqual(g.snake.head, { x: 6, y: 5 }, '应移入原尾格');
});

test('6. 穿墙模式下 x = COLS 时回到 x = 0', () => {
  const g = newGame({ boundaryMode: 'wrap' });
  g.snake.body = [
    { x: COLS - 1, y: 5 },
    { x: COLS - 2, y: 5 },
    { x: COLS - 3, y: 5 },
  ];
  g.snake.direction = 'right';
  g.food.position = { x: 0, y: 10, type: 'normal' };

  g.tick();
  assert.deepEqual(g.snake.head, { x: 0, y: 5 }, '右侧穿出应从左侧出现');
  assert.equal(g.phase, Phase.PLAYING);
});

test('6b. 穿墙模式左/上边界同样回绕', () => {
  const g = newGame({ boundaryMode: 'wrap' });
  // 左边界：x = -1 回到 COLS - 1
  g.snake.body = [{ x: 0, y: 5 }, { x: 1, y: 5 }, { x: 2, y: 5 }];
  g.snake.direction = 'left';
  g.food.position = { x: 0, y: 10, type: 'normal' };
  g.tick();
  assert.deepEqual(g.snake.head, { x: COLS - 1, y: 5 });

  // 上边界：y = -1 回到 ROWS - 1
  g.snake.body = [{ x: 5, y: 0 }, { x: 6, y: 0 }, { x: 7, y: 0 }];
  g.snake.direction = 'up';
  g.tick();
  assert.deepEqual(g.snake.head, { x: 5, y: ROWS - 1 });
});

test('6c. 经典模式撞墙即死（回归）', () => {
  const g = newGame(); // 默认 classic
  for (let i = 0; i < COLS; i++) g.tick();
  assert.equal(g.phase, Phase.GAME_OVER);
  assert.equal(g.deathReason, '撞墙');
});

test('7. 食物永远不会生成在蛇身或障碍物上（200 次随机）', () => {
  const food = new Food();
  for (let trial = 0; trial < 200; trial++) {
    // 随机构造占用格：一段随机"蛇身" + 若干"障碍物"
    const occupied = [];
    for (let i = 0; i < 30; i++) {
      occupied.push({
        x: Math.floor(Math.random() * COLS),
        y: Math.floor(Math.random() * ROWS),
      });
    }
    for (let i = 0; i < 10; i++) {
      occupied.push({
        x: Math.floor(Math.random() * COLS),
        y: Math.floor(Math.random() * ROWS),
      });
    }

    assert.ok(food.spawn(occupied), '仍有空格时应生成成功');
    assert.ok(!onCells(occupied, food.position), '食物不能落在占用格上');
  }
});

test('8. 蛇填满网格时触发 WIN 状态', () => {
  const g = newGame();
  // 占满除 (0,0) 外的所有格子：遍历顺序保证 body[0] = (1,0)（头）
  const cells = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (x !== 0 || y !== 0) cells.push({ x, y });
    }
  }
  g.snake.body = cells;
  g.snake.direction = 'left'; // 头 (1,0) 向左 -> (0,0)
  g.food.position = { x: 0, y: 0, type: 'normal' };

  g.tick();

  assert.equal(g.phase, Phase.WIN);
  assert.equal(g.snake.body.length, COLS * ROWS, '蛇应占满全部格子');
});

test('9. 减速道具 8 秒后失效，tickMs 恢复', () => {
  const g = newGame();
  const baseTickMs = g.tickMs; // 140

  // 吃到减速食物
  g.snake.body = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }];
  g.snake.direction = 'right';
  g.food.position = { x: 6, y: 5, type: 'slow' };
  g.tick();

  assert.equal(g.tickMs, baseTickMs + 30, '减速期间 tickMs 应 +30');

  // 8 秒内保持减速（直接推进 elapsedMs，等价于真实游玩 7999ms）
  g.food.position = { x: 0, y: 10, type: 'normal' };
  g.elapsedMs += 7999;
  g.tick();
  assert.equal(g.tickMs, baseTickMs + 30, '8 秒内减速应持续');

  // 到达 8 秒：失效，tickMs 恢复
  g.elapsedMs += 1;
  g.tick();
  assert.equal(g.tickMs, baseTickMs, '8 秒后减速应失效');
});

// ------------------------------------------------------------

test('额外：吃普通食物加分并补充新食物（回归）', () => {
  const g = newGame();
  g.snake.body = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }];
  g.snake.direction = 'right';
  g.food.position = { x: 6, y: 5, type: 'normal' };

  g.tick();

  assert.equal(g.score, 10);
  assert.ok(g.food.position, '应立刻补充新食物');
  assert.ok(!onCells(g.snake.body, g.food.position), '新食物不应在蛇身上');
});

test('额外：吃到食物的 tick 撞到尾格判定为死亡（尾节例外的条件）', () => {
  const g = newGame();
  // 头(5,5)向右，下一步 (6,5) 是尾格，且那里恰好有食物（强置场景）
  g.snake.body = [
    { x: 5, y: 5 },
    { x: 5, y: 6 },
    { x: 6, y: 6 },
    { x: 6, y: 5 },
  ];
  g.snake.direction = 'right';
  g.food.position = { x: 6, y: 5, type: 'normal' };

  g.tick();

  assert.equal(g.phase, Phase.GAME_OVER);
  assert.equal(g.deathReason, '撞到自己');
});

test('额外：handleDirection 返回是否入队（供转向音效判断）', () => {
  const g = newGame();
  assert.equal(g.handleDirection('left'), false, '反向输入被拒绝');
  assert.equal(g.handleDirection('up'), true, '合法输入入队');
  assert.equal(g.handleDirection('up'), false, '与队尾相同被拒绝');
  assert.equal(g.handleDirection('down'), false, '与队尾相反被拒绝');
  assert.equal(g.handleDirection('right'), true, '队列还能容纳第二个');
  assert.equal(g.handleDirection('up'), false, '队列已满（2 个）被拒绝');
});

test('额外：暂停时 tick 与方向输入全部冻结（状态机回归）', () => {
  const g = newGame();
  g.tick();
  const frozenMs = g.elapsedMs;

  g.pause();
  g.tick();
  g.handleDirection('up');
  g.resume();

  assert.equal(g.elapsedMs, frozenMs, '暂停期间时间冻结');
  assert.equal(g.snake.direction, 'right', '暂停期间方向输入无效');
});
