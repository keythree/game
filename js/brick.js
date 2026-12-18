(() => {
  const WIDTH = 480;
  const HEIGHT = 540;
  const BRICK_COLS = 8;
  const BRICK_ROWS = 5;
  const BRICK_GAP = 8;
  const BRICK_TOP = 56;
  const BRICK_SIDE = 18;
  const BRICK_HEIGHT = 22;
  const PADDLE_WIDTH = 92;
  const PADDLE_HEIGHT = 14;
  const PADDLE_Y = HEIGHT - 42;
  const PADDLE_SPEED = 460;
  const BALL_RADIUS = 8;
  const START_SPEED = 280;
  const MAX_SPEED = 430;
  const START_LIVES = 3;
  const BEST_KEY = "brick-best-score";
  const BRICK_COLORS = ["#f0a35e", "#e8894a", "#e07a6a", "#6ec6b8", "#8fd18a"];

  const canvas = document.getElementById("brick-canvas");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const livesEl = document.getElementById("lives");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayText = document.getElementById("overlay-text");
  const overlayRestart = document.getElementById("overlay-restart");
  const pauseBtn = document.getElementById("pause");

  let bricks;
  let paddleX;
  let ball;
  let score;
  let lives;
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  let remaining;
  let speed;
  let waiting;
  let paused = false;
  let over = false;
  let lastTime = 0;
  let pointerX = null;
  const keys = { left: false, right: false };
  const pad = { left: false, right: false };

  bestEl.textContent = String(best);

  function applyCanvasSize(cssWidth, cssHeight) {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.style.width = cssWidth + "px";
    canvas.style.height = cssHeight + "px";
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    ctx.setTransform((cssWidth * dpr) / WIDTH, 0, 0, (cssHeight * dpr) / HEIGHT, 0, 0);
  }

  function resizeCanvas() {
    const parentWidth = canvas.parentElement.clientWidth || WIDTH;
    let cssWidth = Math.min(WIDTH, parentWidth);
    let cssHeight = cssWidth * (HEIGHT / WIDTH);
    applyCanvasSize(cssWidth, cssHeight);

    for (let i = 0; i < 3; i += 1) {
      const pageHeight = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
      const overflow = pageHeight - window.innerHeight;
      if (overflow <= 1) break;
      const box = canvas.getBoundingClientRect();
      cssHeight = Math.max(220, box.height - overflow);
      cssWidth = Math.min(parentWidth, cssHeight * (WIDTH / HEIGHT));
      cssHeight = cssWidth * (HEIGHT / WIDTH);
      applyCanvasSize(cssWidth, cssHeight);
    }
  }

  function brickWidth() {
    return (WIDTH - BRICK_SIDE * 2 - BRICK_GAP * (BRICK_COLS - 1)) / BRICK_COLS;
  }

  function makeBricks() {
    const width = brickWidth();
    const list = [];
    for (let row = 0; row < BRICK_ROWS; row += 1) {
      for (let col = 0; col < BRICK_COLS; col += 1) {
        list.push({
          x: BRICK_SIDE + col * (width + BRICK_GAP),
          y: BRICK_TOP + row * (BRICK_HEIGHT + BRICK_GAP),
          w: width,
          h: BRICK_HEIGHT,
          color: BRICK_COLORS[row],
          alive: true,
        });
      }
    }
    return list;
  }

  function clampPaddle(x) {
    return Math.max(8, Math.min(WIDTH - PADDLE_WIDTH - 8, x));
  }

  function placeBallOnPaddle() {
    ball = {
      x: paddleX + PADDLE_WIDTH / 2,
      y: PADDLE_Y - BALL_RADIUS - 1,
      vx: 0,
      vy: 0,
    };
    waiting = true;
  }

  function launchBall() {
    if (!waiting || paused || over) return;
    const angle = (-Math.PI / 2) + (Math.random() * 0.5 - 0.25);
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    waiting = false;
    overlay.classList.remove("is-visible");
  }

  function showOverlay(title, text, buttonText) {
    overlayTitle.textContent = title;
    overlayText.textContent = text;
    overlayRestart.textContent = buttonText;
    overlay.classList.add("is-visible");
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    livesEl.textContent = String(lives);
    if (score > best) {
      best = score;
      localStorage.setItem(BEST_KEY, String(best));
    }
    bestEl.textContent = String(best);
  }

  function reset() {
    bricks = makeBricks();
    remaining = bricks.length;
    paddleX = (WIDTH - PADDLE_WIDTH) / 2;
    score = 0;
    lives = START_LIVES;
    speed = START_SPEED;
    paused = false;
    over = false;
    lastTime = 0;
    pointerX = null;
    keys.left = false;
    keys.right = false;
    pad.left = false;
    pad.right = false;
    placeBallOnPaddle();
    pauseBtn.textContent = "暂停";
    overlay.classList.remove("is-visible");
    overlayRestart.textContent = "重新开始";
    updateHud();
    draw();
  }

  function loseLife() {
    lives -= 1;
    updateHud();
    if (lives <= 0) {
      endGame(false);
      return;
    }
    placeBallOnPaddle();
  }

  function endGame(didWin) {
    over = true;
    waiting = true;
    ball.vx = 0;
    ball.vy = 0;
    if (didWin) {
      score += lives * 50;
      updateHud();
      showOverlay("全部击碎", "本局得分 " + score + "。再来一局吧。", "再来一局");
    } else {
      showOverlay("游戏结束", "本局得分 " + score + "。再来一局吧。", "重新开始");
    }
  }

  function togglePause() {
    if (over || waiting) return;
    paused = !paused;
    pauseBtn.textContent = paused ? "继续" : "暂停";
    if (paused) {
      showOverlay("已暂停", "按空格或点击继续。", "继续");
    } else {
      overlayRestart.textContent = "重新开始";
      overlay.classList.remove("is-visible");
      lastTime = 0;
    }
  }

  function hitsPaddle() {
    if (ball.vy <= 0) return false;
    const nearestX = Math.max(paddleX, Math.min(ball.x, paddleX + PADDLE_WIDTH));
    const nearestY = Math.max(PADDLE_Y, Math.min(ball.y, PADDLE_Y + PADDLE_HEIGHT));
    const dx = ball.x - nearestX;
    const dy = ball.y - nearestY;
    return dx * dx + dy * dy <= BALL_RADIUS * BALL_RADIUS;
  }

  function bouncePaddle() {
    const hit = (ball.x - paddleX) / PADDLE_WIDTH;
    const offset = Math.max(-1, Math.min(1, hit * 2 - 1));
    const angle = (-Math.PI / 2) + offset * 1.05;
    const nextSpeed = Math.min(MAX_SPEED, Math.hypot(ball.vx, ball.vy) + 6);
    ball.vx = Math.cos(angle) * nextSpeed;
    ball.vy = Math.sin(angle) * nextSpeed;
    if (ball.vy > -80) ball.vy = -80;
    ball.y = Math.min(ball.y, PADDLE_Y - BALL_RADIUS - 0.5);
  }

  function hitBrick(brick) {
    const nearestX = Math.max(brick.x, Math.min(ball.x, brick.x + brick.w));
    const nearestY = Math.max(brick.y, Math.min(ball.y, brick.y + brick.h));
    const dx = ball.x - nearestX;
    const dy = ball.y - nearestY;
    if (dx * dx + dy * dy > BALL_RADIUS * BALL_RADIUS) return false;

    brick.alive = false;
    remaining -= 1;
    score += 10;
    speed = Math.min(MAX_SPEED, START_SPEED + (bricks.length - remaining) * 3);
    updateHud();

    const overlapX = BALL_RADIUS - Math.abs(dx);
    const overlapY = BALL_RADIUS - Math.abs(dy);
    if (Math.abs(dx) > 0.01 && Math.abs(dy) > 0.01) {
      if (overlapX < overlapY) ball.vx *= -1;
      else ball.vy *= -1;
    } else if (Math.abs(dx) > Math.abs(dy)) {
      ball.vx *= -1;
    } else {
      ball.vy *= -1;
    }
    return true;
  }

  function stepBall(dt) {
    const travel = Math.hypot(ball.vx, ball.vy) * dt;
    const steps = Math.max(1, Math.ceil(travel / 4));
    const slice = dt / steps;
    for (let i = 0; i < steps; i += 1) {
      ball.x += ball.vx * slice;
      ball.y += ball.vy * slice;

      if (ball.x - BALL_RADIUS < 0) {
        ball.x = BALL_RADIUS;
        ball.vx = Math.abs(ball.vx);
      } else if (ball.x + BALL_RADIUS > WIDTH) {
        ball.x = WIDTH - BALL_RADIUS;
        ball.vx = -Math.abs(ball.vx);
      }
      if (ball.y - BALL_RADIUS < 0) {
        ball.y = BALL_RADIUS;
        ball.vy = Math.abs(ball.vy);
      }

      if (hitsPaddle()) bouncePaddle();

      for (let b = 0; b < bricks.length; b += 1) {
        if (bricks[b].alive && hitBrick(bricks[b])) break;
      }

      if (remaining <= 0) {
        endGame(true);
        return;
      }
      if (ball.y - BALL_RADIUS > HEIGHT) {
        loseLife();
        return;
      }
    }
  }

  function update(dt) {
    if (paused || over) return;
    let move = 0;
    if (keys.left || pad.left) move -= 1;
    if (keys.right || pad.right) move += 1;
    if (move !== 0) {
      paddleX = clampPaddle(paddleX + move * PADDLE_SPEED * dt);
      pointerX = null;
    } else if (pointerX !== null) {
      paddleX = clampPaddle(pointerX - PADDLE_WIDTH / 2);
    }

    if (waiting) {
      ball.x = paddleX + PADDLE_WIDTH / 2;
      ball.y = PADDLE_Y - BALL_RADIUS - 1;
      return;
    }
    stepBall(dt);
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

  function draw() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = "#121922";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.strokeStyle = "rgba(244, 239, 230, 0.05)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= WIDTH; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= HEIGHT; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WIDTH, y);
      ctx.stroke();
    }

    bricks.forEach((brick) => {
      if (!brick.alive) return;
      ctx.fillStyle = brick.color;
      roundRect(brick.x, brick.y, brick.w, brick.h, 6);
      ctx.fill();
    });

    ctx.fillStyle = "#f0a35e";
    roundRect(paddleX, PADDLE_Y, PADDLE_WIDTH, PADDLE_HEIGHT, 7);
    ctx.fill();

    ctx.fillStyle = "#f4efe6";
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#6ec6b8";
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - 2, 2.4, 0, Math.PI * 2);
    ctx.fill();

    if (waiting && !over && !paused) {
      ctx.fillStyle = "rgba(244, 239, 230, 0.82)";
      ctx.font = '16px "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("按空格或点击发球", WIDTH / 2, PADDLE_Y - 36);
    }
  }

  function loop(now) {
    if (!lastTime) lastTime = now;
    const dt = Math.min(0.032, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return ((event.clientX - rect.left) / rect.width) * WIDTH;
  }

  function onKeyDown(event) {
    const key = event.key.toLowerCase();
    if (key === "arrowleft" || key === "a") {
      event.preventDefault();
      keys.left = true;
    } else if (key === "arrowright" || key === "d") {
      event.preventDefault();
      keys.right = true;
    } else if (key === " " || key === "spacebar") {
      event.preventDefault();
      if (event.repeat) return;
      if (waiting && !paused && !over) launchBall();
      else togglePause();
    } else if (key === "r") {
      reset();
    } else if (key === "enter" && over) {
      reset();
    }
  }

  function onKeyUp(event) {
    const key = event.key.toLowerCase();
    if (key === "arrowleft" || key === "a") keys.left = false;
    if (key === "arrowright" || key === "d") keys.right = false;
  }

  function releaseHeldControls() {
    keys.left = false;
    keys.right = false;
    pad.left = false;
    pad.right = false;
  }

  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    pointerX = canvasPoint(event);
    if (waiting && !paused && !over) {
      paddleX = clampPaddle(pointerX - PADDLE_WIDTH / 2);
      placeBallOnPaddle();
      launchBall();
    } else if (paused && !over) {
      togglePause();
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    if (paused || over) return;
    if (event.pointerType === "mouse" || event.buttons || event.pressure > 0) {
      pointerX = canvasPoint(event);
    }
  });

  document.querySelectorAll(".paddle-pad button").forEach((button) => {
    const dir = button.dataset.dir;
    const start = (event) => {
      event.preventDefault();
      pad[dir] = true;
    };
    const stop = () => {
      pad[dir] = false;
    };
    button.addEventListener("pointerdown", start);
    button.addEventListener("pointerup", stop);
    button.addEventListener("pointerleave", stop);
    button.addEventListener("pointercancel", stop);
  });

  document.getElementById("restart").addEventListener("click", reset);
  overlayRestart.addEventListener("click", () => {
    if (over) reset();
    else if (paused) togglePause();
    else launchBall();
  });
  pauseBtn.addEventListener("click", togglePause);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", releaseHeldControls);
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
