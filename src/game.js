// ============================================================
// game.js -- 纯逻辑：游戏状态机 + 每 tick 的推进
// 架构约束（规格 1）：本文件禁止引用 window / document / canvas，
// 以便在 Node 里被 tests/ 直接 import 测试。
// 状态机（规格 3.1）：MENU -> PLAYING <=> PAUSED -> GAME_OVER -> MENU / PLAYING
//                     PLAYING -> WIN（填满可通行格子，规格 3.5）
// ============================================================

import { Snake, isOpposite } from './snake.js';
import { Food } from './food.js';
import { generateObstacles } from './board.js';
import { CONFIG } from './config.js';

export const Phase = {
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAME_OVER: 'game-over',
  WIN: 'win',
};

const BOUNDARY_MODES = ['classic', 'wrap'];
const DIFFICULTIES = Object.keys(CONFIG.DIFFICULTY);

/** 两格是否重合 */
const sameCell = (a, b) => a.x === b.x && a.y === b.y;

export class Game {
  /**
   * @param {object} [options]
   * @param {string} [options.difficulty]    难度键：casual | normal | hard
   * @param {string} [options.boundaryMode]  边界模式：classic | wrap
   */
  constructor({ difficulty = 'normal', boundaryMode = CONFIG.BOUNDARY.DEFAULT_MODE } = {}) {
    this.difficulty = DIFFICULTIES.includes(difficulty) ? difficulty : 'normal';
    this.boundaryMode = BOUNDARY_MODES.includes(boundaryMode) ? boundaryMode : CONFIG.BOUNDARY.DEFAULT_MODE;
    this.reset(); // 初始停留在主菜单
  }

  /** 设置难度 / 边界模式（菜单选择时调用；非法值忽略；跨局保留） */
  setDifficulty(key) {
    if (DIFFICULTIES.includes(key)) this.difficulty = key;
  }

  setBoundaryMode(mode) {
    if (BOUNDARY_MODES.includes(mode)) this.boundaryMode = mode;
  }

  /** 当前难度定义（规格 3.2） */
  get diff() {
    return CONFIG.DIFFICULTY[this.difficulty];
  }

  /** 场上被占用的格子（蛇身 + 障碍物），供食物生成 */
  occupiedCells() {
    return this.snake.body.concat(this.obstacles);
  }

  /** 回到主菜单并重置一局数据（Esc / 游戏结束后返回菜单） */
  reset() {
    this.phase = Phase.MENU;
    this.snake = new Snake();
    this.food = new Food();

    // 难度决定初始速度、障碍物数量与加速幅度
    this.speedupMs = this.diff.speedupMs;
    this.baseTickMs = this.diff.tickMs;
    this.obstacles = generateObstacles(this.diff.obstacles, this.snake.body);

    // 开局食物（含障碍物占位）
    this.food.spawn(this.occupiedCells());

    this.deathReason = null;   // 死亡原因：'撞墙' / '撞到自己' / '撞障碍'
    this.tickCount = 0;
    this.score = 0;
    this.foodsEaten = 0;
    this.eatSeq = 0;           // 进食事件序号（每吃一次 +1，供渲染层检测）
    this.lastEat = null;       // 最近一次进食 {x,y,type}（供粒子特效定位）
    this.slowBonusMs = 0;      // 减速道具的临时加成
    this.slowUntilMs = null;   // 减速到期时刻（elapsedMs 计）
    this.phaseUntilMs = null;  // 穿墙道具到期时刻
    this.elapsedMs = 0;
    this.dirQueue = [];        // 方向队列（规格 2.3）：最多缓存 2 个
  }

  /** 从主菜单 / 结算界面开始（或重开）一局 */
  start() {
    this.reset();
    this.phase = Phase.PLAYING;
  }

  /** 暂停（仅游玩中可暂停） */
  pause() {
    if (this.phase === Phase.PLAYING) this.phase = Phase.PAUSED;
  }

  /** 恢复（仅暂停态可恢复） */
  resume() {
    if (this.phase === Phase.PAUSED) this.phase = Phase.PLAYING;
  }

  /** 当前每 tick 毫秒数 = 基础速度（随吃食物递减）+ 减速道具加成（限时） */
  get tickMs() {
    return this.baseTickMs + this.slowBonusMs;
  }

  /** 供渲染层只读的快照（规格 2.2：renderer.draw(game.state, t)） */
  get state() {
    return {
      phase: this.phase,
      snakeBody: this.snake.body,
      direction: this.snake.direction,
      deathReason: this.deathReason,
      foodPosition: this.food.position,
      specialFood: this.food.special,
      obstacles: this.obstacles,
      score: this.score,
      tickMs: this.tickMs,
      elapsedMs: this.elapsedMs,
    };
  }

  /**
   * 方向输入入队（规格 2.3）：队列最多 2 个；
   * 与队尾方向（队列空时为当前方向）相同或相反的输入直接丢弃。
   * @returns {boolean} 输入被接受（入队）返回 true，供转向音效判断
   */
  handleDirection(dir) {
    if (this.phase !== Phase.PLAYING) return false;
    if (this.dirQueue.length >= 2) return false;

    const ref = this.dirQueue[this.dirQueue.length - 1] ?? this.snake.direction;
    if (dir === ref || isOpposite(dir, ref)) return false;
    this.dirQueue.push(dir);
    return true;
  }

