// ============================================================
// snakeview.js -- 蛇身渲染：tick 间插值、链式连接、眼睛朝向
// 由 renderer 持有；只读 game 传来的数据，不修改游戏状态。
// ============================================================

import { CONFIG } from './config.js';

const R = CONFIG.RENDER;

// 方向单位向量（渲染层自用，避免依赖 snake.js 内部结构）
const VECTORS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** 在两个 RGB 颜色之间线性插值，返回 'rgb(r,g,b)' 字符串 */
function lerpColor(c1, c2, t) {
  const r = Math.round(c1[0] + (c2[0] - c1[0]) * t);
  const g = Math.round(c1[1] + (c2[1] - c1[1]) * t);
  const b = Math.round(c1[2] + (c2[2] - c1[2]) * t);
  return `rgb(${r},${g},${b})`;
}

export class SnakeView {
  constructor() {
    this.prevBody = null; // 上一 tick 的蛇身快照（格子坐标副本）
    this.snapBody = null; // 本 tick 的蛇身快照
  }

  /**
   * 检测逻辑 tick 前进：头部位置或长度变化时，
   * 把上一份快照存为 prevBody，再重新拷贝当前快照。
   * 暂停 / 死亡 / 菜单时 body 不变，快照不动。
   */
  syncBody(body) {
    const snap = this.snapBody;
    const changed = snap === null
      || snap.length !== body.length
      || snap[0].x !== body[0].x
      || snap[0].y !== body[0].y;
    if (changed) {
      this.prevBody = snap;
      this.snapBody = body.map((c) => ({ x: c.x, y: c.y }));
    }
  }

  /**
   * 计算每一节的插值位置（格子坐标，可为小数）：
   * 第 i 节从 prevBody[i] 滑向 body[i]（body 数组每 tick 整体位移一格，
   * 因此逐下标插值即可得到整条蛇的平滑前移，规格 2.2）。
   * 穿墙 / 重开造成的跨板跳变（距离 > 1.5 格）直接吸附不插值。
   */
  positions(body, t) {
    const prev = this.prevBody;
    return body.map((curr, i) => {
      const from = prev !== null && prev[i] !== undefined ? prev[i] : curr;
      if (Math.abs(from.x - curr.x) > 1.5 || Math.abs(from.y - curr.y) > 1.5) {
        return { x: curr.x, y: curr.y }; // 跳变：穿墙 / 重开
      }
      return { x: from.x + (curr.x - from.x) * t, y: from.y + (curr.y - from.y) * t };
    });
  }

  /**
   * 蛇身（规格 4）：
   * - 用「圆头粗线」把相邻两节中心连起来，转弯处天然无缺口；
   * - 颜色从头（亮）到尾（暗）渐变，从尾往头绘制让头部覆盖在上；
   * - 蛇头是略大的圆角方块，带两颗朝向移动方向的眼睛。
   * positions 为插值后的格子坐标（可为小数）。
   */
  draw(ctx, cell, positions, flashColor, direction) {
    const last = positions.length - 1;
    const bodyWidth = cell * (1 - R.SNAKE_BODY_INSET * 2);

    ctx.lineCap = 'round';
    ctx.lineWidth = bodyWidth;
    for (let i = last - 1; i >= 0; i--) {
      const a = positions[i];
      const b = positions[i + 1];
      // 穿墙跳变的两节之间不画连接线
      if (Math.abs(a.x - b.x) > 1.5 || Math.abs(a.y - b.y) > 1.5) continue;
      ctx.strokeStyle = flashColor ?? lerpColor(R.SNAKE_HEAD_COLOR, R.SNAKE_TAIL_COLOR, (i + 0.5) / last);
      ctx.beginPath();
      ctx.moveTo((a.x + 0.5) * cell, (a.y + 0.5) * cell);
      ctx.lineTo((b.x + 0.5) * cell, (b.y + 0.5) * cell);
      ctx.stroke();
    }

    // 蛇头：略大的圆角方块
    const head = positions[0];
    const pad = cell * R.SNAKE_HEAD_INSET;
    ctx.fillStyle = flashColor ?? lerpColor(R.SNAKE_HEAD_COLOR, R.SNAKE_TAIL_COLOR, 0);
    ctx.beginPath();
    ctx.roundRect(head.x * cell + pad, head.y * cell + pad, cell - pad * 2, cell - pad * 2, cell * R.SNAKE_RADIUS);
    ctx.fill();

    // 眼睛：两颗，朝向当前移动方向
    this.drawEyes(ctx, cell, head, direction);
  }

  /** 蛇头的两颗眼睛（白眼珠 + 深色瞳孔，瞳孔向移动方向偏移） */
  drawEyes(ctx, cell, head, direction) {
    const v = VECTORS[direction] ?? VECTORS.right;
    const px = -v.y; // 与移动方向垂直
    const py = v.x;
    const cx = (head.x + 0.5) * cell;
    const cy = (head.y + 0.5) * cell;

    for (const side of [-1, 1]) {
      const ex = cx + v.x * cell * R.EYE_FORWARD + px * cell * R.EYE_SIDE * side;
      const ey = cy + v.y * cell * R.EYE_FORWARD + py * cell * R.EYE_SIDE * side;
      // 眼白
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, ey, cell * R.EYE_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      // 瞳孔（向移动方向多偏一点）
      ctx.fillStyle = '#10161c';
      ctx.beginPath();
      ctx.arc(ex + v.x * cell * 0.03, ey + v.y * cell * 0.03, cell * R.PUPIL_RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
