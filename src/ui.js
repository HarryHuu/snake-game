// ============================================================
// ui.js -- 开始页 / 暂停页 / 结束页 / 通关页 / HUD 的 DOM 控制
// 只做显隐与文本更新，不含游戏逻辑；
// 每帧由 main.js 调用 sync()，内部有缓存、值不变不碰 DOM。
// 最高分等持久化数据由 main.js 通过 setter 注入，UI 不碰 storage。
// ============================================================

import { Phase } from './game.js';

/** 把毫秒格式化为 m:ss */
function formatTime(ms) {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

export class UI {
  /**
   * @param {object} handlers 回调：onStart / onResume / onRestart / onQuitToMenu
   *                          onSetDifficulty(v) / onSetBoundary(v) / onToggleSound()
   * handlers.settings：菜单选择器的初始值 { difficulty, boundaryMode }
   */
  constructor(handlers) {
    this.handlers = handlers;

    this.el = {
      screens: {
        [Phase.MENU]: document.getElementById('screen-menu'),
        [Phase.PAUSED]: document.getElementById('screen-pause'),
        [Phase.GAME_OVER]: document.getElementById('screen-over'),
        [Phase.WIN]: document.getElementById('screen-win'),
      },
      hudScore: document.getElementById('hud-score'),
      hudBest: document.getElementById('hud-best'),
      hudLength: document.getElementById('hud-length'),
      hudTime: document.getElementById('hud-time'),
      overScore: document.getElementById('over-score'),
      overReason: document.getElementById('over-reason'),
      overRecord: document.getElementById('over-record'),
      winScore: document.getElementById('win-score'),
      winTime: document.getElementById('win-time'),
      winRecord: document.getElementById('win-record'),
      btnSound: document.getElementById('btn-sound'),
      menuBest: document.getElementById('menu-best'),
    };

    this.best = 0; // 当前难度的最高分（由 main.js 从 storage 注入并更新）

    // 缓存：值不变不更新 DOM
    this.cache = { screen: null, score: -1, best: -1, length: -1, time: -1 };

    this.bindEvents();
  }

  /** 绑定按钮、点击恢复与菜单选择器 */
  bindEvents() {
    const h = this.handlers;
    document.getElementById('btn-start').addEventListener('click', () => h.onStart());
    document.getElementById('btn-resume').addEventListener('click', () => h.onResume());
    this.el.btnSound.addEventListener('click', () => h.onToggleSound());

    const over = this.el.screens[Phase.GAME_OVER];
    over.querySelector('#btn-restart').addEventListener('click', () => h.onRestart());
    over.querySelector('#btn-menu').addEventListener('click', () => h.onQuitToMenu());

    const win = this.el.screens[Phase.WIN];
    win.querySelector('#btn-win-restart').addEventListener('click', () => h.onRestart());
    win.querySelector('#btn-win-menu').addEventListener('click', () => h.onQuitToMenu());

    // 规格 3.1：暂停页「按空格或点击恢复」-- 点暂停遮罩任意处恢复
    this.el.screens[Phase.PAUSED].addEventListener('click', () => h.onResume());

    // 菜单：难度与边界模式选择（规格 3.2 / 3.3）
    this.setupSeg(document.getElementById('seg-difficulty'), h.settings.difficulty, h.onSetDifficulty);
    this.setupSeg(document.getElementById('seg-boundary'), h.settings.boundaryMode, h.onSetBoundary);
  }

  /**
   * 通用分段选择器：单选按钮组，选中项高亮，点击回调。
   */
  setupSeg(segEl, initialValue, onChange) {
    const buttons = Array.from(segEl.querySelectorAll('button'));
    const setActive = (value) => {
      buttons.forEach((b) => b.classList.toggle('active', b.dataset.value === value));
    };
    setActive(initialValue);
    buttons.forEach((b) => {
      b.addEventListener('click', () => {
        setActive(b.dataset.value);
        onChange(b.dataset.value);
      });
    });
  }

  /** 设置当前难度的最高分（HUD + 菜单展示；破纪录时由 main.js 更新） */
  setBest(v) {
    this.best = v;
    this.el.menuBest.textContent = v;
  }

  /** 更新音效开关按钮的文字（M 键 / 菜单按钮共用） */
  setSoundLabel(enabled) {
    this.el.btnSound.textContent = enabled ? '音效：开' : '音效：关';
  }

  /** 记录最近一次是否破纪录，供结算页使用 */
  setLastRecord(isRecord) {
    this.lastIsRecord = isRecord;
  }

  /**
   * 每帧同步：根据游戏阶段切换界面 + 更新 HUD。
   * @param {object} state game.state 只读快照
   * @param {boolean} overReady 死亡闪烁是否已播完（播完才弹结算页）
   */
  sync(state, overReady) {
    this.syncScreens(state, overReady);
    this.syncHud(state);
  }

  /** 界面切换：同一时刻最多显示一个屏 */
  syncScreens(state, overReady) {
    let current = null;
    if (state.phase === Phase.MENU) {
      current = Phase.MENU;
    } else if (state.phase === Phase.PAUSED) {
      current = Phase.PAUSED;
    } else if (state.phase === Phase.GAME_OVER && overReady) {
      current = Phase.GAME_OVER; // 闪烁期间不显示（overReady=false -> null）
    } else if (state.phase === Phase.WIN) {
      current = Phase.WIN;
    }

    if (current !== this.cache.screen) {
      for (const [phase, el] of Object.entries(this.el.screens)) {
        el.classList.toggle('hidden', phase !== current);
      }
      if (current === Phase.GAME_OVER) this.fillOverScreen(state);
      if (current === Phase.WIN) this.fillWinScreen(state);
      this.cache.screen = current;
    }
  }

  /** 填充结算页内容（本局分数 / 是否破纪录 / 死亡原因） */
  fillOverScreen(state) {
    this.el.overScore.textContent = state.score;
    this.el.overReason.textContent = `死亡原因：${state.deathReason}`;
    this.el.overRecord.classList.toggle('hidden', !this.lastIsRecord);
  }

  /** 填充通关页内容（规格 3.5：完美通关 + 记录用时） */
  fillWinScreen(state) {
    this.el.winScore.textContent = state.score;
    this.el.winTime.textContent = `用时 ${formatTime(state.elapsedMs)}`;
    this.el.winRecord.classList.toggle('hidden', !this.lastIsRecord);
  }

  /** HUD：当前分数 / 最高分 / 长度 / 已用时（规格 3.1） */
  syncHud(state) {
    if (state.score !== this.cache.score) {
      this.el.hudScore.textContent = state.score;
      this.cache.score = state.score;
    }
    if (this.best !== this.cache.best) {
      this.el.hudBest.textContent = this.best;
      this.cache.best = this.best;
    }
    const length = state.snakeBody.length;
    if (length !== this.cache.length) {
      this.el.hudLength.textContent = length;
      this.cache.length = length;
    }
    // 已用时按整秒更新即可
    const time = Math.floor(state.elapsedMs / 1000);
    if (time !== this.cache.time) {
      this.el.hudTime.textContent = formatTime(state.elapsedMs);
      this.cache.time = time;
    }
  }
}
