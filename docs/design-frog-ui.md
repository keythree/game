# 数轴青蛙跳 · UI 与动画优化规范（可直接编码）

> 对齐儿童教育游戏最佳实践：核心数字手机视觉高度 ≥28px、桌面 ≥32px；题目算式为视觉焦点；可点热区 ≥44×44px、间距 ≥8px；文字对比度 ≥4.5:1、不用细体；动画反馈即时、答错温和引导。
> 现状依据（已通读）：`games/frog-jump.html`、`js/frog-jump.js`、`css/frog-jump.css`。
> - 数轴 `#number-line` 横向 `overflow-x: auto`；`#pads-track` 为 flex 轨道，21 张荷叶（0–20）；青蛙按 `pad.offsetLeft + 2px` 定位，`#frog` 过渡 `left 0.26s ease`。
> - 现状跳跃节奏：`STEP_MS = 260`、`PAUSE_MS = 120`、`SHAKE_MS = 500`；本规范将逐格跳上调到 350ms（见 §3.1）。定时器经 `later()` 入队，`token` 代次防过期回调。
> - 现状数轴超出可视区需手动横滑；本规范改为出题 / 预滚动 / 跳跃 / 落定自动平滑跟随。

## 1. 改动边界（硬约束）

- 只允许改动 `games/frog-jump.html`、`js/frog-jump.js`、`css/frog-jump.css`；**不得改 `kids-math.css` / `site.css` / `math-questions.js`**。
- 不新增题库、不改动出题 / 判题 / 连对 / 通关逻辑；`BEST_KEY = "frog-jump-best"`、`ROUND_TARGET = 8` 不变。
- 键盘（方向键 + 回车/空格 + R）、鼠标（点荷叶 / 点选项）、触屏（点按）三端均可完成一局；零 CDN、无构建、`file://` 可玩。

## 2. 字号与字重规范（桌面 ≥1280 宽 / 手机竖屏 390×844）

### 2.1 题目条 `#question-bar`（题目算式为视觉焦点）
| 元素 | 桌面 | 手机竖屏 | 备注 |
|---|---|---|---|
| `#question-text` 算式 | `clamp(32px, 6vw, 34px)`，字重 **800**，高对比 `#4A3728` | 最小 **28px**，字重 800，独占一行 | 保留 `tabular-nums`；全页最大字号层级 |
| `#question-kind` 题型标签 | 14–16px，字重 700 | 不低于 **14px** | 胶囊底色 `#6FC3E8` |

### 2.2 HUD 统计 `#hud`（得分 / 最高分 / 第几题）
| 元素 | 桌面 | 手机竖屏 |
|---|---|---|
| `.stat strong` | 不低于 **32px**，字重 800 | 不低于 **28px**，字重 800 |
| `.stat span` 标签 | 14px | 不低于 **13px** |

### 2.3 数轴荷叶刻度数字
| 元素 | 桌面 | 手机竖屏 | 备注 |
|---|---|---|---|
| `.pad-num`（0–20） | 不低于 **32px**，字重 800 | 不低于 **28px**，字重 800 | 数字居中叶心；可选荷叶数字白色，当前荷叶描边高亮 |
| 荷叶热区 `.pad` | **52×52px** | **44×44px**（≥44px 下限） | 荷叶间距 ≥8px |
| `#count-bubble` 计数气泡 | 不低于 **28px**，字重 800 | 不低于 **28px**，字重 800 | 最小尺寸 44×44px |

### 2.4 答案选项按钮 `#choices .choice`
| 元素 | 桌面 | 手机竖屏 |
|---|---|---|
| 数字字号 | 32px，字重 800 | 不低于 **28px**，字重 800 |
| 最小高度 | **52px** | **44px** |
| 最小宽度 | 64px | 58px |
| 间距 / 圆角 | 按钮间距 ≥8px，圆角 18px | 同比例，圆角 ≥16px |

### 2.5 工具栏与提示文字
| 元素 | 桌面 | 手机竖屏 |
|---|---|---|
| `.toolbar` 按钮（`#restart` / `#level-toggle`） | 高度 ≥48px，文字 ≥15px | 高度 ≥56px，文字 ≥14px |
| `.hint` 操作说明 | 15px，色 `#8A7363` | 不低于 **14px** |
| `#hint-text` 答错引导 | 16px，行高 1.6 | 不低于 **15px** |
| toast 鼓励语 | 不低于 16px，字重 700 | 同左 |

