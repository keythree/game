# 一年级数学小游戏 · 并行开发共享契约

本文件是所有并行角色（设计 / 美工 / 开发）必须遵守的唯一约定。项目根目录：
`D:\Documents\GitHub\keythree\game`（下文相对路径均以此为根）。

## 1. 总体原则
- 纯前端静态项目：原生 JS（IIFE，"use strict"），无构建工具、无外部网络依赖、无框架。
- 语言 zh-CN，面向一年级儿童（6-7 岁）：大字号、大按钮（触控目标 ≥48px）、正向鼓励式反馈，答错不惩罚性"死亡"，给引导提示。
- **不得修改**既有文件：`js/memory.js`、`js/snake.js`、`js/math-questions.js`、`css/site.css`、`css/math-world.css`、既有 games/*.html、index.html（首页由集成负责人统一更新）。
- 键盘 + 鼠标 + 触屏都要可玩；手机竖屏优先自适应。
- localStorage 最高分 key 每局唯一，见下文各游戏命名。

## 2. 题库 API（复用 js/math-questions.js，全局 MathQuestions）
- `MathQuestions.make(kind)` / `MathQuestions.random()`
- kind ∈ add | sub | ten | missing | pattern | compare | clock
- 返回 `{ kind, text, choices, answer, hint, visual }`
  - choices: 字符串数组（通常4个，compare 为 ＞＝＜ 3个）；answer: 正确下标
  - hint: 答错引导语（不直接报答案）
  - visual: `{type:"dots",a,b,op}` | `{type:"tenFrame",filled}` | `{type:"clock",hour,minute}` | null
- 页面引入顺序：先 `../js/math-questions.js`，再游戏自身脚本。

## 3. 文件命名（固定，不得更改）
| 游戏 | HTML | JS | 专属 CSS | localStorage key |
|---|---|---|---|---|
| 凑十翻牌 | games/ten-match.html | js/ten-match.js | css/ten-match.css | ten-match-best |
| 算术贪吃蛇 | games/math-snake.html | js/math-snake.js | css/math-snake.css | math-snake-best |
| 数轴青蛙跳 | games/frog-jump.html | js/frog-jump.js | css/frog-jump.css | frog-jump-best |

- 每个游戏只允许新建/修改自己那 3 个文件；游戏专属样式一律写进自己的 css 文件，**不得写进 kids-math.css 或 site.css**。
- 设计文档：docs/design-ten-match.md、docs/design-math-snake.md、docs/design-frog-jump.md。

## 4. HTML 骨架约定
参考 games/memory.html 的结构（topbar 返回链接 → game-header 标题/lead → hud 三个 stat → panel 内 board-stage + overlay + toolbar + hint），但：
- `<body class="kids">`
- head 内样式顺序：`../css/site.css` → `../css/kids-math.css` → `../css/<游戏>.css`
- overlay 结构沿用：`#overlay` / `#overlay-title` / `#overlay-text` / `#overlay-restart`，可见态加 class `is-visible`
- 常用 id 沿用：`#score` `#best` `#restart`；其余 id 由各设计文档规定。

## 5. 美术素材契约（美工负责产出，开发按路径引用）
全部为独立 SVG（无外部引用、无脚本），统一 `viewBox="0 0 100 100"`，可用于 `<img>` 与 canvas `drawImage`：
| 路径 | 内容 |
|---|---|
| assets/frog.svg | 可爱卡通绿青蛙（正面、大眼微笑） |
| assets/lily-pad.svg | 荷叶（圆形绿色，带缺口） |
| assets/apple.svg | 红苹果（算术贪吃蛇食物，中央留白便于叠加数字） |
| assets/snake-head.svg | 卡通蛇头（朝右，绿色系，友好不吓人） |
| assets/card-back.svg | 翻牌卡背（星星图案，明快底色） |
| assets/star.svg | 金色五角星（奖励反馈） |
| assets/trophy.svg | 奖杯（通关结算） |

## 6. 共享主题 css/kids-math.css（仅美工可写）
- 所有规则以 `body.kids` 作用域前缀，覆盖 site.css 的深色主题为儿童亮色主题；不得影响未加 .kids 的页面。
- 色板：背景奶油 #FFF8EC、草绿 #7BC96F、天蓝 #6FC3E8、暖橙 #FFA94D、珊瑚 #FF8A80、正文深棕 #4A3728、卡片白 #FFFFFF。
- 覆盖组件：.kids .game-shell/.hud/.stat/.panel/.btn/.btn-primary/.overlay/.hint/.back-link/.game-header 等（亮色、大圆角、粗描边、阴影柔和）。
- 新增通用组件（供三个游戏共用，类名固定）：
  - `.tenframe`：2×5 十格盘；`.tenframe .cell`；`.tenframe .dot`（圆点）
  - 动画类：`.anim-pop`（弹一下）、`.anim-shake`（左右摇头，答错用）、`.anim-cheer`（放大跳跃，答对用）；keyframes 命名 kf-pop / kf-shake / kf-cheer
  - `.kids-toast`：顶部鼓励语提示条（如"太棒了！3 + 7 = 10"），配合 `.is-visible`
- 数字显示字号 ≥28px；按钮圆角 ≥16px。

## 7. 验收底线（每个开发完成前自查）
- 双击打开 html（file:// 协议）即可玩，控制台无报错。
- 触屏与键盘均可完成一局完整流程；重新开始按钮随时可用。
- 答对/答错都有明确视觉+文字反馈；答错展示题库 hint。
- 最高分写入并读出 localStorage。
- 只动了自己负责的文件。