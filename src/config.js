// ============================================================
// config.js -- 所有可调参数集中在此
// 规格要求：禁止在其他文件里写魔数；改这里立即生效。
// 阶段 1 仅包含骨架所需参数，后续阶段在此追加。
// ============================================================

export const CONFIG = {
  // 网格：所有游戏逻辑使用格子坐标（整数），渲染时才换算成像素
  GRID: {
    COLS: 24,
    ROWS: 24,
  },

  // 时间：固定时间步长主循环的参数（规格 2.2）
  // 每档提速的毫秒数因难度而异（见 DIFFICULTY），此处只放公共部分
  TIMING: {
    TICK_MS: 140,      // 每 tick 毫秒数（初始速度，普通难度）
    MAX_FRAME_DT: 250, // 单帧 dt 上限，防止切标签页回来后时间累加器爆炸
    MIN_TICK_MS: 60,   // 提速下限
    SPEEDUP_FOODS: 5,  // 每吃 N 个食物提速一档
  },

  // 难度（规格 3.2）：初始速度 / 障碍物数量 / 加速幅度
  DIFFICULTY: {
    casual: { label: '休闲', tickMs: 170, obstacles: 0, speedupMs: 4 },
    normal: { label: '普通', tickMs: 140, obstacles: 4, speedupMs: 6 },
    hard: { label: '困难', tickMs: 110, obstacles: 10, speedupMs: 8 },
  },

  // 障碍物
  OBSTACLES: {
    MAX_RETRIES: 20, // 连通性校验失败后的最大重试次数（规格 3.2）
  },

  // 计分与食物类型（规格 2.5）。
  // weight：特殊食物刷出时的类型权重；lifetimeMs：限时存在时长（仅金果）
  FOODS: {
    normal: { score: 10, weight: 70 },
    golden: { score: 50, weight: 12, lifetimeMs: 10000, blinkMs: 3000 },
    slow: { score: 10, weight: 10, slowBonusMs: 30, slowDurationMs: 8000 },
    phase: { score: 10, weight: 8, phaseDurationMs: 8000 },
    SPECIAL_SPAWN_CHANCE: 0.25, // 每次进食后刷特殊食物的概率
  },

  // 边界模式（规格 3.3）：classic 撞墙即死；wrap 从另一侧穿出
  BOUNDARY: {
    DEFAULT_MODE: 'classic',
  },

  // 输入（规格 3.4）
  INPUT: {
    SWIPE_THRESHOLD_PX: 24, // 触屏滑动判定阈值
  },

  // 音效参数（规格 5：Web Audio 合成，不加载文件）
  AUDIO: {
    EAT: { type: 'square', from: 440, to: null, duration: 0.06, volume: 0.14 },
    EAT_SPECIAL: { type: 'square', from: [660, 880], duration: 0.08, gap: 0.07, volume: 0.14 },
    DEATH: { type: 'sawtooth', from: 220, to: 80, duration: 0.4, volume: 0.18 },
    WIN: { type: 'triangle', from: [523.25, 659.25, 783.99], duration: 0.14, gap: 0.11, volume: 0.16 },
    TURN: { type: 'square', from: 1100, to: null, duration: 0.02, volume: 0.03 },
  },

  // 蛇的初始状态
  SNAKE: {
    INIT_LENGTH: 3,       // 初始长度（含头）
    INIT_DIRECTION: 'right', // 初始朝向
  },

  // 渲染相关颜色（画布内无法直接使用 CSS 变量，故集中放在配置里）
  RENDER: {
    BG_COLOR: '#0f1419',                        // 画布背景
    GRID_LINE_COLOR: 'rgba(255,255,255,0.04)', // 网格线（规格 4）
    SNAKE_HEAD_COLOR: [126, 240, 138],          // 蛇头颜色（RGB，亮）
    SNAKE_TAIL_COLOR: [46, 125, 58],            // 蛇尾颜色（RGB，暗）
    SNAKE_BODY_INSET: 0.12,  // 蛇身宽度相对格子的内缩比例
    SNAKE_HEAD_INSET: 0.06,  // 蛇头略大：更小的内缩
    SNAKE_RADIUS: 0.3,       // 圆角半径（相对格子的比例）
    EYE_SIDE: 0.17,          // 眼睛偏离头中心的侧向距离（比例）
    EYE_FORWARD: 0.12,       // 眼睛前移量（比例）
    EYE_RADIUS: 0.11,        // 眼白半径（比例）
    PUPIL_RADIUS: 0.05,      // 瞳孔半径（比例）
    PARTICLE_LIFE_MS: 300,   // 进食粒子寿命（规格 4：300ms 内消失）
    FOOD_COLORS: {
      normal: '#ff5252', // 普通食物：红色圆点
    },
    SPECIAL_COLORS: {
      golden: '#ffd54a', // 金果：金色（带脉冲光晕）
      slow: '#4da6ff',   // 减速：蓝色（带雪花感）
      phase: '#b388ff',  // 穿墙：紫色（带虚边）
    },
    GOLDEN_GLOW_COLOR: 'rgba(255, 213, 74, 0.22)', // 金果光晕
    FOOD_RADIUS: 0.3,        // 食物半径（相对格子的比例）
    OBSTACLE_COLOR: '#3a4450', // 障碍物
    // 死亡闪烁（规格 3.1）：红白交替 3 次、约 600ms 后再弹结算页
    DEATH_FLASH_MS: 600,
    DEATH_FLASH_INTERVAL: 100, // 每 100ms 切换一次红/白（3 个完整周期）
    DEATH_FLASH_COLOR_A: '#ffffff',
    DEATH_FLASH_COLOR_B: '#ff4d4d',
  },
};
