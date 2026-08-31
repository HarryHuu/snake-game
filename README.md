# 贪吃蛇

原生 HTML + CSS + JavaScript（ES Module）+ Canvas 2D 实现的贪吃蛇游戏。
**零第三方依赖**：不用 npm、不用框架、不用打包工具、不加载任何图片 / 音频文件（音效用 Web Audio API 实时合成）。

## 如何运行

**注意：不能直接双击 `index.html`。** 本项目按规格使用 ES Module（`<script type="module">`），
而浏览器出于 CORS 安全策略禁止 `file://` 协议加载模块脚本，直接双击会「界面能显示但所有按钮无反应」。

两种正确方式：

1. **双击 `启动游戏.command`**（推荐，macOS）：自动起本地服务器并打开浏览器；
   关闭弹出的终端窗口即停止服务。
2. 手动起服务器：

   ```bash
   python3 -m http.server 8000
   # 浏览器打开 http://localhost:8000
   ```

支持 Chrome / Safari / Firefox 最近两个大版本，桌面与移动端浏览器均可游玩。

## 如何跑测试

```bash
node --test            # 自动发现 tests/ 下全部用例（推荐）
# 或指定文件：
node --test tests/logic.test.mjs tests/features.test.mjs tests/storage.test.mjs
```

测试只覆盖纯逻辑层（`game.js` / `snake.js` / `food.js` / `board.js` / `storage.js`），
这些模块不引用 `window` / `document` / `canvas`，可在 Node 中直接 import。
不需要浏览器，也不安装任何测试框架（`node:test` + `node:assert` 内置）。

> 注：Node 25 下 `node --test tests/`（目录参数）不被识别，请用上面的写法。

## 玩法说明

| 操作 | 键盘 | 触屏 |
|---|---|---|
| 移动 | 方向键 / WASD | 画布上滑动（阈值 24px）或虚拟方向键 |
| 开始 / 暂停 / 继续 | 空格（菜单里也可回车） | 虚拟方向键中央 ⏸ 按钮 |
| 重开 | R | 结算页按钮 |
| 回主菜单 | Esc | 结算页按钮 |
| 音效开关 | M | 菜单里「音效」按钮 |

- **难度**三档：休闲（170ms / 无障碍 / 每食 -4ms）、普通（140ms / 4 障碍 / -6ms）、困难（110ms / 10 障碍 / -8ms）。障碍物经 flood fill 校验，保证不封死任何区域。
- **边界模式**：经典（撞墙即死）或穿墙（从对侧出现），主菜单选择。
- **食物**：
  - 普通（红）+10 分；
  - 金果（金，脉冲光晕）+50 分，10 秒后消失，最后 3 秒闪烁；
  - 减速果（蓝）+10 分，蛇减速 8 秒；
  - 穿墙果（紫，虚线环）+10 分，8 秒内可穿墙（无论边界模式）。
- 每吃 5 个食物提速一档，下限 60ms；蛇填满全部可通行格子即「完美通关」。
- 最高分按难度分别记录，刷新后保留（localStorage，隐私模式自动降级为内存）。

## 目录结构

```
/
├── index.html          # 页面骨架：HUD、画布、四个界面、虚拟方向键
├── style.css           # 配色（CSS 变量集中在顶部）与布局
├── README.md
├── SPEC.md             # 开发规格书
├── src/
│   ├── main.js         # 入口：装配各模块、事件分派、固定步长主循环
│   ├── config.js       # 全部可调参数（改完刷新即生效）
│   ├── game.js         # 纯逻辑：状态机 + 每 tick 推进（不碰 DOM/Canvas）
│   ├── snake.js        # 蛇的数据结构、转向校验、撞身判定
│   ├── food.js         # 食物生成（空格子采样，零重试）与类型
│   ├── board.js        # 障碍物生成 + flood fill 连通性校验 *
│   ├── input.js        # 键盘 + 触屏滑动 + 虚拟方向键，统一事件出口
│   ├── renderer.js     # 画布编排：DPR、背景、网格、食物、死亡闪烁
│   ├── snakeview.js    # 蛇身渲染：tick 间插值、链式连接、眼睛朝向 *
│   ├── particles.js    # 进食粒子特效 *
│   ├── audio.js        # Web Audio 合成音效
│   ├── storage.js      # localStorage 封装（异常兜底降级内存）
│   └── ui.js           # 菜单 / 暂停 / 结算 / 通关 / HUD 的 DOM 控制
└── tests/              # node --test 逻辑测试（无需浏览器）
```

带 `*` 的三个文件不在规格书的目录清单里：为保证「每个文件不超过 300 行」的硬约束，从 `game.js` / `renderer.js` 拆分而来，职责单一、无循环依赖。

## 如何调参

所有平衡性参数集中在 `src/config.js`，改完保存刷新页面即生效，无需动其他文件：

- `GRID`：网格大小（默认 24 × 24）；
- `TIMING`：初始 tick 毫秒、提速下限、每几个食物提速一档、帧 dt 上限；
- `DIFFICULTY`：各难度的初始速度 / 障碍物数量 / 提速幅度；
- `FOODS`：各类食物的分数、类型权重、金果存活时长、道具持续时间、特殊食物刷新概率；
- `INPUT`：触屏滑动判定阈值（px）;
- `AUDIO`：各音效的波形 / 频率 / 时长 / 音量；
- `RENDER`：配色、蛇身 / 眼睛比例、粒子寿命、死亡闪烁节奏。

## 架构说明

- `game.js` 及其依赖（`snake.js` / `food.js` / `board.js`）为**纯逻辑**，
  不引用 `window` / `document` / `canvas`，因此可以被 Node 直接测试；
- 渲染层（`renderer.js` / `snakeview.js` / `particles.js`）**只读**游戏状态，绝不修改；
- 主循环为 `requestAnimationFrame` + 时间累加器的固定时间步长（规格 2.2），
  渲染带 tick 间插值，蛇身平滑滑动；
- 输入经方向队列（最多缓存 2 个）+ 反向校验，快速连按不会掉头自杀。
