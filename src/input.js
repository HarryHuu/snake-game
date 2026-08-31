// ============================================================
// input.js -- 键盘 + 触屏滑动 + 虚拟方向键，输出统一事件（规格 3.4）
// 所有输入归一为两类回调，main.js 只消费语义、不关心来源：
//   onDirection(dir)：方向输入（up / down / left / right）
//   onAction(name)  ：功能输入（space / enter / restart / menu / sound / pause）
// ============================================================

import { CONFIG } from './config.js';

// 键码 -> 方向（方向键与 WASD 走同一条路径）
const KEY_TO_DIR = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

// 键码 -> 功能动作
const KEY_TO_ACTION = {
  Space: 'space',   // 开始 / 暂停 / 继续（按当前阶段分派）
  Enter: 'enter',   // 菜单里开始
  KeyR: 'restart',  // 重开
  Escape: 'menu',   // 回主菜单
  KeyM: 'sound',    // 音效开关
};

export class Input {
  /**
   * @param {object} options
   * @param {HTMLCanvasElement} options.canvas      滑动手势挂在画布上
   * @param {HTMLElement} options.dpadEl            虚拟方向键容器
   * @param {(dir: string) => void} options.onDirection
   * @param {(name: string) => void} options.onAction
   */
  constructor({ canvas, dpadEl, onDirection, onAction }) {
    this.canvas = canvas;
    this.dpadEl = dpadEl;
    this.onDirection = onDirection;
    this.onAction = onAction;

    this.attachKeyboard();
    this.attachSwipe();
    this.setupDpad();
  }

  /** 键盘：方向 + 功能键；方向键 / 空格 / 回车阻止默认行为（防滚动、防误触聚焦按钮） */
  attachKeyboard() {
    document.addEventListener('keydown', (e) => {
      const dir = KEY_TO_DIR[e.code];
      if (dir) {
        e.preventDefault(); // 规格 3.4：阻止方向键滚动页面
        this.onDirection(dir);
        return;
      }
      const action = KEY_TO_ACTION[e.code];
      if (action) {
        // 空格 / 回车不触发「聚焦中的按钮」，避免误点开始/重开
        if (action === 'space' || action === 'enter') e.preventDefault();
        this.onAction(action);
      }
    });
  }

  /**
   * 触屏滑动（挂在画布上）：位移超过阈值（默认 24px）判定一次转向；
   * 触发后把起点重置为当前手指位置，不抬手也能连续多次转向。
   */
  attachSwipe() {
    const threshold = CONFIG.INPUT.SWIPE_THRESHOLD_PX;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    this.canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length > 0) {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        tracking = true;
      }
    }, { passive: true });

    this.canvas.addEventListener('touchmove', (e) => {
      e.preventDefault(); // 画布上禁止页面滚动（配合 CSS touch-action: none）
      if (!tracking || e.touches.length === 0) return;

      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

      // 位移较大的轴决定方向
      const dir = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? 'right' : 'left')
        : (dy > 0 ? 'down' : 'up');
      this.onDirection(dir);

      // 重置起点，支持连续滑动转向
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }, { passive: false });

    this.canvas.addEventListener('touchend', () => {
      tracking = false;
    }, { passive: true });
  }

  /** 虚拟方向键：仅触屏设备显示（matchMedia 判断粗指针），按下立即触发 */
  setupDpad() {
    if (window.matchMedia('(pointer: coarse)').matches) {
      this.dpadEl.classList.add('visible');
    }

    for (const btn of this.dpadEl.querySelectorAll('button')) {
      // pointerdown 比 click 响应更快，且天然兼容鼠标 / 触屏 / 笔
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (btn.dataset.dir) this.onDirection(btn.dataset.dir);
        else if (btn.dataset.action) this.onAction(btn.dataset.action);
      });
      // 防止 iOS 双击缩放 / 长按选中
      btn.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }
}
