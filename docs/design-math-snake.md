# 算术贪吃蛇 · 游戏设计文档

> 面向 6-7 岁儿童的一年级数学浏览器小游戏。canvas 贪吃蛇改造版：HUD 出题，场上多个带数字的苹果；吃到正确答案得分变长，吃错温和惩罚并给提示，不立即死亡。
> 本文件自包含，开发可直接据此编码；移动/渲染骨架参考现有 `js/snake.js`，不修改既有文件。

## 0. 文件与引入约定（遵守共享契约 `docs/shared-contract.md`）

| 项 | 固定值 |
|---|---|
| HTML | `games/math-snake.html` |
| JS | `js/math-snake.js`（IIFE，`"use strict"`） |
| 专属 CSS | `css/math-snake.css`（不得写进 site.css / kids-math.css） |
| localStorage key | `math-snake-best` |
| 页面脚本顺序 | 先 `../js/math-questions.js`，再 `../js/math-snake.js` |
| body | `<body class="kids">` |
| 样式顺序 | `../css/site.css` → `../css/kids-math.css` → `../css/math-snake.css` |

HTML 骨架沿用 `games/snake.html`：topbar 返回链接 → `.game-header` → `.hud` 三个 stat → `.panel` 内 `.board-stage`（canvas + overlay）+ `.dpad` + `.toolbar` + `.hint`。

## 1. 游戏目标与对应一年级知识点

- **游戏目标**：看懂 HUD 上的算术题，操控蛇吃到写着正确答案的苹果；答对得分、身体变长，在温和失误中完成若干道题即通关。
- **对应知识点**：
  - 20 以内加法、减法（含一次进位 / 退位启蒙）。
  - 得数识别：在多个数字中找出算式结果。
  - 数感与手眼协调结合的练习。
- **一句话规则**："先看题目等于几，再让小蛇去吃写着正确答案的苹果；吃错了没关系，看看提示再试一次。"

## 2. 核心玩法循环与规则

### 2.1 棋盘与蛇
- 网格沿用 snake.js：`COLS = 20`、`ROWS = 20`；canvas 自适应（`resizeCanvas` 思路：取父容器宽度与 520 的较小值，按 DPR 放大）。
- 蛇初始长度 3，位于棋盘左侧中部，默认朝右；蛇头使用 `assets/snake-head.svg`，身体为圆角块（沿用 `roundRect` 绘制）。
- 方向队列：`dir` + `queuedDir`；禁止 180° 掉头（与 snake.js 一致）。

### 2.2 题目与苹果布局
- HUD 展示一道题（`#question-text`），场上同时放 **4 个苹果**：1 个写正确答案，3 个写干扰数字（取自题库 `choices`，见 §7）。
- 苹果使用 `assets/apple.svg`，中央留白处叠加数字（canvas `fillText`，字号 ≥28px 视觉当量）。
- 苹果生成位置：蛇身之外的空格随机选取（`emptyCells` 思路），互不重叠。

### 2.3 吃食判定
- **吃到正确答案苹果**：
  - 得分 +10；蛇身 +1 节；播放 `.anim-cheer` 式反馈与星星。
  - 当前题目结算，切换下一题；场上苹果重新排布为新题的 4 个数字。
- **吃到错误答案苹果**（温和惩罚，不死亡）：
  - 蛇身缩短 1 节（长度不低于初始 3 节，不扣成 0）。
  - 该错误苹果被移除，场上剩余 3 个；约 1.2 秒后补回一个新干扰数字，**题目保持不变**，直到答对。
  - 显示题库 `hint` 引导（不报答案），蛇短暂减速 1.5 秒（间隔拉长，见 §3），播放 `.anim-shake`。
- **撞墙 / 撞到自己**：沿用"不判负"的儿童友好规则——
  - 蛇头弹回上一格，不进入墙内；短暂减速 1.5 秒，HUD 提示"小心方向哦"。
  - 不结束本局、不清零得分；连续撞墙只重复减速，无生命惩罚。

