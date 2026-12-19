(() => {
  const SIZE = 4;
  const BEST_KEY = "game-2048-best-score";

  const gridEl = document.getElementById("grid");
  const tilesEl = document.getElementById("tiles");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const maxTileEl = document.getElementById("max-tile");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayText = document.getElementById("overlay-text");
  const continueBtn = document.getElementById("overlay-continue");
  const board = document.getElementById("board");

  let cells;
  let score;
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  let previous = null;
  let wonShown = false;
  let keepPlaying = false;
  let over = false;
  let touchStart = null;
  let swiped = false;

  bestEl.textContent = String(best);

  for (let i = 0; i < SIZE * SIZE; i += 1) {
    const cell = document.createElement("div");
    cell.className = "cell-2048";
    gridEl.appendChild(cell);
  }

  function emptyBoard() {
    return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  }

  function cloneBoard(source) {
    return source.map((row) => row.slice());
  }

  function spawnTile() {
    const empty = [];
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        if (cells[y][x] === 0) empty.push({ x, y });
      }
    }
    if (!empty.length) return;
    const spot = empty[Math.floor(Math.random() * empty.length)];
    cells[spot.y][spot.x] = Math.random() < 0.9 ? 2 : 4;
  }

  function reset() {
    cells = emptyBoard();
    score = 0;
    previous = null;
    wonShown = false;
    keepPlaying = false;
    over = false;
    spawnTile();
    spawnTile();
    overlay.classList.remove("is-visible");
    continueBtn.hidden = true;
    render();
  }

  function maxTile() {
    return cells.flat().reduce((max, value) => Math.max(max, value), 0);
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    maxTileEl.textContent = String(maxTile());
    if (score > best) {
      best = score;
      localStorage.setItem(BEST_KEY, String(best));
    }
    bestEl.textContent = String(best);
  }

  function slide(row) {
    const compact = row.filter((value) => value !== 0);
    const result = [];
    let gained = 0;
    for (let i = 0; i < compact.length; i += 1) {
      if (compact[i] === compact[i + 1]) {
        const merged = compact[i] * 2;
        result.push(merged);
        gained += merged;
        i += 1;
      } else {
        result.push(compact[i]);
      }
    }
    while (result.length < SIZE) result.push(0);
    return { row: result, gained, moved: result.some((value, i) => value !== row[i]) };
  }

  function rotateLeft(boardState) {
    const next = emptyBoard();
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        next[SIZE - 1 - x][y] = boardState[y][x];
      }
    }
    return next;
  }

  function rotateRight(boardState) {
    const next = emptyBoard();
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        next[x][SIZE - 1 - y] = boardState[y][x];
      }
    }
    return next;
  }

  function move(direction) {
    if (over) return;
    let working = cloneBoard(cells);
    if (direction === "up") working = rotateLeft(working);
    if (direction === "down") working = rotateRight(working);
    if (direction === "right") working = working.map((row) => row.slice().reverse());

    let moved = false;
    let gained = 0;
    working = working.map((row) => {
      const result = slide(row);
      moved = moved || result.moved;
      gained += result.gained;
      return result.row;
    });

    if (direction === "right") working = working.map((row) => row.slice().reverse());
    if (direction === "up") working = rotateRight(working);
    if (direction === "down") working = rotateLeft(working);

    if (!moved) return;

    previous = { cells: cloneBoard(cells), score };
    cells = working;
    score += gained;
    spawnTile();
    render();
    checkState();
  }

  function canMove() {
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const value = cells[y][x];
        if (value === 0) return true;
        if (x + 1 < SIZE && cells[y][x + 1] === value) return true;
        if (y + 1 < SIZE && cells[y + 1][x] === value) return true;
      }
    }
    return false;
  }

  function checkState() {
    if (!wonShown && !keepPlaying && maxTile() >= 2048) {
      wonShown = true;
      overlayTitle.textContent = "合成 2048！";
      overlayText.textContent = "你可以继续冲击更高分，或重新开始。";
      continueBtn.hidden = false;
      overlay.classList.add("is-visible");
      return;
    }
    if (!canMove()) {
      over = true;
      overlayTitle.textContent = "游戏结束";
      overlayText.textContent = "本局得分 " + score + "。没有可移动的步数了。";
      continueBtn.hidden = true;
      overlay.classList.add("is-visible");
    }
  }

  function undo() {
    if (!previous) return;
    cells = cloneBoard(previous.cells);
    score = previous.score;
    previous = null;
    over = false;
    overlay.classList.remove("is-visible");
    continueBtn.hidden = true;
    render();
  }

  function tileClass(value) {
    if (value <= 2048) return "tile-" + value;
    return "tile-super";
  }

  function render() {
    tilesEl.innerHTML = "";
    const boardSize = tilesEl.clientWidth || 400;
    const gap = 10;
    const tileSize = (boardSize - gap * (SIZE - 1)) / SIZE;
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const value = cells[y][x];
        if (!value) continue;
        const tile = document.createElement("div");
        tile.className = "tile " + tileClass(value);
        tile.textContent = String(value);
        tile.style.position = "absolute";
        tile.style.width = tileSize + "px";
        tile.style.height = tileSize + "px";
        tile.style.left = x * (tileSize + gap) + "px";
        tile.style.top = y * (tileSize + gap) + "px";
        tilesEl.appendChild(tile);
      }
    }
    updateHud();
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
      if (!overlay.classList.contains("is-visible") || keepPlaying) move(map[key]);
    } else if (key === "r") {
      reset();
    } else if (key === "z") {
      undo();
    } else if (key === "enter" && over) {
      reset();
    }
  }

  function handleSwipe(event) {
    if (!touchStart || swiped) return;
    const dx = event.clientX - touchStart.x;
    const dy = event.clientY - touchStart.y;
    if (Math.hypot(dx, dy) < 24) return;
    if (overlay.classList.contains("is-visible") && !keepPlaying) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? "right" : "left");
    else move(dy > 0 ? "down" : "up");
    swiped = true;
  }

  board.addEventListener("pointerdown", (event) => {
    board.setPointerCapture(event.pointerId);
    touchStart = { x: event.clientX, y: event.clientY };
    swiped = false;
  });

  board.addEventListener("pointermove", handleSwipe);

  board.addEventListener("pointerup", (event) => {
    handleSwipe(event);
    touchStart = null;
  });

  board.addEventListener("pointercancel", () => {
    touchStart = null;
  });

  document.querySelectorAll(".dpad button").forEach((button) => {
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      move(button.dataset.dir);
    });
    button.addEventListener("click", () => move(button.dataset.dir));
  });

  document.getElementById("restart").addEventListener("click", reset);
  document.getElementById("overlay-restart").addEventListener("click", reset);
  document.getElementById("undo").addEventListener("click", undo);
  continueBtn.addEventListener("click", () => {
    keepPlaying = true;
    overlay.classList.remove("is-visible");
  });
  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", render);
  if (window.ResizeObserver) {
    new ResizeObserver(render).observe(board);
  }

  reset();
  requestAnimationFrame(render);
})();
