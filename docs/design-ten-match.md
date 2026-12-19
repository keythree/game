# 凑十翻牌 · 游戏设计文档

> 面向 6-7 岁儿童的一年级数学浏览器小游戏。4×4 记忆翻牌改造版：两张牌数字相加等于 10 即配对成功。
> 本文件自包含，开发可直接据此编码；交互骨架参考现有 `js/memory.js`，不修改既有文件。

## 0. 文件与引入约定（遵守共享契约 `docs/shared-contract.md`）

| 项 | 固定值 |
|---|---|
| HTML | `games/ten-match.html` |
| JS | `js/ten-match.js`（IIFE，`"use strict"`） |
| 专属 CSS | `css/ten-match.css`（不得写进 site.css / kids-math.css） |
| localStorage key | `ten-match-best` |
| 页面脚本顺序 | 先 `../js/math-questions.js`，再 `../js/ten-match.js` |
| body | `<body class="kids">` |
| 样式顺序 | `../css/site.css` → `../css/kids-math.css` → `../css/ten-match.css` |

HTML 骨架沿用 `games/memory.html`：topbar 返回链接 → `.game-header` 标题/lead → `.hud` 三个 stat → `.panel` 内 `.board-stage`（棋盘 + overlay）+ `.toolbar` + `.hint`。

## 1. 游戏目标与对应一年级知识点

- **游戏目标**：翻开 16 张牌，找出 8 对"凑成 10"的组合；全部配对即通关。
- **对应知识点**：
  - 10 的分与合（10 可以分成哪两个数，哪两个数合起来是 10）。
  - 10 以内加法、凑十法启蒙（如 3 和 7 凑成 10）。
  - 短时记忆训练：记住已翻开牌的位置，减少重复翻开。
- **一句话规则**："每次翻两张牌，合起来等于 10 就留下来，全部找齐就赢啦。"

## 2. 核心玩法循环与规则

### 2.1 棋盘与牌面
- 4 行 × 4 列，共 16 张牌、8 对。
- 每张牌正面显示一个数字（1–9），卡背使用 `assets/card-back.svg`。
- 配对规则：两张牌数字之和 **恰好等于 10** 即配对成功。合法配对如 (1,9)、(2,8)、(3,7)、(4,6)、(5,5)、(6,4)、(7,3)、(8,2)、(9,1)。
- 每局开始时 16 张牌随机洗牌（复用 `memory.js` 中的 `shuffle` 思路），位置不重复。

### 2.2 玩法循环
1. 玩家翻开第一张牌 → 短暂展示数字。
2. 玩家翻开第二张牌：
   - **和为 10**：两张牌标记为已配对（`is-matched`），保持正面，播放 `.anim-cheer` 动画与星星反馈，计一次成功配对。
   - **和不为 10**：两张牌短暂展示（约 700ms，沿用 memory.js 时长）后自动翻回卡背；进入短暂锁定，期间不响应翻牌。
3. 重复直到 8 对全部配对。

### 2.3 胜负与结算条件
- **获胜**：8 对全部配对成功。停止计时器，弹出 `#overlay`：
  - 标题：`全部凑十成功！`
  - 正文：用时、步数、得分、最高分（文案见 §4.3）。
  - 展示 `assets/trophy.svg` 与 `assets/star.svg` 奖励元素。
- **无失败局**：本游戏没有"游戏结束"判定，翻错只会翻回重来，保证无挫败感。
- 单局时长目标：2–5 分钟。

### 2.4 状态机（供 JS 实现）
- 状态变量：`cards[]`（每张含 `value`、`button`、`flipped`、`matched`）、`first`（当前已翻开的第一张）、`lock`（动画锁定）、`moves`、`matched`、`seconds`、`started`、`focusIndex`。
- 状态流转：`待机 → 翻开第一张 → 翻开第二张 →（配对成功：保持正面 / 失败：700ms 后翻回）→ 待机`。

## 3. 难度分级（至少 2 档，递进方式）

### 档位 1 · 凑十入门（默认档）
- 牌面数字 1–9，配对全部为"和为 10"的基础组合。
- 牌面数字下方附带圆点辅助计数（由 visual 数据驱动，见 §7），帮助点数。
- 动画展示时长偏长（700ms），方便记住位置。

### 档位 2 · 算式牌挑战（连对 3 对后自动进入，或由工具栏切换）
- 一半牌正面显示一道 10 以内加法算式（如 `4 + 3`），玩家需先算出得数（7），再去找和它凑成 10 的牌（3）。
- 圆点辅助收起，仅在答错后通过提示面板显示。
- 翻回时长缩短到 600ms，记忆要求提高。

### 递进规则
- 工具栏提供难度切换按钮：`#level-toggle`（文案"入门 / 挑战"）；未手动切换时，每成功配对 3 对自动升一档。
- 档位只影响牌面呈现与辅助程度，不改变"和为 10"的核心规则。

## 4. 计分与鼓励式反馈文案

