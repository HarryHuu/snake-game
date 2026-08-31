// ============================================================
// snake.js -- 蛇的数据结构与移动（纯数据模块，不碰 DOM/Canvas）
// ============================================================

import { CONFIG } from './config.js';

// 四个方向的单位向量
const VECTORS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

// 每个方向的反方向，用于转向校验（规格 2.3：反向输入必须被忽略）
const OPPOSITE = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

/** 合法方向列表（供输入层校验） */
export const DIRECTIONS = Object.keys(OPPOSITE);

/** 判断两个方向是否互为相反 */
export function isOpposite(a, b) {
  return OPPOSITE[a] === b;
}

export class Snake {
  /**
   * @param {object} [options]
   * @param {number} [options.length]    初始长度（含头）
   * @param {string} [options.direction] 初始朝向
   */
  constructor({
    length = CONFIG.SNAKE.INIT_LENGTH,
    direction = CONFIG.SNAKE.INIT_DIRECTION,
  } = {}) {
    this.reset(length, direction);
  }

  /** 重置为屏幕中央、水平向右的一小段蛇 */
  reset(length = CONFIG.SNAKE.INIT_LENGTH, direction = CONFIG.SNAKE.INIT_DIRECTION) {
    const headX = Math.floor(CONFIG.GRID.COLS / 2);
    const headY = Math.floor(CONFIG.GRID.ROWS / 2);

    // body[0] 是头，向左依次排列身体
    this.body = [];
    for (let i = 0; i < length; i++) {
      this.body.push({ x: headX - i, y: headY });
    }
    this.direction = direction;
  }

  /** 蛇头（格子坐标） */
  get head() {
    return this.body[0];
  }

  /**
   * 转向：与当前方向相同或相反的输入直接忽略。
   * 注意：完整的「方向队列」在阶段 6 实现，此处先做单步校验，
   * 保证阶段 1 不会出现瞬间掉头撞死自己的情况。
   */
  turn(dir) {
    if (dir === this.direction || dir === OPPOSITE[this.direction]) return;
    if (!VECTORS[dir]) return; // 未知方向，防御性忽略
    this.direction = dir;
  }

  /** 按当前方向计算下一格头位置（不修改状态；边界处理由 game.js 决定） */
  nextHead() {
    const v = VECTORS[this.direction];
    return { x: this.head.x + v.x, y: this.head.y + v.y };
  }

  /**
   * 判断某格是否会撞到蛇身。
   * 规则（规格 2.4）：尾巴最后一格本 tick 会移走（未吃食物时），
   * 撞上不算死 —— 故默认忽略最后一格；
   * 但吃到食物的 tick 尾巴不缩短，此时必须把尾格计入
   * （即 ignoreTail 传 false，撞到最后一格判定为死亡）。
   * @param {{x:number,y:number}} pos
   * @param {boolean} [ignoreTail=true] 是否忽略尾巴最后一格
   */
  hitsBody(pos, ignoreTail = true) {
    const end = this.body.length - (ignoreTail ? 1 : 0);
    for (let i = 0; i < end; i++) {
      const seg = this.body[i];
      if (seg.x === pos.x && seg.y === pos.y) return true;
    }
    return false;
  }

  /**
   * 前进一步：把已经由 game 校验过的 newHead 插到头部。
   * @param {{x:number,y:number}} newHead 新头位置
   * @param {boolean} grow 是否增长（吃到食物时不弹掉尾巴）
   */
  advance(newHead, grow = false) {
    this.body.unshift(newHead);
    if (!grow) this.body.pop();
  }
}
