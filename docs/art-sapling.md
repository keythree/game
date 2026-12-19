# 数学世界 · 树苗与种树 美术规范

> 适用范围：`games/math-world.html` + `js/math-world.js`（Three.js r128 本地 vendor，程序化纹理图集，体素世界）。
> 本规范只定义**外观、纹理与拼装方式**；种植判定、生长计时、存档接入由开发实现。
> 硬约束：零 CDN、零图片文件依赖；游戏内纹理全部由 canvas 程序化生成；**不修改既有代码与既有素材**。

---

## 1. 背景与约束（对照现有火把实现）

现有火把（`js/math-world.js` 火把段落）是**非体素实体**：挂在独立 `Group` 上，不写入 `blocks` 数组，不触发 `rebuildMesh()`，射线用球体近似做拾取。树苗沿用同一套模式：

| 对照项 | 火把现状 | 树苗规范 |
|---|---|---|
| 面片纹理 | `flameCanvas` 16×16，`NearestFilter`、无 mipmap | 同款 16×16 树苗纹理，独立 canvas |
| 面片尺寸 | `PlaneGeometry(0.34, 0.4)` | `PlaneGeometry(0.5, 0.6)`（树苗略大） |
| 朝向 | billboard：`flame.quaternion.copy(camera.quaternion)` | **固定交叉面片，不 billboard**（更像植物，任意角度都有体积感） |
| 图标 | `torchIconCanvas` 32×32，`fillRect` 逐块绘制 | 同款 32×32 树苗图标 |
| 实体类型 | 非体素，不进方块数组 | 同左 |

**图集约束**：世界图集 `drawAtlas()` 的 16 格瓦片已全部占用（0–15），**树苗不得占用世界图集、不新增世界瓦片**；树苗纹理走独立 canvas（与火把 flameCanvas 同思路）。长成的小树则直接复用现有体素瓦片，见第 5 节。

---

## 2. 色板（与现有世界一致，不另起色系）

| 字符 | 色值 | 对应现有瓦片 / 用途 |
|---|---|---|
| `.` | 透明 | 背景镂空 |
| `S` | `#7a5230` | 茎干，`WOOD_SIDE` 基色 |
| `s` | `#6b4527` | 茎干阴影，`WOOD_SIDE` 暗斑 |
| `L` | `#7ecc5c` | 嫩叶亮绿，草叶亮斑 |
| `l` | `#6fbf4e` | 叶基草绿，`GRASS_TOP` 基色 |
| `d` | `#63b043` | 叶阴影，草叶暗斑 |
| `H` | `#8ad468` | 叶高光，草叶亮斑 |

> 长成小树复用：原木 `WOOD_SIDE #7a5230` / `WOOD_TOP #a8794a`；树叶 `LEAVES #3f8f3a`（暗斑 `#357c31`、亮斑 `#4da346 / #5cb554`）。

---

## 3. 树苗面片纹理（16×16，程序化生成）

### 3.1 逐像素网格

造型：细茎竖直，顶端一片直立嫩叶，左右各一片展开的嫩叶；像素硬边，与现有方块纹理一致。每行 16 列、共 16 行；`.` 透明。

```
................
................
.......H........
......HLLH......
......LllL......
..LLL..sS...LLL.
.LlllL.sS.LlllL.
.LlllL.Ss.LlllL.
..Lll..sS..llL..
.......sS.......
.......sS.......
.......sS.......
.......sS.......
.......sS.......
.......sS.......
................
```

### 3.2 纹理生成代码草图（照火把 flameCanvas 写法）

```js
const saplingCanvas = document.createElement("canvas");
saplingCanvas.width = 16;
saplingCanvas.height = 16;
(() => {
  const c = saplingCanvas.getContext("2d");
  const PAL = {
    S: "#7a5230", s: "#6b4527", L: "#7ecc5c",
    l: "#6fbf4e", d: "#63b043", H: "#8ad468",
  };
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
```

---

## 4. 树苗拼装（交叉双片面片，固定朝向）

### 4.1 拼装参数

| 部件 | 几何 | 尺寸（世界单位） | 材质 | 朝向 |
|---|---|---|---|---|
| 面片 A | `PlaneGeometry(0.5, 0.6)` | 宽 0.5 × 高 0.6 | `MeshLambertMaterial`，map = `saplingTex` | `rotation.y = 0`（朝 +Z） |
| 面片 B | `PlaneGeometry(0.5, 0.6)` | 宽 0.5 × 高 0.6 | 与 A 共用同一材质 | `rotation.y = Math.PI / 2`（朝 +X） |

- 两片面片交于同一 `Group` 原点，底部落在地面方块顶面；组内面片 `position.y = 0.3`（面片中心对齐高度一半）。
- **不做 billboard**：不要调用 `sapling.quaternion.copy(camera.quaternion)`；交叉面片从任意水平角看都有两瓣叶片，更接近植物。

### 4.2 材质参数（关键）

```js
const saplingMat = new THREE.MeshLambertMaterial({
  map: saplingTex,
  transparent: true,
  alphaTest: 0.5,        // 切掉透明边缘，避免半透明叠色
  side: THREE.DoubleSide, // 交叉面片背面可见
});
```

- 用 `Lambert`（受昼夜环境光/主光影响），不用火把面片的 `MeshBasicMaterial`——树苗不是自发光体，白天亮、夜晚暗。
- 可选 `depthWrite: false` 避免面片之间互相遮罩出硬边；若出现叶片穿插排序问题，再开启。

### 4.3 组装配代码草图