### 2.6 青蛙尺寸
- 桌面 `#frog` 52×52px；手机 44×44px，与荷叶热区协调；青蛙始终落在当前荷叶中心上方。

## 3. 跳跃节奏与动画反馈（B 项）

### 3.1 逐格跳跃节奏（定稿）
- 每格跳跃时长 **350ms**（区间 300–450ms 内取值），带缓动（先加速后落地）；格间停顿 **120–150ms**。
- 现状 `STEP_MS = 260` 上调为 350；`PAUSE_MS` 保持 120；答错摇晃 `SHAKE_MS = 500` 不变。
- 每落一格：计数气泡显示当前数、荷叶高亮切换；动画期间 `animating = true` 输入锁定保持现状。

### 3.2 即时反馈
- 选项 / 荷叶点按后 100ms 内出现按压态（底色 / 轻微缩放）。
- 答对：青蛙弹跳 `.anim-cheer` + 星星粒子 + toast；答错：青蛙 `.anim-shake` + 引导提示，**不惩罚、不倒计时、不退步数**。

## 4. 数轴自动跟随（核心）

### 4.1 现状问题
- 21 张荷叶在窄屏下轨道宽于视口，当前需手动横滑才能看到起点与目标荷叶；跳跃过程视口不跟随，青蛙可能滑出可见区。

### 4.2 度量与公式
设：
- `Vw = #number-line.clientWidth`（可视宽度）；
- `padEl(i)` = 编号 `i` 的荷叶；`Wp = padEl(i).offsetWidth`；
- `center(i) = padEl(i).offsetLeft + Wp / 2`（荷叶中心相对轨道原点 x 坐标）；
- `maxScroll = padsTrack.scrollWidth - Vw`。

目标滚动值按阶段计算后夹紧：
```
scrollTarget = clamp(raw, 0, maxScroll)
```

**阶段 A · 出题定位（`newQuestion()` 内）**
- 目标荷叶在出题时即高亮（`.selectable` 标记），视口先滚动到起点与目标都可见：
  ```
  lo = Math.min(startPad, targetPad)
  hi = Math.max(startPad, targetPad)
  raw = (center(lo) + center(hi)) / 2 - Vw / 2
  ```
- 两者同屏，左右各留 **1–2 格荷叶边距**；区间宽于视口时优先保证目标荷叶可见。

**阶段 B · 起跳前预滚动（`handleCorrect` 开始时）**
- 青蛙起跳前，视口先平滑滚动到当前青蛙与目标荷叶所在区间，再开始逐格跳；避免跳到一半才追视口。
- 跟随过渡时长 **400–600ms**（定稿 500ms），缓动与跳跃节奏协调。

**阶段 C · 跳跃逐格跟随**
- 每落一格，跟随目标更新为当前格居中：`raw = center(frogPad) - Vw/2`；视口平滑追上青蛙，不瞬移。

**阶段 D · 落定居中**
- 最后一格后：`raw = center(targetPad) - Vw/2`；目标荷叶停在视口水平居中，停留到下一题。

### 4.3 实现建议
- **平滑方式（优先 rAF 插值）**：维护 `followTarget`；rAF 每帧
  `numberLine.scrollLeft += (followTarget - scrollLeft) * k`，`k ≈ 0.12`（约 500ms 追上）；差值 <1px 停止写回。
- 备选 `scrollTo({left, behavior:'smooth'})`：预滚动与落定居中可用；逐格跟随若缓动滞后于跳格，改用 rAF 方案。
- **手动滚动兼容**：轨道 `pointerdown` 标记 `userScrub`，手动拖动期间暂停自动写回；下一题出题定位重新接管；触屏 `touch-action: pan-x`，不与页面纵向滚动冲突。
- **resize 兜底**：现有 resize 监听重定位青蛙；补充重算 `maxScroll` 并按当前 `frogPad` 夹紧 `scrollLeft`。
- 跟随目标基于实测 `offsetLeft / offsetWidth`，不硬编码荷叶宽度；荷叶尺寸变化时公式自动适配。

### 4.4 跟随边界
- 左右各留至少半张荷叶 + 1 格边距，不把荷叶压到视口边缘外；`clamp` 后不出现负滚动或超出轨道宽度。
- 答错摇晃期间视口不动，保持在当前青蛙位置。

