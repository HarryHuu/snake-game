// ============================================================
// board.js -- 障碍物生成与连通性校验（纯逻辑，不碰 DOM/Canvas）
// 说明：规格第 1 节的目录结构未单列障碍物模块；为保证 game.js
// 不超过 300 行的硬约束，障碍物相关逻辑独立于此文件。
// ============================================================

import { CONFIG } from './config.js';

const key = (x, y) => `${x},${y}`;

/**
 * flood fill（BFS）：从 startCell 出发统计非障碍格子的可达数量。
 * 蛇身不算阻挡（蛇会移动），只看障碍物。
 */
export function countReachable(obstacles, startCell) {
  const { COLS, ROWS } = CONFIG.GRID;
  const blocked = new Set(obstacles.map((c) => key(c.x, c.y)));
  const seen = new Set([key(startCell.x, startCell.y)]);
  const queue = [startCell];

  while (queue.length > 0) {
    const { x, y } = queue.shift();
    // 四方向探索
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
      const k = key(nx, ny);
      if (blocked.has(k) || seen.has(k)) continue;
      seen.add(k);
      queue.push({ x: nx, y: ny });
    }
  }
  return seen.size;
}

/** 校验：除障碍物外的所有格子互相连通（没有被封死的区域，规格 3.2） */
export function isFullyConnected(obstacles, startCell) {
  const total = CONFIG.GRID.COLS * CONFIG.GRID.ROWS;
  return countReachable(obstacles, startCell) === total - obstacles.length;
}

/**
 * 随机生成障碍物：
 * 1. 不与蛇初始位置重叠；
 * 2. flood fill 校验连通性，不连通就整批重新生成，最多重试 20 次；
 * 3. 20 次均失败则返回空数组（放弃障碍物，保证棋盘一定可玩）。
 * @param {number} count 障碍物数量
 * @param {Array<{x:number,y:number}>} snakeBody 蛇初始身体
 * @returns {Array<{x:number,y:number}>}
 */
export function generateObstacles(count, snakeBody) {
  const { COLS, ROWS } = CONFIG.GRID;
  if (count <= 0) return [];

  for (let attempt = 0; attempt < CONFIG.OBSTACLES.MAX_RETRIES; attempt++) {
    const taken = new Set(snakeBody.map((c) => key(c.x, c.y)));
    const obstacles = [];

    // 随机撒点（碰撞则换一格），guard 防御性限次
    let guard = count * 50;
    while (obstacles.length < count && guard-- > 0) {
      const x = Math.floor(Math.random() * COLS);
      const y = Math.floor(Math.random() * ROWS);
      const k = key(x, y);
      if (taken.has(k)) continue;
      taken.add(k);
      obstacles.push({ x, y });
    }

    if (isFullyConnected(obstacles, snakeBody[0])) return obstacles;
  }
  return []; // 兜底：宁可没有障碍物，也不给玩家一张死局地图
}
