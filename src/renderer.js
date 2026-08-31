// ============================================================
// renderer.js -- 只负责画：读 game 的状态，绝不修改它
// 职责：DPR 适配、背景、网格线、障碍物、食物、死亡闪烁，
// 并把蛇身绘制 / 插值委托给 SnakeView、粒子委托给 Particles。
// ============================================================

import { CONFIG } from './config.js';
import { Particles } from './particles.js';
import { SnakeView } from './snakeview.js';

const R = CONFIG.RENDER;

export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cssSize = 0; // 画布 CSS 尺寸（正方形边长，逻辑像素）
    this.cell = 0;    // 单个格子的边长（逻辑像素）
    this.dpr = 1;     // 设备像素比

    // 子模块：蛇身插值绘制、进食粒子
    this.snakeView = new SnakeView();
    this.particles = new Particles();
    this.lastNow = null; // 上一帧时间戳（performance.now）

    this.resize();
    // 窗口尺寸变化时重算画布（DPR 变化，如拖动到外接屏，也会触发）
    window.addEventListener('resize', () => this.resize());
  }

  /**
   * 高分屏适配（规格 4）：
   * 画布物理像素 = CSS 尺寸 × devicePixelRatio，
   * 绘制时通过 setTransform 把坐标系缩回 CSS 尺寸，Retina 屏不糊。
   */
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const size = Math.max(1, Math.floor(rect.width));
    this.dpr = window.devicePixelRatio || 1;
    this.cssSize = size;
    this.cell = size / CONFIG.GRID.COLS;
    this.canvas.width = Math.round(size * this.dpr);
    this.canvas.height = Math.round(size * this.dpr);
  }

  /**
   * 每帧绘制入口。
   * @param {object} state  game.state 的只读快照
   * @param {number} t      当前 tick 内的插值进度 [0,1)：蛇身平滑滑动
   * @param {number|null} deathElapsed 死亡后已过去的毫秒数（红白闪烁）
   */
  draw(state, t = 0, deathElapsed = null) {
    const { ctx } = this;
    const now = performance.now();
    const dt = this.lastNow === null ? 0 : Math.min(now - this.lastNow, 100);
    this.lastNow = now;

    // 每帧重置变换：先按 DPR 缩放，避免 resize 后残留旧变换
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.drawBackground();
    this.drawGridLines();
    this.drawObstacles(state.obstacles ?? []);
    this.drawFood(state.foodPosition);
    this.drawSpecialFood(state.specialFood, state.elapsedMs);

    // 死亡闪烁（规格 3.1）：600ms 内整条蛇红白交替，之后恢复正常配色
    let flashColor = null;
    if (deathElapsed !== null && deathElapsed < R.DEATH_FLASH_MS) {
      const toggle = Math.floor(deathElapsed / R.DEATH_FLASH_INTERVAL) % 2;
      flashColor = toggle === 0 ? R.DEATH_FLASH_COLOR_A : R.DEATH_FLASH_COLOR_B;
    }

    // 蛇身：插值 + 链式绘制 + 眼睛（规格 2.2 / 4）
    this.snakeView.syncBody(state.snakeBody);
    const positions = this.snakeView.positions(state.snakeBody, t);
    this.snakeView.draw(ctx, this.cell, positions, flashColor, state.direction);

    // 粒子在蛇之上绘制
    this.particles.step(dt, ctx, this.cell);
  }

  /** 进食粒子入口（转发给粒子系统，由 main.js 在检测到进食时调用） */
  spawnBurst(gx, gy, color) {
    this.particles.spawnBurst(gx, gy, color);
  }

  // ---------- 静态元素 ----------

  /** 背景填充 */
  drawBackground() {
    const { ctx } = this;
    ctx.fillStyle = R.BG_COLOR;
    ctx.fillRect(0, 0, this.cssSize, this.cssSize);
  }

  /** 极淡的网格线（规格 4：rgba(255,255,255,0.04)） */
  drawGridLines() {
    const { ctx, cell, cssSize } = this;
    const { COLS, ROWS } = CONFIG.GRID;
    ctx.strokeStyle = R.GRID_LINE_COLOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < COLS; c++) {
      const x = Math.round(c * cell) + 0.5; // +0.5 让 1px 线落在物理像素上
      ctx.moveTo(x, 0);
      ctx.lineTo(x, cssSize);
    }
    for (let r = 1; r < ROWS; r++) {
      const y = Math.round(r * cell) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(cssSize, y);
    }
    ctx.stroke();
  }

  /** 障碍物：暗灰色圆角方块（规格 3.2） */
  drawObstacles(obstacles) {
    const { ctx, cell } = this;
    ctx.fillStyle = R.OBSTACLE_COLOR;
    for (const o of obstacles) {
      const pad = cell * 0.08;
      ctx.beginPath();
      ctx.roundRect(o.x * cell + pad, o.y * cell + pad, cell - pad * 2, cell - pad * 2, cell * 0.2);
      ctx.fill();
    }
  }

  // ---------- 食物 ----------

  /** 食物：按类型取色（规格 2.5；普通=红） */
  drawFood(position) {
    if (!position) return; // 场上无食物
    const color = R.FOOD_COLORS[position.type ?? 'normal'] ?? R.FOOD_COLORS.normal;
    this.drawFoodCircle(position.x, position.y, color);
  }

  /**
   * 特殊食物：金果（金色 + 脉冲光晕）/ 减速（蓝色 + 雪花环）/ 穿墙（紫色 + 虚线环）。
   * 限时食物（金果）剩余 3 秒时开始闪烁（规格 2.5）。
   */
  drawSpecialFood(special, elapsedMs) {
    if (!special) return;
    const def = CONFIG.FOODS[special.type];

    // 到期前 3 秒闪烁：以游戏内时间 160ms 为周期交替显隐
    if (special.expiresAtMs !== null) {
      const remaining = special.expiresAtMs - elapsedMs;
      if (remaining <= 0) return;
      if (remaining < def.blinkMs && Math.floor(elapsedMs / 160) % 2 === 1) return;
    }

    const { ctx, cell } = this;
    const cx = (special.x + 0.5) * cell;
    const cy = (special.y + 0.5) * cell;
    const color = R.SPECIAL_COLORS[special.type];

    if (special.type === 'golden') {
      // 脉冲光晕：半径随时间正弦呼吸
      const pulse = 0.5 + 0.5 * Math.sin(elapsedMs / 180);
      ctx.fillStyle = R.GOLDEN_GLOW_COLOR;
      ctx.beginPath();
      ctx.arc(cx, cy, cell * (0.38 + 0.14 * pulse), 0, Math.PI * 2);
      ctx.fill();
      this.drawFoodCircle(special.x, special.y, color);
    } else if (special.type === 'slow') {
      this.drawFoodCircle(special.x, special.y, color);
      // 雪花感：内圈白色细环
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = Math.max(1, cell * 0.05);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.16, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // 穿墙：紫色圆点 + 虚线外环
      this.drawFoodCircle(special.x, special.y, color);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, cell * 0.05);
      ctx.setLineDash([cell * 0.12, cell * 0.1]);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]); // 恢复实线，避免影响其他绘制
    }
  }

  /** 画一个圆形食物（多类型共用） */
  drawFoodCircle(x, y, color) {
    const { ctx, cell } = this;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc((x + 0.5) * cell, (y + 0.5) * cell, cell * R.FOOD_RADIUS, 0, Math.PI * 2);
    ctx.fill();
  }
}