## 5. 首次引导（C 项，≤3 步）

- 首次进入（无对局存档）：开始界面 `#start-desc` 已有操作说明；进入后第 1 题作为示范题：
  1. 题目条高亮算式并提示"先想得数"；
  2. 可选荷叶 / 选项带呼吸高亮；
  3. 首次答对后 toast 提示"小青蛙会一格一格跳过去"。
- 引导不遮挡数轴；第 2 题起进入常规流程；不新增教程关卡。

## 6. 流程分区与进度恢复（C 项）

### 6.1 单屏信息分区
- 题目条（当前任务）→ 数轴（青蛙与落点）→ 选项（操作）→ 提示面板（反馈）；每屏只呈现当前任务必需信息，答对后的庆祝与下一题分步出现。

### 6.2 进度恢复（向后兼容）
- 现有最高分 key `frog-jump-best` 保留不变。
- 新增可选 key `frog-jump-session`，记录当前局关键进度；缺字段 / 解析失败按新局处理。
- 恢复范围：题号 `round`、得分 `score`、连对 `streak`、档位 `level`、青蛙位置 `frogPad`、当前题目（`text / choices / answer / hint / visual`）。
- 不强制恢复：星星粒子、气泡等临时表现。
- 写入时机：答对 / 换题后与 `beforeunload`；刷新或切后台回来可回到本局进度；`重新开始` 清空 session。

## 7. 手机竖屏布局顺序

```
main.game-shell
├── div.topbar（返回）
├── header.game-header（标题 + lead）
├── div.hud（得分 / 最高分 / 第几题）
├── section.panel
│   ├── div.question-bar（#question-kind · #question-text）
│   ├── div.board-stage（#number-line > #pads-track：荷叶 + #frog + #count-bubble + overlay）
│   ├── div#choices（答案按钮）
│   ├── div.toolbar（重新开始 / 档位）
│   ├── p.hint（操作说明）
│   └── div#hint-panel（#hint-text + #visual-panel）
└── div.kids-toast#toast
```

## 8. 验收标准

### 8.1 桌面 1280 × 800
| 元素 | 最低标准 |
|---|---|
| `#question-text` | ≥32px |
| `.stat strong` | ≥32px |
| `.pad-num` | ≥32px；荷叶 52×52px |
| `.choice` | 数字 ≥32px，高 ≥52px |
| `.toolbar` 按钮 | 高 ≥48px |
| `.hint` / `#hint-text` | ≥15px / ≥16px |

### 8.2 手机竖屏 390 × 844
| 元素 | 最低标准 |
|---|---|
| `#question-text` | ≥28px，独占一行 |
| `.stat strong` | ≥28px |
| `.pad-num` | ≥28px；荷叶 ≥44×44px，间距 ≥8px |
| `.choice` | 数字 ≥28px，高 ≥44px |
| `.toolbar` 按钮 | 高 ≥56px |
| `.hint` / `#hint-text` | ≥14px / ≥15px |

### 8.3 自动跟随判定（CDP / 控制台读 `scrollLeft` 验证）
1. **出题可见**：新题后起点与目标荷叶均在可视区：`padLeft(i) ≥ scrollLeft` 且 `padRight(i) ≤ scrollLeft + Vw`（`i = startPad, targetPad`），两侧留 1–2 格边距。
2. **起跳前预滚动**：跳跃动画开始前，视口已到位；跳跃过程每个落点 `center(frogPad)` 与视口中心偏差 ≤ 荷叶半径 + 8px，青蛙不滑出可视区。
3. **落定居中**：动画结束后 `|scrollLeft - (center(targetPad) - Vw/2)| ≤ 2px`（边界夹紧时按边界值判定）。
4. **无需手动滚动**：第 1 题到通关全程不拖数轴也能看到起点、落点与目标荷叶。
5. **手动拖动不报错**：跳跃途中 / 落定后手动横滑不触发答题、不报错；下一题自动重新定位。

### 8.4 回归自查
- 键盘方向键选择、回车 / 空格确认、R 重开；鼠标点荷叶 / 点选项；触屏点按均可完成一局 8 题。
- 答对 toast、星星、凑十 / 破十提示面板；答错摇晃 + hint 引导；通关 overlay 与最高分写入 `frog-jump-best`，刷新后读出。
- 窗口缩放后青蛙位置、视口滚动位置正确，无裁切、无横向溢出报错。
