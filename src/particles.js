// ============================================================
// particles.js -- 进食粒子特效（纯 Canvas，由 renderer 持有）
// 规格 4：吃到食物时食物位置爆开一圈 8~12 个粒子，300ms 内消失。
// 坐标以格子为单位存储，画布 resize 后位置依然正确。
// ============================================================

import { CONFIG } from './config.js';

const { PARTICLE_LIFE_MS } = CONFIG.RENDER;

export class Particles {
  constructor() {
    this.items = []; // {x, y, vx, vy, age, color}，坐标为格子单位
  }

  /**
   * 在格子坐标 (gx,gy) 处爆开一圈粒子。
   * 随机方向、随机速度（2~5 格/秒）向外扩散。
   */
  spawnBurst(gx, gy, color) {
    const count = 8 + Math.floor(Math.random() * 5); // 8 ~ 12 个
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 3;
      this.items.push({
        x: gx + 0.5,
        y: gy + 0.5,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        color,
      });
    }
  }

  /**
   * 推进并绘制全部粒子：随时间扩散、减速、缩小、淡出，
   * 超过寿命（300ms）即移除。
   */
  step(dtMs, ctx, cell) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.age += dtMs;
      if (p.age >= PARTICLE_LIFE_MS) {
        this.items.splice(i, 1);
        continue;
      }
      p.x += p.vx * (dtMs / 1000);
      p.y += p.vy * (dtMs / 1000);
      p.vx *= 0.96;
      p.vy *= 0.96;

      const k = 1 - p.age / PARTICLE_LIFE_MS; // 1 -> 0
      ctx.globalAlpha = k;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x * cell, p.y * cell, Math.max(0.5, cell * 0.08 * k), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
