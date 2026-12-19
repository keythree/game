# 数轴青蛙跳 · 游戏设计文档

> 面向 6-7 岁儿童的一年级数学浏览器小游戏（全新开发）。0–20 数轴 + 荷叶，青蛙按题目加法/减法跳到目标位置；逐格跳跃动画演示"接着数"，可视化凑十与进退位启蒙。
> 本文件自包含，开发可直接据此编码；不修改任何既有代码文件。

## 0. 文件与引入约定（遵守共享契约 `docs/shared-contract.md`）

| 项 | 固定值 |
|---|---|
| HTML | `games/frog-jump.html` |
| JS | `js/frog-jump.js`（IIFE，`"use strict"`） |
| 专属 CSS | `css/frog-jump.css`（不得写进 site.css / kids-math.css） |
| localStorage key | `frog-jump-best` |
| 页面脚本顺序 | 先 `../js/math-questions.js`，再 `../js/frog-jump.js` |
| body | `<body class="kids">` |
| 样式顺序 | `../css/site.css` → `../css/kids-math.css` → `../css/frog-jump.css` |

HTML 骨架沿用契约 §4：topbar 返回链接 → `.game-header` 标题/lead → `.hud` 三个 stat → `.panel` 内棋盘区 + overlay + toolbar + hint。

## 1. 游戏目标与对应一年级知识点

- **游戏目标**：看懂数轴上的加法/减法题，选出正确得数；青蛙一格一格跳到目标荷叶，在跳跃过程中练习"接着数"，完成 8 道题即通关。
- **对应知识点**：
  - 20 以内加法、减法（含一次进位 / 退位启蒙）。
  - 数轴上的位置与顺序：往右数变大、往左数变小。
  - "接着数"策略：加法从第一个加数往后数，减法从被减数往回数。
  - 凑十法 / 破十法的直观感受（十格盘可视化辅助）。
- **一句话规则**："看题目想得数，点对应的荷叶；小青蛙会一格一格跳过去，边跳边数数。"

## 2. 核心玩法循环与规则

### 2.1 数轴与荷叶
- 数轴范围 **0–20**，共 21 张荷叶（编号 0 到 20），横向排列；窄屏可横向滚动或等比缩小，编号不可省略。
- 每张荷叶使用 `assets/lily-pad.svg`，上方标注数字；青蛙 `assets/frog.svg` 站在当前荷叶上。
- 题目示例：`5 + 3 = ?` → 青蛙从 5 号荷叶起跳，向右跳 3 格，落到 8；`12 − 4 = ?` → 从 12 向左跳 4 格，落到 8。

### 2.2 玩法循环
1. HUD 展示题目（`#question-text`），数轴上给出 3–4 个可选目标荷叶（数字来自题库 `choices`），青蛙位于起点荷叶。
2. 玩家通过答案按钮（或直接点荷叶）选择得数：
   - **选择正确**：青蛙播放逐格跳跃动画——加法每跳一格向右、减法每跳一格向左；每落一格伴随计数提示（如 5→6→7→8）。落到目标后播放 `.anim-cheer` 与星星反馈，计一题完成。
   - **选择错误**：青蛙在当前荷叶播放 `.anim-shake`，不移动；显示题库 `hint` 引导（不报答案），可重新选择；本题不结算，直到选对。
3. 切换下一题，青蛙回到新题起点；重复直到通关。

### 2.3 跳跃动画规则（演示"接着数"）
- 步长 = 题目中的第二个数（加/减数）；每格动画时长 300–450ms（定稿 350ms），格间留 120–150ms 停顿，便于儿童跟读。
- 动画过程中当前落点荷叶高亮，旁边浮现当前数字（计数气泡 `#count-bubble`）。
- 加法方向：数轴右；减法方向：数轴左；跳跃轨迹可用虚线路径示意（CSS 绘制即可）。
- 进退位提示：当加法跨越 10（如 8+4）或减法从 10 往回减（破十），落点经过 10 时在 `#visual-panel` 切换显示十格盘，提示"凑成十再接着数"。

