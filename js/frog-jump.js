/* 数轴青蛙跳：0–20 数轴上选加法/减法得数，青蛙逐格跳跃演示“接着数”。
 * 纯原生 JS（IIFE，"use strict"），无构建工具、无外部网络依赖。
 * 题库复用全局 MathQuestions（../js/math-questions.js）。
 */
(() => {
  "use strict";

  const BEST_KEY = "frog-jump-best";
  const ROUND_TARGET = 8;
  const PAD_COUNT = 21;
  const STEP_MS = 260;      // 每格跳跃动画时长
  const PAUSE_MS = 120;      // 格间停顿
  const SHAKE_MS = 500;      // 答错摇晃锁定时长

  // ---- DOM 引用 ----
  const padsTrack = document.getElementById("pads-track");
  const frogEl = document.getElementById("frog");
  const bubble = document.getElementById("count-bubble");
  const choicesEl = document.getElementById("choices");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const roundEl = document.getElementById("round");
  const questionText = document.getElementById("question-text");
  const questionKind = document.getElementById("question-kind");
  const overlay = document.getElementById("overlay");
  const overlayText = document.getElementById("overlay-text");
  const overlayRestart = document.getElementById("overlay-restart");
  const restartBtn = document.getElementById("restart");
  const levelToggle = document.getElementById("level-toggle");
  const hintPanel = document.getElementById("hint-panel");
  const hintText = document.getElementById("hint-text");
  const visualPanel = document.getElementById("visual-panel");
  const toast = document.getElementById("toast");

  // ---- 状态 ----
  let currentQuestion = null;
  let startPad = 0;
  let targetPad = 0;
  let options = [];          // { value, button, chosen }
  let score = 0;
  let round = 1;
  let streak = 0;
  let best = readBest();
  let frogPad = 0;
  let animating = false;
  let focusIndex = 0;
  let level = 1;              // 1 入门 / 2 挑战
  let levelManual = false;
  let token = 0;              // 动画代次，重开后使未完成回调失效
  let timers = [];
  let toastTimer = null;

  // ---- 工具 ----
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

  function later(fn, ms) {
    const id = window.setTimeout(fn, ms);
    timers.push(id);
  }

  function clearTimers() {
    timers.forEach((id) => window.clearTimeout(id));
    timers = [];
  }

  function readBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch (err) {
      return 0;
    }
  }

  function writeBest(value) {
    try {
      localStorage.setItem(BEST_KEY, String(value));
    } catch (err) {
      // 隐私模式等场景下静默兜底
    }
  }

  // ---- 出题 ----
  function parseQuestion(q) {
    if (!q || !q.text || !Array.isArray(q.choices)) return null;
    const m = /^(\d+)\s*([+\-−])\s*(\d+)/.exec(q.text);
    if (!m) return null;
    const a = Number(m[1]);
    const op = m[2] === "−" ? "-" : m[2];
    const b = Number(m[3]);
    const choices = q.choices.map(Number);
    if (choices.some((c) => Number.isNaN(c))) return null;
    const answer = Number(choices[q.answer]);
    if (Number.isNaN(answer) || answer < 0 || answer > 20) return null;
    if (op === "+" && a + b !== answer) return null;
    if (op === "-" && a - b !== answer) return null;
    return {
      kind: op === "+" ? "add" : "sub",
      text: q.text,
      choices,
      answer,
      hint: q.hint || (op === "+"
        ? "从第一个数往后数，数够第二个数就是答案。"
        : "从被减数往回数，划掉要减的部分。"),
      visual: q.visual || null,
      a, b, op,
    };
  }

  function makeChoices(answer, count, lvl) {
    const set = new Set([answer]);
    const spread = lvl === 1 ? 3 : 2;
    let guard = 0;
    while (set.size < count && guard < 200) {
      guard += 1;
      const delta = rand(1, spread) * (Math.random() < 0.5 ? -1 : 1);
      const candidate = answer + delta;
      if (candidate >= 0 && candidate <= 20) set.add(candidate);
    }
    while (set.size < count) set.add((answer + set.size) % 21);
    return shuffle(Array.from(set)).map(Number);
  }

  function generateFallback(lvl) {
    let a, b, op, answer;
    if (lvl === 1) {
      op = Math.random() < 0.5 ? "+" : "-";
      if (op === "+") {
        a = rand(1, 7);
        b = rand(1, Math.min(3, 10 - a));
        answer = a + b;
      } else {
        a = rand(5, 10);
        b = rand(1, Math.min(3, a - 1));
        answer = a - b;
      }
    } else {
      op = Math.random() < 0.5 ? "+" : "-";
      if (op === "+") {
        a = rand(2, 15);
        b = rand(2, 20 - a);
        answer = a + b;
      } else {
        a = rand(10, 20);
        b = rand(3, a - 1);
        answer = a - b;
      }
    }
    const choices = makeChoices(answer, lvl === 1 ? 3 : 4, lvl);
    return {
      kind: op === "+" ? "add" : "sub",
      text: a + " " + (op === "+" ? "+" : "−") + " " + b + " = ?",
      choices,
      answer,
      hint: op === "+"
        ? "从第一个数往后数，数够第二个数就是答案。"
        : "从被减数往回数，划掉要减的部分。",
      visual: { type: "dots", a, b, op },
      a, b, op,
    };
  }

  function buildQuestion() {
    if (level === 2 && window.MathQuestions) {
      const kind = Math.random() < 0.5 ? "add" : "sub";
      const parsed = parseQuestion(window.MathQuestions.make(kind));
      if (parsed) return parsed;
    }
    return generateFallback(level);
  }

  // ---- 数轴渲染 ----
  function buildPads() {
    padsTrack.innerHTML = "";
    for (let i = 0; i < PAD_COUNT; i += 1) {
      const pad = document.createElement("div");
      pad.className = "pad";
      pad.dataset.pad = String(i);
      pad.innerHTML =
        '<img class="pad-img" src="../assets/lily-pad.svg" alt="" />' +
        '<span class="pad-num">' + i + "</span>";
      pad.addEventListener("click", () => onPadClick(i));
      padsTrack.appendChild(pad);
    }
    padsTrack.appendChild(frogEl);
    padsTrack.appendChild(bubble);
  }

  function padEl(i) {
    return padsTrack.querySelector('[data-pad="' + i + '"]');
  }

  function placeFrog(padIndex) {
    frogPad = padIndex;
    const pad = padEl(padIndex);
    if (!pad) return;
    frogEl.style.left = pad.offsetLeft + 2 + "px";
    positionBubble();
  }

  function positionBubble() {
    const pad = padEl(frogPad);
    if (!pad) return;
    bubble.style.left = pad.offsetLeft + 28 + "px";
  }

  function showBubble(num) {
    bubble.textContent = String(num);
    bubble.hidden = false;
    bubble.classList.remove("anim-pop");
    void bubble.offsetWidth;
    bubble.classList.add("anim-pop");
    positionBubble();
  }

  function highlightPads() {
    padsTrack.querySelectorAll(".pad").forEach((p) => {
      p.classList.remove("selectable", "current", "landed");
    });
    const padSet = new Set(options.map((o) => o.value));
    padSet.forEach((v) => {
      const pad = padEl(v);
      if (pad) pad.classList.add("selectable");
    });
    const cur = padEl(frogPad);
    if (cur) cur.classList.add("current");
  }

  // ---- 选项按钮 ----
  function renderChoices() {
    choicesEl.innerHTML = "";
    options.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice";
      btn.textContent = String(opt.value);
      btn.addEventListener("click", () => onChoice(options.indexOf(opt)));
      choicesEl.appendChild(btn);
      opt.button = btn;
    });
  }

  function updateKindLabel() {
    questionKind.textContent = currentQuestion.op === "+" ? "加法" : "减法";
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
    roundEl.textContent = "第 " + Math.min(round, ROUND_TARGET) + " / " + ROUND_TARGET + " 题";
  }

  function newQuestion() {
    clearHint();
    currentQuestion = buildQuestion();
    startPad = currentQuestion.a;
    targetPad = currentQuestion.answer;
    options = currentQuestion.choices.map((value) => ({ value, button: null, chosen: false }));
    focusIndex = 0;
    renderChoices();
    updateKindLabel();
    questionText.textContent = currentQuestion.text;
    placeFrog(startPad);
    highlightPads();
    updateHud();
  }

  // ---- 反馈 ----
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("is-visible");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 1800);
  }

  function correctToast(q, bonus) {
    const base = [
      "跳对啦！" + q.text.replace("?", String(q.answer)),
      "接着数真厉害！" + q.text.replace("?", String(q.answer)),
      "小青蛙稳稳落地，又对一题！",
    ];
    let msg = base[rand(0, base.length - 1)];
    if (bonus > 0) msg += "  +" + bonus + " 连对";
    return msg;
  }

  function wrongToast(q) {
    if (q.op === "+") {
      return "再想想：" + q.a + " 往后数 " + q.b + " 个是几？";
    }
    return "这颗荷叶不对哦，从 " + q.a + " 往回数一数看。";
  }

  function showStar() {
    let star = document.getElementById("star-pop");
    if (!star) {
      star = document.createElement("img");
      star.id = "star-pop";
      star.src = "../assets/star.svg";
      star.alt = "";
      padsTrack.appendChild(star);
    }
    const pad = padEl(targetPad);
    if (pad) star.style.left = pad.offsetLeft + 24 + "px";
    star.style.opacity = "1";
    star.classList.remove("anim-pop");
    void star.offsetWidth;
    star.classList.add("anim-pop");
    later(() => {
      star.style.opacity = "0";
    }, 700);
  }

  function clearHint() {
    hintPanel.hidden = true;
    hintText.textContent = "💡";
    visualPanel.innerHTML = "";
  }

  function showHint(q) {
    hintPanel.hidden = false;
    hintText.textContent = "💡 " + q.hint;
    renderVisual(q.visual);
  }

  function renderVisual(visual) {
    visualPanel.innerHTML = "";
    if (!visual) return;
    if (visual.type === "dots") {
      const wrap = document.createElement("div");
      wrap.className = "dots";
      wrap.appendChild(dotsColumn(visual.a, "+", false));
      wrap.appendChild(dotsColumn(visual.b, visual.op === "-" ? "−" : "+", visual.op === "-"));
      visualPanel.appendChild(wrap);
    } else if (visual.type === "tenFrame") {
      const frame = document.createElement("div");
      frame.className = "tenframe";
      for (let i = 0; i < 10; i += 1) {
        const cell = document.createElement("div");
        cell.className = "cell";
        if (i < visual.filled) cell.innerHTML = '<span class="dot"></span>';
        frame.appendChild(cell);
      }
      visualPanel.appendChild(frame);
    }
  }

  function dotsColumn(count, label, crossed) {
    const col = document.createElement("div");
    col.className = "dots-col";
    const lab = document.createElement("div");
    lab.className = "dots-label";
    lab.textContent = label + " " + count;
    const row = document.createElement("div");
    row.className = "dots-row";
    for (let i = 0; i < count; i += 1) {
      const dot = document.createElement("span");
      dot.className = "mini-dot" + (crossed ? " crossed" : "");
      row.appendChild(dot);
    }
    col.appendChild(lab);
    col.appendChild(row);
    return col;
  }

  // ---- 选择与跳跃 ----
  function onChoice(i) {
    if (animating || !currentQuestion) return;
    const opt = options[i];
    if (!opt || opt.chosen) return;
    if (opt.value === targetPad) handleCorrect(i);
    else handleWrong(i);
  }

  function onPadClick(value) {
    if (animating || !currentQuestion) return;
    const idx = options.findIndex((o) => o.value === value);
    if (idx < 0) return;
    onChoice(idx);
  }

  function handleCorrect(i) {
    animating = true;
    const opt = options[i];
    opt.chosen = true;
    opt.button.classList.add("correct");
    clearHint();

    streak += 1;
    const bonus = streak >= 2 ? 2 : 0;
    score += 10 + bonus;
    updateHud();

    const q = currentQuestion;
    const dir = q.op === "+" ? 1 : -1;
    const steps = q.b;
    const stepToken = token;
    let current = startPad;

    bubble.hidden = false;
    let delay = 0;
    for (let s = 1; s <= steps; s += 1) {
      if (s > 1) delay += PAUSE_MS;
      const next = current + dir;
      later(() => {
        if (token !== stepToken) return;
        current = next;
        placeFrog(current);
        highlightPads();
        showBubble(current);
      }, delay);
      delay += STEP_MS;
    }

    later(() => {
      if (token !== stepToken) return;
      placeFrog(targetPad);
      highlightPads();
      const target = padEl(targetPad);
      if (target) target.classList.add("landed");
      frogEl.classList.add("anim-cheer");
      showStar();
      bubble.hidden = true;
      showToast(correctToast(q, bonus));
      // 跨越 10 时提示凑十/破十，展开提示面板展示十格盘
      if ((q.op === "+" && startPad < 10 && targetPad > 10) ||
          (q.op === "-" && startPad > 10 && targetPad < 10)) {
        hintPanel.hidden = false;
        hintText.textContent = q.op === "+"
          ? "凑成十，再接着数！"
          : "破十往回减，数一数剩下几个！";
        renderVisual({ type: "tenFrame", filled: Math.min(10, Math.max(0, targetPad)) });
      }
      later(() => {
        frogEl.classList.remove("anim-cheer");
        animating = false;
        advanceRound();
      }, 600);
    }, delay);
  }

  function handleWrong(i) {
    animating = true;
    streak = 0;
    const opt = options[i];
    opt.chosen = true;
    opt.button.classList.add("wrong");
    opt.button.disabled = true;
    frogEl.classList.add("anim-shake");
    showHint(currentQuestion);
    showToast(wrongToast(currentQuestion));
    const stepToken = token;
    later(() => {
      if (token !== stepToken) return;
      frogEl.classList.remove("anim-shake");
      animating = false;
    }, SHAKE_MS);
  }

  function advanceRound() {
    round += 1;
    if (round > ROUND_TARGET) {
      win();
      return;
    }
    // 未手动切换档位时，连对 3 题自动进入挑战档
    if (!levelManual && level === 1 && streak >= 3) {
      level = 2;
      updateLevelToggle();
    }
    newQuestion();
  }

  // ---- 通关结算 ----
  function randomCheer() {
    const cheers = [
      "数轴上的小路你都认识啦！",
      "凑十小能手，跳得又稳又准！",
      "再来一局，挑战 20 以内的题目！",
    ];
    return cheers[rand(0, cheers.length - 1)];
  }

  function win() {
    animating = false;
    if (score > best) {
      best = score;
      writeBest(best);
    }
    overlayText.textContent =
      "答对 " + ROUND_TARGET + " 题，得分 " + score + "，连对 " + streak + " 次。最高分 " + best + "。" +
      randomCheer();
    overlay.classList.add("is-visible");
    updateHud();
  }

  // ---- 重开 ----
  function restart() {
    token += 1;
    clearTimers();
    score = 0;
    round = 1;
    streak = 0;
    animating = false;
    levelManual = false;
    bubble.hidden = true;
    overlay.classList.remove("is-visible");
    clearHint();
    updateLevelToggle();
    updateHud();
    newQuestion();
  }

  function updateLevelToggle() {
    levelToggle.textContent = level === 1 ? "入门" : "挑战";
    levelToggle.setAttribute("aria-pressed", String(level === 2));
  }

  // ---- 键盘 ----
  function moveFocus(dx) {
    const n = options.length;
    if (!n) return;
    focusIndex = (focusIndex + dx + n) % n;
    if (options[focusIndex].button) options[focusIndex].button.focus();
  }

  function onKey(event) {
    const key = event.key.toLowerCase();
    if (overlay.classList.contains("is-visible")) {
      if (key === "enter" || key === " ") {
        event.preventDefault();
        restart();
      } else if (key === "r") {
        restart();
      }
      return;
    }
    if (key === "arrowleft") {
      event.preventDefault();
      moveFocus(-1);
    } else if (key === "arrowright") {
      event.preventDefault();
      moveFocus(1);
    } else if (key === "enter" || key === " ") {
      event.preventDefault();
      if (!animating) onChoice(focusIndex);
    } else if (key === "r") {
      restart();
    }
  }

  // ---- 事件绑定 ----
  choicesEl.addEventListener("focusin", (event) => {
    const idx = options.findIndex((o) => o.button === event.target);
    if (idx >= 0) focusIndex = idx;
  });

  restartBtn.addEventListener("click", restart);
  overlayRestart.addEventListener("click", restart);
  levelToggle.addEventListener("click", () => {
    level = level === 1 ? 2 : 1;
    levelManual = true;
    updateLevelToggle();
    if (!animating) newQuestion();
  });

  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", () => placeFrog(frogPad));

  // ---- 启动 ----
  buildPads();
  updateLevelToggle();
  newQuestion();
})();