```js
function addSapling(x, y, z) {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(0.5, 0.6);
  const planeA = new THREE.Mesh(geo, saplingMat);
  const planeB = new THREE.Mesh(geo, saplingMat);
  planeB.rotation.y = Math.PI / 2;
  planeA.position.y = 0.3;
  planeB.position.y = 0.3;
  group.add(planeA, planeB);
  group.position.set(x + 0.5, y, z + 0.5);
  scene.add(group);
  return { x, y, z, group, phase: Math.random() * Math.PI * 2 };
}
```

> 拾取：可参照火把 `torchRayHit()` 用球体近似（半径 0.3），用于浇水/收回；不写入 `blocks`。

---

## 5. 长成的小树（复用现有瓦片，不新增纹理）

树苗生长完成后替换为一棵体素小树，**只使用现有 `WOOD_SIDE`(4) / `WOOD_TOP`(5) / `LEAVES`(6) 瓦片**，不画新纹理。以下坐标以树干底部方块为 `(0, 0, 0)`，相对偏移。

### 5.1 树干（3 格高）

| 层 | 方块位置 | 瓦片 |
|---|---|---|
| 树干 y=0 | `(0, 0, 0)` | 原木：侧面 `WOOD_SIDE`，顶/底 `WOOD_TOP` |
| 树干 y=1 | `(0, 1, 0)` | 同上 |
| 树干 y=2 | `(0, 2, 0)` | 同上 |

### 5.2 树冠（3×3×2 去角）

| 层 | 布局 | 方块数 | 瓦片 |
|---|---|---|---|
| 树冠下层 y=3 | `dx, dz ∈ {-1, 0, 1}` 整层 3×3（可挖掉中心 1 格） | 8–9 块 | `LEAVES` |
| 树冠上层 y=4 | 3×3 去掉四个斜角：仅中心 + 上下左右 5 块 | 5 块 | `LEAVES` |
| 可选顶冠 y=5 | 中心 1 块 | 1 块 | `LEAVES` |

- 上层去角位置：`(±1, 4, ±1)` 四个对角不放树叶。
- 树冠外缘可与现有世界生成树（`genWorld()` 中树干 5 格、两层叶冠 + 顶部十字叶）风格对齐；本规范小树尺寸偏小，供家园/奖励区域使用。
- 小树作为体素方块写入 `blocks` 后，走现有 `rebuildMesh()` 流程；树苗面片实体在替换时从 `scene` 移除。

---

## 6. 生长中间态与摇摆动画（可选）

### 6.1 生长阶段建议

| 阶段 | 外观 | 尺度 |
|---|---|---|
| 阶段 0 树苗 | 交叉双片面片（第 4 节） | 面片 0.5 × 0.6，整体缩放 1.0 |
| 阶段 1 小灌木 | 树苗面片放大 + 顶部加一小团叶冠，或 2×2×1 树叶块 | 缩放 1.25 |
| 阶段 2 小树 | 第 5 节体素树 | 全尺寸 |

阶段切换时用 0.4–0.6 秒缩放插值过渡；不做逐格生长动画，保持简单。

### 6.2 摇摆参数（树苗 / 灌木）

| 参数 | 建议值 | 说明 |
|---|---|---|
| 摇摆轴 | 局部 `rotation.z` 为主，`rotation.x` 为辅 | 底部固定，叶片轻晃 |
| 幅度 | `rotation.z = ±0.06 rad`（约 ±3.4°）；`rotation.x = ±0.03 rad` | 风感，不剧烈 |
| 频率 | `ω ≈ 7.5 rad/s`（周期约 0.83 秒，约 1.2 Hz） | 慢摇 |
| 相位 | 每棵树苗随机 `phase ∈ [0, 2π)`，避免同步摆动 | 参照火把 `phase` 做法 |

```js
// 在主循环中按 dt 调用；t 为累计时间
function updateSaplings(saplings, t) {
  for (const sp of saplings) {
    sp.group.rotation.z = Math.sin(t * 7.5 + sp.phase) * 0.06;
    sp.group.rotation.x = Math.cos(t * 5.2 + sp.phase) * 0.03;
  }
}
```

- 夜晚可不降低摇摆幅度；树苗不受光照闪烁影响。
- 长成体素树后不再做摇摆（体素整体晃动会破坏方块稳定感）。

---

## 7. 参考 SVG 预览（仅文档用途，游戏运行时不加载）

| 文件 | 内容 |
|---|---|
| `D:\Documents\GitHub\keythree\game\assets\refs\sapling.svg` | 树苗 16×16 像素预览，`shape-rendering="crispEdges"` |

> 游戏内纹理以第 3.2 节程序化 canvas 为准，不引用该 SVG。

---

## 8. 验收清单

- [ ] 树苗纹理为独立 16×16 canvas，未占用世界图集 16 格中的任何一格；`NearestFilter`、无 mipmap、透明镂空。
- [ ] 树苗为交叉双片面片（0.5 × 0.6），固定朝向、不 billboard；材质 `Lambert` + `alphaTest` + `DoubleSide`。
- [ ] 树苗作为非体素实体，不写入 `blocks`、不触发网格重建；拾取可参照火把球体近似。
- [ ] 32×32 热栏/奖励图标按第 4 节配套填充块绘制（见下方代码），像素风与火把图标一致。
- [ ] 长成小树只复用 `WOOD_SIDE / WOOD_TOP / LEAVES`，树干 3 格、树冠 3×3×2 去角。
- [ ] 摇摆幅度 ≤ 0.06 rad、频率约 1.2 Hz，每棵独立相位；体素树不摇摆。
- [ ] 本次只新增本 `.md` 与 `assets/refs/sapling.svg`，未改动任何既有代码与素材。

### 附：32×32 树苗图标（仿 `torchIconCanvas`）

```js
const saplingIconCanvas = document.createElement("canvas");
saplingIconCanvas.width = 32;
saplingIconCanvas.height = 32;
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
```
