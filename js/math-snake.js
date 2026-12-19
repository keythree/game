/* ============================================================
 * 算术贪吃蛇 · 一年级数学小游戏
 * HUD 出题，场上 4 个带数字苹果；吃对得分变长，吃错温和缩节减速并提示。
 * 撞墙 / 撞自己只弹回不死亡；答对 10 题通关。
 * 纯原生 JS（IIFE，"use strict"），无外部依赖。
 * ============================================================ */
(() => {
  "use strict";

  // ---------- 常量 ----------
  const COLS = 10;
  const ROWS = 10;
  const TARGET_ROUND = 10;
  const START_INTERVAL = { 1: 150, 2: 130 };
  const MIN_INTERVAL = 75;
  const STUN_MS = 1500;
  const STUN_FACTOR = 1.6;
  const REFILL_MS = 1200;
  const BEST_KEY = "math-snake-best";
  const SESSION_KEY = "math-snake-session";
  const STAR_POOL = 12;

  const FONT_STACK = '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif';

  const KIND_LABEL = {
    add: "加法",
    sub: "减法",
    missing: "填空",
    ten: "凑十法",
    pattern: "找规律",
    compare: "比大小",
    clock: "认识钟表",
  };

  // ---------- DOM ----------
  const canvas = document.getElementById("snake-canvas");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const lengthEl = document.getElementById("length");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayText = document.getElementById("overlay-text");
  const overlayRestart = document.getElementById("overlay-restart");
  const pauseBtn = document.getElementById("pause");
  const levelToggle = document.getElementById("level-toggle");
  const questionText = document.getElementById("question-text");
  const questionKind = document.getElementById("question-kind");
  const roundEl = document.getElementById("round");
  const guideEl = document.getElementById("guide");
  const hintPanel = document.getElementById("hint-panel");
  const hintText = document.getElementById("hint-text");
  const visualPanel = document.getElementById("visual-panel");
  const toast = document.getElementById("toast");
  const trophyImg = document.getElementById("trophy-img");

  const dirs = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };

  // ---------- 状态 ----------
  let snake;
  let dir;
  let queuedDir;
  let apples;
  let question;
  let score;
  let round; // 累计答对数
  let streak; // 连对次数
  let wrongCount; // 当前题目答错次数
  let best = readBest();
  let level; // 1 入门 / 2 挑战
  let paused = false;
  let over = false;
  let stunUntil = 0;
  let lastTick = 0;
  let touchStart = null;
  let refillTimer = null;
  let toastTimer = null;
  let stars = [];

  // ---------- 素材预加载（失败则程序化兜底） ----------
  function loadImage(src) {
    const holder = { img: new Image(), ok: false };
    holder.img.onload = () => { holder.ok = true; };
    holder.img.onerror = () => { holder.ok = false; };
    holder.img.src = src;
    return holder;
  }
  const images = {
    apple: loadImage("../assets/apple.svg"),
    head: loadImage("../assets/snake-head.svg"),
    star: loadImage("../assets/star.svg"),
  };

  // ---------- 工具 ----------
  function rand(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function pick(arr) {
    return arr[rand(0, arr.length - 1)];
  }

  function readBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY) || 0) || 0;
    } catch (e) {
      return 0;
    }
  }

  // ---------- 对局存档（可选，向后兼容；缺失/损坏按新局处理） ----------
  function validCell(p) {
    return p && Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= 0 && p.y >= 0 && p.x < COLS && p.y < ROWS;
  }

  function isValidSession(d) {
    if (!d || typeof d.score !== "number" || typeof d.round !== "number") return false;
    if (!Array.isArray(d.apples) || d.apples.length < 1) return false;
    if (!Array.isArray(d.snake) || d.snake.length < 3) return false;
    if (!d.question || !Array.isArray(d.question.choices) || typeof d.question.answer !== "number") return false;
    if (!d.apples.every(validCell)) return false;
    if (!d.snake.every(validCell)) return false;
    return true;
  }

  function readSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      return isValidSession(data) ? data : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession() {
    if (over) return;
    try {
      const data = {
        score,
        round,
        streak: typeof streak === "number" ? streak : 0,
        level,
        question,
        apples: apples.map((a) => ({ x: a.x, y: a.y, value: a.value, correct: a.correct })),
        snake: snake.map((p) => ({ x: p.x, y: p.y })),
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(data));
    } catch (e) {
      // 隐私模式等场景静默忽略
    }
  }

  function clearSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (e) {
      // 忽略
    }
  }

  function restoreSession(data) {
    score = data.score;
    round = data.round;
    streak = typeof data.streak === "number" ? data.streak : 0;
    level = data.level === 2 ? 2 : 1;
    question = data.question;
    apples = data.apples;
    snake = data.snake;
    wrongCount = 0;
    paused = false;
    over = false;
    stunUntil = 0;
    lastTick = 0;
    stars = [];
    dir = dirs.right;
    queuedDir = dir;
    levelToggle.textContent = level === 1 ? "入门" : "挑战";
    hideHintPanel();
    overlay.classList.remove("is-visible");
    trophyImg.style.display = "none";
    pauseBtn.textContent = "暂停";
    renderQuestionBar();
    updateHud();
  }

  // ---------- 出题 ----------
  // 本地兜底出题（设计 §7.3）：档位 1 保证和/差 ≤10，档位 2 为 20 以内。
  function localQuestion(lv) {
    const kinds = lv === 1 ? ["add", "sub"] : ["add", "sub", "missing"];
    const kind = pick(kinds);
    let a;
    let b;
    let op;
    let text;
    let hint;
    let visual;
    let answer;

    if (kind === "add") {
      if (lv === 1) {
        a = rand(1, 9);
        b = rand(1, 10 - a);
      } else {
        a = rand(2, 15);
        b = rand(2, Math.max(2, 20 - a));
      }
      op = "+";
      answer = a + b;
      text = a + " + " + b + " = ?";
      hint = "把 " + a + " 个圆点和 " + b + " 个圆点合在一起数一数。";
      visual = { type: "dots", a, b, op: "+" };
    } else if (kind === "sub") {
      a = lv === 1 ? rand(2, 10) : rand(5, 20);
      b = rand(1, a - 1);
      op = "-";
      answer = a - b;
      text = a + " − " + b + " = ?";
      hint = "先摆出全部圆点，划掉要减的，剩下的数一数。";
      visual = { type: "dots", a, b, op: "-" };
    } else {
      a = rand(2, 12);
      b = rand(1, Math.max(1, 20 - a));
      answer = b;
      text = a + " + □ = " + (a + b);
      hint = "从 " + a + " 开始接着数，数到 " + (a + b) + " 一共数了几个？";
      visual = { type: "dots", a, b, op: "+" };
    }

    const set = new Set([answer]);
    let guard = 0;
    while (set.size < 4 && guard < 200) {
      guard += 1;
      const delta = rand(1, 3) * (Math.random() < 0.5 ? -1 : 1);
      const candidate = answer + delta;
      if (candidate >= 0) set.add(candidate);
    }
    while (set.size < 4) set.add(answer + set.size + rand(1, 2));
    const choices = shuffle(Array.from(set)).map(String);
    return {
      kind,
      text,
      choices,
      answer: choices.indexOf(String(answer)),
      hint,
      visual,
    };
  }

  function getQuestion(lv) {
    // 档位 2 优先复用题库（add / sub / missing）；异常或字段不足时本地兜底。
    if (lv === 2 && window.MathQuestions) {
      try {
        const kinds = ["add", "sub", "missing"];
        const q = MathQuestions.make(pick(kinds));
        if (q && Array.isArray(q.choices) && q.choices.length >= 3 && typeof q.answer === "number") {
          return q;
        }
      } catch (e) {
        // 落入本地兜底
      }
    }
    return localQuestion(lv);
  }

  // ---------- 苹果布局 ----------
  function occupiedCells() {
    const taken = new Set(snake.map((p) => p.x + "," + p.y));
    apples.forEach((a) => taken.add(a.x + "," + a.y));
    return taken;
  }

  function randomEmptyCell() {
    const taken = occupiedCells();
    const cells = [];
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (!taken.has(x + "," + y)) cells.push({ x, y });
      }
    }
    if (!cells.length) return null;
    return cells[rand(0, cells.length - 1)];
  }

  function placeApples() {
    apples = [];
    const slots = question.choices.map((value, i) => ({
      value,
      correct: i === question.answer,
    }));
    shuffle(slots).forEach((slot) => {
      const cell = randomEmptyCell();
      if (cell) apples.push({ x: cell.x, y: cell.y, value: slot.value, correct: slot.correct });
    });
  }

  function scheduleRefill() {
    clearTimeout(refillTimer);
    refillTimer = setTimeout(() => {
      const cell = randomEmptyCell();
      if (!cell) return;
      const used = new Set(apples.map((a) => a.value));
      const pool = question.choices
        .map((v, i) => ({ v, correct: i === question.answer }))
        .filter((o) => !o.correct && !used.has(o.v));
      let slot;
      if (pool.length) {
        slot = pick(pool);
      } else {
        const correctVal = Number(question.choices[question.answer]);
        let candidate = correctVal + rand(1, 3) * (Math.random() < 0.5 ? -1 : 1);
        if (candidate < 0) candidate = correctVal + rand(1, 3);
        slot = { v: String(candidate), correct: false };
      }
      apples.push({ x: cell.x, y: cell.y, value: slot.v, correct: slot.correct });
    }, REFILL_MS);
  }

  // ---------- HUD / 提示 ----------
  function renderQuestionBar() {
    questionText.textContent = question.text;
    questionKind.textContent = KIND_LABEL[question.kind] || "练习";
    roundEl.textContent = "第 " + round + " / " + TARGET_ROUND + " 题";
    updateGuide();
  }

  function updateGuide() {
    if (!guideEl) return;
    guideEl.hidden = !(round === 0 && !over);
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    lengthEl.textContent = String(snake.length);
    if (score > best) {
      best = score;
      try {
        localStorage.setItem(BEST_KEY, String(best));
      } catch (e) {
        // 隐私模式等场景按 0 处理
      }
    }
    bestEl.textContent = String(best);
  }

  function showToast(text, type) {
    toast.textContent = text;
    toast.className = "kids-toast is-visible" + (type === "warn" ? " toast-warn" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 1700);
  }

  function renderVisual() {
    visualPanel.innerHTML = "";
    const v = question && question.visual;
    if (!v) return;

    if (v.type === "dots") {
      const wrap = document.createElement("div");
      wrap.className = "dots-wrap";
      const mkDot = (color, crossed) => {
        const dot = document.createElement("span");
        dot.className = "dot" + (crossed ? " crossed" : "");
        dot.style.background = color;
        return dot;
      };
      if (v.op === "+") {
        const rowA = document.createElement("div");
        rowA.className = "dots-row";
        for (let i = 0; i < v.a; i += 1) rowA.appendChild(mkDot("#FFA94D", false));
        const rowB = document.createElement("div");
        rowB.className = "dots-row";
        for (let i = 0; i < v.b; i += 1) rowB.appendChild(mkDot("#6FC3E8", false));
        wrap.append(rowA, rowB);
      } else {
        const row = document.createElement("div");
        row.className = "dots-row";
        for (let i = 0; i < v.a; i += 1) row.appendChild(mkDot("#FFA94D", i >= v.a - v.b));
        wrap.appendChild(row);
      }
      visualPanel.appendChild(wrap);
    } else if (v.type === "tenFrame") {
      const frame = document.createElement("div");
      frame.className = "tenframe";
      for (let i = 0; i < 10; i += 1) {
        const cell = document.createElement("div");
        cell.className = "cell";
        if (i < v.filled) {
          const dot = document.createElement("span");
          dot.className = "dot";
          cell.appendChild(dot);
        }
        frame.appendChild(cell);
      }
      visualPanel.appendChild(frame);
    }
  }

  function showHintPanel() {
    hintText.textContent = "💡 " + question.hint;
    hintPanel.hidden = false;
    // 挑战档：第二次答错才展示圆点/十格盘；入门档：答错立即展示。
    if (level === 2 && wrongCount < 2) {
      visualPanel.innerHTML = "";
    } else {
      renderVisual();
    }
  }

  function hideHintPanel() {
    hintPanel.hidden = true;
    visualPanel.innerHTML = "";
  }

  // ---------- 结算 ----------
  function endGame(won) {
    over = true;
    clearTimeout(refillTimer);
    clearSession();
    if (won) {
      const cheer = pick([
        "小蛇跟着你长大啦！",
        "算术小能手，方向感也很棒！",
        "再来一局，挑战更快速度！",
      ]);
      overlayTitle.textContent = "完美通关！";
      overlayText.textContent =
        "答对 " + round + " 题，得分 " + score + "，连对 " + streak + " 次。最高分 " + best + "。" + cheer;
      overlayRestart.textContent = "重新开始";
      trophyImg.style.display = "block";
    }
    overlay.classList.add("is-visible");
  }

  // ---------- 吃食判定 ----------
  function questionWithAnswer() {
    const ans = question.choices[question.answer];
    return question.text.replace("= ?", "= " + ans).replace("□", ans);
  }

  function onCorrect(eaten) {
    const bonus = streak >= 1 ? 2 : 0; // 连对第 2 题起 +2
    score += 10 + bonus;
    streak += 1;
    round += 1;
    // 变长：已 unshift，不再 pop 尾节。
    spawnStars(snake[0]);

    const base = pick(["答对啦！", "找得真准！", "太棒了！又对一题"]);
    let msg = base + " " + questionWithAnswer();
    if (bonus > 0) msg += " 连对 +2！";
    showToast(msg, "ok");
    hideHintPanel();

    if (round >= TARGET_ROUND) {
      endGame(true);
      return;
    }
    // 未手动切换时，答对 3 题自动升入挑战档。
    if (level === 1 && round >= 3) {
      level = 2;
      levelToggle.textContent = "挑战";
    }
    question = getQuestion(level);
    wrongCount = 0;
    placeApples();
    renderQuestionBar();
    saveSession();
  }

  function onWrong(eaten) {
    streak = 0;
    apples = apples.filter((a) => a !== eaten);
    stunUntil = performance.now() + STUN_MS;
    // 缩节 1 节，长度不低于初始 3 节。
    snake.pop();
    if (snake.length > 3) snake.pop();
    wrongCount += 1;

    const wrongMsg = pick([
      "再想想：" + question.text + " 数一数苹果上的数字。",
      "这颗苹果不对哦，题目算出来是多少呢？看看提示。",
      "别着急，先把算式的结果想出来，再去吃那颗苹果。",
    ]);
    showToast(wrongMsg, "warn");
    showHintPanel();
    scheduleRefill();
    saveSession();
  }

  function effectiveInterval(now) {
    const base = Math.max(MIN_INTERVAL, START_INTERVAL[level] - Math.floor(score / 20) * 6);
    if (now < stunUntil) return base * STUN_FACTOR;
    return base;
  }

  function tick(now) {
    dir = queuedDir;
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    const hitWall = head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS;
    const hitSelf = snake.some((part, i) => i < snake.length - 1 && part.x === head.x && part.y === head.y);

    if (hitWall || hitSelf) {
      // 儿童友好：弹回上一格，不进入墙内，不判负；短暂减速并提示。
      stunUntil = now + STUN_MS;
      showToast("小心方向哦，慢慢转过来。", "warn");
      return;
    }

    snake.unshift(head);
    const eaten = apples.find((a) => a.x === head.x && a.y === head.y);
    if (eaten) {
      if (eaten.correct) onCorrect(eaten);
      else onWrong(eaten);
    } else {
      snake.pop();
    }
    updateHud();
  }

  // ---------- 暂停 / 重开 ----------
  function togglePause() {
    if (over) return;
    paused = !paused;
    pauseBtn.textContent = paused ? "继续" : "暂停";
    if (paused) {
      overlayTitle.textContent = "已暂停";
      overlayText.textContent = "按空格或点击继续。";
      overlayRestart.textContent = "继续";
      overlay.classList.add("is-visible");
    } else {
      overlayRestart.textContent = "重新开始";
      overlay.classList.remove("is-visible");
    }
  }

  function reset() {
    clearTimeout(refillTimer);
    clearTimeout(toastTimer);
    clearSession();
    snake = [
      { x: 5, y: 5 },
      { x: 4, y: 5 },
      { x: 3, y: 5 },
    ];
    dir = dirs.right;
    queuedDir = dir;
    score = 0;
    round = 0;
    streak = 0;
    wrongCount = 0;
    level = 1;
    levelToggle.textContent = "入门";
    paused = false;
    over = false;
    stunUntil = 0;
    lastTick = 0;
    stars = [];
    question = getQuestion(level);
    placeApples();
    hideHintPanel();
    overlay.classList.remove("is-visible");
    trophyImg.style.display = "none";
    pauseBtn.textContent = "暂停";
    overlayRestart.textContent = "重新开始";
    renderQuestionBar();
    updateHud();
    draw();
  }

  function toggleLevel() {
    level = level === 1 ? 2 : 1;
    levelToggle.textContent = level === 1 ? "入门" : "挑战";
    question = getQuestion(level);
    wrongCount = 0;
    placeApples();
    hideHintPanel();
    renderQuestionBar();
    saveSession();
  }

  // ---------- 方向输入 ----------
  function setDirection(name) {
    const next = dirs[name];
    if (!next || over) return;
    if (paused) {
      paused = false;
      pauseBtn.textContent = "暂停";
      overlay.classList.remove("is-visible");
    }
    if (next.x === -dir.x && next.y === -dir.y) return; // 禁止 180° 掉头
    queuedDir = next;
  }

  function onKey(event) {
    const key = event.key.toLowerCase();
    const map = {
      arrowup: "up",
      w: "up",
      arrowdown: "down",
      s: "down",
      arrowleft: "left",
      a: "left",
      arrowright: "right",
      d: "right",
    };
    if (map[key]) {
      event.preventDefault();
      setDirection(map[key]);
    } else if (key === " " || key === "spacebar") {
      event.preventDefault();
      togglePause();
    } else if (key === "r") {
      reset();
    } else if (key === "enter" && overlay.classList.contains("is-visible")) {
      reset();
    }
  }

  function handleSwipe(event) {
    if (!touchStart) return;
    const dx = event.clientX - touchStart.x;
    const dy = event.clientY - touchStart.y;
    if (Math.hypot(dx, dy) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) setDirection(dx > 0 ? "right" : "left");
    else setDirection(dy > 0 ? "down" : "up");
    touchStart = { x: event.clientX, y: event.clientY };
  }

  // ---------- Canvas 尺寸 ----------
  function applyCanvasSize(cssSize) {
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    canvas.style.width = cssSize + "px";
    canvas.style.height = cssSize + "px";
    canvas.width = Math.round(cssSize * dpr);
    canvas.height = Math.round(cssSize * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function resizeCanvas() {
    // 宽度优先：棋盘边长取容器宽与 520 的较小值；纵向不足时页面自然滚动，不压缩棋盘。
    const parentWidth = canvas.parentElement.clientWidth || 520;
    const cssSize = Math.min(520, parentWidth);
    applyCanvasSize(cssSize);
  }

  // ---------- 绘制 ----------
  function roundRectPath(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function spawnStars(head) {
    for (let i = 0; i < 3; i += 1) {
      if (stars.length >= STAR_POOL) stars.shift();
      stars.push({
        x: head.x,
        y: head.y,
        life: 1,
        vx: (Math.random() - 0.5) * 0.02,
        vy: -0.02 - Math.random() * 0.02,
      });
    }
  }

  function drawStars(cell) {
    stars = stars.filter((s) => s.life > 0);
    stars.forEach((s) => {
      s.x += s.vx;
      s.y += s.vy;
      s.life -= 0.03;
      const cx = s.x * cell + cell / 2;
      const cy = s.y * cell + cell / 2;
      const r = cell * 0.3 * Math.max(0.3, s.life);
      if (images.star.ok) {
        ctx.drawImage(images.star.img, cx - r, cy - r, r * 2, r * 2);
      } else {
        ctx.fillStyle = "#FFA94D";
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  function drawApple(apple, cell) {
    const cx = apple.x * cell + cell / 2;
    const cy = apple.y * cell + cell / 2;
    const r = cell * 0.42;
    if (images.apple.ok) {
      ctx.drawImage(images.apple.img, cx - r, cy - r, r * 2, r * 2);
    } else {
      // 兜底：红苹果 + 白色留白 + 果柄绿叶（同款配色）
      ctx.fillStyle = "#FF8A80";
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#8B5E3C";
      ctx.lineWidth = Math.max(2, cell * 0.06);
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.8);
      ctx.lineTo(cx, cy - r * 1.15);
      ctx.stroke();
      ctx.fillStyle = "#7BC96F";
      ctx.beginPath();
      ctx.ellipse(cx + r * 0.35, cy - r * 0.95, r * 0.3, r * 0.18, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // 白色圆角徽章：宽度按实测文字宽度 + 左右内边距，两位数字不裁切。
    const fontSize = window.innerWidth < 720 ? 28 : 32;
    ctx.font = "800 " + fontSize + "px " + FONT_STACK;
    const textWidth = ctx.measureText(apple.value).width;
    const padX = 4;
    const badgeW = textWidth + padX * 2;
    const badgeH = Math.max(fontSize * 1.12, cell * 0.56);
    ctx.fillStyle = "#FFFFFF";
    roundRectPath(cx - badgeW / 2, cy - badgeH / 2, badgeW, badgeH, badgeH / 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(74, 55, 40, 0.18)";
    ctx.lineWidth = Math.max(1.2, cell * 0.03);
    ctx.stroke();

    ctx.fillStyle = "#4A3728";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(apple.value, cx, cy + fontSize * 0.04);
  }

  function drawSnakePart(part, index, cell) {
    const pad = index === 0 ? cell * 0.1 : cell * 0.16;
    const x = part.x * cell + pad;
    const y = part.y * cell + pad;
    const s = cell - pad * 2;

    if (index === 0) {
      if (images.head.ok) {
        ctx.save();
        ctx.translate(x + s / 2, y + s / 2);
        const angle =
          dir === dirs.right ? 0 : dir === dirs.down ? Math.PI / 2 : dir === dirs.left ? Math.PI : -Math.PI / 2;
        ctx.rotate(angle);
        ctx.drawImage(images.head.img, -s / 2, -s / 2, s, s);
        ctx.restore();
      } else {
        ctx.fillStyle = "#7BC96F";
        roundRectPath(x, y, s, s, cell * 0.2);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(x + s * 0.7, y + s * 0.35, cell * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#4A3728";
        ctx.beginPath();
        ctx.arc(x + s * 0.72, y + s * 0.35, cell * 0.055, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = index % 2 === 0 ? "#7BC96F" : "#9CD88F";
      roundRectPath(x, y, s, s, cell * 0.18);
      ctx.fill();
    }
  }

  function draw() {
    const size = canvas.clientWidth || 520;
    const cell = size / COLS;
    ctx.clearRect(0, 0, size, size);

    ctx.fillStyle = "#FFF8EC";
    roundRectPath(0, 0, size, size, 16);
    ctx.fill();

    ctx.strokeStyle = "rgba(74, 55, 40, 0.08)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= COLS; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell);
      ctx.lineTo(size, i * cell);
      ctx.stroke();
    }

    apples.forEach((apple) => drawApple(apple, cell));
    drawStars(cell);
    snake.forEach((part, index) => drawSnakePart(part, index, cell));
  }

  // ---------- 主循环 ----------
  function loop(now) {
    if (!paused && !over && now - lastTick >= effectiveInterval(now)) {
      tick(now);
      lastTick = now;
    }
    draw();
    requestAnimationFrame(loop);
  }

  // ---------- 事件绑定 ----------
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    touchStart = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener("pointermove", handleSwipe);
  canvas.addEventListener("pointerup", (event) => {
    handleSwipe(event);
    touchStart = null;
  });
  canvas.addEventListener("pointercancel", () => {
    touchStart = null;
  });

  document.querySelectorAll(".dpad button").forEach((button) => {
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      setDirection(button.dataset.dir);
    });
    button.addEventListener("click", () => setDirection(button.dataset.dir));
  });

  document.getElementById("restart").addEventListener("click", reset);
  pauseBtn.addEventListener("click", togglePause);
  levelToggle.addEventListener("click", toggleLevel);
  overlayRestart.addEventListener("click", () => {
    if (paused && !over) togglePause();
    else reset();
  });

  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", () => {
    resizeCanvas();
    draw();
  });

  // ---------- 启动 ----------
  resizeCanvas();
  const savedSession = readSession();
  if (savedSession) {
    restoreSession(savedSession);
  } else {
    reset();
  }
  window.addEventListener("beforeunload", saveSession);
  requestAnimationFrame(() => {
    resizeCanvas();
    draw();
  });
  requestAnimationFrame(loop);
})();
