// ============================================================
// food.js -- 食物生成与类型（纯逻辑，不碰 DOM/Canvas）
// 生成算法（规格 2.5）：收集所有空格子再随机取一个。
// 禁止「随机 + 碰撞则重试」--蛇很长时空格极少时重试会卡死浏览器。
// 场上恒最多 1 个普通食物（position）+ 1 个特殊食物（special）。
// ============================================================

import { CONFIG } from './config.js';

/** 把格子坐标序列转成 "x,y" 键的 Set，用于 O(1) 占用查询 */
function toKeySet(cells) {
  const set = new Set();
  for (const c of cells) set.add(`${c.x},${c.y}`);
  return set;
}

/** 收集全部空格子（一次性遍历，供随机取样） */
function collectEmpty(occupied) {
  const occupiedSet = toKeySet(occupied);
  const empty = [];
  for (let y = 0; y < CONFIG.GRID.ROWS; y++) {
    for (let x = 0; x < CONFIG.GRID.COLS; x++) {
      if (!occupiedSet.has(`${x},${y}`)) empty.push({ x, y });
    }
  }
  return empty;
}

/** 按权重随机挑选特殊食物类型（金果 / 减速 / 穿墙） */
function pickSpecialType() {
  const types = ['golden', 'slow', 'phase'];
  const total = types.reduce((sum, t) => sum + CONFIG.FOODS[t].weight, 0);
  let roll = Math.random() * total;
  for (const t of types) {
    roll -= CONFIG.FOODS[t].weight;
    if (roll <= 0) return t;
  }
  return 'golden';
}

export class Food {
  constructor() {
    this.position = null; // 普通食物 {x,y,type:'normal'}；null 表示场上没有
    this.special = null; // 特殊食物 {x,y,type,expiresAtMs}；最多 1 个
  }

  /**
   * 生成普通食物：在所有空格子中随机取一个。
   * @param {Array<{x:number,y:number}>} occupied 已被占据的格子（蛇身 + 障碍物）
   * @returns {boolean} 无空格子返回 false（触发通关）
   */
  spawn(occupied) {
    const empty = collectEmpty(occupied);
    if (empty.length === 0) {
      this.position = null;
      return false;
    }
    const pick = empty[Math.floor(Math.random() * empty.length)];
    this.position = { x: pick.x, y: pick.y, type: 'normal' };
    return true;
  }

  /**
   * 生成特殊食物（无条件生成；是否要生成由 game 掷概率决定）。
   * 仅金果限时（lifetimeMs），减速 / 穿墙被吃前一直在场。
   * @param {Array<{x:number,y:number}>} occupied
   * @param {number} nowMs 当前游戏内时间（elapsedMs），用于计算到期时刻
   * @returns {boolean}
   */
  spawnSpecial(occupied, nowMs) {
    if (this.special) return false; // 场上最多 1 个特殊食物
    const empty = collectEmpty(occupied);
    if (empty.length === 0) return false;

    const type = pickSpecialType();
    const def = CONFIG.FOODS[type];
    const pick = empty[Math.floor(Math.random() * empty.length)];
    this.special = {
      x: pick.x,
      y: pick.y,
      type,
      expiresAtMs: def.lifetimeMs ? nowMs + def.lifetimeMs : null,
    };
    return true;
  }

  /** 限时食物（金果）到期消失；每 tick 开头由 game 调用 */
  expireSpecial(nowMs) {
    if (this.special !== null
      && this.special.expiresAtMs !== null
      && nowMs >= this.special.expiresAtMs) {
      this.special = null;
    }
  }
}
