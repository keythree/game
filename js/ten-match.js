(() => {
  "use strict";

  const BEST_KEY = "ten-match-best";
  // 凑十基础对：(1,9) … (9,1)，含 (5,5)
  const PAIRS = [[1, 9], [2, 8], [3, 7], [4, 6], [5, 5], [6, 4], [7, 3], [8, 2], [9, 1]];
  const MATCH_COUNT = 8;
  const FLIP_BACK_EASY = 700;
  const FLIP_BACK_HARD = 600;

  const board = document.getElementById("board");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const movesEl = document.getElementById("moves");
  const timeEl = document.getElementById("time");
  const overlay = document.getElementById("overlay");
  const overlayText = document.getElementById("overlay-text");
  const restartBtn = document.getElementById("restart");
  const overlayRestart = document.getElementById("overlay-restart");
  const levelToggle = document.getElementById("level-toggle");
  const hintPanel = document.getElementById("hint-panel");
  const hintText = document.getElementById("hint-text");
  const visualPanel = document.getElementById("visual-panel");
  const toast = document.getElementById("toast");

  let cards = [];
  let first = null;
  let lock = false;
  let moves = 0;
  let matched = 0;
  let seconds = 0;
  let timer = null;
  let started = false;
  let focusIndex = 0;
  let level = 1; // 1 入门 / 2 挑战
  let manualLevel = false;
  let combo = 0;
  let bonus = 0;
  let best = readBest();
  let toastTimer = null;

  const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function formatTime(total) {
    const m = Math.floor(total / 60);
    const s = String(total % 60).padStart(2, "0");
    return m + ":" + s;
  }

  function readBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch (_) {
      return 0;
    }
  }

  function saveBest(value) {
    try {
      localStorage.setItem(BEST_KEY, String(value));
    } catch (_) {
      /* 隐私模式等场景下静默兜底 */
    }
  }

  function currentScore() {
    if (!started) return 0;
    return Math.max(0, matched * 10 + bonus - moves * 2 - seconds * 2);
  }

  function updateHud() {
    scoreEl.textContent = String(currentScore());
    bestEl.textContent = String(best);
    movesEl.textContent = String(moves);
    timeEl.textContent = formatTime(seconds);
  }

  function startTimer() {
    if (started) return;
    started = true;
    timer = window.setInterval(() => {
      seconds += 1;
      updateHud();
    }, 1000);
  }

  function stopTimer() {
    if (timer) window.clearInterval(timer);
    timer = null;
  }

  /* ---------- 牌组生成 ---------- */

  function buildDeck() {
    const chosen = shuffle(PAIRS).slice(0, MATCH_COUNT);
    const raw = [];
    chosen.forEach((p) => {
      raw.push({ value: p[0] });
      raw.push({ value: p[1] });
    });
    const deck = shuffle(raw);
    // 挑战档算式牌：得数大于 1 的牌里随机挑一半（8 张）显示算式
    const candidates = [];
    deck.forEach((c, i) => {
      if (c.value > 1) candidates.push(i);
    });
    const formulaIdx = new Set(shuffle(candidates).slice(0, 8));
    deck.forEach((c, i) => {
      c.formula = formulaIdx.has(i);
      if (c.formula) {
        const a = rand(1, c.value - 1);
        c.formulaText = a + " + " + (c.value - a);
      }
    });
    return deck;
  }

  function faceHTML(card) {
    if (level === 2 && card.formula) {
      return '<span class="card-formula">' + card.formulaText + "</span>";
    }
    let html = '<span class="card-number">' + card.value + "</span>";
    if (level === 1) {
      let dots = '<span class="card-dots">';
      for (let i = 0; i < card.value; i += 1) dots += '<span class="card-dot"></span>';
      dots += "</span>";
      html += dots;
    }
    return html;
  }

  /* ---------- 反馈 ---------- */

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("is-visible");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 1800);
  }

  const MATCH_LINES = ["太棒了！", "凑对啦！", "真厉害！"];
  const MISS_LINES = [
    (a) => "差一点！想一想：" + a + " 加几才等于 10 呢？",
    () => "再看看，这两张合起来是多少？换一对试试。",
    () => "别着急，数一数圆点，找找和它凑成 10 的朋友。"
  ];

  function showMatchToast(a, b, pairBonus) {
    const line = MATCH_LINES[Math.floor(Math.random() * MATCH_LINES.length)];
    let msg = line + " " + a + " + " + b + " = 10";
    if (pairBonus > 0) msg += " 连对 +" + pairBonus + "！";
    showToast(msg);
  }

  function showStar(button) {
    const star = document.createElement("img");
    star.src = "../assets/star.svg";
    star.alt = "";
    star.className = "card-star";
    star.setAttribute("aria-hidden", "true");
    button.appendChild(star);
    window.setTimeout(() => {
      if (star.parentNode) star.parentNode.removeChild(star);
    }, 800);
  }

  function renderVisual(a) {
    visualPanel.innerHTML = "";
    const frame = document.createElement("div");
    frame.className = "tenframe";
    for (let i = 0; i < 10; i += 1) {
      const cell = document.createElement("div");
      cell.className = "cell";
      if (i < a) {
        const dot = document.createElement("span");
        dot.className = "dot";
        cell.appendChild(dot);
      }
      frame.appendChild(cell);
    }
    visualPanel.appendChild(frame);
  }

  function showHint(a) {
    let hint = "想一想：" + a + " 和几能凑成 10？";
    let filled = a;
    try {
      if (window.MathQuestions) {
        const q = MathQuestions.make("ten");
        if (q && q.hint) hint = q.hint;
        if (q && q.visual && q.visual.type === "tenFrame") filled = q.visual.filled;
      }
    } catch (_) {
      /* 题库异常时使用自生成引导语 */
    }
    hintText.textContent = "💡 " + hint;
    renderVisual(filled);
    hintPanel.hidden = false;
  }

  function showMissFeedback(prev, cur) {
    prev.button.classList.add("anim-shake");
    cur.button.classList.add("anim-shake");
    const line = MISS_LINES[Math.floor(Math.random() * MISS_LINES.length)];
    showToast(line(prev.value));
    showHint(prev.value);
    window.setTimeout(() => {
      prev.button.classList.remove("anim-shake");
      cur.button.classList.remove("anim-shake");
    }, 500);
  }

  /* ---------- 难度 ---------- */

  function setLevel(lv, silent) {
    level = lv;
    levelToggle.textContent = lv === 2 ? "挑战" : "入门";
    cards.forEach((card) => {
      const front = card.button.querySelector(".memory-front");
      front.innerHTML = faceHTML(card);
    });
    if (!silent) {
      showToast(lv === 2 ? "进入挑战模式：算式牌来啦！" : "回到入门模式：有圆点帮忙数一数。");
    }
  }

  function maybeAutoLevelUp() {
    if (level === 1 && !manualLevel && matched >= 3) setLevel(2);
  }

  /* ---------- 游戏流程 ---------- */

  function flip(index) {
    const card = cards[index];
    if (!card || lock || card.flipped || card.matched) return;
    startTimer();
    card.flipped = true;
    card.button.classList.add("is-flipped");

    if (!first) {
      first = card;
      return;
    }

    moves += 1;
    const a = first.value;
    const b = card.value;

    if (a + b === 10) {
      first.matched = true;
      card.matched = true;
      first.button.classList.add("is-matched");
      card.button.classList.add("is-matched");
      first.button.classList.add("anim-cheer");
      card.button.classList.add("anim-cheer");
      showStar(first.button);
      showStar(card.button);

      combo += 1;
      const pairBonus = Math.max(0, combo - 1) * 2;
      bonus += pairBonus;
      matched += 1;
      showMatchToast(a, b, pairBonus);
      hintPanel.hidden = true;
      first = null;
      updateHud();
      maybeAutoLevelUp();
      if (matched === MATCH_COUNT) win();
    } else {
      combo = 0;
      lock = true;
      const previous = first;
      first = null;
      showMissFeedback(previous, card);
      const delay = level === 2 ? FLIP_BACK_HARD : FLIP_BACK_EASY;
      window.setTimeout(() => {
        previous.flipped = false;
        card.flipped = false;
        previous.button.classList.remove("is-flipped");
        card.button.classList.remove("is-flipped");
        lock = false;
      }, delay);
    }
  }

  function win() {
    stopTimer();
    const score = currentScore();
    if (score > best) {
      best = score;
      saveBest(best);
    }
    const cheers = [
      "你把 10 的好朋友都找齐啦！",
      "凑十小能手，就是你！",
      "再来一局，看看能不能更快！"
    ];
    const cheer = cheers[Math.floor(Math.random() * cheers.length)];
    overlayText.textContent =
      "用时 " + formatTime(seconds) + "，翻了 " + moves + " 步，得分 " + score + "。最高分 " + best + "。" + cheer;
    overlay.classList.add("is-visible");
    updateHud();
  }

  function reset() {
    stopTimer();
    board.innerHTML = "";
    level = 1;
    manualLevel = false;
    levelToggle.textContent = "入门";
    const deck = buildDeck();
    cards = deck.map((c, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "memory-card";
      button.dataset.index = String(index);
      button.setAttribute("aria-label", "第 " + (index + 1) + " 张牌");
      button.innerHTML =
        '<span class="memory-inner">' +
        '<span class="memory-face memory-back">' +
        '<img class="card-back-img" src="../assets/card-back.svg" alt="" aria-hidden="true" />' +
        '<span class="card-back-fallback">?</span>' +
        "</span>" +
        '<span class="memory-face memory-front">' + faceHTML(c) + "</span>" +
        "</span>";
      const backImg = button.querySelector(".card-back-img");
      backImg.addEventListener("error", () => {
        backImg.style.display = "none";
      });
      button.addEventListener("click", () => flip(index));
      board.appendChild(button);
      return {
        value: c.value,
        formula: c.formula,
        formulaText: c.formulaText,
        button,
        flipped: false,
        matched: false
      };
    });
    first = null;
    lock = false;
    moves = 0;
    matched = 0;
    seconds = 0;
    started = false;
    focusIndex = 0;
    combo = 0;
    bonus = 0;
    hintPanel.hidden = true;
    overlay.classList.remove("is-visible");
    updateHud();
    if (!window.matchMedia("(hover: none)").matches && cards[0]) cards[0].button.focus();
  }

  /* ---------- 键盘操作 ---------- */

  function moveFocus(dx, dy) {
    const x = focusIndex % 4;
    const y = Math.floor(focusIndex / 4);
    const nx = Math.max(0, Math.min(3, x + dx));
    const ny = Math.max(0, Math.min(3, y + dy));
    focusIndex = ny * 4 + nx;
    cards[focusIndex].button.focus();
  }

  function onKey(event) {
    const key = event.key.toLowerCase();
    if (key === "arrowup") {
      event.preventDefault();
      moveFocus(0, -1);
    } else if (key === "arrowdown") {
      event.preventDefault();
      moveFocus(0, 1);
    } else if (key === "arrowleft") {
      event.preventDefault();
      moveFocus(-1, 0);
    } else if (key === "arrowright") {
      event.preventDefault();
      moveFocus(1, 0);
    } else if (key === "enter" || key === " ") {
      event.preventDefault();
      if (overlay.classList.contains("is-visible")) reset();
      else flip(focusIndex);
    } else if (key === "r") {
      reset();
    }
  }

  board.addEventListener("focusin", (event) => {
    const card = event.target.closest(".memory-card");
    if (!card) return;
    focusIndex = Number(card.dataset.index);
  });

  restartBtn.addEventListener("click", reset);
  overlayRestart.addEventListener("click", reset);
  levelToggle.addEventListener("click", () => {
    manualLevel = true;
    setLevel(level === 1 ? 2 : 1);
  });
  window.addEventListener("keydown", onKey);

  reset();
})();
