(() => {
  const COLS = 20;
  const ROWS = 20;
  const START_INTERVAL = 140;
  const MIN_INTERVAL = 70;
  const BEST_KEY = "snake-best-score";

  const canvas = document.getElementById("snake-canvas");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const lengthEl = document.getElementById("length");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayText = document.getElementById("overlay-text");
  const pauseBtn = document.getElementById("pause");

  const dirs = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };

  let snake;
  let food;
  let dir;
  let queuedDir;
  let score;
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  let interval;
  let lastTick = 0;
  let paused = false;
  let over = false;
  let touchStart = null;

  bestEl.textContent = String(best);

  function applyCanvasSize(cssSize) {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.style.width = cssSize + "px";
    canvas.style.height = cssSize + "px";
    canvas.width = Math.round(cssSize * dpr);
    canvas.height = Math.round(cssSize * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function resizeCanvas() {
    const parentWidth = canvas.parentElement.clientWidth || 520;
    let cssSize = Math.min(520, parentWidth);
    applyCanvasSize(cssSize);

    for (let i = 0; i < 3; i += 1) {
      const pageHeight = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
      const overflow = pageHeight - window.innerHeight;
      if (overflow <= 1) break;
      cssSize = Math.max(220, cssSize - overflow);
      applyCanvasSize(cssSize);
    }
  }

  function emptyCells() {
    const taken = new Set(snake.map((p) => p.x + "," + p.y));
    const cells = [];
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (!taken.has(x + "," + y)) cells.push({ x, y });
      }
    }
    return cells;
  }

  function placeFood() {
    const cells = emptyCells();
    food = cells[Math.floor(Math.random() * cells.length)] || null;
  }

  function reset() {
    snake = [
      { x: 8, y: 10 },
      { x: 7, y: 10 },
      { x: 6, y: 10 },
    ];
    dir = dirs.right;
    queuedDir = dir;
    score = 0;
    interval = START_INTERVAL;
    paused = false;
    over = false;
    lastTick = 0;
    placeFood();
    overlay.classList.remove("is-visible");
    pauseBtn.textContent = "暂停";
    document.getElementById("overlay-restart").textContent = "重新开始";
    updateHud();
    draw();
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    lengthEl.textContent = String(snake.length);
    if (score > best) {
      best = score;
      localStorage.setItem(BEST_KEY, String(best));
    }
    bestEl.textContent = String(best);
  }

  function setDirection(name) {
    const next = dirs[name];
    if (!next || over) return;
    if (paused) {
      paused = false;
      pauseBtn.textContent = "暂停";
    }
    if (next.x === -dir.x && next.y === -dir.y) return;
    queuedDir = next;
  }

  function tick() {
    dir = queuedDir;
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    const hitWall = head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS;
    const hitSelf = snake.some((part, i) => i < snake.length - 1 && part.x === head.x && part.y === head.y);
    if (hitWall || hitSelf) {
      endGame();
      return;
    }
    snake.unshift(head);
    if (food && head.x === food.x && head.y === food.y) {
      score += 10;
      interval = Math.max(MIN_INTERVAL, START_INTERVAL - Math.floor(score / 20) * 6);
      placeFood();
      if (!food) {
        endGame(true);
        return;
      }
    } else {
      snake.pop();
    }
    updateHud();
  }

  function endGame(won) {
    over = true;
    overlayTitle.textContent = won ? "完美通关" : "游戏结束";
    overlayText.textContent = won
      ? "整张棋盘都被你占满了。"
      : "本局得分 " + score + "。再来一局吧。";
    document.getElementById("overlay-restart").textContent = "重新开始";
    overlay.classList.add("is-visible");
  }

  function togglePause() {
    if (over) return;
    paused = !paused;
    pauseBtn.textContent = paused ? "继续" : "暂停";
    const overlayRestart = document.getElementById("overlay-restart");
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

  function draw() {
    const size = canvas.clientWidth || 520;
    const cell = size / COLS;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "#121922";
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = "rgba(244, 239, 230, 0.05)";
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

    if (food) {
      const cx = food.x * cell + cell / 2;
      const cy = food.y * cell + cell / 2;
      ctx.fillStyle = "#f0a35e";
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#6ec6b8";
      ctx.beginPath();
      ctx.arc(cx + cell * 0.08, cy - cell * 0.18, cell * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }

    snake.forEach((part, index) => {
      const pad = index === 0 ? cell * 0.12 : cell * 0.16;
      ctx.fillStyle = index === 0 ? "#8fd18a" : "#6ec6b8";
      roundRect(part.x * cell + pad, part.y * cell + pad, cell - pad * 2, cell - pad * 2, 6);
      ctx.fill();
    });
  }

  function roundRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function loop(now) {
    if (!paused && !over && now - lastTick >= interval) {
      tick();
      lastTick = now;
    }
    draw();
    requestAnimationFrame(loop);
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
    } else if (key === "enter" && over) {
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
  document.getElementById("overlay-restart").addEventListener("click", () => {
    if (paused && !over) togglePause();
    else reset();
  });
  pauseBtn.addEventListener("click", togglePause);
  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", () => {
    resizeCanvas();
    draw();
  });

  resizeCanvas();
  reset();
  requestAnimationFrame(() => {
    resizeCanvas();
    draw();
  });
  requestAnimationFrame(loop);
})();