### 2.4 胜负与结算条件
- **通关**：答对累计 **8 道题**。停止出题，弹出 `#overlay`：标题"青蛙到家啦！"，展示奖杯与结算文案（§4.4）。
- **无失败局**：选错只摇晃并给提示，不扣分、不退步、不结束本局，保证无挫败感。
- 单局时长目标：2–5 分钟。

### 2.5 状态机（供 JS 实现）
- 状态变量：`currentQuestion`、`startPad`、`targetPad`、`options[]`（可选荷叶数字）、`score`、`round`、`streak`、`frogPad`（当前落点）、`animating`（动画锁定）、`focusIndex`（答案按钮焦点）。
- 状态流转：`出题待命 → 玩家选择 →（正确：逐格跳跃 → 结算 → 下一题 / 错误：摇晃 + 提示 → 待命）`。

## 3. 难度分级（至少 2 档，递进方式）

### 档位 1 · 10 以内加减法（默认档）
- 题目范围：和 / 差 ≤ 10，无进位退位；步长 ≤3。
- 可选荷叶 3 个，干扰项与答案差距稍大（±2~3）。
- 跳跃动画较慢，每格计数气泡完整显示；答错后圆点可视化立即出现。

### 档位 2 · 20 以内进退位（答对 3 题后自动进入，或工具栏切换）
- 题目范围：20 以内，含一次进位加法、退位减法；步长 ≤5。
- 可选荷叶 4 个，干扰项在答案 ±1~2 内；十格盘在跨越 10 时自动弹出。
- 跳跃节奏略快，计数气泡在连对时可简化为仅显示落点。

### 递进规则
- `#level-toggle` 按钮文案"入门 / 挑战"；未手动切换时每答对 3 题自动升一档。
- 档位只影响数字范围、干扰项接近程度与动画辅助，不改变"选得数、跳数轴"的核心规则。

## 4. 计分与鼓励式反馈文案

### 4.1 计分规则
- 答对 1 题：基础 +10 分。
- 连对加成：连续答对（中间无选错），第 2 题起每题 +2 连对奖励。
- 选错不扣分；最高分写入 `localStorage`，key：`frog-jump-best`。

### 4.2 答对反馈（具体文案）
- 跳跃落点后，顶部 `.kids-toast` 弹出，青蛙 `.anim-cheer`：
  - `"跳对啦！5 + 3 = 8"`（数字取当前题目实际值）。
  - `"接着数真厉害！12 − 4 = 8"`。
  - `"小青蛙稳稳落地，又对一题！"`。
- 跳跃过程计数气泡：逐格显示 6、7、8；连对第 2 题起 toast 追加 `"+2 连对"`。

### 4.3 答错反馈（引导，不报答案）
- 青蛙 `.anim-shake`，toast 显示引导语，**不直接报出得数**：
  - `"再想想：5 往后数 3 个是几？"`
  - `"这颗荷叶不对哦，从 12 往回数一数看。"`
  - `"别着急，看看圆点/十格盘，想一想答案是多少。"`
- `#hint-panel` 展示题库 `hint` 原文；`visual`（dots / tenFrame）按 §7 渲染。

### 4.4 通关结算文案
- 标题：`青蛙到家啦！`
- 正文示例：`答对 8 题，得分 96，连对 4 次。最高分 120。`
- 鼓励语随机一条：`"数轴上的小路你都认识啦！"` / `"凑十小能手，跳得又稳又准！"` / `"再来一局，挑战 20 以内的题目！"`

## 5. 操作方式（键盘 / 鼠标 / 触屏）

### 5.1 键盘（桌面）
- 左右方向键：在答案按钮组间移动焦点；回车 / 空格：确认当前选择。
- 跳跃动画进行中（`animating = true`），方向键仅移动焦点，不触发新选择。
- `R`：随时重新开始；overlay 可见时回车 / 空格 = 再来一局。
- 焦点高亮 ≥48px 触控目标。

### 5.2 鼠标（桌面）
- 单击答案按钮（或数轴上的可选荷叶）选择得数；单击 `#restart` / `#level-toggle` / `#overlay-restart` 操作。
- 不可选荷叶（非本题选项）点击不响应。

