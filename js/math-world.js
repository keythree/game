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
    DOOR = 12, RAINBOW = 13, TORCH = 14, SAPLING = 15;

  const BLOCK_NAMES = {
    [GRASS]: "草块", [DIRT]: "泥土", [STONE]: "石头", [WOOD]: "原木",
    [LEAVES]: "树叶", [PLANK]: "木板", [SAND]: "沙子", [BRICK]: "红砖",
    [GOLD]: "金块", [RAINBOW]: "彩虹块", [TORCH]: "火把", [SAPLING]: "树苗",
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
  const HOTBAR_ORDER = [TORCH, PLANK, DIRT, STONE, SAND, BRICK, GOLD, LEAVES, SAPLING, WOOD, GRASS, RAINBOW];

  // 树苗与成树合计上限；基础生长时长（秒）
  const SAPLING_MAX = 8;
  const GROW_TIME = 90;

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

  // 天气参数（氛围层，不存档；随机量用 Math.random，不消耗固定种子 rng）
  const RAIN_MAX = isTouch ? 180 : 300;
  const SNOW_MAX = isTouch ? 100 : 150;
  const WEATHER_MIN = 45;
  const WEATHER_MAX = 75;
  const WEATHER_TRANSITION = 5;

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

  const ambient = new THREE.AmbientLight(0xffffff, 0.72);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff4e0, 0.62);
  sun.position.set(30, 60, 18);
  scene.add(sun);

  // ---------- 昼夜时钟与天空天体（不新增光源，复用 ambient/sun） ----------
  const DAY_LENGTH = 240;                 // 一昼夜 240s：白天108 / 黄昏36 / 夜晚60 / 黎明36
  let dayTime = 0;                        // 相位 p ∈ [0,1)，进入世界从白天起始，不存档
  let dayFactor = 1;                      // 白天生物系数 0..1
  let nightFactor = 0;                     // 夜行生物系数 0..1
  let baseFogNear = 35;                    // 昼夜基准雾距（天气在其上叠加）
  let baseFogFar = 95;

  // 关键帧：p 相位 / 天空雾色 / 雾近远 / 环境光色强度 / 主光色强度位置 / 星星透明度
  const SKY_KEYS = [
    { p: 0.000, sky: 0x87CEEB, fogNear: 35, fogFar: 95, amb: 0xFFFFFF, ambI: 0.72, sun: 0xFFF4E0, sunI: 0.62, sunPos: [30, 60, 18], star: 0 },
    { p: 0.450, sky: 0xF4B183, fogNear: 32, fogFar: 88, amb: 0xD9B8C8, ambI: 0.58, sun: 0xFFD9A0, sunI: 0.45, sunPos: [26, 10, -16], star: 0 },
    { p: 0.600, sky: 0x1B2A4A, fogNear: 30, fogFar: 80, amb: 0x8FA3C8, ambI: 0.28, sun: 0xBFD4FF, sunI: 0.18, sunPos: [-20, 40, -12], star: 1 },
    { p: 0.850, sky: 0x6C8EBF, fogNear: 35, fogFar: 95, amb: 0xFFE2C8, ambI: 0.45, sun: 0xFFE8C8, sunI: 0.32, sunPos: [-26, 14, 10], star: 0 },
    { p: 1.000, sky: 0x87CEEB, fogNear: 35, fogFar: 95, amb: 0xFFFFFF, ambI: 0.72, sun: 0xFFF4E0, sunI: 0.62, sunPos: [30, 60, 18], star: 0 },
  ];
  SKY_KEYS.forEach((k) => {
    k.skyC = new THREE.Color(k.sky);
    k.ambC = new THREE.Color(k.amb);
    k.sunC = new THREE.Color(k.sun);
    k.sunV = new THREE.Vector3(k.sunPos[0], k.sunPos[1], k.sunPos[2]);
  });

  function dayNightFactors(p) {
    if (p < 0.450) return { day: 1, night: 0 };
    if (p < 0.600) { const u = (p - 0.450) / 0.150; return { day: 1 - u, night: u }; }
    if (p < 0.850) return { day: 0, night: 1 };
    const u = (p - 0.850) / 0.150;
    return { day: u, night: 1 - u };
  }

  // 星星：单组 Points，远空穹顶，透明度随夜间系数
  const STAR_COUNT = 120;
  const starPos = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i += 1) {
    const az = Math.random() * Math.PI * 2;
    const el = 0.18 + Math.random() * 1.35;
    const r = 100;
    starPos[i * 3] = Math.cos(az) * Math.cos(el) * r;
    starPos[i * 3 + 1] = Math.sin(el) * r;
    starPos[i * 3 + 2] = Math.sin(az) * Math.cos(el) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xffffff, size: 2.2, sizeAttenuation: false,
    transparent: true, opacity: 0, depthWrite: false, fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  // 太阳（本体 + 加法光晕）与月亮：billboard，随昼夜系数显隐
  const sunBallMat = new THREE.MeshBasicMaterial({ color: 0xFFF4D6, transparent: true, fog: false, opacity: 1 });
  const sunGlowMat = new THREE.MeshBasicMaterial({
    color: 0xFFF4D6, transparent: true, opacity: 0.25, fog: false,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const sunBall = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), sunBallMat);
  const sunGlow = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), sunGlowMat);
  const moonMat = new THREE.MeshBasicMaterial({ color: 0xE8EEFF, transparent: true, fog: false, opacity: 0 });
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), moonMat);
  scene.add(sunGlow, sunBall, moon);

  const _lv = new THREE.Vector3();
  function updateDayNight(dt) {
    dayTime = (dayTime + dt / DAY_LENGTH) % 1;
    const p = dayTime;
    const f = dayNightFactors(p);
    dayFactor = f.day;
    nightFactor = f.night;

    // 落到相邻关键帧并平滑插值
    let i = 0;
    while (i < SKY_KEYS.length - 2 && p > SKY_KEYS[i + 1].p) i += 1;
    const a = SKY_KEYS[i], b = SKY_KEYS[i + 1];
    let u = (p - a.p) / (b.p - a.p);
    u = Math.max(0, Math.min(1, u));
    u = u * u * (3 - 2 * u);

    scene.background.lerpColors(a.skyC, b.skyC, u);
    scene.fog.color.copy(scene.background);
    scene.fog.near = THREE.MathUtils.lerp(a.fogNear, b.fogNear, u);
    scene.fog.far = THREE.MathUtils.lerp(a.fogFar, b.fogFar, u);
    baseFogNear = scene.fog.near;
    baseFogFar = scene.fog.far;
    ambient.color.lerpColors(a.ambC, b.ambC, u);
    ambient.intensity = THREE.MathUtils.lerp(a.ambI, b.ambI, u);
    sun.color.lerpColors(a.sunC, b.sunC, u);
    sun.intensity = THREE.MathUtils.lerp(a.sunI, b.sunI, u);
    sun.position.lerpVectors(a.sunV, b.sunV, u);
    starMat.opacity = THREE.MathUtils.lerp(a.star, b.star, u);

    // 日月 billboard：沿主光方向远置，朝向相机
    _lv.copy(sun.position).normalize().multiplyScalar(90);
    sunBall.position.copy(_lv);
    sunGlow.position.copy(_lv);
    sunBall.quaternion.copy(camera.quaternion);
    sunGlow.quaternion.copy(camera.quaternion);
    sunBallMat.opacity = dayFactor * 0.95;
    sunGlowMat.opacity = dayFactor * 0.25;

    _lv.set(-20, 40, -12).normalize().multiplyScalar(90);
    moon.position.copy(_lv);
    moon.quaternion.copy(camera.quaternion);
    moonMat.opacity = nightFactor * 0.95;

    // 云随夜色轻微压暗
    cloudMat.opacity = 0.85 - nightFactor * 0.4;
  }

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

  // ---------- 天气系统（氛围层：叠加在昼夜插值之后，不存档、不写 blocks、不新增光源） ----------
  const WEATHERS = {
    clear:  { overlay: null, fogNear: null, fogFar: null, light: 1.00, cloud: 0xFFFFFF, cloudScale: 1.00 },
    cloudy: { overlay: 0xC9D2D8, fogNear: 28, fogFar: 80, light: 0.95, cloud: 0xD9DCE2, cloudScale: 1.30 },
    rain:   { overlay: 0x5E7186, fogNear: 24, fogFar: 70, light: 0.80, cloud: 0x8A98A8, cloudScale: 1.30 },
    snow:   { overlay: 0xDDE3E8, fogNear: 28, fogFar: 85, light: 0.90, cloud: 0xE2E6EA, cloudScale: 1.30 },
  };
  Object.values(WEATHERS).forEach((wd) => {
    if (wd.overlay != null) wd.overlayC = new THREE.Color(wd.overlay);
  });
  const WEATHER_TOAST = {
    clear: "雨停啦，天气又明亮起来。",
    cloudy: "天上飘来好多云朵～",
    rain: "下雨啦，听听雨点落下来的声音。",
    snow: "下雪咯，一片片雪花慢慢飘下来。",
  };

  let weatherCurrent = "clear";
  let weatherNext = null;
  let weatherTransition = 0;            // 0=稳态，1=过渡完成
  let weatherTimer = WEATHER_MIN + Math.random() * (WEATHER_MAX - WEATHER_MIN);
  let wRain = 0;
  let wSnow = 0;
  const _wcol = new THREE.Color();

  function cloudOpacityFor(id) {
    if (id === "clear") return 0.85 - nightFactor * 0.4;
    if (id === "cloudy") return 0.95 - nightFactor * 0.35;
    if (id === "rain") return 0.95;
    return 0.90;
  }

  function pickWeather() {
    const night = nightFactor > 0.5;
    const table = night
      ? [["clear", 50], ["cloudy", 28], ["rain", 14], ["snow", 8]]
      : [["clear", 40], ["cloudy", 30], ["rain", 18], ["snow", 12]];
    const total = table.reduce((s, r) => s + r[1], 0);
    let roll = Math.random() * total;
    let pick = "clear";
    for (const [id, w] of table) { roll -= w; if (roll <= 0) { pick = id; break; } }
    if (!night && pick === "snow") pick = "cloudy";   // 白天不降雪
    return pick;
  }

  // 雨：单组持久 Points，预分配数组原地更新
  const rainPos = new Float32Array(RAIN_MAX * 3);
  const rainVel = new Float32Array(RAIN_MAX);
  // 雪：单组持久 Points，预分配数组原地更新
  const snowPos = new Float32Array(SNOW_MAX * 3);
  const snowVel = new Float32Array(SNOW_MAX);
  const snowPhase = new Float32Array(SNOW_MAX);
  function rainGround(x, z) { return surfaceY(Math.floor(x), Math.floor(z)); }
  // 锚点在 player 声明前初始化，运行时由 updateRain/Snow 同步玩家位置，避免初始化期 TDZ
  let wx = 0, wz = 0;
  function resetRain(i) {
    const px = wx + (Math.random() * 2 - 1) * 14;
    const pz = wz + (Math.random() * 2 - 1) * 14;
    rainPos[i * 3] = px;
    rainPos[i * 3 + 1] = rainGround(px, pz) + 12;
    rainPos[i * 3 + 2] = pz;
  }
  function resetSnow(i) {
    const px = wx + (Math.random() * 2 - 1) * 14;
    const pz = wz + (Math.random() * 2 - 1) * 14;
    snowPos[i * 3] = px;
    snowPos[i * 3 + 1] = rainGround(px, pz) + 12;
    snowPos[i * 3 + 2] = pz;
  }
  for (let i = 0; i < RAIN_MAX; i += 1) {
    rainVel[i] = 12 + Math.random() * 4;
    resetRain(i);
  }
  for (let i = 0; i < SNOW_MAX; i += 1) {
    snowVel[i] = 1.5 + Math.random();
    snowPhase[i] = Math.random() * Math.PI * 2;
    resetSnow(i);
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0xBFD9E8, size: 0.09, sizeAttenuation: true,
    transparent: true, opacity: 0, depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  scene.add(rainPoints);
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    color: 0xFFFFFF, size: 0.16, sizeAttenuation: true,
    transparent: true, opacity: 0, depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.visible = false;
  scene.add(snowPoints);

  function updateRain(dt, t) {
    rainPoints.visible = wRain > 0.03;
    if (!rainPoints.visible) { rainMat.opacity = 0; return; }
    wx = player.pos.x; wz = player.pos.z;
    const active = Math.round(RAIN_MAX * wRain);
    rainMat.opacity = 0.70 * wRain;
    for (let i = 0; i < RAIN_MAX; i += 1) {
      if (i >= active) { rainPos[i * 3 + 1] = -999; continue; }
      rainPos[i * 3 + 1] -= rainVel[i] * dt;
      rainPos[i * 3] += 0.6 * dt;
      rainPos[i * 3 + 2] += 0.3 * dt;
      const g = rainGround(rainPos[i * 3], rainPos[i * 3 + 2]);
      if (rainPos[i * 3 + 1] < g ||
        Math.abs(rainPos[i * 3] - player.pos.x) > 15 ||
        Math.abs(rainPos[i * 3 + 2] - player.pos.z) > 15) resetRain(i);
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  function updateSnow(dt, t) {
    snowPoints.visible = wSnow > 0.03;
    if (!snowPoints.visible) { snowMat.opacity = 0; return; }
    wx = player.pos.x; wz = player.pos.z;
    const active = Math.round(SNOW_MAX * wSnow);
    snowMat.opacity = 0.90 * wSnow;
    for (let i = 0; i < SNOW_MAX; i += 1) {
      if (i >= active) { snowPos[i * 3 + 1] = -999; continue; }
      snowPos[i * 3 + 1] -= snowVel[i] * dt;
      snowPos[i * 3] += Math.sin(t * 1.5 + snowPhase[i]) * 0.4 * dt;
      const g = rainGround(snowPos[i * 3], snowPos[i * 3 + 2]);
      if (snowPos[i * 3 + 1] < g ||
        Math.abs(snowPos[i * 3] - player.pos.x) > 15 ||
        Math.abs(snowPos[i * 3 + 2] - player.pos.z) > 15) resetSnow(i);
    }
    snowGeo.attributes.position.needsUpdate = true;
  }

  function updateWeather(dt, t) {
    // 时钟：稳态到期 → 5 秒过渡到下一天气
    if (weatherNext === null) {
      weatherTimer -= dt;
      if (weatherTimer <= 0) {
        weatherNext = pickWeather();
        weatherTransition = 0;
        const night = nightFactor > 0.5;
        if (!quizOpen && !(night && (weatherNext === "rain" || weatherNext === "snow"))) {
          toast(WEATHER_TOAST[weatherNext]);
        }
      }
    } else {
      weatherTransition += dt / WEATHER_TRANSITION;
      if (weatherTransition >= 1) {
        weatherCurrent = weatherNext;
        weatherNext = null;
        weatherTransition = 0;
        weatherTimer = WEATHER_MIN + Math.random() * (WEATHER_MAX - WEATHER_MIN);
      }
    }

    const wt = weatherNext === null ? 0 : weatherTransition;
    const weights = { clear: 0, cloudy: 0, rain: 0, snow: 0 };
    weights[weatherCurrent] += 1 - wt;
    if (weatherNext !== null) weights[weatherNext] += wt;

    // 按权重混合天气视觉参数（天空 overlay / 雾距 / 光照系数 / 云）
    let wSum = 0;
    let oR = 0, oG = 0, oB = 0, fogNear = 0, fogFar = 0, light = 0;
    let cR = 0, cG = 0, cB = 0, cOp = 0, cScale = 0;
    for (const id of Object.keys(weights)) {
      const w = weights[id];
      if (w <= 0) continue;
      const wd = WEATHERS[id];
      wSum += w;
      if (wd.overlayC) { oR += wd.overlayC.r * w; oG += wd.overlayC.g * w; oB += wd.overlayC.b * w; }
      fogNear += (wd.fogNear ?? baseFogNear) * w;
      fogFar += (wd.fogFar ?? baseFogFar) * w;
      light += wd.light * w;
      cR += ((wd.cloud >> 16) & 255) / 255 * w;
      cG += ((wd.cloud >> 8) & 255) / 255 * w;
      cB += (wd.cloud & 255) / 255 * w;
      cOp += cloudOpacityFor(id) * w;
      cScale += wd.cloudScale * w;
    }
    // 天空：非晴天部分向 overlay 色插值；晴天完全沿用昼夜基准
    if (weights.clear < 1) {
      _wcol.setRGB(oR / wSum, oG / wSum, oB / wSum);
      scene.background.lerpColors(scene.background, _wcol, 1 - weights.clear);
    }
    scene.fog.color.copy(scene.background);
    scene.fog.near = fogNear / wSum;
    scene.fog.far = fogFar / wSum;
    ambient.intensity *= light / wSum;
    sun.intensity *= light / wSum;
    cloudMat.color.setRGB(cR / wSum, cG / wSum, cB / wSum);
    cloudMat.opacity = cOp / wSum;
    clouds.forEach((c) => c.scale.set(cScale / wSum, cScale / wSum, cScale / wSum));

    wRain = weights.rain;
    wSnow = weights.snow;
    updateRain(dt, t);
    updateSnow(dt, t);
  }

  // ---------- 生物：独立图集 + 对象池（不写入体素数组，不触发网格重建） ----------
  const CR_TILE = { RABBIT: 0, CHICK: 1, BUTTERFLY: 2, OWL: 3, BAT: 4, FIREFLY: 5 };
  const CR_PALETTE = {
    K: "#3A2D1A", W: "#F5F1E8", w: "#E2D9C8", P: "#FFB3AC", C: "#FF8A80",
    Y: "#FFD95E", y: "#F2B93B", O: "#FFA94D", V: "#B79CFF", v: "#8D7CF0",
    S: "#FFF8EC", M: "#4A3728", N: "#8A6B4F", n: "#6E5238", B: "#E8D3B0",
    G: "#5C5470", g: "#463F58", E: "#FFB3AC", F: "#FBE97C", L: "#5E8C4A", l: "#4A6B3A",
  };
  const CR_GRIDS = [
    // 0 兔子
    [
      "................",
      "...WP......PW...",
      "...WP......PW...",
      "...WP......PW...",
      "...WP......PW...",
      "..WWWWWWWWWWWW..",
      "..WWKKWWWWKKWW..",
      "..WWWWWWWWWWWW..",
      "..WWCCWWWWCCWW..",
      "..WWWWWWWWWWWW..",
      "...WWWWWWWWWW...",
      "...WWWWWWWWWW...",
      "...WWwWWWWwWW...",
      "....WWWWWWWW....",
      "....Ww....wW....",
      "................",
    ],
    // 1 小鸡
    [
      "................",
      ".....YYYYYY.....",
      "....YYYYYYYY....",
      "....YKYYYYKY....",
      "....YYYYYYYY....",
      "....YYYOOYYY....",
      "....YYYYYYYY....",
      "...YYYYYYYYYY...",
      "...YYyYYYYyYY...",
      "...YYyYYYYyYY...",
      "...YYYYYYYYYY...",
      "...YOY....YOY...",
      "....YY....YY....",
      "................",
      "................",
      "................",
    ],
    // 2 蝴蝶
    [
      "................",
      "..VV........VV..",
      "..VVV..SS..VVV..",
      ".VVVVVSSSSVVVVV.",
      ".vVVVSSSSSSVVVv.",
      "..vVVVSSVVVv....",
      "...vVVMMVVv.....",
      ".....VMMV.......",
      "...vVVMMVVv.....",
      "..vVVVSSVVVv....",
      ".vVVVSSSSSSVVVv.",
      ".VVVVVSSSSVVVVV.",
      "..VVV..SS..VVV..",
      "..VV........VV..",
      "................",
      "................",
    ],
    // 3 猫头鹰
    [
      ".NN..........NN.",
      ".NNN........NNN.",
      ".NNNN......NNNN.",
      "..NNNNNNNNNNNN..",
      "..NWWKNNNNKWWN..",
      "..NWWKNNNNKWWN..",
      "..NNNNNOONNNN...",
      "..NNBBBBBNNN....",
      "..nBBBBBBBn.....",
      "..nBBBBBBBn.....",
      "..nBBBBBBBn.....",
      "..nBBBBBBBn.....",
      "...nBBBBBn......",
      "....NN..NN......",
      "................",
      "................",
    ],
    // 4 蝙蝠
    [
      "................",
      "G..............G",
      "GG............GG",
      "GGG..KK..GGG....",
      "GggVVVVVVVVVVggG",
      ".GggVVVVVVVVggG.",
      "..GgVVVMMVVVgG..",
      "...GvVMMMMVvG...",
      "..GgVVVMMVVVgG..",
      ".GggVVVVVVVVggG.",
      "GggVVVVVVVVVVggG",
      "GG............GG",
      "G..............G",
      "................",
      "................",
      "................",
    ],
    // 5 萤火虫
    [
      "................",
      "................",
      "......LL........",
      ".....LllL.......",
      ".....LllL.......",
      "......MM........",
      ".....FFFF.......",
      ".....FFFF.......",
      "......FF........",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
  ];

  const creatureCanvas = document.createElement("canvas");
  creatureCanvas.width = 256;
  creatureCanvas.height = 32;
  const crctx = creatureCanvas.getContext("2d");
  CR_GRIDS.forEach((rows, tile) => {
    const ox = tile * 16;
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const ch = rows[y][x];
        if (ch === ".") continue;
        crctx.fillStyle = CR_PALETTE[ch] || "#000000";
        crctx.fillRect(ox + x, y, 1, 1);
      }
    }
  });
  const creatureTex = new THREE.CanvasTexture(creatureCanvas);
  creatureTex.magFilter = THREE.NearestFilter;
  creatureTex.minFilter = THREE.NearestFilter;
  creatureTex.generateMipmaps = false;

  // 几何体按物种部件缓存共享；UV 重映射到对应瓦片（独立图集，不复用 worldMat）
  const crGeoCache = {};
  function crTileUV(geo, tile) {
    const uv = geo.attributes.uv;
    const u0 = (tile * 16 + 0.5) / 256, u1 = (tile * 16 + 15.5) / 256;
    const v0 = (0 * 16 + 0.5) / 32, v1 = (0 * 16 + 15.5) / 32;
    for (let i = 0; i < uv.count; i += 1) {
      uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    }
    uv.needsUpdate = true;
    return geo;
  }
  function crBox(key, w, h, d, tile) {
    const k = "b" + key;
    if (!crGeoCache[k]) crGeoCache[k] = crTileUV(new THREE.BoxGeometry(w, h, d), tile);
    return crGeoCache[k];
  }
  function crPlane(key, w, h, tile) {
    const k = "p" + key;
    if (!crGeoCache[k]) crGeoCache[k] = crTileUV(new THREE.PlaneGeometry(w, h), tile);
    return crGeoCache[k];
  }

  const creatures = [];
  function makeCreature(species) {
    const mat = new THREE.MeshLambertMaterial({
      map: creatureTex, transparent: true, side: THREE.DoubleSide,
    });
    const g = new THREE.Group();
    const add = (geo, px, py, pz) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      g.add(m);
      return m;
    };
    const c = {
      group: g, mat, species,
      day: species === "rabbit" || species === "chick" || species === "butterfly",
      alpha: 0, target: 0,
      pos: new THREE.Vector3(), dir: Math.random() * Math.PI * 2,
      stepTimer: Math.random(), hopPhase: Math.random() * 6.28,
      baseY: 0, wingL: null, wingR: null,
      angle: Math.random() * Math.PI * 2, cx: 0, cz: 0, radius: 2 + Math.random() * 3,
      height: 1.5 + Math.random() * 1.5, phase: Math.random() * 6.28,
      mode: "perch", modeT: 3 + Math.random() * 3, glideT: 0,
      from: new THREE.Vector3(), to: new THREE.Vector3(),
    };

    if (species === "rabbit") {
      add(crBox("rb-body", 0.70, 0.75, 0.50, CR_TILE.RABBIT), 0, 0.375, 0);
      add(crBox("rb-head", 0.60, 0.55, 0.50, CR_TILE.RABBIT), 0, 0.78, 0.08);
      add(crBox("rb-earL", 0.15, 0.40, 0.08, CR_TILE.RABBIT), -0.16, 1.15, 0.08);
      add(crBox("rb-earR", 0.15, 0.40, 0.08, CR_TILE.RABBIT), 0.16, 1.15, 0.08);
      add(crBox("rb-footL", 0.18, 0.12, 0.25, CR_TILE.RABBIT), -0.18, 0.06, 0.12);
      add(crBox("rb-footR", 0.18, 0.12, 0.25, CR_TILE.RABBIT), 0.18, 0.06, 0.12);
      add(crBox("rb-tail", 0.16, 0.16, 0.16, CR_TILE.RABBIT), 0, 0.42, -0.30);
    } else if (species === "chick") {
      add(crBox("ck-body", 0.60, 0.60, 0.50, CR_TILE.CHICK), 0, 0.30, 0);
      add(crBox("ck-head", 0.50, 0.45, 0.45, CR_TILE.CHICK), 0, 0.72, 0.08);
      c.wingL = add(crPlane("ck-wingL", 0.12, 0.35, CR_TILE.CHICK), -0.34, 0.38, 0);
      c.wingR = add(crPlane("ck-wingR", 0.12, 0.35, CR_TILE.CHICK), 0.34, 0.38, 0);
      add(crBox("ck-footL", 0.10, 0.12, 0.15, CR_TILE.CHICK), -0.13, 0.06, 0.05);
      add(crBox("ck-footR", 0.10, 0.12, 0.15, CR_TILE.CHICK), 0.13, 0.06, 0.05);
    } else if (species === "butterfly") {
      add(crBox("bf-torso", 0.12, 0.40, 0.12, CR_TILE.BUTTERFLY), 0, 0, 0);
      c.wingL = add(crPlane("bf-wingL", 0.55, 0.45, CR_TILE.BUTTERFLY), -0.28, 0, 0);
      c.wingR = add(crPlane("bf-wingR", 0.55, 0.45, CR_TILE.BUTTERFLY), 0.28, 0, 0);
    } else if (species === "owl") {
      add(crBox("ow-body", 0.65, 0.70, 0.55, CR_TILE.OWL), 0, 0.35, 0);
      add(crBox("ow-head", 0.55, 0.45, 0.50, CR_TILE.OWL), 0, 0.82, 0.04);
      c.wingL = add(crPlane("ow-wingL", 0.40, 0.55, CR_TILE.OWL), -0.36, 0.42, 0);
      c.wingR = add(crPlane("ow-wingR", 0.40, 0.55, CR_TILE.OWL), 0.36, 0.42, 0);
      add(crBox("ow-earL", 0.10, 0.15, 0.08, CR_TILE.OWL), -0.16, 1.10, 0.04);
      add(crBox("ow-earR", 0.10, 0.15, 0.08, CR_TILE.OWL), 0.16, 1.10, 0.04);
      add(crBox("ow-footL", 0.12, 0.10, 0.15, CR_TILE.OWL), -0.15, 0.05, 0.05);
      add(crBox("ow-footR", 0.12, 0.10, 0.15, CR_TILE.OWL), 0.15, 0.05, 0.05);
    } else if (species === "bat") {
      add(crBox("bt-body", 0.40, 0.45, 0.25, CR_TILE.BAT), 0, 0, 0);
      c.wingL = add(crPlane("bt-wingL", 0.60, 0.40, CR_TILE.BAT), -0.38, 0, 0);
      c.wingR = add(crPlane("bt-wingR", 0.60, 0.40, CR_TILE.BAT), 0.38, 0, 0);
      add(crBox("bt-earL", 0.09, 0.14, 0.06, CR_TILE.BAT), -0.10, 0.28, 0);
      add(crBox("bt-earR", 0.09, 0.14, 0.06, CR_TILE.BAT), 0.10, 0.28, 0);
    }

    // 初始落点：地表实心格之上、边界内（独立 Math.random，不消耗固定种子 rng）
    const sx = 3 + Math.random() * (W - 6);
    const sz = 3 + Math.random() * (W - 6);
    c.pos.set(sx, 0, sz);
    c.baseY = surfaceY(Math.floor(sx), Math.floor(sz));
    c.cx = sx;
    c.cz = sz;
    g.visible = false;
    scene.add(g);
    creatures.push(c);
    return c;
  }

  // 预创建到上限：白天 兔2 + 鸡3 + 蝶3；夜晚 鸮1 + 蝠3
  makeCreature("rabbit"); makeCreature("rabbit");
  makeCreature("chick"); makeCreature("chick"); makeCreature("chick");
  makeCreature("butterfly"); makeCreature("butterfly"); makeCreature("butterfly");
  makeCreature("owl");
  makeCreature("bat"); makeCreature("bat"); makeCreature("bat");

  // 萤火虫：14 个光点，单个 Points，预分配数组原地更新，不重建几何体
  const FF_COUNT = 14;
  const ffPos = new Float32Array(FF_COUNT * 3);
  const ffAnchors = [];
  for (let i = 0; i < FF_COUNT; i += 1) {
    const ax = 24 + (Math.random() * 2 - 1) * 12;
    const az = 24 + (Math.random() * 2 - 1) * 12;
    const ay = surfaceY(Math.floor(ax), Math.floor(az)) + 0.6 + Math.random() * 1.0;
    ffAnchors.push({ ax, az, ay, phase: Math.random() * Math.PI * 2, r: 0.5 + Math.random() * 0.8 });
    ffPos[i * 3] = ax;
    ffPos[i * 3 + 1] = ay;
    ffPos[i * 3 + 2] = az;
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute("position", new THREE.BufferAttribute(ffPos, 3));
  const ffMat = new THREE.PointsMaterial({
    color: 0xFBE97C, size: 0.18, sizeAttenuation: true,
    transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.visible = false;
  scene.add(fireflies);

  function groundValid(x, z) {
    if (x < 1.5 || x > W - 2.5 || z < 1.5 || z > W - 2.5) return false;
    const ix = Math.floor(x), iz = Math.floor(z);
    const sy = surfaceY(ix, iz);
    if (isSolid(ix, sy, iz) || isSolid(ix, sy + 1, iz)) return false;
    return true;
  }

  function updateCreature(c, dt, t) {
    c.target = c.day ? dayFactor : nightFactor;
    c.alpha += (c.target - c.alpha) * Math.min(1, dt * 1.4);
    if (c.alpha < 0.03) { c.group.visible = false; return; }
    c.group.visible = true;
    c.mat.opacity = c.alpha;
    if (c.target <= 0.02) return;

    if (c.species === "rabbit" || c.species === "chick") {
      const spd = c.species === "chick" ? 1.6 : 1.0;
      c.stepTimer -= dt;
      if (c.stepTimer <= 0) {
        c.dir = Math.random() * Math.PI * 2;
        c.stepTimer = c.species === "chick" ? 0.4 + Math.random() * 0.6 : 0.6 + Math.random() * 0.8;
      }
      let nx = c.pos.x + Math.sin(c.dir) * spd * dt;
      let nz = c.pos.z + Math.cos(c.dir) * spd * dt;
      if (!groundValid(nx, nz)) { c.dir += Math.PI; nx = c.pos.x; nz = c.pos.z; }
      c.pos.x = nx;
      c.pos.z = nz;
      c.baseY = surfaceY(Math.floor(c.pos.x), Math.floor(c.pos.z));
      c.hopPhase += dt * (c.species === "rabbit" ? 6 : 8);
      const hop = Math.abs(Math.sin(c.hopPhase)) * (c.species === "rabbit" ? 0.22 : 0.12);
      c.group.position.set(c.pos.x, c.baseY + hop, c.pos.z);
      c.group.rotation.y = c.dir;
      if (c.wingL) c.wingL.rotation.z = Math.sin(t * 6 + c.phase) * 0.15;
      if (c.wingR) c.wingR.rotation.z = -Math.sin(t * 6 + c.phase) * 0.15;
    } else if (c.species === "butterfly") {
      c.angle += dt * 0.5;
      c.pos.x = c.cx + Math.cos(c.angle) * c.radius + Math.sin(t * 0.3 + c.phase) * 0.5;
      c.pos.z = c.cz + Math.sin(c.angle) * c.radius + Math.cos(t * 0.27 + c.phase) * 0.5;
      c.pos.x = Math.max(1.5, Math.min(W - 2.5, c.pos.x));
      c.pos.z = Math.max(1.5, Math.min(W - 2.5, c.pos.z));
      c.group.position.set(c.pos.x, c.height + Math.sin(t * 1.2 + c.phase) * 0.25, c.pos.z);
      c.group.rotation.y = -c.angle;
      const flap = Math.sin(t * 14 + c.phase) * 0.55;
      if (c.wingL) c.wingL.rotation.z = flap;
      if (c.wingR) c.wingR.rotation.z = -flap;
    } else if (c.species === "owl") {
      c.modeT -= dt;
      if (c.mode === "perch" && c.modeT <= 0) {
        c.mode = "glide";
        c.glideT = 0;
        c.from.copy(c.pos);
        c.to.set(
          Math.max(3, Math.min(W - 4, c.cx + (Math.random() * 2 - 1) * 6)),
          0,
          Math.max(3, Math.min(W - 4, c.cz + (Math.random() * 2 - 1) * 6))
        );
        c.to.y = surfaceY(Math.floor(c.to.x), Math.floor(c.to.z)) + 0.4;
      }
      if (c.mode === "glide") {
        c.glideT += dt / 2;
        if (c.glideT >= 1) {
          c.mode = "perch";
          c.modeT = 4 + Math.random() * 3;
          c.pos.copy(c.to);
          c.baseY = surfaceY(Math.floor(c.pos.x), Math.floor(c.pos.z));
        } else {
          c.pos.lerpVectors(c.from, c.to, c.glideT);
          c.group.position.y = c.pos.y + Math.sin(c.glideT * Math.PI) * 0.6;
        }
      } else {
        c.group.position.y = c.baseY + 0.4 + Math.sin(t * 0.8 + c.phase) * 0.05;
      }
      c.group.position.x = c.pos.x;
      c.group.position.z = c.pos.z;
      c.group.rotation.y = Math.sin(t * 0.3 + c.phase) * 0.4;
      const flap = c.mode === "glide" ? Math.sin(t * 10 + c.phase) * 0.4 : 0.05;
      if (c.wingL) c.wingL.rotation.z = flap;
      if (c.wingR) c.wingR.rotation.z = -flap;
    } else if (c.species === "bat") {
      c.angle += dt * 1.4;
      c.pos.x = c.cx + Math.cos(c.angle) * c.radius;
      c.pos.z = c.cz + Math.sin(c.angle) * c.radius;
      c.pos.x = Math.max(1.5, Math.min(W - 2.5, c.pos.x));
      c.pos.z = Math.max(1.5, Math.min(W - 2.5, c.pos.z));
      const sy = surfaceY(Math.floor(c.pos.x), Math.floor(c.pos.z));
      c.group.position.set(c.pos.x, sy + 1.2 + Math.sin(c.angle * 3) * 0.4, c.pos.z);
      c.group.rotation.y = -c.angle;
      const flap = Math.sin(t * 16 + c.phase) * 0.7;
      if (c.wingL) c.wingL.rotation.z = flap;
      if (c.wingR) c.wingR.rotation.z = -flap;
    }
  }

  function updateFireflies(dt, t) {
    fireflies.visible = nightFactor > 0.05;
    if (!fireflies.visible) return;
    for (let i = 0; i < FF_COUNT; i += 1) {
      const a = ffAnchors[i];
      ffPos[i * 3] = a.ax + Math.sin(t * 0.3 + a.phase) * a.r;
      ffPos[i * 3 + 1] = a.ay + Math.sin(t * 0.5 + a.phase * 2) * 0.35;
      ffPos[i * 3 + 2] = a.az + Math.cos(t * 0.26 + a.phase) * a.r;
    }
    ffGeo.attributes.position.needsUpdate = true;
    ffMat.opacity = nightFactor * (0.3 + 0.25 * Math.sin(t * 2));
  }

  // 首次入夜 / 黎明提示，每局各一次；答题弹窗打开时挂起不弹
  let nightToastShown = false;
  let dawnToastShown = false;
  function checkPhaseToast() {
    if (quizOpen) return;
    if (!nightToastShown && dayTime >= 0.600 && dayTime < 0.850) {
      toast("天黑啦，看看猫头鹰和萤火虫出来玩了～");
      nightToastShown = true;
    } else if (!dawnToastShown && dayTime >= 0.850) {
      toast("天亮咯，小兔子又出来散步啦。");
      dawnToastShown = true;
    }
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
  let saplingIntroShown = false;   // 首次获得树苗的引导提示，每局一次

  function addItem(id, n) {
    inventory[id] = (inventory[id] || 0) + n;
    if (id === SAPLING && !saplingIntroShown) {
      saplingIntroShown = true;
      toast("选中树苗，对着草地按放置就能种下");
    }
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
      if (id === TORCH) {
        tctx.drawImage(torchIconCanvas, 0, 0, 32, 32);
      } else if (id === SAPLING) {
        tctx.drawImage(saplingIconCanvas, 0, 0, 32, 32);
      } else {
        const tile = FACES_OF[id].side;
        tctx.drawImage(atlasCanvas, tile * 16, 0, 16, 16, 0, 0, 32, 32);
      }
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
    const voxelDist = hit
      ? Math.hypot(hit.x + 0.5 - camera.position.x, hit.y + 0.5 - camera.position.y, hit.z + 0.5 - camera.position.z)
      : Infinity;
    // 火把优先：比方块命中点更近时回收火把
    const th = torchRayHit(REACH);
    if (th && th.dist < voxelDist) {
      const t = torches[th.index];
      removeTorch(th.index);
      addItem(TORCH, 1);
      burst(new THREE.Vector3(t.x + 0.5, t.y + 0.6, t.z + 0.5), 0xf0a35e, 12, 3);
      return;
    }
    // 树苗优先：近距回收未成熟树苗并返还
    const sh = saplingRayHit(REACH);
    if (sh && sh.dist < voxelDist) {
      const sp = saplings[sh.index];
      removeSapling(sh.index);
      addItem(SAPLING, 1);
      burst(new THREE.Vector3(sp.x + 0.5, sp.y + 0.5, sp.z + 0.5), 0x7ecc5c, 12, 3);
      return;
    }
    if (!hit) return;
    if (hit.id === CHEST || hit.id === CHEST_OPEN) { toast("宝箱要用答题打开，靠近后按互动"); return; }
    if (hit.id === DOOR) { toast("城堡大门要答完 5 个宝箱才会打开"); return; }
    setBlock(hit.x, hit.y, hit.z, AIR);
    // 挖掉成树树干（同一 x/z 列、树干高度区间内）：先剔除记录，再发奖励并存档
    const ti = trees.findIndex((tr) => tr.x === hit.x && tr.z === hit.z &&
      hit.y >= tr.y && hit.y <= tr.y + 4);
    if (ti >= 0) trees.splice(ti, 1);
    if (hit.id === LEAVES) {
      // 25% 概率掉树苗，其余掉树叶
      if (Math.random() < 0.25) addItem(SAPLING, 1);
      else addItem(LEAVES, 1);
    } else {
      addItem(hit.id === GRASS ? DIRT : hit.id, 1);
    }
    burst(new THREE.Vector3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5), 0xdddddd, 14, 3);
    rebuildMesh();
  }

  function tryPlace() {
    if (!selectedId || !(inventory[selectedId] > 0)) { toast("没有这种方块了，答题赢更多"); return; }
    const hit = raycastVoxel(REACH);
    if (!hit) return;
    const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
    if (!inBounds(x, y, z) || blockAt(x, y, z) !== AIR) return;
    // 火把：插在地面上的照明实体，不占方块格
    if (selectedId === TORCH) {
      if (!isSolid(x, y - 1, z)) { toast("火把要插在地面上"); return; }
      if (addTorch(x, y, z)) {
        inventory[TORCH] -= 1;
        if (inventory[TORCH] <= 0) delete inventory[TORCH];
        renderHotbar();
        saveGame();
      }
      return;
    }
    // 树苗：非体素实体，只能种在草地/泥土顶面、上方留空
    if (selectedId === SAPLING) {
      if (saplings.length + trees.length >= SAPLING_MAX) {
        toast("树苗和大树最多留 8 棵，先挖掉几棵吧");
        return;
      }
      const below = blockAt(x, y - 1, z);
      if (below !== GRASS && below !== DIRT) { toast("树苗要种在草地或泥土上"); return; }
      if (torches.some((tc) => tc.x === x && tc.y === y && tc.z === z)) return;
      if (saplings.some((sp) => sp.x === x && sp.y === y && sp.z === z)) return;
      const p = player.pos;
      const overlap = x + 1 > p.x - HALF && x < p.x + HALF &&
        z + 1 > p.z - HALF && z < p.z + HALF &&
        y + 1 > p.y && y < p.y + PH;
      if (overlap) return;
      addSapling(x, y, z, 0);
      inventory[SAPLING] -= 1;
      if (inventory[SAPLING] <= 0) delete inventory[SAPLING];
      renderHotbar();
      saveGame();
      burst(new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5), 0x7ecc5c, 10, 2.5);
      toast("小树苗种下啦，等它慢慢长大～");
      return;
    }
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
  let rewardPhase = false;
  let rewardOptions = [];
  const quizRewards = $("quiz-rewards");
  const rewardChoices = $("reward-choices");

  // 奖励池：火把权重最高，答对题大概率能选到火把
  const REWARD_POOL = [
    { id: TORCH, n: 2, w: 3 },
    { id: PLANK, n: 6, w: 2 },
    { id: BRICK, n: 6, w: 2 },
    { id: SAND, n: 6, w: 1 },
    { id: GOLD, n: 2, w: 1 },
    { id: LEAVES, n: 6, w: 1 },
    { id: RAINBOW, n: 1, w: 1 },
    { id: SAPLING, n: 2, w: 1 },
  ];

  function rollRewards(chest) {
    const opts = [];
    if (chest) opts.push({ id: chest.reward.id, n: chest.reward.n });
    const pool = REWARD_POOL.slice();
    while (opts.length < 3 && pool.length) {
      const total = pool.reduce((s, r) => s + r.w, 0);
      let roll = Math.random() * total;
      let pickIdx = 0;
      for (let i = 0; i < pool.length; i += 1) {
        roll -= pool[i].w;
        if (roll <= 0) { pickIdx = i; break; }
      }
      const picked = pool.splice(pickIdx, 1)[0];
      if (!opts.some((o) => o.id === picked.id)) opts.push({ id: picked.id, n: picked.n });
    }
    return opts.sort(() => Math.random() - 0.5);
  }

  function showRewards() {
    rewardPhase = true;
    rewardOptions = rollRewards(activeChest && !activeChest.solved ? activeChest : null);
    quizClose.hidden = true;
    quizRewards.hidden = false;
    rewardChoices.innerHTML = "";
    rewardOptions.forEach((r, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "reward";
      btn.dataset.id = String(r.id);
      const icon = document.createElement("canvas");
      icon.width = 32; icon.height = 32;
      const ic = icon.getContext("2d");
      ic.imageSmoothingEnabled = false;
      if (r.id === TORCH) ic.drawImage(torchIconCanvas, 0, 0, 32, 32);
      else if (r.id === SAPLING) ic.drawImage(saplingIconCanvas, 0, 0, 32, 32);
      else ic.drawImage(atlasCanvas, FACES_OF[r.id].side * 16, 0, 16, 16, 0, 0, 32, 32);
      btn.appendChild(icon);
      const label = document.createElement("span");
      label.textContent = (BLOCK_NAMES[r.id] || "方块") + " ×" + r.n;
      btn.appendChild(label);
      const key = document.createElement("span");
      key.className = "rkey";
      key.textContent = String(i + 1);
      btn.appendChild(key);
      btn.addEventListener("click", () => pickReward(i));
      rewardChoices.appendChild(btn);
    });
  }

  function pickReward(i) {
    if (!rewardPhase) return;
    const r = rewardOptions[i];
    if (!r) return;
    const chest = activeChest;
    const firstTime = chest && !chest.solved;
    rewardPhase = false;
    closeQuiz();
    addItem(r.id, r.n);
    toast("+" + r.n + " " + (BLOCK_NAMES[r.id] || "方块") + "！");
    if (firstTime) {
      chest.solved = true;
      setBlock(chest.x, chest.y, chest.z, AIR);
      rebuildMesh();
      burst(new THREE.Vector3(chest.x + 0.5, chest.y + 1.2, chest.z + 0.5), 0xf2c14e, 46, 6);
      updateProgress();
      if (CHESTS.every((c) => c.solved)) openTower();
    } else {
      burst(new THREE.Vector3(player.pos.x, player.pos.y + 1.6, player.pos.z), 0x8fd18a, 24, 5);
    }
    saveGame();
  }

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
    if (!activeQuestion || rewardPhase) return;
    if (i === activeQuestion.answer) {
      btn.classList.add("correct");
      quizFeedback.textContent = "答对啦！🎉";
      Array.from(quizChoices.children).forEach((b) => { b.disabled = true; });
      window.setTimeout(showRewards, 600);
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
    rewardPhase = false;
    rewardOptions = [];
    quizRewards.hidden = true;
    quizClose.hidden = false;
    activeChest = null;
    activeQuestion = null;
    if (!isTouch && started) resumeHint.classList.add("is-visible");
  }
  quizClose.addEventListener("click", () => { if (!rewardPhase) closeQuiz(); });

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
  // ---------- 火把（非体素实体：照明 + 装饰，不进方块数组、不触发网格重建） ----------
  const TORCH_MAX = 10;
  const torches = [];

  const torchIconCanvas = document.createElement("canvas");
  torchIconCanvas.width = 32; torchIconCanvas.height = 32;
  (() => {
    const c = torchIconCanvas.getContext("2d");
    c.fillStyle = "#7a5230"; c.fillRect(14, 12, 4, 18);
    c.fillStyle = "#f0a35e"; c.fillRect(11, 4, 10, 10);
    c.fillStyle = "#f2d14e"; c.fillRect(13, 6, 6, 7);
    c.fillStyle = "#fff3c4"; c.fillRect(15, 8, 2, 3);
  })();

  const flameCanvas = document.createElement("canvas");
  flameCanvas.width = 16; flameCanvas.height = 16;
  (() => {
    const c = flameCanvas.getContext("2d");
    c.fillStyle = "#f0a35e"; c.fillRect(4, 3, 8, 11);
    c.fillStyle = "#f2d14e"; c.fillRect(6, 5, 4, 8);
    c.fillStyle = "#fff3c4"; c.fillRect(7, 8, 2, 4);
  })();

  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = 32; glowCanvas.height = 32;
  (() => {
    const c = glowCanvas.getContext("2d");
    const rings = [[15, "rgba(255,190,90,0.10)"], [11, "rgba(255,190,90,0.14)"], [7, "rgba(255,200,110,0.20)"], [4, "rgba(255,220,140,0.28)"]];
    rings.forEach(([r, color]) => {
      c.beginPath();
      c.arc(16, 16, r, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
    });
  })();

  const flameTex = new THREE.CanvasTexture(flameCanvas);
  flameTex.magFilter = THREE.NearestFilter;
  flameTex.minFilter = THREE.NearestFilter;
  flameTex.generateMipmaps = false;
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  const stickGeo = new THREE.BoxGeometry(0.12, 0.55, 0.12);
  const stickMat = new THREE.MeshLambertMaterial({ color: 0x7a5230 });
  const flameGeo = new THREE.PlaneGeometry(0.34, 0.4);
  const flameMat = new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, depthWrite: false });
  const glowGeo = new THREE.PlaneGeometry(1.7, 1.7);
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 });

  function addTorch(x, y, z) {
    if (torches.length >= TORCH_MAX) { toast("火把最多插 " + TORCH_MAX + " 支，先挖掉几支"); return false; }
    if (torches.some((t) => t.x === x && t.y === y && t.z === z)) return false;
    const group = new THREE.Group();
    const stick = new THREE.Mesh(stickGeo, stickMat);
    stick.position.set(0, 0.28, 0);
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(0, 0.68, 0);
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.set(0, 0.68, 0);
    const light = new THREE.PointLight(0xffa050, 1.0, 9, 2);
    light.position.set(0, 0.8, 0);
    group.add(stick); group.add(flame); group.add(glow); group.add(light);
    group.position.set(x + 0.5, y, z + 0.5);
    scene.add(group);
    torches.push({ x, y, z, group, flame, glow, light, phase: Math.random() * 6.28 });
    return true;
  }

  function removeTorch(index) {
    const t = torches[index];
    if (!t) return;
    scene.remove(t.group);
    torches.splice(index, 1);
  }

  // 射线与火把的碰撞（球体近似），用于挖掘回收
  function torchRayHit(maxDist) {
    camera.getWorldDirection(rayDir);
    const o = camera.position;
    let best = null;
    for (let i = 0; i < torches.length; i += 1) {
      const t = torches[i];
      const cx = t.x + 0.5, cy = t.y + 0.5, cz = t.z + 0.5;
      const dx = cx - o.x, dy = cy - o.y, dz = cz - o.z;
      const along = dx * rayDir.x + dy * rayDir.y + dz * rayDir.z;
      if (along < 0 || along > maxDist) continue;
      const px = o.x + rayDir.x * along - cx;
      const py = o.y + rayDir.y * along - cy;
      const pz = o.z + rayDir.z * along - cz;
      if (px * px + py * py + pz * pz < 0.45 * 0.45 && (!best || along < best.dist)) {
        best = { index: i, dist: along };
      }
    }
    return best;
  }

  function updateTorches(t) {
    for (const tc of torches) {
      tc.light.intensity = 0.85 + Math.sin(t * 9 + tc.phase) * 0.12 + Math.sin(t * 23 + tc.phase * 2) * 0.05;
      tc.flame.quaternion.copy(camera.quaternion);
      tc.glow.quaternion.copy(camera.quaternion);
      const s = 0.9 + Math.sin(t * 11 + tc.phase) * 0.1;
      tc.flame.scale.set(s, s, 1);
    }
  }

  // ---------- 树苗（非体素实体：交叉面片，不进方块数组、不挂光源、不触发网格重建） ----------
  const saplingCanvas = document.createElement("canvas");
  saplingCanvas.width = 16; saplingCanvas.height = 16;
  (() => {
    const c = saplingCanvas.getContext("2d");
    const PAL = { S: "#7a5230", s: "#6b4527", L: "#7ecc5c", l: "#6fbf4e", d: "#63b043", H: "#8ad468" };
    const GRID = [
      "................",
      "................",
      ".......H........",
      "......HLLH......",
      "......LllL......",
      "..LLL..sS...LLL.",
      ".LlllL.sS.LlllL.",
      ".LlllL.Ss.LlllL.",
      "..Lll..sS..llL..",
      ".......sS.......",
      ".......sS.......",
      ".......sS.......",
      ".......sS.......",
      ".......sS.......",
      ".......sS.......",
      "................",
    ];
    GRID.forEach((row, y) => {
      for (let x = 0; x < 16; x += 1) {
        const ch = row[x];
        if (ch === ".") continue;
        c.fillStyle = PAL[ch];
        c.fillRect(x, y, 1, 1);
      }
    });
  })();
  const saplingTex = new THREE.CanvasTexture(saplingCanvas);
  saplingTex.magFilter = THREE.NearestFilter;
  saplingTex.minFilter = THREE.NearestFilter;
  saplingTex.generateMipmaps = false;

  const saplingIconCanvas = document.createElement("canvas");
  saplingIconCanvas.width = 32; saplingIconCanvas.height = 32;
  (() => {
    const c = saplingIconCanvas.getContext("2d");
    // 茎干
    c.fillStyle = "#7a5230"; c.fillRect(15, 14, 3, 16);
    // 左叶
    c.fillStyle = "#7ecc5c"; c.fillRect(5, 12, 8, 6);
    c.fillStyle = "#6fbf4e"; c.fillRect(5, 15, 8, 3);
    c.fillStyle = "#8ad468"; c.fillRect(6, 12, 3, 2);
    // 右叶
    c.fillStyle = "#7ecc5c"; c.fillRect(19, 10, 8, 6);
    c.fillStyle = "#6fbf4e"; c.fillRect(19, 13, 8, 3);
    c.fillStyle = "#8ad468"; c.fillRect(20, 10, 3, 2);
    // 顶叶
    c.fillStyle = "#8ad468"; c.fillRect(13, 4, 6, 6);
    c.fillStyle = "#7ecc5c"; c.fillRect(13, 7, 6, 3);
  })();

  const saplingGeo = new THREE.PlaneGeometry(0.5, 0.6);
  const saplingMat = new THREE.MeshLambertMaterial({
    map: saplingTex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide,
  });

  const saplings = [];   // 未成熟树苗：{ x, y, z, group, age, phase }
  const trees = [];      // 已成树：{ x, y, z } 树干底座坐标

  function addSapling(x, y, z, age) {
    const group = new THREE.Group();
    const planeA = new THREE.Mesh(saplingGeo, saplingMat);
    const planeB = new THREE.Mesh(saplingGeo, saplingMat);
    planeB.rotation.y = Math.PI / 2;
    planeA.position.y = 0.3;
    planeB.position.y = 0.3;
    group.add(planeA, planeB);
    group.position.set(x + 0.5, y, z + 0.5);
    scene.add(group);
    saplings.push({ x, y, z, group, age: age || 0, phase: Math.random() * Math.PI * 2 });
    return true;
  }

  function removeSapling(index) {
    const sp = saplings[index];
    if (!sp) return;
    scene.remove(sp.group);
    saplings.splice(index, 1);
  }

  // 成熟转体素树：树干 3–4 格，树冠 3×3 下层 + 去角上层 + 顶冠；只在 AIR 格铺叶，不超世界高度
  function growTreeAt(x, y, z) {
    const trunkH = 3 + (Math.random() < 0.5 ? 0 : 1);
    for (let dy = 0; dy < trunkH; dy += 1) {
      if (inBounds(x, y + dy, z)) setBlock(x, y + dy, z, WOOD);
    }
    const layer1 = y + trunkH;
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        if (blockAt(x + dx, layer1, z + dz) === AIR) setBlock(x + dx, layer1, z + dz, LEAVES);
      }
    }
    const layer2 = layer1 + 1;
    [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => {
      if (blockAt(x + dx, layer2, z + dz) === AIR) setBlock(x + dx, layer2, z + dz, LEAVES);
    });
    const top = layer2 + 1;
    if (blockAt(x, top, z) === AIR) setBlock(x, top, z, LEAVES);
  }

  function growSapling(index) {
    const sp = saplings[index];
    if (!sp) return;
    growTreeAt(sp.x, sp.y, sp.z);
    removeSapling(index);
    trees.push({ x: sp.x, y: sp.y, z: sp.z });
    rebuildMesh();
    saveGame();
  }

  // 射线与树苗的碰撞（球体近似），用于挖掘回收
  function saplingRayHit(maxDist) {
    camera.getWorldDirection(rayDir);
    const o = camera.position;
    let best = null;
    for (let i = 0; i < saplings.length; i += 1) {
      const sp = saplings[i];
      const cx = sp.x + 0.5, cy = sp.y + 0.3, cz = sp.z + 0.5;
      const dx = cx - o.x, dy = cy - o.y, dz = cz - o.z;
      const along = dx * rayDir.x + dy * rayDir.y + dz * rayDir.z;
      if (along < 0 || along > maxDist) continue;
      const px = o.x + rayDir.x * along - cx;
      const py = o.y + rayDir.y * along - cy;
      const pz = o.z + rayDir.z * along - cz;
      if (px * px + py * py + pz * pz < 0.35 * 0.35 && (!best || along < best.dist)) {
        best = { index: i, dist: along };
      }
    }
    return best;
  }

  function updateSaplings(dt, t) {
    for (let i = saplings.length - 1; i >= 0; i -= 1) {
      const sp = saplings[i];
      sp.age += dt;
      if (sp.age >= GROW_TIME) { growSapling(i); continue; }
      const k = Math.min(1, sp.age / GROW_TIME);
      const scale = 1 + k * 0.25;   // 阶段 0 树苗 → 阶段 1 小灌木：1.0 → 1.25
      sp.group.scale.set(scale, scale, scale);
      sp.group.rotation.z = Math.sin(t * 7.5 + sp.phase) * 0.06;
      sp.group.rotation.x = Math.cos(t * 5.2 + sp.phase) * 0.03;
    }
  }

  function saveGame() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        inv: inventory,
        solved: CHESTS.map((c) => c.solved),
        doorOpen,
        pos: [player.pos.x, player.pos.y, player.pos.z],
        yaw: player.yaw,
        pitch: player.pitch,
        torches: torches.map((t) => [t.x, t.y, t.z]),
        saplings: saplings.map((s) => [s.x, s.y, s.z, +s.age.toFixed(2)]),
        trees: trees.map((t) => [t.x, t.y, t.z]),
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
    if (Array.isArray(data.torches)) {
      data.torches.forEach((p) => {
        if (Array.isArray(p) && p.length === 3 && inBounds(p[0], p[1], p[2]) && blockAt(p[0], p[1], p[2]) === AIR) {
          addTorch(p[0], p[1], p[2]);
        }
      });
    }
    // 成树重放：底座为空才在原位重建体素树（树形不持久化，只记底座）
    if (Array.isArray(data.trees)) {
      data.trees.forEach((p) => {
        if (Array.isArray(p) && p.length === 3 && inBounds(p[0], p[1], p[2]) &&
            blockAt(p[0], p[1], p[2]) === AIR) {
          growTreeAt(p[0], p[1], p[2]);
          trees.push({ x: p[0], y: p[1], z: p[2] });
        }
      });
    }
    // 未成熟树苗重放：保留生长年龄，继续计时
    if (Array.isArray(data.saplings)) {
      data.saplings.forEach((p) => {
        if (Array.isArray(p) && p.length >= 3 && inBounds(p[0], p[1], p[2]) &&
            blockAt(p[0], p[1], p[2]) === AIR) {
          addSapling(p[0], p[1], p[2], typeof p[3] === "number" ? p[3] : 0);
        }
      });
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
      if (rewardPhase) {
        if (/^Digit[1-3]$/.test(e.code)) pickReward(Number(e.code.slice(5)) - 1);
        return;
      }
      if (e.code === "Escape") closeQuiz();
      if (/^Digit[1-4]$/.test(e.code)) {
        const btn = quizChoices.children[Number(e.code.slice(5)) - 1];
        if (btn && !btn.disabled) btn.click();
      }
      return;
    }
    keys[e.code] = true;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    if (e.code === "KeyE") tryInteract();
    if (e.code === "KeyP") openQuiz(null);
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
    updateTorches(now / 1000);
    updateSaplings(dt, now / 1000);
    clouds.forEach((c) => {
      c.position.x += dt * 0.6;
      if (c.position.x > W + 15) c.position.x = -15;
    });
    if (started) {
      updateDayNight(dt);
      const t = now / 1000;
      updateWeather(dt, t);
      creatures.forEach((c) => updateCreature(c, dt, t));
      updateFireflies(dt, t);
      checkPhaseToast();
    }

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