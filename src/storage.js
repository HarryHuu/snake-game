// ============================================================
// storage.js -- localStorage 封装（规格 3.6）
// 所有 localStorage 访问都包在 try/catch 里：
// 隐私模式 / 存储被禁 / 配额写满时抛异常 -> 降级为内存变量，
// 游戏照常运行。Node 环境下（跑测试）也自动走内存。
// ============================================================

import { CONFIG } from './config.js';

const DIFFICULTIES = Object.keys(CONFIG.DIFFICULTY);
const BOUNDARY_MODES = ['classic', 'wrap'];

// 存储键名（规格 3.6）
const KEY = {
  HIGH_SCORE: 'highScore',
  LAST_DIFFICULTY: 'lastDifficulty',
  BOUNDARY_MODE: 'boundaryMode',
  SOUND_ENABLED: 'soundEnabled',
  TOTAL_GAMES: 'totalGames',
};

/** 探测 localStorage 是否可用（不可用则全程走内存） */
function detectAvailable() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const probe = '__snake_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false; // 隐私模式等：访问即抛异常
  }
}

export class Storage {
  constructor() {
    this.memory = {};     // 降级内存存储
    this.available = detectAvailable();
  }

  /** 读原始值（JSON 反序列化）；损坏数据视为不存在 */
  read(key, fallback) {
    try {
      const raw = this.available ? window.localStorage.getItem(key) : null;
      if (raw !== null) return JSON.parse(raw);
    } catch {
      // JSON 损坏或读取异常：走内存
    }
    return key in this.memory ? this.memory[key] : fallback;
  }

  /** 写原始值（JSON 序列化）；localStorage 写失败也保底在内存里 */
  write(key, value) {
    this.memory[key] = value;
    if (this.available) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // 隐私模式写满等：静默降级
      }
    }
  }

  // ---------- 领域接口（规格 3.6） ----------

  /** 分难度最高分：{ casual, normal, hard } */
  getHighScores() {
    const saved = this.read(KEY.HIGH_SCORE, {});
    const scores = {};
    for (const d of DIFFICULTIES) {
      scores[d] = Number(saved[d]) || 0;
    }
    return scores;
  }

  getHighScore(difficulty) {
    return this.getHighScores()[difficulty] ?? 0;
  }

  /** 只升不降地记录某难度的最高分 */
  setHighScore(difficulty, score) {
    if (!DIFFICULTIES.includes(difficulty)) return;
    const scores = this.getHighScores();
    if (score > (scores[difficulty] ?? 0)) {
      scores[difficulty] = score;
      this.write(KEY.HIGH_SCORE, scores);
    }
  }

  getLastDifficulty() {
    const v = this.read(KEY.LAST_DIFFICULTY, 'normal');
    return DIFFICULTIES.includes(v) ? v : 'normal';
  }

  setLastDifficulty(v) {
    if (DIFFICULTIES.includes(v)) this.write(KEY.LAST_DIFFICULTY, v);
  }

  getBoundaryMode() {
    const v = this.read(KEY.BOUNDARY_MODE, CONFIG.BOUNDARY.DEFAULT_MODE);
    return BOUNDARY_MODES.includes(v) ? v : CONFIG.BOUNDARY.DEFAULT_MODE;
  }

  setBoundaryMode(v) {
    if (BOUNDARY_MODES.includes(v)) this.write(KEY.BOUNDARY_MODE, v);
  }

  getSoundEnabled() {
    return this.read(KEY.SOUND_ENABLED, true) !== false;
  }

  setSoundEnabled(v) {
    this.write(KEY.SOUND_ENABLED, !!v);
  }

  getTotalGames() {
    return Number(this.read(KEY.TOTAL_GAMES, 0)) || 0;
  }

  incrementTotalGames() {
    this.write(KEY.TOTAL_GAMES, this.getTotalGames() + 1);
  }
}