### 5.3 触屏（手机竖屏优先）
- 点按答案按钮或荷叶完成选择；按钮/荷叶尺寸 ≥48px，间距 ≥8px。
- 窄屏数轴允许横向滑动查看 0–20；可选荷叶在当前视口内尽量可见，答案按钮固定在数轴下方。
- 工具栏按钮高度 ≥48px、圆角 ≥16px。

## 6. 界面布局与 HUD（DOM id 与元素，供开发直接实现）

### 6.1 结构层级
```
main.game-shell
├── div.topbar > a.back-link（← 返回游戏列表，href="../index.html"）
├── header.game-header
│   ├── h1（数轴青蛙跳）
│   └── p.lead（看题目想得数，点对应的荷叶；小青蛙一格一格跳过去，边跳边数数。）
├── div.hud
│   ├── div.stat > span(得分)   + strong#score
│   ├── div.stat > span(最高分) + strong#best
│   └── div.stat > span(第几题) + strong#round（第 n / 8 题）
├── section.panel
│   ├── div.question-bar
│   │   ├── span#question-kind（题型标签，如"加法"）
│   │   └── strong#question-text（如 5 + 3 = ?）
│   ├── div.board-stage
│   │   ├── div#number-line（0–20 数轴容器，aria-label="数轴 0 到 20"）
│   │   │   ├── div.pad[data-pad="0"…20]（荷叶，内含数字标签；可选荷叶加 .selectable）
│   │   │   └── div#frog（青蛙元素，定位在当前荷叶上）
│   │   ├── div#count-bubble（跳跃计数气泡，默认隐藏）
│   │   └── div.overlay#overlay
│   │       ├── h2#overlay-title
│   │       ├── p#overlay-text
│   │       └── div.overlay-actions > button.btn.btn-primary#overlay-restart（再来一局）
│   ├── div#choices（答案按钮组，动态生成 button.choice）
│   ├── div.toolbar
│   │   ├── button.btn.btn-primary#restart（重新开始）
│   │   └── button.btn#level-toggle（入门 / 挑战）
│   ├── p.hint（操作说明文字）
│   └── div#hint-panel（答错后显示 hint 与可视化，默认隐藏）
└── script: ../js/math-questions.js → ../js/frog-jump.js
```

### 6.2 关键元素说明
- `#number-line`：21 个 `.pad`，按编号横向排列；`data-pad` 存荷叶号；可选荷叶加 `.selectable`，当前落点加 `.current`，目标落点在选对后加 `.landed`。
- `#frog`：`<img src="../assets/frog.svg">`，用绝对定位 + `left/top`（或 transform）对齐当前荷叶；跳跃动画在 CSS/RAF 中实现，加法右移、减法左移。
- `#count-bubble`：跳跃中显示当前落点数字；落点变化时更新文本并播一次 `.anim-pop`。
- `#choices`：每题动态生成 3–4 个 `button.choice`，文本为候选数字；选中正确加 `.correct`，选错加 `.wrong` 并禁用该按钮。
- `#question-text`：当前题目；`#question-kind`：题型中文标签；`#round`：`第 n / 8 题`。
- `#score` / `#best`：得分、最高分（localStorage 读出）。
- `#hint-panel`：`#hint-text`（💡 + 题库 hint）与 `#visual-panel`（dots / tenFrame 可视化），默认 `hidden`。
- `.kids-toast`：顶部鼓励语条（契约 §6），可见态 `.is-visible`。
- overlay id 固定：`#overlay` / `#overlay-title` / `#overlay-text` / `#overlay-restart`；可见态 `.is-visible`。

## 7. 题库接入方式（MathQuestions）

### 7.1 使用的 kind
- 主用 `kind: "add"`（20 以内加法）与 `kind: "sub"`（20 以内减法）。
- 备用 `kind: "missing"`（`a + □ = c`，训练从 a 接着数到 c）；其 `text` 可改写为 `a + ? = c` 展示。
- 调用：`const q = window.MathQuestions.make(kind)`；兜底 `window.MathQuestions.random()`。