### 2.4 胜负与结算条件
- **通关**：答对累计 **10 道题**（`#round` 达到 10）。停止循环，弹出 `#overlay`：标题"完美通关"，展示奖杯与结算文案（§4.4）。
- **主动暂停**：空格 / `#pause` 切换暂停；overlay 显示"已暂停"，可继续或重开（沿用 snake.js 的 `togglePause`）。
- **无失败局**：本游戏没有"游戏结束"判定；失误只带来减速与提示，保证 2–5 分钟内可完成一局。

### 2.5 状态机（供 JS 实现）
- 状态变量：`snake[]`、`dir`、`queuedDir`、`apples[]`（`{x,y,value,correct}`）、`currentQuestion`、`score`、`round`、`streak`、`interval`、`paused`、`over`、`stunUntil`（减速截止时间戳）、`touchStart`。
- 主循环：`requestAnimationFrame` → 未暂停/未结束且 `now - lastTick >= interval` 时 `tick()` → 每帧 `draw()`。

## 3. 难度分级（至少 2 档，递进方式）

### 档位 1 · 10 以内加减（默认档）
- 题目范围：和 / 差 ≤ 10，无进位退位。
- 初始移动间隔 `START_INTERVAL = 150ms`，速度较慢；干扰数字与答案差距稍大（±2~3）。
- 答错后题目不变、苹果重排，辅助圆点可视化立即显示。

### 档位 2 · 20 以内加减（答对 3 题后自动进入，或工具栏切换）
- 题目范围：20 以内，含一次进位加法、退位减法。
- 初始间隔 `START_INTERVAL = 130ms`；随得分提升逐步逼近 `MIN_INTERVAL = 75ms`（沿用 snake.js 提速思路）。
- 干扰数字在答案 ±1~2 内，更考验数感；可视化改为答错后第二次才显示。

### 递进规则
- `#level-toggle` 按钮文案"入门 / 挑战"；未手动切换时，每答对 3 题自动升一档。
- 减速（stun）期间移动间隔临时 ×1.6，结束后恢复当前档速度。

## 4. 计分与鼓励式反馈文案

### 4.1 计分规则
- 答对 1 题：基础 +10 分。
- 连对加成：连续答对（中间无吃错），第 2 题起每题 +2 连对奖励。
- 吃错不扣基础分，仅缩节与减速；最高分写入 `localStorage`，key：`math-snake-best`。

### 4.2 答对反馈（具体文案）
顶部 `.kids-toast` 弹出，蛇头/苹果区域播放 `.anim-cheer`：
- `"答对啦！5 + 3 = 8"`（数字取当前题目实际值）。
- `"找得真准！12 − 4 = 8"`。
- `"太棒了！又对一题"`。
- 连对第 2 题起追加：`"连对 +2！"`。

### 4.3 答错反馈（引导，不报答案）
- 蛇身 `.anim-shake`，toast 显示引导语，**不直接报出正确得数**：
  - `"再想想：5 + 3 等于几？数一数苹果上的数字。"`
  - `"这颗苹果不对哦，题目算出来是多少呢？看看提示。"`
  - `"别着急，先把算式的结果想出来，再去吃那颗苹果。"`
- `#hint-panel` 展示题库 `hint` 原文；`visual`（dots / tenFrame）按 §7 渲染。
- 撞墙/撞自己提示：`"小心方向哦，慢慢转过来。"`

### 4.4 通关结算文案
- 标题：`完美通关！`
- 正文示例：`答对 10 题，得分 126，连对 5 次。最高分 150。`
- 鼓励语随机一条：`"小蛇跟着你长大啦！"` / `"算术小能手，方向感也很棒！"` / `"再来一局，挑战更快速度！"`

## 5. 操作方式（键盘 / 鼠标 / 触屏）

### 5.1 键盘（桌面）
- 方向键 ↑ ↓ ← → 或 WASD：转向（映射沿用 snake.js 的 `onKey`）。
- 空格：暂停 / 继续；`R`：重新开始；overlay 可见时回车 = 重开。
- 转向时若处于暂停态，自动解除暂停（沿用 snake.js `setDirection`）。

