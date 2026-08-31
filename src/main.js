// ============================================================
// main.js -- 入口：装配各模块、启动固定时间步长主循环
// 输入统一走 input.js（键盘 / 触屏滑动 / 虚拟方向键），
// 本文件只把语义事件映射到 game / audio / storage / ui。
// ============================================================

import { Game, Phase } from './game.js';
import { Renderer } from './renderer.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { Storage } from './storage.js';
import { CONFIG } from './config.js';

const { MAX_FRAME_DT } = CONFIG.TIMING;
const { DEATH_FLASH_MS } = CONFIG.RENDER;

// ---------- 装配 ----------
const game = new Game(); // 初始在 MENU
const canvas = document.getElementById('game-canvas');
const renderer = new Renderer(canvas);

const storage = new Storage();
const audio = new AudioEngine();

// 恢复上次的难度 / 边界模式 / 音效开关（规格 3.6）
game.setDifficulty(storage.getLastDifficulty());
game.setBoundaryMode(storage.getBoundaryMode());
audio.setEnabled(storage.getSoundEnabled());

const ui = new UI({
  settings: { difficulty: game.difficulty, boundaryMode: game.boundaryMode },
  onStart: () => game.start(),
  onResume: () => game.resume(),
  onRestart: () => game.start(),
  onQuitToMenu: () => game.reset(),
  onSetDifficulty: (v) => {
    game.setDifficulty(v);
    storage.setLastDifficulty(v);
    ui.setBest(storage.getHighScore(v)); // HUD 最高分跟随难度切换
  },
  onSetBoundary: (v) => {
    game.setBoundaryMode(v);
    storage.setBoundaryMode(v);
  },
  onToggleSound: () => toggleSound(),
});
ui.setBest(storage.getHighScore(game.difficulty));
ui.setSoundLabel(storage.getSoundEnabled());

/** 音效开关（菜单按钮 / M 键），状态持久化（规格 5） */
function toggleSound() {
  const next = !storage.getSoundEnabled();
  storage.setSoundEnabled(next);
  audio.setEnabled(next);
  ui.setSoundLabel(next);
}

// ---------- 输入（规格 3.4：键盘 / 触屏滑动 / 虚拟方向键） ----------
new Input({
  canvas,
  dpadEl: document.getElementById('dpad'),
  onDirection: (dir) => {
    if (game.handleDirection(dir)) audio.turn(); // 有效转向才响（极轻点击音）
  },
  onAction: handleAction,
});

/** 功能输入按当前阶段分派 */
function handleAction(name) {
  switch (name) {
    case 'space':
    case 'enter':
      if (game.phase === Phase.MENU) game.start();
      else if (name === 'space') {
        if (game.phase === Phase.PLAYING) game.pause();
        else if (game.phase === Phase.PAUSED) game.resume();
      }
      break;
    case 'pause': // 虚拟方向键中央的暂停按钮（触屏没有空格键）
      if (game.phase === Phase.PLAYING) game.pause();
      else if (game.phase === Phase.PAUSED) game.resume();
      break;
    case 'restart':
      // 结算页 / 通关页 / 暂停中均可；游玩中按 R 不重置（防误触）
      if (game.phase === Phase.GAME_OVER || game.phase === Phase.WIN || game.phase === Phase.PAUSED) {
        game.start();
      }
      break;
    case 'menu':
      if (game.phase === Phase.PAUSED || game.phase === Phase.GAME_OVER || game.phase === Phase.WIN) {
        game.reset();
      }
      break;
    case 'sound':
      toggleSound();
      break;
  }
}

// ---------- 音频解锁（规格 5：AudioContext 必须在首次用户交互后创建） ----------
// 幂等：第一次手势创建，之后被浏览器挂起时 resume
document.addEventListener('keydown', () => audio.unlock());
document.addEventListener('pointerdown', () => audio.unlock());

// 失焦自动暂停（规格 3.1）：切换标签页 / 点出窗口即暂停
window.addEventListener('blur', () => game.pause());

// ---------- 结算记录 ----------
/** 死亡 / 通关时更新分难度最高分并标记是否破纪录 */
function endGameRecord() {
  const best = storage.getHighScore(game.difficulty);
  const isRecord = game.score > best;
  if (isRecord) {
    storage.setHighScore(game.difficulty, game.score);
    ui.setBest(game.score);
  }
  ui.setLastRecord(isRecord);
}

// ---------- 主循环（规格 2.2） ----------
// 不用 setInterval（速度会漂移）；dt 钳制防止切标签页回来瞬移。
// tickMs 由 game 持有：吃到食物后会变小（提速），循环每帧读取最新值。
// 只有 PLAYING 状态才累积时间步长，暂停 / 菜单 / 结束时清零累加器
//（否则恢复游戏的一瞬间会连补多个 tick）。
let acc = 0;
let last = performance.now();
let prevPhase = game.phase; // 用于检测「死亡瞬间」以启动闪烁计时
let deathElapsed = null;    // 死亡后已过去的毫秒数；null 表示未在死亡闪烁中
let lastEatSeq = 0;         // 上次已生成粒子 / 播放音效的进食序号

/** 吃到食物时按类型取粒子颜色 */
function particleColor(type) {
  if (type === 'normal') return CONFIG.RENDER.FOOD_COLORS.normal;
  return CONFIG.RENDER.SPECIAL_COLORS[type] ?? CONFIG.RENDER.FOOD_COLORS.normal;
}

function frame(now) {
  let dt = now - last;
  last = now;
  dt = Math.min(dt, MAX_FRAME_DT);

  // 阶段切换检测
  if (game.phase !== prevPhase) {
    if (game.phase === Phase.GAME_OVER) {
      deathElapsed = 0;
      audio.death(); // 锯齿波下行滑音
      endGameRecord();
    }
    if (game.phase === Phase.WIN) {
      audio.win(); // 三音上行琶音
      endGameRecord();
    }
    // 新开局（从菜单 / 结算 / 通关进入）计一局
    if (game.phase === Phase.PLAYING
      && [Phase.MENU, Phase.GAME_OVER, Phase.WIN].includes(prevPhase)) {
      storage.incrementTotalGames();
    }
    if (prevPhase === Phase.GAME_OVER) deathElapsed = null; // 重开 / 回菜单
    if (game.phase === Phase.MENU) lastEatSeq = game.eatSeq; // 重开局不补粒子
    prevPhase = game.phase;
  }
  if (deathElapsed !== null) deathElapsed += dt;

  // 固定时间步长推进（仅游玩中）
  if (game.phase === Phase.PLAYING) {
    acc += dt;
    while (acc >= game.tickMs) {
      game.tick();
      acc -= game.tickMs;
    }
  } else {
    acc = 0;
  }

  // 进食：粒子特效 + 音效（普通=短促方波，特殊=两段上行，规格 4 / 5）
  if (game.eatSeq !== lastEatSeq && game.lastEat !== null) {
    lastEatSeq = game.eatSeq;
    renderer.spawnBurst(game.lastEat.x, game.lastEat.y, particleColor(game.lastEat.type));
    if (game.lastEat.type === 'normal') audio.eatNormal();
    else audio.eatSpecial();
  }

  // 第二参数为 tick 内插值进度，蛇身在两个 tick 之间平滑滑动（规格 2.2）
  renderer.draw(game.state, acc / game.tickMs, deathElapsed);

  // 死亡闪烁播完（600ms）才显示结算页（规格 3.1）
  const overReady = deathElapsed !== null && deathElapsed >= DEATH_FLASH_MS;
  ui.sync(game.state, overReady);

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