### 7.2 字段映射
| 题库字段 | 本游戏映射 |
|---|---|
| `text`（如 `5 + 3 = ?`） | 填入 `#question-text` 作为题目 |
| `choices`（3–4 个候选数） | 可选荷叶 / 答案按钮的数字；正确答案对应的荷叶为目标落点 |
| `answer`（正确下标） | 校验玩家选择：`choices[answer]` 即目标荷叶编号；选对后青蛙跳到该 pad |
| `hint` | 选错时填入 `#hint-text`，原文展示，不报答案 |
| `visual` | `type:"dots"` → 两列圆点（a 个 / b 个，op 决定加/减）；`type:"tenFrame"` → 十格盘（跨越 10 时弹出）；`null` 时隐藏 `#visual-panel` |

### 7.3 题库不够用时的自生成题目
- 生成规则（纯函数，可在 Node 测试）：
  1. 档位 1：加法 `a = rand(1,7)`、`b = rand(1, 10-a)`，`answer = a+b`；减法 `a = rand(5,10)`、`b = rand(1, a-1)`，`answer = a-b`。
  2. 档位 2：加法 `a = rand(2,15)`、`b = rand(2, 20-a)`；减法 `a = rand(10,20)`、`b = rand(3, a-1)`。
  3. 干扰项：在答案 ±1~3 内取 3 个（档位 2）或 2 个（档位 1）互不相同且落在 0–20 的数；不足时就近补位。
  4. 组装：`{ kind, text: a + " + " + b + " = ?"（减法用 −）, choices: 打乱后的候选数, answer: 正确数下标, hint: 模板引导语, visual: { type:"dots", a, b, op } }`。
- 自生成 hint 模板：加法"从第一个数往后数，数够第二个数就是答案"；减法"从被减数往回数，划掉要减的部分"。

## 8. 美术素材使用点（契约 `assets/*.svg`）

| 素材 | 使用位置 |
|---|---|
| `assets/frog.svg` | `#frog` 青蛙形象，站在当前荷叶上；跳跃动画随定位移动 |
| `assets/lily-pad.svg` | 21 张荷叶底图（`.pad` 内 `<img>` 或 CSS 背景），编号数字叠加其上 |
| `assets/star.svg` | 答对反馈：青蛙身旁弹出星星，配合 `.anim-cheer` |
| `assets/trophy.svg` | 通关 overlay 顶部奖励图 |
| `assets/apple.svg` / `assets/snake-head.svg` / `assets/card-back.svg` | 本游戏不使用（分别归贪吃蛇、凑十翻牌） |

- 所有 SVG `viewBox="0 0 100 100"`；数轴数字与按钮文字字号 ≥28px（契约 §6）。

## 9. 边界情况

### 9.1 重复点击 / 快速连点
- `animating = true`（跳跃动画进行中）时，忽略所有答案按钮与荷叶点击。
- 已禁用的 `.wrong` 按钮再次点击无效；非本题可选荷叶点击无效。
- 题目刚切换、选项未渲染完成前，焦点与点击不生效。

### 9.2 动画中锁定
- 逐格跳跃期间锁定输入；动画结束后复位 `animating`，青蛙位置固定在目标落点。
- 选错摇晃动画（约 500ms）期间同样锁定，避免连续误触。
- 动画中途重开：清除未完成的跳跃帧与计数气泡，状态全部复位。

### 9.3 重开
- `#restart` 与 `#overlay-restart` 随时可用；重开复位：得分 0、题目序号 1、青蛙回到新题起点、清空选项与提示、隐藏 overlay 与 `#hint-panel`、重新生成题目。
- 重开不清空历史最高分。

### 9.4 localStorage
- 读取：`Number(localStorage.getItem("frog-jump-best") || 0)`；新纪录时写入。
- 读取失败（隐私模式等）按 0 处理，不抛错；不存储题目进度。

### 9.5 其他兜底
- 答案落在 0–20 范围内才允许出题；自生成时校验边界，越界则重新生成。
- 图片加载失败时，荷叶用绿色圆形 + 数字兜底，青蛙用绿色圆形笑脸兜底，游戏可玩。
- 窗口缩放后数轴重排，青蛙位置跟随当前落点；file:// 双击打开即可玩，控制台无报错；触屏与键盘均可完成一局完整流程。
