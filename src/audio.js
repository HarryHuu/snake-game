// ============================================================
// audio.js -- Web Audio 合成音效（规格 5）
// 不加载任何音频文件，全部用振荡器实时合成。
// AudioContext 必须在首次用户交互后创建 / resume
//（浏览器自动播放策略），unlock() 由 main.js 在手势事件里调用。
// ============================================================

import { CONFIG } from './config.js';

const A = CONFIG.AUDIO;

export class AudioEngine {
  constructor() {
    this.ctx = null;     // 懒创建，首次用户交互时才有
    this.enabled = true; // 静音开关（由 storage 恢复）
  }

  /** 设置静音开关 */
  setEnabled(on) {
    this.enabled = !!on;
  }

  /**
   * 在用户手势（keydown / pointerdown）中调用：
   * 创建 AudioContext；已创建但被浏览器挂起时 resume。
   * 幂等，可重复调用。
   */
  unlock() {
    if (this.ctx === null) {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return; // 极老浏览器没有 Web Audio：静默放弃
      try {
        this.ctx = new Ctor();
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  /**
   * 播放一个音符。
   * @param {object} def { type, from, to, duration, volume, delay }
   *  - type：波形（square / sawtooth / triangle...）
   *  - from/to：起始 / 结束频率（Hz）；to 非空时做滑音
   *  - duration：时长（秒）；delay：相对当前的延迟（秒）
   */
  tone({ type, from, to = null, duration, volume = 0.12, delay = 0 }) {
    if (!this.enabled || this.ctx === null) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== null) {
      // 下行 / 上行滑音（指数插值，听感更自然）
      osc.frequency.exponentialRampToValueAtTime(to, t0 + duration);
    }
    // 音量包络：起音即峰值，指数收尾，避免结尾爆音
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  /** 播放一串上行音（吃特殊食物 / 通关琶音）：def.from 是频率数组 */
  sequence(def) {
    for (let i = 0; i < def.from.length; i++) {
      this.tone({ ...def, from: def.from[i], delay: i * def.gap });
    }
  }

  // ---------- 事件音（规格 5 的表格） ----------

  /** 吃普通食物：短促方波 440Hz，60ms */
  eatNormal() {
    this.tone(A.EAT);
  }

  /** 吃特殊食物：两段上行音 660 -> 880Hz */
  eatSpecial() {
    this.sequence(A.EAT_SPECIAL);
  }

  /** 死亡：锯齿波下行滑音 220 -> 80Hz，400ms */
  death() {
    this.tone(A.DEATH);
  }

  /** 通关：三音上行琶音（C5 -> E5 -> G5） */
  win() {
    this.sequence(A.WIN);
  }

  /** 转向：极轻的点击音（随静音开关一起关） */
  turn() {
    this.tone(A.TURN);
  }
}