### 5.2 鼠标（桌面）
- 不设鼠标移动玩法；点击 `#restart` / `#pause` / `#level-toggle` / `#overlay-restart` 操作。
- 鼠标悬停 canvas 不触发转向，避免误触。

### 5.3 触屏（手机竖屏优先）
- 滑动手势：在 canvas 上 `pointerdown` 记录起点，`pointermove/up` 判断主轴方向（水平/垂直），距离 ≥24px 触发转向（沿用 `handleSwipe`）。
- 屏幕方向键 `.dpad`：4 个按钮（上/左/下/右），`data-dir` 与 snake.js 一致，`pointerdown` 即响应；按钮 ≥48px 触控目标。
- 竖屏 canvas 保持正方形，宽度不超过视口；暂停/重开按钮高度 ≥48px。

## 6. 界面布局与 HUD（DOM id 与元素，供开发直接实现）

### 6.1 结构层级
```
main.game-shell
├── div.topbar > a.back-link（← 返回游戏列表，href="../index.html"）
├── header.game-header
│   ├── h1（算术贪吃蛇）
│   └── p.lead（先看题目等于几，再让小蛇去吃写着正确答案的苹果；吃错了没关系。）
├── div.hud
│   ├── div.stat > span(得分)   + strong#score
│   ├── div.stat > span(最高分) + strong#best
│   └── div.stat > span(长度)   + strong#length
├── section.panel
│   ├── div.question-bar（题目条）
│   │   ├── span#question-kind（题型标签，如"加法"）
│   │   ├── strong#question-text（如 5 + 3 = ?）
│   │   └── span#round（第几题 / 10）
│   ├── div.board-stage
│   │   ├── div.snake-wrap > canvas#snake-canvas（aria-label="算术贪吃蛇棋盘"）
│   │   └── div.overlay#overlay
│   │       ├── h2#overlay-title
│   │       ├── p#overlay-text
│   │       └── div.overlay-actions > button.btn.btn-primary#overlay-restart（重新开始）
│   ├── div.dpad（aria-label="方向键"）
│   │   ├── button.up[data-dir="up"]
│   │   ├── button.left[data-dir="left"]
│   │   ├── button.down[data-dir="down"]
│   │   └── button.right[data-dir="right"]
│   ├── div.toolbar
│   │   ├── button.btn.btn-primary#restart（重新开始）
│   │   ├── button.btn#pause（暂停 / 继续）
│   │   └── button.btn#level-toggle（入门 / 挑战）
│   ├── p.hint（操作说明文字）
│   └── div#hint-panel（答错后显示 hint 与可视化，默认隐藏）
└── script: ../js/math-questions.js → ../js/math-snake.js
```

### 6.2 关键元素说明
- `#snake-canvas`：网格密度与字号以 `docs/design-snake-ui.md` 定稿为准（10×10，苹果数字桌面 ≥32px / 手机 ≥28px）；`draw()` 中依次绘制背景网格、4 个苹果（`apple.svg` 图片 + 数字）、蛇（`snake-head.svg` 画头，圆角块画身）。
- `#question-text`：当前题目字符串；`#question-kind`：题型中文标签；`#round`：`第 n / 10 题`。
- `#score` / `#best` / `#length`：得分、最高分、蛇长；`#length` 实时反映缩节/变长。
- `#hint-panel`：`#hint-text`（💡 + 题库 hint）与 `#visual-panel`（dots / tenFrame 可视化），默认 `hidden`。
- `.kids-toast`：顶部鼓励语条（契约 §6），可见态 `.is-visible`。
- overlay id 固定：`#overlay` / `#overlay-title` / `#overlay-text` / `#overlay-restart`；可见态 `.is-visible`。

## 7. 题库接入方式（MathQuestions）

### 7.1 使用的 kind
- 档位 1：`kind: "add"`（10 以内加法）为主，可混入 `sub`。
- 档位 2：`kind: "add"` / `"sub"`（20 以内，含进退位），可混入 `missing`（填空，训练接着数）。
- 调用：`const q = window.MathQuestions.make(kind)`；兜底 `window.MathQuestions.random()`。

