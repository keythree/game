(() => {
  const SYMBOLS = ["梅", "兰", "竹", "菊", "松", "鹤", "月", "云"];
  const BEST_KEY = "memory-best-score";

  const board = document.getElementById("board");
  const scoreEl = document.getElementById("score");
  const movesEl = document.getElementById("moves");
  const timeEl = document.getElementById("time");
  const overlay = document.getElementById("overlay");
  const overlayText = document.getElementById("overlay-text");

  let cards = [];
  let first = null;
  let lock = false;
  let moves = 0;
  let matched = 0;
  let seconds = 0;
  let timer = null;
  let started = false;
  let focusIndex = 0;
  let best = Number(localStorage.getItem(BEST_KEY) || 0);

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

  function currentScore() {
    if (!started) return 0;
    return Math.max(0, 1200 - moves * 25 - seconds * 4 + matched * 40);
  }

  function updateHud() {
    const score = currentScore();
    scoreEl.textContent = String(score);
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

  function reset() {
    stopTimer();
    const deck = shuffle(SYMBOLS.concat(SYMBOLS));
    board.innerHTML = "";
    cards = deck.map((symbol, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "memory-card";
      button.dataset.index = String(index);
      button.setAttribute("aria-label", "第 " + (index + 1) + " 张牌");
      button.innerHTML =
        '<span class="memory-inner">' +
        '<span class="memory-face memory-back">?</span>' +
        '<span class="memory-face memory-front">' +
        symbol +
        "</span></span>";
      button.addEventListener("click", () => flip(index));
      board.appendChild(button);
      return { symbol, button, flipped: false, matched: false };
    });
    first = null;
    lock = false;
    moves = 0;
    matched = 0;
    seconds = 0;
    started = false;
    focusIndex = 0;
    overlay.classList.remove("is-visible");
    updateHud();
    if (!window.matchMedia("(hover: none)").matches) cards[0].button.focus();
  }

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
    updateHud();
    if (first.symbol === card.symbol) {
      first.matched = true;
      card.matched = true;
      first.button.classList.add("is-matched");
      card.button.classList.add("is-matched");
      first = null;
      matched += 1;
      updateHud();
      if (matched === SYMBOLS.length) win();
      return;
    }
    lock = true;
    const previous = first;
    first = null;
    window.setTimeout(() => {
      previous.flipped = false;
      card.flipped = false;
      previous.button.classList.remove("is-flipped");
      card.button.classList.remove("is-flipped");
      lock = false;
    }, 700);
  }

  function win() {
    stopTimer();
    const score = currentScore();
    if (score > best) {
      best = score;
      localStorage.setItem(BEST_KEY, String(best));
    }
    overlayText.textContent =
      "用时 " + formatTime(seconds) + "，步数 " + moves + "，得分 " + score + "。最高分 " + best + "。";
    overlay.classList.add("is-visible");
    updateHud();
  }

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

  document.getElementById("restart").addEventListener("click", reset);
  document.getElementById("overlay-restart").addEventListener("click", reset);
  window.addEventListener("keydown", onKey);

  reset();
})();