### 4.1 计分规则
- 每成功配对 1 对：基础 +10 分。
- 连对加成：连续配对成功（中间无失败），第 2 对起每对 +2 连对奖励，上不封顶。
- 参考 memory.js 的 `currentScore()` 思路：得分 = 配对累计 + 连对奖励 − 步数/用时的温和扣减（扣减后不低于 0），保证"翻得越准越快分越高"。
- 最高分写入 `localStorage`，key：`ten-match-best`。

### 4.2 答对反馈（具体文案）
配对成功时，顶部 `.kids-toast` 提示条弹出，牌面播放 `.anim-cheer`：
- `"太棒了！3 + 7 = 10"`（数字取当前两张牌实际值）。
- `"凑对啦！2 + 8 = 10"`。
- `"真厉害！5 + 5 = 10"`。
- 连对第 2 对起追加：`"连对 +2！"`。

### 4.3 答错反馈（引导，不报答案）
- 两张牌播放 `.anim-shake`，顶部 toast 显示引导语，**不直接报出应配数字**：
  - `"差一点！想一想：3 加几才等于 10 呢？"`
  - `"再看看，这两张合起来是多少？换一对试试。"`
  - `"别着急，数一数圆点，找找和它凑成 10 的朋友。"`
- 同时在 `#hint-panel` 展示题库 `hint`（见 §7），答错后才显示圆点/十格盘可视化。
- 答错不扣分、不减少生命，仅翻回重来。

### 4.4 通关结算文案
- 标题：`全部凑十成功！`
- 正文示例：`用时 1:25，翻了 11 步，得分 128。最高分 150。`
- 鼓励语随机一条：`"你把 10 的好朋友都找齐啦！"` / `"凑十小能手，就是你！"` / `"再来一局，看看能不能更快！"`

## 5. 操作方式（键盘 / 鼠标 / 触屏）

### 5.1 键盘（桌面）
- 方向键 ↑ ↓ ← →：在 4×4 牌面间移动焦点（`focusIndex` 按行列换算，边界不越界，沿用 memory.js 的 `moveFocus`）。
- 回车 / 空格：翻开焦点所在牌；overlay 可见时回车/空格 = 再来一局。
- `R`：随时重新开始。
- 焦点可见态需有明显高亮（≥48px 触控目标，契约 §1）。

### 5.2 鼠标（桌面）
- 单击牌面翻牌；单击 `#restart` / `#overlay-restart` 重新开始；单击 `#level-toggle` 切换难度。

### 5.3 触屏（手机竖屏优先）
- 点按牌面翻牌（`pointerdown`/`click` 均可）；牌格尺寸随屏幕宽度自适应，间距 ≥8px。
- 不要求滑动操作；工具栏按钮高度 ≥48px、圆角 ≥16px。
- 竖屏棋盘保持正方形，宽度不超过视口宽度。

## 6. 界面布局与 HUD（DOM id 与元素，供开发直接实现）

### 6.1 结构层级
```
main.game-shell
├── div.topbar > a.back-link（← 返回游戏列表，href="../index.html"）
├── header.game-header
│   ├── h1（凑十翻牌）
│   └── p.lead（每次翻开两张牌，合起来等于 10 就留下来，全部找齐就赢啦。）
├── div.hud
│   ├── div.stat > span(得分)  + strong#score
│   ├── div.stat > span(最高分) + strong#best
│   └── div.stat > span(步数)  + strong#moves
├── section.panel
│   ├── div.board-stage
│   │   ├── div.memory-board#board（4×4 牌格容器，aria-label="凑十翻牌棋盘"）
│   │   └── div.overlay#overlay
│   │       ├── h2#overlay-title
│   │       ├── p#overlay-text
│   │       └── div.overlay-actions > button.btn.btn-primary#overlay-restart（再来一局）
│   ├── div.toolbar
│   │   ├── button.btn.btn-primary#restart（重新开始）
│   │   └── button.btn#level-toggle（入门 / 挑战）
│   ├── p.hint（操作说明文字）
│   └── div#hint-panel（答错后显示题库 hint 与可视化，默认隐藏）
└── script: ../js/math-questions.js → ../js/ten-match.js
```

### 6.2 关键元素说明
- `#board`：动态生成 16 个 `<button class="memory-card" data-index>`，内部结构沿用 memory.js：
  - `.memory-inner` > `.memory-face.memory-back`（卡背图 `assets/card-back.svg`，或 `?` 占位）+ `.memory-face.memory-front`（数字）。
  - 牌面状态类：`is-flipped`（已翻开）、`is-matched`（已配对）。
- `#score`：当前得分；`#best`：最高分（localStorage 读出）；`#moves`：翻开的牌对数。
- `#time`（可选 stat）：用时 `m:ss`，沿用 `formatTime`。
- `#hint-panel`：内含 `#hint-text`（💡 + 题库 hint）与 `#visual-panel`（圆点/十格盘 canvas 或 `.tenframe` 结构，见 §7），默认 `hidden`。
- `.kids-toast`：顶部鼓励语条（契约 §6 通用组件），可见态加 `.is-visible`。
- overlay 可见态统一加 `.is-visible`；`#overlay-title` / `#overlay-text` / `#overlay-restart` id 固定。