  /** 推进一个逻辑 tick（只有 PLAYING 状态有效） */
  tick() {
    if (this.phase !== Phase.PLAYING) return;

    // 每 tick 只消费一个缓存方向；snake.turn 内部再次校验反向
    if (this.dirQueue.length > 0) {
      this.snake.turn(this.dirQueue.shift());
    }

    // 道具到期：减速、穿墙（规格 2.5）
    if (this.slowUntilMs !== null && this.elapsedMs >= this.slowUntilMs) {
      this.slowBonusMs = 0;
      this.slowUntilMs = null;
    }
    if (this.phaseUntilMs !== null && this.elapsedMs >= this.phaseUntilMs) {
      this.phaseUntilMs = null;
    }
    // 金果到期消失
    this.food.expireSpecial(this.elapsedMs);

    this.tickCount++;
    this.elapsedMs += this.tickMs;
    let newHead = this.snake.nextHead();
    const { COLS, ROWS } = CONFIG.GRID;

    // 边界：吃穿墙道具期间视为 wrap（8 秒内可穿墙）
    const boundary = this.phaseUntilMs !== null ? 'wrap' : this.boundaryMode;
    if (boundary === 'wrap') {
      newHead = { x: (newHead.x + COLS) % COLS, y: (newHead.y + ROWS) % ROWS };
    } else if (newHead.x < 0 || newHead.x >= COLS || newHead.y < 0 || newHead.y >= ROWS) {
      this.die('撞墙'); // 经典模式：撞墙即死
      return;
    }

    // 撞障碍物（规格 3.2）
    if (this.obstacles.some((o) => sameCell(o, newHead))) {
      this.die('撞障碍');
      return;
    }

    // 是否吃到食物（先于撞身判定：吃到则尾格计入碰撞，规格 2.4）
    const willEatNormal = this.food.position !== null && sameCell(newHead, this.food.position);
    const willEatSpecial = this.food.special !== null && sameCell(newHead, this.food.special);
    const willEat = willEatNormal || willEatSpecial;

    if (this.snake.hitsBody(newHead, !willEat)) {
      this.die('撞到自己');
      return;
    }

    // 前进：吃到食物时不弹尾巴（长度 +1，且尾巴当帧不缩短）
    this.snake.advance(newHead, willEat);
    if (willEatNormal) {
      const eaten = this.food.position;
      this.food.position = null;
      this.onEat(eaten);
    }
    if (willEatSpecial) {
      const eaten = this.food.special;
      this.food.special = null;
      this.onEat(eaten);
    }
  }

  /** 进食结算：按类型加分 / 上效果、计速、通关判定、补充食物 */
  onEat(food) {
    const def = CONFIG.FOODS[food.type] ?? CONFIG.FOODS.normal;
    this.score += def.score;
    this.foodsEaten++;
    this.lastEat = { x: food.x, y: food.y, type: food.type }; // 粒子特效定位用
    this.eatSeq++;

    // 提速：每 N 个食物减 speedupMs（难度决定），下限 60ms（规格 2.2 / 3.2）
    const { SPEEDUP_FOODS, MIN_TICK_MS } = CONFIG.TIMING;
    if (this.foodsEaten % SPEEDUP_FOODS === 0) {
      this.baseTickMs = Math.max(MIN_TICK_MS, this.baseTickMs - this.speedupMs);
    }

    // 减速：tickMs 临时 +30，持续 8 秒
    if (def.slowBonusMs) {
      this.slowBonusMs = def.slowBonusMs;
      this.slowUntilMs = this.elapsedMs + def.slowDurationMs;
    }
    // 穿墙：8 秒内可穿墙（无论边界模式设置为何）
    if (def.phaseDurationMs) {
      this.phaseUntilMs = this.elapsedMs + def.phaseDurationMs;
    }

    // 通关判定（规格 3.5）：蛇填满全部可通行格子
    const freeCells = CONFIG.GRID.COLS * CONFIG.GRID.ROWS - this.obstacles.length;
    if (this.snake.body.length >= freeCells) {
      this.phase = Phase.WIN;
      this.food.position = null;
      this.food.special = null;
      return;
    }

    // 普通食物被吃后立即补充；无空格子同样触发通关
    if (this.food.position === null && !this.food.spawn(this.occupiedCells())) {
      this.phase = Phase.WIN;
      return;
    }

    // 按概率刷特殊食物（场上最多 1 个）
    if (this.food.special === null && Math.random() < CONFIG.FOODS.SPECIAL_SPAWN_CHANCE) {
      this.food.spawnSpecial(this.occupiedCells(), this.elapsedMs);
    }
  }

  /** 进入死亡状态并记录原因 */
  die(reason) {
    this.phase = Phase.GAME_OVER;
    this.deathReason = reason;
  }
}
