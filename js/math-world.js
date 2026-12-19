/* 数学世界：Minecraft 风格第一人称方块世界 + 一年级数学宝箱。
 * 依赖：THREE r128（本地 vendor）、MathQuestions（math-questions.js）。
 * 桌面：WASD 移动 / 空格跳 / 左键挖 / 右键放 / E 互动 / 1-6 选方块。
 * 触屏：左下摇杆移动 / 右侧滑动转视角 / 右下按钮 跳·挖·放·互动。
 */
(() => {
  "use strict";

  // ---------- 基础常量 ----------
  const W = 48;            // 世界边长（x、z）
  const H = 28;            // 世界高度
  const REACH = 6;         // 交互距离
  const EYE = 1.62;        // 视点高度
  const HALF = 0.3;        // 玩家半宽
  const PH = 1.8;          // 玩家身高
  const GRAVITY = 24;
  const JUMP = 8.5;
  const SPEED = 5.5;
  const EPS = 0.001;
  const SAVE_KEY = "math-world-save-v1";

  // 方块 id
  const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, WOOD = 4, LEAVES = 5,
    PLANK = 6, SAND = 7, BRICK = 8, GOLD = 9, CHEST = 10, CHEST_OPEN = 11,
    DOOR = 12, RAINBOW = 13;

  const BLOCK_NAMES = {
    [GRASS]: "草块", [DIRT]: "泥土", [STONE]: "石头", [WOOD]: "原木",
    [LEAVES]: "树叶", [PLANK]: "木板", [SAND]: "沙子", [BRICK]: "红砖",
    [GOLD]: "金块", [RAINBOW]: "彩虹块",
  };

  // 图集瓦片索引（256x16 画布，16 格）
  const T = {
    GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, WOOD_SIDE: 4, WOOD_TOP: 5,
    LEAVES: 6, PLANK: 7, SAND: 8, BRICK: 9, GOLD: 10, CHEST_SIDE: 11,
    CHEST_TOP: 12, CHEST_OPEN: 13, DOOR: 14, RAINBOW: 15,
  };

  // 每种方块的面 → 瓦片
  const FACES_OF = {
    [GRASS]: { top: T.GRASS_TOP, side: T.GRASS_SIDE, bottom: T.DIRT },
    [DIRT]: { top: T.DIRT, side: T.DIRT, bottom: T.DIRT },
    [STONE]: { top: T.STONE, side: T.STONE, bottom: T.STONE },
    [WOOD]: { top: T.WOOD_TOP, side: T.WOOD_SIDE, bottom: T.WOOD_TOP },
    [LEAVES]: { top: T.LEAVES, side: T.LEAVES, bottom: T.LEAVES },
    [PLANK]: { top: T.PLANK, side: T.PLANK, bottom: T.PLANK },
    [SAND]: { top: T.SAND, side: T.SAND, bottom: T.SAND },
    [BRICK]: { top: T.BRICK, side: T.BRICK, bottom: T.BRICK },
    [GOLD]: { top: T.GOLD, side: T.GOLD, bottom: T.GOLD },
    [CHEST]: { top: T.CHEST_TOP, side: T.CHEST_SIDE, bottom: T.PLANK },
    [CHEST_OPEN]: { top: T.CHEST_OPEN, side: T.CHEST_OPEN, bottom: T.PLANK },
    [DOOR]: { top: T.DOOR, side: T.DOOR, bottom: T.DOOR },
    [RAINBOW]: { top: T.RAINBOW, side: T.RAINBOW, bottom: T.RAINBOW },
  };

  // 热栏展示顺序
  const HOTBAR_ORDER = [PLANK, DIRT, STONE, SAND, BRICK, GOLD, LEAVES, WOOD, GRASS, RAINBOW];

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const startOverlay = $("start-overlay");
  const startBtn = $("start-btn");
  const startDesc = $("start-desc");
  const hudProgress = $("hud-progress");
  const toastEl = $("toast");
  const bannerEl = $("banner");
  const crossTip = $("cross-tip");
  const resumeHint = $("resume-hint");
  const hotbarEl = $("hotbar");
  const quizEl = $("quiz");
  const quizKind = $("quiz-kind");
  const quizText = $("quiz-text");
  const quizChoices = $("quiz-choices");
  const quizHint = $("quiz-hint");
  const quizVisual = $("quiz-visual");
  const quizClose = $("quiz-close");
  const quizFeedback = $("quiz-feedback");

  const isTouch = window.matchMedia("(pointer: coarse)").matches ||
    (window.matchMedia("(hover: none)").matches && "ontouchstart" in window);

  // ---------- 渲染器 ----------
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $("scene"), antialias: true });
  } catch (err) {
    startDesc.textContent = "当前浏览器不支持 WebGL，无法进入 3D 世界。请换用较新的 Chrome / Edge / Safari。";
    startBtn.hidden = true;
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  const SKY = 0x87ceeb;
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 35, 95);

  const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.rotation.order = "YXZ";

  scene.add(new THREE.AmbientLight(0xffffff, 0.72));
  const sun = new THREE.DirectionalLight(0xfff4e0, 0.62);
  sun.position.set(30, 60, 18);
  scene.add(sun);

  // ---------- 程序化纹理图集 ----------
  const atlasCanvas = document.createElement("canvas");
  atlasCanvas.width = 256;
  atlasCanvas.height = 16;
  const actx = atlasCanvas.getContext("2d");

  function speckle(tile, base, spots, count) {
    const ox = tile * 16;
    actx.fillStyle = base;
    actx.fillRect(ox, 0, 16, 16);
    for (let i = 0; i < count; i += 1) {
      actx.fillStyle = spots[i % spots.length];
      actx.fillRect(ox + Math.floor(Math.random() * 16), Math.floor(Math.random() * 16), 1, 1);
    }
  }

  function drawAtlas() {
    speckle(T.GRASS_TOP, "#6fbf4e", ["#7ecc5c", "#63b043", "#8ad468"], 46);
    speckle(T.DIRT, "#8a5a33", ["#7c4f2b", "#96653c", "#6e4525"], 40);
    // 草侧面：泥土 + 顶部草带
    speckle(T.GRASS_SIDE, "#8a5a33", ["#7c4f2b", "#96653c"], 30);
    actx.fillStyle = "#6fbf4e";
    actx.fillRect(T.GRASS_SIDE * 16, 0, 16, 4);
    actx.fillStyle = "#63b043";
    for (let i = 0; i < 16; i += 2) actx.fillRect(T.GRASS_SIDE * 16 + i, 3, 1, 2);
    speckle(T.STONE, "#8d8d94", ["#7f7f86", "#9a9aa1", "#74747b"], 42);
    speckle(T.WOOD_SIDE, "#7a5230", ["#6b4527", "#875c38"], 26);
    actx.fillStyle = "#6b4527";
    for (let y = 2; y < 16; y += 4) actx.fillRect(T.WOOD_SIDE * 16, y, 16, 1);
    // 原木顶：年轮
    speckle(T.WOOD_TOP, "#a8794a", ["#9c6f42"], 16);
    actx.strokeStyle = "#7a5230";
    actx.strokeRect(T.WOOD_TOP * 16 + 2.5, 2.5, 11, 11);
    actx.strokeRect(T.WOOD_TOP * 16 + 5.5, 5.5, 5, 5);
    speckle(T.LEAVES, "#3f8f3a", ["#4da346", "#357c31", "#5cb554"], 60);
    // 木板
    speckle(T.PLANK, "#b8894f", ["#ad7f47", "#c2925a"], 22);
    actx.fillStyle = "#96693a";
    for (let y = 3; y < 16; y += 4) actx.fillRect(T.PLANK * 16, y, 16, 1);
    speckle(T.SAND, "#e7d9a8", ["#ddcf9c", "#f0e3b5"], 36);
    // 红砖
    speckle(T.BRICK, "#b5533c", ["#a84a34", "#c05c44"], 20);
    actx.fillStyle = "#d9d0c4";
    for (let y = 0; y < 16; y += 4) actx.fillRect(T.BRICK * 16, y, 16, 1);
    for (let row = 0; row < 4; row += 1) {
      const off = row % 2 === 0 ? 4 : 0;
      for (let x = off; x < 16; x += 8) actx.fillRect(T.BRICK * 16 + x, row * 4, 1, 4);
    }
    // 金块
    speckle(T.GOLD, "#f2c14e", ["#e8b63f", "#fbd36b"], 24);
    actx.strokeStyle = "#c99a2e";
    actx.strokeRect(T.GOLD * 16 + 1.5, 1.5, 13, 13);
    // 宝箱（侧面：木板 + 铁箍 + 锁扣）
    speckle(T.CHEST_SIDE, "#9c6b3d", ["#8f5f34", "#a97747"], 20);
    actx.fillStyle = "#5d4a2f";
    actx.fillRect(T.CHEST_SIDE * 16, 0, 16, 2);
    actx.fillRect(T.CHEST_SIDE * 16, 14, 16, 2);
    actx.fillStyle = "#f2c14e";
    actx.fillRect(T.CHEST_SIDE * 16 + 6, 5, 4, 5);
    actx.fillStyle = "#3a2d1a";
    actx.fillRect(T.CHEST_SIDE * 16 + 7, 7, 2, 2);
    // 宝箱顶
    speckle(T.CHEST_TOP, "#a97747", ["#9c6b3d"], 16);
    actx.fillStyle = "#5d4a2f";
    actx.fillRect(T.CHEST_TOP * 16, 7, 16, 2);
    // 已开启宝箱：暗色 + 金星
    speckle(T.CHEST_OPEN, "#6e5233", ["#63482c"], 20);
    actx.fillStyle = "#fbd36b";
    actx.fillRect(T.CHEST_OPEN * 16 + 4, 4, 2, 2);
    actx.fillRect(T.CHEST_OPEN * 16 + 10, 8, 2, 2);
    actx.fillRect(T.CHEST_OPEN * 16 + 7, 11, 2, 2);
    // 城堡大门：金色 + 钥匙孔
    speckle(T.DOOR, "#e8b63f", ["#dcaa35", "#f2c14e"], 20);
    actx.strokeStyle = "#a87f22";
    actx.strokeRect(T.DOOR * 16 + 1.5, 1.5, 13, 13);
    actx.fillStyle = "#5d4a1a";
    actx.fillRect(T.DOOR * 16 + 7, 5, 2, 3);
    actx.fillRect(T.DOOR * 16 + 6, 8, 4, 3);
    // 彩虹块
    const bands = ["#e05a4e", "#f0a35e", "#f2d14e", "#7cc95e", "#5ea8e0", "#8d7cf0"];
    bands.forEach((c, i) => {
      actx.fillStyle = c;
      actx.fillRect(T.RAINBOW * 16, Math.floor(i * 16 / 6), 16, 3);
    });
  }
  drawAtlas();

  const atlasTex = new THREE.CanvasTexture(atlasCanvas);
  atlasTex.magFilter = THREE.NearestFilter;
  atlasTex.minFilter = THREE.NearestFilter;
  atlasTex.generateMipmaps = false;

  // ---------- 世界数据 ----------
  const blocks = new Uint8Array(W * W * H);
  const bidx = (x, y, z) => x + z * W + y * W * W;
  const inBounds = (x, y, z) => x >= 0 && x < W && z >= 0 && z < W && y >= 0 && y < H;
  const blockAt = (x, y, z) => (inBounds(x, y, z) ? blocks[bidx(x, y, z)] : AIR);
  const setBlock = (x, y, z, id) => { if (inBounds(x, y, z)) blocks[bidx(x, y, z)] = id; };
  // 物理实心：世界外水平方向视为墙，地下视为实心
  const isSolid = (x, y, z) => {
    if (y < 0) return true;
    if (y >= H) return false;
    if (x < 0 || x >= W || z < 0 || z >= W) return true;
    return blocks[bidx(x, y, z)] !== AIR;
  };
  const surfaceY = (x, z) => {
    for (let y = H - 1; y >= 0; y -= 1) if (blockAt(x, y, z) !== AIR) return y + 1;
    return 0;
  };

  // 固定种子随机：地形每次加载一致，宝箱位置稳定
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rng = mulberry32(20261219);

  const CHESTS = [
    { x: 10, z: 12, kind: "add", label: "加法宝箱", reward: { id: BRICK, n: 12 } },
    { x: 14, z: 34, kind: "sub", label: "减法宝箱", reward: { id: SAND, n: 12 } },
    { x: 30, z: 30, kind: "ten", label: "凑十宝箱", reward: { id: GOLD, n: 8 } },
    { x: 40, z: 36, kind: "pattern", label: "规律宝箱", reward: { id: LEAVES, n: 12 } },
    { x: 24, z: 8, kind: "clock", label: "钟表宝箱", reward: { id: RAINBOW, n: 6 } },
  ];
  const TOWER = { x0: 37, x1: 41, z0: 7, z1: 11, base: 4, doorX: 39, doorZ: 11 };

  function genWorld() {
    for (let x = 0; x < W; x += 1) {
      for (let z = 0; z < W; z += 1) {
        let h = 4 + Math.round(
          2 * Math.sin(x * 0.18) + 2 * Math.cos(z * 0.15) + 1.5 * Math.sin((x + z) * 0.09)
        );
        h = Math.max(2, Math.min(10, h));
        const dSpawn = Math.hypot(x - 24, z - 24);
        if (dSpawn < 7) h = 4;                                    // 出生点平地
        if (x >= 35 && x <= 43 && z >= 5 && z <= 13) h = 4;       // 城堡地基
        const beach = x < 10 && z > 36;
        if (beach) h = 3;
        for (let y = 0; y < h; y += 1) {
          let id = STONE;
          if (y === h - 1) id = beach ? SAND : GRASS;
          else if (y >= h - 3) id = beach ? SAND : DIRT;
          setBlock(x, y, z, id);
        }
      }
    }

    // 树
    const noTree = (x, z) => {
      if (Math.hypot(x - 24, z - 24) < 9) return true;
      if (x >= 34 && x <= 44 && z >= 4 && z <= 14) return true;
      return CHESTS.some((c) => Math.hypot(x - c.x, z - c.z) < 3.5);
    };
    let planted = 0;
    for (let attempt = 0; attempt < 200 && planted < 14; attempt += 1) {
      const x = 3 + Math.floor(rng() * (W - 6));
      const z = 3 + Math.floor(rng() * (W - 6));
      if (noTree(x, z) || (x < 11 && z > 35)) continue;
      const h = surfaceY(x, z);
      if (blockAt(x, h - 1, z) !== GRASS) continue;
      for (let y = h; y < h + 5; y += 1) setBlock(x, y, z, WOOD);
      for (let dy = 3; dy <= 4; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          for (let dz = -2; dz <= 2; dz += 1) {
            if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && rng() < 0.5) continue;
            if (blockAt(x + dx, h + dy, z + dz) === AIR) setBlock(x + dx, h + dy, z + dz, LEAVES);
          }
        }
      }
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          if (blockAt(x + dx, h + 5, z + dz) === AIR) setBlock(x + dx, h + 5, z + dz, LEAVES);
        }
      }
      setBlock(x, h + 6, z, LEAVES);
      setBlock(x + 1, h + 6, z, LEAVES);
      setBlock(x - 1, h + 6, z, LEAVES);
      setBlock(x, h + 6, z + 1, LEAVES);
      setBlock(x, h + 6, z - 1, LEAVES);
      planted += 1;
    }

    // 城堡（空心砖塔 + 金色大门 + 宝藏）
    const { x0, x1, z0, z1, base, doorX, doorZ } = TOWER;
    for (let x = x0; x <= x1; x += 1) {
      for (let z = z0; z <= z1; z += 1) {
        const edge = x === x0 || x === x1 || z === z0 || z === z1;
        if (edge) {
          for (let y = base; y <= base + 6; y += 1) setBlock(x, y, z, BRICK);
          if ((x + z) % 2 === 0) setBlock(x, base + 7, z, BRICK);   // 垛口
        } else {
          setBlock(x, base - 1, z, PLANK);                          // 室内地板
        }
      }
    }
    setBlock(doorX, base, doorZ, DOOR);
    setBlock(doorX, base + 1, doorZ, DOOR);
    setBlock(38, base, 9, GOLD);
    setBlock(40, base, 9, GOLD);
    setBlock(38, base, 10, GOLD);
    setBlock(40, base, 10, GOLD);
    setBlock(39, base, 9, BRICK);
    setBlock(39, base + 1, 9, RAINBOW);                             // 展台上的彩虹块

    // 宝箱
    CHESTS.forEach((c) => {
      c.y = surfaceY(c.x, c.z);
      setBlock(c.x, c.y, c.z, CHEST);
      c.solved = false;
    });
  }
  genWorld();

  // ---------- 网格化（只画暴露面） ----------
  const FACE_DEFS = [
    { dir: [-1, 0, 0], shade: 0.74, corners: [
      { pos: [0, 1, 0], uv: [0, 1] }, { pos: [0, 0, 0], uv: [0, 0] },
      { pos: [0, 1, 1], uv: [1, 1] }, { pos: [0, 0, 1], uv: [1, 0] }] },
    { dir: [1, 0, 0], shade: 0.74, corners: [
      { pos: [1, 1, 1], uv: [0, 1] }, { pos: [1, 0, 1], uv: [0, 0] },
      { pos: [1, 1, 0], uv: [1, 1] }, { pos: [1, 0, 0], uv: [1, 0] }] },
    { dir: [0, -1, 0], shade: 0.55, corners: [
      { pos: [1, 0, 1], uv: [1, 0] }, { pos: [0, 0, 1], uv: [0, 0] },
      { pos: [1, 0, 0], uv: [1, 1] }, { pos: [0, 0, 0], uv: [0, 1] }] },
    { dir: [0, 1, 0], shade: 1.0, corners: [
      { pos: [0, 1, 1], uv: [1, 1] }, { pos: [1, 1, 1], uv: [0, 1] },
      { pos: [0, 1, 0], uv: [1, 0] }, { pos: [1, 1, 0], uv: [0, 0] }] },
    { dir: [0, 0, -1], shade: 0.86, corners: [
      { pos: [1, 0, 0], uv: [0, 0] }, { pos: [0, 0, 0], uv: [1, 0] },
      { pos: [1, 1, 0], uv: [0, 1] }, { pos: [0, 1, 0], uv: [1, 1] }] },
    { dir: [0, 0, 1], shade: 0.86, corners: [
      { pos: [0, 0, 1], uv: [0, 0] }, { pos: [1, 0, 1], uv: [1, 0] },
      { pos: [0, 1, 1], uv: [0, 1] }, { pos: [1, 1, 1], uv: [1, 1] }] },
  ];

  const worldMat = new THREE.MeshLambertMaterial({ map: atlasTex, vertexColors: true });
  const worldMesh = new THREE.Mesh(new THREE.BufferGeometry(), worldMat);
  scene.add(worldMesh);

  function tileOf(id, dir) {
    const f = FACES_OF[id];
    if (dir[1] === 1) return f.top;
    if (dir[1] === -1) return f.bottom;
    return f.side;
  }

  function rebuildMesh() {
    const positions = [], normals = [], uvs = [], colors = [], indices = [];
    for (let y = 0; y < H; y += 1) {
      for (let z = 0; z < W; z += 1) {
        for (let x = 0; x < W; x += 1) {
          const id = blocks[bidx(x, y, z)];
          if (id === AIR) continue;
          for (const face of FACE_DEFS) {
            const nx = x + face.dir[0], ny = y + face.dir[1], nz = z + face.dir[2];
            const neighborHidden = ny < 0 ? true : blockAt(nx, ny, nz) !== AIR;
            if (neighborHidden) continue;
            const tile = tileOf(id, face.dir);
            const ndx = positions.length / 3;
            for (const c of face.corners) {
              positions.push(x + c.pos[0], y + c.pos[1], z + c.pos[2]);
              normals.push(face.dir[0], face.dir[1], face.dir[2]);
              uvs.push((tile * 16 + 0.5 + c.uv[0] * 15) / 256, (0.5 + c.uv[1] * 15) / 16);
              colors.push(face.shade, face.shade, face.shade);
            }
            indices.push(ndx, ndx + 1, ndx + 2, ndx + 2, ndx + 1, ndx + 3);
          }
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    worldMesh.geometry.dispose();
    worldMesh.geometry = geo;
  }
  rebuildMesh();

  // 云
  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 6; i += 1) {
    const cloud = new THREE.Mesh(new THREE.BoxGeometry(7 + rng() * 5, 1, 4 + rng() * 3), cloudMat);
    cloud.position.set(rng() * W, 24 + rng() * 3, rng() * W);
    scene.add(cloud);
    clouds.push(cloud);
  }

  // 选中方块高亮框
  const highlight = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002)),
    new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.6 })
  );
  highlight.visible = false;
  scene.add(highlight);

  // ---------- 玩家 ----------
  const player = {
    pos: new THREE.Vector3(24.5, surfaceY(24, 24) + 0.01, 24.5),
    vel: new THREE.Vector3(),
    yaw: -Math.PI / 4,
    pitch: -0.05,
    onGround: false,
  };
  const keys = {};
  const joy = { x: 0, y: 0 };
  let jumpHeld = false;
  let started = false;
  let quizOpen = false;

  function collideAxis(axis) {
    const p = player.pos;
    const x0 = Math.floor(p.x - HALF), x1 = Math.floor(p.x + HALF);
    const y0 = Math.floor(p.y), y1 = Math.floor(p.y + PH);
    const z0 = Math.floor(p.z - HALF), z1 = Math.floor(p.z + HALF);
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        for (let z = z0; z <= z1; z += 1) {
          if (!isSolid(x, y, z)) continue;
          if (axis === 0) {
            p.x = player.vel.x > 0 ? x - HALF - EPS : x + 1 + HALF + EPS;
            player.vel.x = 0;
          } else if (axis === 1) {
            if (player.vel.y <= 0) { p.y = y + 1; player.onGround = true; }
            else p.y = y - PH - EPS;
            player.vel.y = 0;
          } else {
            p.z = player.vel.z > 0 ? z - HALF - EPS : z + 1 + HALF + EPS;
            player.vel.z = 0;
          }
          return;
        }
      }
    }
  }

  function updatePlayer(dt) {
    let f = 0, r = 0;
    if (!quizOpen) {
      if (keys.KeyW || keys.ArrowUp) f += 1;
      if (keys.KeyS || keys.ArrowDown) f -= 1;
      if (keys.KeyD || keys.ArrowRight) r += 1;
      if (keys.KeyA || keys.ArrowLeft) r -= 1;
      f += -joy.y;
      r += joy.x;
    }
    const len = Math.hypot(f, r);
    if (len > 1) { f /= len; r /= len; }
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    player.vel.x = (-sin * f + cos * r) * SPEED;
    player.vel.z = (-cos * f - sin * r) * SPEED;

    if (!quizOpen && (keys.Space || jumpHeld) && player.onGround) player.vel.y = JUMP;
    player.vel.y = Math.max(-40, player.vel.y - GRAVITY * dt);
    player.onGround = false;

    player.pos.x += player.vel.x * dt;
    collideAxis(0);
    player.pos.z += player.vel.z * dt;
    collideAxis(2);
    player.pos.y += player.vel.y * dt;
    collideAxis(1);

    // 双保险：限制在世界内
    player.pos.x = Math.max(HALF + EPS, Math.min(W - HALF - EPS, player.pos.x));
    player.pos.z = Math.max(HALF + EPS, Math.min(W - HALF - EPS, player.pos.z));
    if (player.pos.y < -5) {
      player.pos.set(24.5, surfaceY(24, 24) + 0.01, 24.5);
      player.vel.set(0, 0, 0);
    }

    camera.position.set(player.pos.x, player.pos.y + EYE, player.pos.z);
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;
  }

  // ---------- 体素射线（Amanatides & Woo DDA） ----------
  const rayDir = new THREE.Vector3();
  function raycastVoxel(maxDist) {
    camera.getWorldDirection(rayDir);
    const o = camera.position;
    let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
    const stepX = rayDir.x > 0 ? 1 : -1;
    const stepY = rayDir.y > 0 ? 1 : -1;
    const stepZ = rayDir.z > 0 ? 1 : -1;
    const tdx = rayDir.x !== 0 ? Math.abs(1 / rayDir.x) : Infinity;
    const tdy = rayDir.y !== 0 ? Math.abs(1 / rayDir.y) : Infinity;
    const tdz = rayDir.z !== 0 ? Math.abs(1 / rayDir.z) : Infinity;
    let tmx = rayDir.x !== 0 ? (stepX > 0 ? (x + 1 - o.x) : (o.x - x)) * tdx : Infinity;
    let tmy = rayDir.y !== 0 ? (stepY > 0 ? (y + 1 - o.y) : (o.y - y)) * tdy : Infinity;
    let tmz = rayDir.z !== 0 ? (stepZ > 0 ? (z + 1 - o.z) : (o.z - z)) * tdz : Infinity;
    let nx = 0, ny = 0, nz = 0, t = 0;
    for (let i = 0; i < 200; i += 1) {
      if (tmx < tmy && tmx < tmz) {
        x += stepX; t = tmx; tmx += tdx; nx = -stepX; ny = 0; nz = 0;
      } else if (tmy < tmz) {
        y += stepY; t = tmy; tmy += tdy; nx = 0; ny = -stepY; nz = 0;
      } else {
        z += stepZ; t = tmz; tmz += tdz; nx = 0; ny = 0; nz = -stepZ;
      }
      if (t > maxDist) return null;
      const id = blockAt(x, y, z);
      if (id !== AIR) return { x, y, z, nx, ny, nz, id };
    }
    return null;
  }

  // ---------- 背包与热栏 ----------
  let inventory = { [PLANK]: 20 };
  let selectedId = PLANK;

  function addItem(id, n) {
    inventory[id] = (inventory[id] || 0) + n;
    renderHotbar();
    saveGame();
  }

  function renderHotbar() {
    const ids = HOTBAR_ORDER.filter((id) => (inventory[id] || 0) > 0).slice(0, 6);
    if (!ids.includes(selectedId)) selectedId = ids[0] || null;
    hotbarEl.innerHTML = "";
    ids.forEach((id, i) => {
      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "slot" + (id === selectedId ? " selected" : "");
      slot.setAttribute("aria-label", BLOCK_NAMES[id] || "方块");
      const thumb = document.createElement("canvas");
      thumb.width = 32; thumb.height = 32;
      const tctx = thumb.getContext("2d");
      tctx.imageSmoothingEnabled = false;
      const tile = FACES_OF[id].side;
      tctx.drawImage(atlasCanvas, tile * 16, 0, 16, 16, 0, 0, 32, 32);
      slot.appendChild(thumb);
      const count = document.createElement("span");
      count.className = "count";
      count.textContent = String(inventory[id]);
      slot.appendChild(count);
      const key = document.createElement("span");
      key.className = "key";
      key.textContent = String(i + 1);
      slot.appendChild(key);
      slot.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        selectedId = id;
        renderHotbar();
      });
      hotbarEl.appendChild(slot);
    });
  }

  // ---------- 挖掘 / 放置 / 互动 ----------
  function tryBreak() {
    const hit = raycastVoxel(REACH);
    if (!hit) return;
    if (hit.id === CHEST || hit.id === CHEST_OPEN) { toast("宝箱要用答题打开，靠近后按互动"); return; }
    if (hit.id === DOOR) { toast("城堡大门要答完 5 个宝箱才会打开"); return; }
    setBlock(hit.x, hit.y, hit.z, AIR);
    addItem(hit.id === GRASS ? DIRT : hit.id, 1);
    burst(new THREE.Vector3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5), 0xdddddd, 14, 3);
    rebuildMesh();
  }

  function tryPlace() {
    if (!selectedId || !(inventory[selectedId] > 0)) { toast("没有这种方块了，答题赢更多"); return; }
    const hit = raycastVoxel(REACH);
    if (!hit) return;
    const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
    if (!inBounds(x, y, z) || blockAt(x, y, z) !== AIR) return;
    // 不能放进自己身体里
    const p = player.pos;
    const overlap = x + 1 > p.x - HALF && x < p.x + HALF &&
      z + 1 > p.z - HALF && z < p.z + HALF &&
      y + 1 > p.y && y < p.y + PH;
    if (overlap) return;
    setBlock(x, y, z, selectedId);
    inventory[selectedId] -= 1;
    if (inventory[selectedId] <= 0) delete inventory[selectedId];
    renderHotbar();
    rebuildMesh();
    saveGame();
  }

  function tryInteract() {
    const hit = raycastVoxel(REACH);
    if (!hit) return;
    if (hit.id === CHEST) {
      const chest = CHESTS.find((c) => c.x === hit.x && c.y === hit.y && c.z === hit.z);
      if (chest) openQuiz(chest);
    }
  }

  // ---------- 答题 ----------
  const KIND_LABEL = {
    add: "20 以内加法", sub: "20 以内减法", ten: "凑十法",
    missing: "填空挑战", pattern: "找规律", compare: "比大小", clock: "认识钟表",
  };
  let activeChest = null;
  let activeQuestion = null;

  function openQuiz(chest) {
    activeChest = chest || null;
    const isFirst = chest && !chest.solved;
    activeQuestion = isFirst ? window.MathQuestions.make(chest.kind) : window.MathQuestions.random();
    quizOpen = true;
    if (document.pointerLockElement) document.exitPointerLock();
    quizKind.textContent = isFirst ? chest.label : "练习挑战 · " + KIND_LABEL[activeQuestion.kind];
    quizText.textContent = activeQuestion.text;
    quizFeedback.textContent = "";
    quizHint.hidden = true;
    quizVisual.hidden = true;
    // 钟面是题目本身，必须立即显示；圆点/十格盘是提示，答错后才显示
    if (activeQuestion.visual && activeQuestion.visual.type === "clock") {
      drawVisual(activeQuestion);
    }
    quizChoices.innerHTML = "";
    activeQuestion.choices.forEach((choice, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice";
      btn.textContent = choice;
      btn.addEventListener("click", () => answer(btn, i));
      quizChoices.appendChild(btn);
    });
    quizEl.classList.add("is-visible");
  }

  function answer(btn, i) {
    if (!activeQuestion) return;
    if (i === activeQuestion.answer) {
      btn.classList.add("correct");
      quizFeedback.textContent = "答对啦！🎉";
      const chest = activeChest;
      const firstTime = chest && !chest.solved;
      window.setTimeout(() => {
        closeQuiz();
        if (firstTime) {
          chest.solved = true;
          setBlock(chest.x, chest.y, chest.z, AIR);
          rebuildMesh();
          addItem(chest.reward.id, chest.reward.n);
          toast("+" + chest.reward.n + " " + (BLOCK_NAMES[chest.reward.id] || "方块") + "！");
          burst(new THREE.Vector3(chest.x + 0.5, chest.y + 1.2, chest.z + 0.5), 0xf2c14e, 46, 6);
          updateProgress();
          if (CHESTS.every((c) => c.solved)) openTower();
        } else {
          addItem(PLANK, 3);
          toast("练习成功 +3 木板！");
          burst(new THREE.Vector3(player.pos.x, player.pos.y + 1.6, player.pos.z), 0x8fd18a, 24, 5);
        }
        saveGame();
      }, 750);
    } else {
      btn.classList.add("wrong");
      btn.disabled = true;
      quizFeedback.textContent = "再想想，你可以的！";
      quizHint.textContent = "💡 " + activeQuestion.hint;
      quizHint.hidden = false;
      drawVisual(activeQuestion);
    }
  }

  function closeQuiz() {
    quizEl.classList.remove("is-visible");
    quizOpen = false;
    activeChest = null;
    activeQuestion = null;
    if (!isTouch && started) resumeHint.classList.add("is-visible");
  }
  quizClose.addEventListener("click", closeQuiz);

  // 提示可视化：圆点 / 十格盘 / 钟面
  function drawVisual(q) {
    const v = q.visual;
    if (!v) { quizVisual.hidden = true; return; }
    quizVisual.hidden = false;
    const cv = quizVisual;
    const c = cv.getContext("2d");
    c.clearRect(0, 0, cv.width, cv.height);
    if (v.type === "dots") {
      const drawRow = (n, y, color, crossFrom) => {
        for (let i = 0; i < n; i += 1) {
          const x = 18 + (i % 10) * 24;
          const yy = y + Math.floor(i / 10) * 24;
          c.beginPath();
          c.arc(x, yy, 8, 0, Math.PI * 2);
          c.fillStyle = color;
          c.fill();
          if (crossFrom !== undefined && i >= crossFrom) {
            c.strokeStyle = "#e05a4e";
            c.lineWidth = 2.5;
            c.beginPath();
            c.moveTo(x - 7, yy - 7); c.lineTo(x + 7, yy + 7);
            c.moveTo(x + 7, yy - 7); c.lineTo(x - 7, yy + 7);
            c.stroke();
          }
        }
      };
      if (v.op === "+") {
        drawRow(v.a, 26, "#f0a35e");
        drawRow(v.b, 26 + (Math.ceil(v.a / 10)) * 24 + 14, "#6ec6b8");
      } else {
        drawRow(v.a, 40, "#f0a35e", v.a - v.b);
      }
    } else if (v.type === "tenFrame") {
      for (let i = 0; i < 10; i += 1) {
        const x = 20 + (i % 5) * 44;
        const y = 24 + Math.floor(i / 5) * 44;
        c.strokeStyle = "#9aabba";
        c.lineWidth = 2;
        c.strokeRect(x - 16, y - 16, 36, 36);
        if (i < v.filled) {
          c.beginPath();
          c.arc(x + 2, y + 2, 12, 0, Math.PI * 2);
          c.fillStyle = "#f0a35e";
          c.fill();
        }
      }
    } else if (v.type === "clock") {
      const cx = cv.width / 2, cy = cv.height / 2, r = 62;
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fillStyle = "#fdf9f0";
      c.fill();
      c.strokeStyle = "#3a4a5c";
      c.lineWidth = 4;
      c.stroke();
      c.fillStyle = "#3a4a5c";
      c.font = "bold 13px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      for (let n = 1; n <= 12; n += 1) {
        const a = (n / 12) * Math.PI * 2 - Math.PI / 2;
        c.fillText(String(n), cx + Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14));
      }
      const ha = ((v.hour % 12) + v.minute / 60) / 12 * Math.PI * 2 - Math.PI / 2;
      const ma = (v.minute / 60) * Math.PI * 2 - Math.PI / 2;
      c.strokeStyle = "#3a4a5c";
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(ha) * r * 0.5, cy + Math.sin(ha) * r * 0.5);
      c.stroke();
      c.strokeStyle = "#e05a4e";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(ma) * r * 0.78, cy + Math.sin(ma) * r * 0.78);
      c.stroke();
      c.beginPath();
      c.arc(cx, cy, 4, 0, Math.PI * 2);
      c.fillStyle = "#3a4a5c";
      c.fill();
    }
  }

  // ---------- 进度 / 城堡 / 庆祝 ----------
  function updateProgress() {
    const n = CHESTS.filter((c) => c.solved).length;
    hudProgress.textContent = "⭐ 宝箱 " + n + " / " + CHESTS.length;
  }

  let doorOpen = false;
  function openTower() {
    if (doorOpen) return;
    doorOpen = true;
    setBlock(TOWER.doorX, TOWER.base, TOWER.doorZ, AIR);
    setBlock(TOWER.doorX, TOWER.base + 1, TOWER.doorZ, AIR);
    rebuildMesh();
    bannerEl.textContent = "🏆 数学小达人！城堡大门打开了，宝藏归你啦！";
    bannerEl.classList.add("is-visible");
    window.setTimeout(() => bannerEl.classList.remove("is-visible"), 5000);
    const colors = [0xe05a4e, 0xf2c14e, 0x7cc95e, 0x5ea8e0, 0x8d7cf0, 0xf0a35e];
    for (let i = 0; i < 6; i += 1) {
      window.setTimeout(() => {
        burst(new THREE.Vector3(
          TOWER.x0 + 2 + (Math.random() * 8 - 4),
          TOWER.base + 10 + Math.random() * 3,
          TOWER.z0 + 2 + (Math.random() * 8 - 4)
        ), colors[i], 60, 8);
      }, i * 380);
    }
  }

  // ---------- 粒子 ----------
  const particles = [];
  function burst(center, color, count, speed) {
    const positions = new Float32Array(count * 3);
    const vels = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = center.x;
      positions[i * 3 + 1] = center.y;
      positions[i * 3 + 2] = center.z;
      const a = Math.random() * Math.PI * 2;
      const b = Math.random() * Math.PI - Math.PI / 2;
      const s = speed * (0.4 + Math.random() * 0.6);
      vels[i * 3] = Math.cos(a) * Math.cos(b) * s;
      vels[i * 3 + 1] = Math.abs(Math.sin(b)) * s + 2;
      vels[i * 3 + 2] = Math.sin(a) * Math.cos(b) * s;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color, size: 0.14, transparent: true, opacity: 1 });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    particles.push({ points, vels, age: 0, life: 1.3 });
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.age += dt;
      const pos = p.points.geometry.attributes.position.array;
      for (let j = 0; j < pos.length / 3; j += 1) {
        p.vels[j * 3 + 1] -= 9 * dt;
        pos[j * 3] += p.vels[j * 3] * dt;
        pos[j * 3 + 1] += p.vels[j * 3 + 1] * dt;
        pos[j * 3 + 2] += p.vels[j * 3 + 2] * dt;
      }
      p.points.geometry.attributes.position.needsUpdate = true;
      p.points.material.opacity = Math.max(0, 1 - p.age / p.life);
      if (p.age >= p.life) {
        scene.remove(p.points);
        p.points.geometry.dispose();
        p.points.material.dispose();
        particles.splice(i, 1);
      }
    }
  }

  // ---------- 提示 ----------
  let toastTimer = null;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add("is-visible");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove("is-visible"), 2400);
  }

  // ---------- 存档 ----------
  function saveGame() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        inv: inventory,
        solved: CHESTS.map((c) => c.solved),
        doorOpen,
        pos: [player.pos.x, player.pos.y, player.pos.z],
        yaw: player.yaw,
        pitch: player.pitch,
      }));
    } catch (err) { /* 隐私模式等场景忽略 */ }
  }

  function loadGame() {
    let data = null;
    try { data = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); } catch (err) { data = null; }
    if (!data) return;
    if (data.inv && typeof data.inv === "object") inventory = data.inv;
    if (Array.isArray(data.solved)) {
      data.solved.forEach((s, i) => {
        if (s && CHESTS[i]) {
          CHESTS[i].solved = true;
          setBlock(CHESTS[i].x, CHESTS[i].y, CHESTS[i].z, AIR);
        }
      });
    }
    if (data.doorOpen) {
      doorOpen = true;
      setBlock(TOWER.doorX, TOWER.base, TOWER.doorZ, AIR);
      setBlock(TOWER.doorX, TOWER.base + 1, TOWER.doorZ, AIR);
    }
    if (Array.isArray(data.pos) && data.pos.length === 3) {
      const [x, y, z] = data.pos;
      if (x > HALF && x < W - HALF && z > HALF && z < W - HALF && y >= 0 && y < H &&
          !isSolid(Math.floor(x), Math.floor(y), Math.floor(z)) &&
          !isSolid(Math.floor(x), Math.floor(y + 1), Math.floor(z))) {
        player.pos.set(x, y, z);
        if (typeof data.yaw === "number") player.yaw = data.yaw;
        if (typeof data.pitch === "number") player.pitch = data.pitch;
      }
    }
    rebuildMesh();
  }
  loadGame();
  renderHotbar();
  updateProgress();
  window.addEventListener("beforeunload", saveGame);

  $("practice-btn").addEventListener("click", () => {
    if (started && !quizOpen) openQuiz(null);
  });

  $("reset-btn").addEventListener("click", () => {
    if (window.confirm("确定要清空进度和方块，重新开始吗？")) {
      try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* ignore */ }
      window.location.reload();
    }
  });

  // ---------- 桌面控制 ----------
  const canvas = renderer.domElement;
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  canvas.addEventListener("click", () => {
    if (!started || quizOpen || isTouch) return;
    if (!document.pointerLockElement) canvas.requestPointerLock();
  });

  document.addEventListener("pointerlockchange", () => {
    const locked = document.pointerLockElement === canvas;
    resumeHint.classList.toggle("is-visible", started && !locked && !quizOpen && !isTouch);
  });

  document.addEventListener("mousemove", (e) => {
    if (document.pointerLockElement !== canvas || quizOpen) return;
    player.yaw -= e.movementX * 0.0025;
    player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch - e.movementY * 0.0025));
  });

  document.addEventListener("mousedown", (e) => {
    if (document.pointerLockElement !== canvas || quizOpen) return;
    if (e.button === 0) tryBreak();
    else if (e.button === 2) tryPlace();
  });

  window.addEventListener("keydown", (e) => {
    if (!started) return;
    if (quizOpen) {
      if (e.code === "Escape") closeQuiz();
      return;
    }
    keys[e.code] = true;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    if (e.code === "KeyE") tryInteract();
    if (/^Digit[1-6]$/.test(e.code)) {
      const ids = HOTBAR_ORDER.filter((id) => (inventory[id] || 0) > 0).slice(0, 6);
      const pick = ids[Number(e.code.slice(5)) - 1];
      if (pick) { selectedId = pick; renderHotbar(); }
    }
  });
  window.addEventListener("keyup", (e) => { keys[e.code] = false; });
  window.addEventListener("blur", () => {
    Object.keys(keys).forEach((k) => { keys[k] = false; });
    jumpHeld = false;
    joy.x = 0; joy.y = 0;
  });

  // ---------- 触屏控制 ----------
  if (isTouch) {
    document.body.classList.add("touch-mode");
    const joyZone = $("joy-zone");
    const joyKnob = $("joy-knob");
    let joyPointer = null;
    let lookPointer = null;
    let lookLast = null;

    joyZone.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      joyPointer = e.pointerId;
      joyZone.setPointerCapture(e.pointerId);
      moveJoy(e);
    });
    joyZone.addEventListener("pointermove", (e) => { if (e.pointerId === joyPointer) moveJoy(e); });
    const joyEnd = (e) => {
      if (e.pointerId !== joyPointer) return;
      joyPointer = null;
      joy.x = 0; joy.y = 0;
      joyKnob.style.transform = "translate(-50%, -50%)";
    };
    joyZone.addEventListener("pointerup", joyEnd);
    joyZone.addEventListener("pointercancel", joyEnd);

    function moveJoy(e) {
      const rect = joyZone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const max = rect.width / 2 - 24;
      const len = Math.hypot(dx, dy);
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      joyKnob.style.transform = "translate(calc(-50% + " + dx + "px), calc(-50% + " + dy + "px))";
      const nx = dx / max, ny = dy / max;
      const dead = 0.15;
      joy.x = Math.abs(nx) < dead ? 0 : nx;
      joy.y = Math.abs(ny) < dead ? 0 : ny;
    }

    // 画布上的触摸 = 转视角
    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch" || quizOpen || !started) return;
      lookPointer = e.pointerId;
      lookLast = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (e.pointerId !== lookPointer || !lookLast || quizOpen) return;
      player.yaw -= (e.clientX - lookLast.x) * 0.005;
      player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch - (e.clientY - lookLast.y) * 0.005));
      lookLast = { x: e.clientX, y: e.clientY };
    });
    const lookEnd = (e) => { if (e.pointerId === lookPointer) { lookPointer = null; lookLast = null; } };
    canvas.addEventListener("pointerup", lookEnd);
    canvas.addEventListener("pointercancel", lookEnd);

    const bindHold = (id, on, off) => {
      const el = $(id);
      el.addEventListener("pointerdown", (e) => { e.preventDefault(); on(); });
      ["pointerup", "pointercancel", "pointerleave"].forEach((t) => el.addEventListener(t, off));
    };
    bindHold("btn-jump", () => { jumpHeld = true; }, () => { jumpHeld = false; });
    const bindTap = (id, fn) => {
      $(id).addEventListener("pointerdown", (e) => { e.preventDefault(); if (!quizOpen && started) fn(); });
    };
    bindTap("btn-break", tryBreak);
    bindTap("btn-place", tryPlace);
    bindTap("btn-interact", tryInteract);
  }

  // ---------- 主循环 ----------
  let lastTime = 0;
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    if (started) updatePlayer(dt);
    else {
      camera.position.set(player.pos.x, player.pos.y + EYE, player.pos.z);
      camera.rotation.y = player.yaw;
      camera.rotation.x = player.pitch;
    }
    updateParticles(dt);
    clouds.forEach((c) => {
      c.position.x += dt * 0.6;
      if (c.position.x > W + 15) c.position.x = -15;
    });

    // 高亮与互动提示
    const hit = started && !quizOpen ? raycastVoxel(REACH) : null;
    if (hit) {
      highlight.visible = true;
      highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      const isChest = hit.id === CHEST || hit.id === CHEST_OPEN;
      crossTip.textContent = isChest
        ? (isTouch ? "点「互动」打开宝箱" : "按 E 打开宝箱")
        : "";
      crossTip.classList.toggle("is-visible", isChest);
    } else {
      highlight.visible = false;
      crossTip.classList.remove("is-visible");
    }

    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  window.addEventListener("resize", () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  // ---------- 开始 ----------
  startBtn.addEventListener("click", () => {
    started = true;
    startOverlay.classList.add("is-hidden");
    if (!isTouch) canvas.requestPointerLock();
    toast(isTouch ? "找到 5 个数学宝箱，答题赢方块！" : "WASD 移动，找到宝箱按 E 答题！");
  });
})();