## 7. 题库接入方式（MathQuestions）

### 7.1 使用的 kind
- 主用 `kind: "ten"`（`a + □ = 10`）：其 `a` 与 `10 - a` 正好构成一对凑十牌；题库 `hint` 作为答错引导；`visual`（`tenFrame`）作为答错后的可视化提示。
- 备用 `kind: "add"`（10 以内）：档位 2 算式牌的算式来源；`visual.dots` 用于点助计数。
- 调用方式：`const q = window.MathQuestions.make("ten")`；题库异常时可 `window.MathQuestions.random()`。

### 7.2 字段映射
| 题库字段 | 本游戏映射 |
|---|---|
| `text`（如 `3 + □ = 10`） | 不直接上主棋盘；用于 `#hint-panel` 错题回顾与朗读提示 |
| `choices`（4 个候选补数） | 不参与翻牌配对；可在挑战档作为"算式牌得数"的干扰来源 |
| `answer`（正确下标） | 校验题库题目的正确补数；生成牌对时以 `10 - a` 为准 |
| `hint` | 答错时填入 `#hint-text`，原文展示，不二次改写 |
| `visual` | `type:"tenFrame"` → 渲染 `.tenframe` 十格盘（`filled` 个圆点）；`type:"dots"` → 渲染两列圆点；`null` 时隐藏 `#visual-panel` |

### 7.3 题库不够用时的自生成题目
牌对不依赖题库即可生成，逻辑如下（纯函数，可在 Node 测试）：
1. 取基础对数组：`pairs = [[1,9],[2,8],[3,7],[4,6],[5,5],[6,4],[7,3],[8,2],[9,1]]`。
2. 随机抽 8 对组成 16 张牌；每对的两张牌 value 分别为 `p[0]`、`p[1]`。
3. 校验：任意配对两张之和必须为 10；同点数不重复出现在非 5 的牌上（5 可出现两张）。
4. 挑战档算式牌：对一张得数为 `v` 的牌，生成算式 `a + b = v`（`a` 从 1..v-1 随机，`b = v - a`），牌面显示算式、内部 value 仍为 `v`。
5. 自生成错题引导语使用 §4.3 的模板，按当前牌面数字填槽。

## 8. 美术素材使用点（契约 `assets/*.svg`）

| 素材 | 使用位置 |
|---|---|
| `assets/card-back.svg` | 每张牌卡背（`.memory-back`），4×4 全部使用；未加载完成时以底色 + `?` 兜底 |
| `assets/star.svg` | 配对成功反馈：牌面旁/棋盘角落弹出星星，配合 `.anim-cheer` |
| `assets/trophy.svg` | 通关 overlay 顶部奖励图 |
| `assets/frog.svg` / `assets/lily-pad.svg` / `assets/apple.svg` / `assets/snake-head.svg` | 本游戏不使用（分别归青蛙跳、贪吃蛇） |

- 所有 SVG `viewBox="0 0 100 100"`，可 `<img>` 引用；数字字号 ≥28px（契约 §6）。

## 9. 边界情况

### 9.1 重复点击 / 快速连点
- `lock = true` 期间（第二张翻开后、翻回动画进行中）忽略所有翻牌点击。
- 已 `flipped` 或已 `matched` 的牌再次点击直接忽略（沿用 memory.js 判定）。
- 第一张翻开后、第二张未翻开前，重复点击第一张无效。

### 9.2 动画中锁定
- 失败翻回：锁定 700ms（挑战档 600ms），超时后复位 `flipped`、移除 `is-flipped`、`lock = false`。
- 配对成功动画（`.anim-cheer`）期间不锁定新翻牌，但被配对牌保持正面不可再点。
- 定时器只在第一次翻牌时启动（`started` 守卫），避免开局空走秒。

### 9.3 重开
- `#restart` 与 `#overlay-restart` 均可随时重开；重开时：清棋盘、停计时器、复位全部状态、隐藏 overlay、重新洗牌、`#hint-panel` 隐藏。
- 重开不清空历史最高分（最高分跨局保留）。

### 9.4 localStorage
- 读取：`Number(localStorage.getItem("ten-match-best") || 0)`；写入仅在新纪录时更新。
- 隐私/兼容：读取失败（隐私模式、JSON 异常）时按 0 处理，不抛错。
- 不存储题目进度，单局全部状态在内存中。

### 9.5 其他兜底
- 棋盘容器宽度为 0 或图片加载失败时，牌面仍显示数字，不依赖素材才能玩。
- 窗口缩放后牌格自适应；焦点索引在重开时复位到 0。
- file:// 协议双击打开即可玩，控制台无报错；触屏与键盘均可完成一局完整流程。