### 7.2 字段映射
| 题库字段 | 本游戏映射 |
|---|---|
| `text`（如 `5 + 3 = ?`） | 填入 `#question-text` 作为 HUD 题目 |
| `choices`（4 个候选数） | 4 个苹果的数字来源；`choices[answer]` 为正确苹果，其余 3 个为干扰苹果 |
| `answer`（正确下标） | 标记 `apples[].correct = (i === answer)`；吃食判定以此为准 |
| `hint` | 吃错时填入 `#hint-text`，原文展示，不报答案 |
| `visual` | `type:"dots"` → 两列圆点（a 个 / b 个，op 决定加号/减号）；`type:"tenFrame"` → 十格盘；`null` 时隐藏 `#visual-panel` |

### 7.3 题库不够用时的自生成题目
- 生成规则（纯函数，可在 Node 测试）：
  1. 档位 1：`a = rand(1,9)`，`b = rand(1, 10-a)`，`answer = a+b`；档位 2：`a = rand(3,18)`，`b = rand(1, a-1)` 做减法，或 `a = rand(2,15)`、`b = rand(2, 20-a)` 做加法。
  2. 干扰项：在答案 ±1~3 内取 3 个互不相同且 ≥0 的数；不足时在附近补位。
  3. 组装为 `{ kind, text: a + " + " + b + " = ?", choices: 打乱后的 4 个数, answer: 正确数下标, hint: 模板引导语, visual: { type:"dots", a, b, op } }`。
- 自生成 hint 模板：加法"把两堆圆点合在一起数一数"；减法"先摆出全部圆点，划掉要减的，剩下的数一数"。

## 8. 美术素材使用点（契约 `assets/*.svg`）

| 素材 | 使用位置 |
|---|---|
| `assets/apple.svg` | 场上 4 个食物苹果；canvas `drawImage` 绘制，中央叠加数字 |
| `assets/snake-head.svg` | 蛇头绘制（朝向随方向翻转/旋转） |
| `assets/star.svg` | 答对反馈：蛇头附近弹出星星，配合 `.anim-cheer` |
| `assets/trophy.svg` | 通关 overlay 顶部奖励图 |
| `assets/frog.svg` / `assets/lily-pad.svg` / `assets/card-back.svg` | 本游戏不使用（分别归青蛙跳、凑十翻牌） |

- 所有 SVG `viewBox="0 0 100 100"`；canvas 内数字字号按格宽换算，保证 ≥28px 视觉当量。

## 9. 边界情况

### 9.1 重复点击 / 快速连点
- 方向输入进入队列（`queuedDir`），单帧只取一个方向；忽略与当前方向相反的 180° 输入。
- 暂停/重开按钮连点：`togglePause` 以当前 `paused` 状态为准翻转，不重复叠加；`reset()` 幂等。
- 题目切换瞬间（答对后）正在队列里的转向不丢，但不会导致反向自杀。

### 9.2 动画中锁定
- 吃错减速期（`stunUntil`）内，tick 间隔拉长；期间不响应新的题目结算。
- 苹果重排动画期间，蛇可继续移动，但新苹果未落位前不做吃食判定。
- overlay 可见时（暂停/通关）主循环跳过 `tick()`，仅继续 `draw()`。

### 9.3 重开
- `#restart` 与 `#overlay-restart` 随时可用；重开复位：蛇长 3、得分 0、题目序号 1、清空苹果、当前题目重新生成、暂停态解除、隐藏 overlay 与 `#hint-panel`。
- 重开不清空历史最高分。

### 9.4 localStorage
- 读取：`Number(localStorage.getItem("math-snake-best") || 0)`；新纪录时写入。
- 读取失败（隐私模式等）按 0 处理，不抛错；不存储题目进度。

### 9.5 其他兜底
- 空格不足（蛇占满棋盘）时，保证至少生成 1 个苹果；无空格则提前触发通关结算。
- 图片加载失败时，苹果用暖色圆形 + 数字兜底，蛇头用绿色圆角块兜底，游戏可玩。
- 窗口缩放后重算 canvas 尺寸并 `draw()`；file:// 双击打开即可玩，控制台无报错；触屏与键盘均可完成一局。
