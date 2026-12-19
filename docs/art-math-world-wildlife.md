# 数学世界 · 动物 / 夜行生物 / 昼夜交替 美术规范

> 适用范围：`games/math-world.html` + `js/math-world.js`（Three.js r128 本地 vendor，程序化纹理图集，体素世界）。
> 本规范只定义**外观与拼装方式**；生物动画、寻路、出没规则由开发在主循环中接入。
> 硬约束：零 CDN、零图片文件依赖；游戏内全部纹理由 canvas 程序化生成；不得修改既有代码与既有素材。

---

## 1. 现有渲染管线回顾（接入前必读）

| 项目 | 现状（见 `js/math-world.js`） |
|---|---|
| 世界图集 | 单 canvas `256×16`，16 格瓦片，每格 `16×16`；索引 `T.*` 0–15 已全部占用 |
| 纹理过滤 | `CanvasTexture` + `NearestFilter`，`generateMipmaps = false`（像素风，禁止平滑插值） |
| 世界材质 | `MeshLambertMaterial({ map: atlasTex, vertexColors: true })`；面明暗乘子 `0.55 / 0.74 / 0.86 / 1.0` |
| 灯光 | `AmbientLight(0xffffff, 0.72)`；`DirectionalLight(0xfff4e0, 0.62)`，位置 `(30, 60, 18)` |
| 背景 / 雾 | `scene.background = Color(0x87ceeb)`；`Fog(0x87ceeb, 35, 95)` |
| 主循环 | `requestAnimationFrame`，`dt` 上限 0.05；云漂移、粒子更新均在循环内 |

**隔离原则**：生物 mesh **不得复用世界材质 `worldMat`**（其 UV 按世界图集 256×16 换算）。生物使用独立纹理与独立材质，见第 6 节。

---

## 2. 通用美术规范

1. **像素基准**：每张生物纹理 `16×16`；一个世界单位约等于一张完整纹理的尺寸。生物整体高度控制在 `0.5–0.8` 世界单位（与现有方块比例协调）。
2. **造型语言**：圆润块面、大眼睛、短肢；白天生物明亮活泼，夜间生物低饱和但眼睛/发光部位明亮。不做恐怖、尖锐造型。
3. **透明处理**：网格中 `.` 为透明（不填充）；纹理需开启 `transparent: true`，避免透明区被不透明底色盖住。
4. **过滤模式**：所有生物纹理沿用 `NearestFilter` + `generateMipmaps = false`，保持硬边像素感。
5. **朝向**：生物正面默认朝 `+Z`；拼装表中“正面瓦片”指面向玩家的那一面。
6. **可见距离**：生物渲染距离不超过雾远；夜间雾略加密（见第 4 节），避免远处剪影杂乱。
7. **不进体素网格**：生物是独立 `Group`/`Mesh`，不写入 `blocks` 数组，不参与挖掘/放置碰撞。

---

## 3. 生物像素纹理定义

### 3.0 字符 → 色板映射（六只生物共用）

| 字符 | 色值 | 用途 |
|---|---|---|
| `.` | 透明 | 背景镂空 |
| `K` | `#3A2D1A` | 深色眼睛 / 轮廓 |
| `W` | `#F5F1E8` | 白兔毛主体 |
| `w` | `#E2D9C8` | 毛发阴影 |
| `P` | `#FFB3AC` | 耳内粉 |
| `C` | `#FF8A80` | 腮红 / 珊瑚 |
| `Y` | `#FFD95E` | 小鸡主体黄 |
| `y` | `#F2B93B` | 鸡翼阴影 |
| `O` | `#FFA94D` | 喙 / 脚 / 猫头鹰喙 |
| `V` | `#B79CFF` | 蝶翼浅紫 |
| `v` | `#8D7CF0` | 蝶翼深紫 |
| `S` | `#FFF8EC` | 蝶斑奶白 |
| `M` | `#4A3728` | 虫身 / 躯干深棕 |
| `N` | `#8A6B4F` | 猫头鹰主体棕 |
| `n` | `#6E5238` | 猫头鹰翼深棕 |
| `B` | `#E8D3B0` | 猫头鹰腹浅色 |
| `G` | `#5C5470` | 蝙蝠主体灰 |
| `g` | `#463F58` | 蝙蝠翼深灰 |
| `E` | `#FFB3AC` | 蝙蝠耳内粉 |
| `F` | `#FBE97C` | 萤火虫发光黄 |
| `L` | `#5E8C4A` | 萤火虫身绿 |
| `l` | `#4A6B3A` | 萤火虫身深绿 |

> 网格每行 16 列、共 16 行；`.` 透明。逐像素填色时按行号 `y=0..15`、列号 `x=0..15` 定位。

### 3.1 兔子（白天）`assets/refs/rabbit.svg`

```
................
...WP......PW...
...WP......PW...
...WP......PW...
...WP......PW...
..WWWWWWWWWWWW..
..WWKKWWWWKKWW..
..WWWWWWWWWWWW..
..WWCCWWWWCCWW..
..WWWWWWWWWWWW..
...WWWWWWWWWW...
...WWWWWWWWWW...
...WWwWWWWwWW...
....WWWWWWWW....
....Ww....wW....
................
```

**拼装表**

| 部件 | 几何 | 尺寸（世界单位） | 纹理 / 材质 | 备注 |
|---|---|---|---|---|
| 身体 | `BoxGeometry` | 0.70 × 0.75 × 0.50 | 瓦片 0，Lambert 白毛 | 腹侧可用 `w` 阴影面 |
| 头 | `BoxGeometry` | 0.60 × 0.55 × 0.50 | 瓦片 0，正面贴脸部 | 与身体上沿搭接 |
| 耳 ×2 | `BoxGeometry` | 0.15 × 0.40 × 0.08 | 瓦片 0，耳内 `P` | 竖直立于头顶 |
| 后脚 ×2 | `BoxGeometry` | 0.18 × 0.12 × 0.25 | 瓦片 0，`w` 阴影 | 身体前下方 |
| 尾 | `BoxGeometry` | 0.16 × 0.16 × 0.16 | `W` 白毛 | 身体后侧 |

**行为备注**：地面小范围跳跃游走；白天出没。

### 3.2 小鸡（白天）`assets/refs/chick.svg`

```
................
.....YYYYYY.....
....YYYYYYYY....
....YKYYYYKY....
....YYYYYYYY....
....YYYOOYYY....
....YYYYYYYY....
...YYYYYYYYYY...
...YYyYYYYyYY...
...YYyYYYYyYY...
...YYYYYYYYYY...
...YOY....YOY...
....YY....YY....
................
................
................
```

**拼装表**

| 部件 | 几何 | 尺寸（世界单位） | 纹理 / 材质 | 备注 |
|---|---|---|---|---|
| 身体 | `BoxGeometry` | 0.60 × 0.60 × 0.50 | 瓦片 1，Lambert 黄 | 圆润块面 |
| 头 | `BoxGeometry` | 0.50 × 0.45 × 0.45 | 瓦片 1，正面贴脸 | 身体上前方 |
| 翼 ×2 | `BoxGeometry` | 0.12 × 0.35 × 0.30 | 瓦片 1，`y` 阴影 | 身体两侧 |
| 脚 ×2 | `BoxGeometry` | 0.10 × 0.12 × 0.15 | `O` 橙 | 身体下方 |

**行为备注**：短距离走动 + 偶尔点头；白天出没。

### 3.3 蝴蝶（白天）`assets/refs/butterfly.svg`

```
................
..VV........VV..
..VVV..SS..VVV..
.VVVVVSSSSVVVVV.
.vVVVSSSSSSVVVv.
..vVVVSSVVVv....
...vVVMMVVv.....
.....VMMV.......
...vVVMMVVv.....
..vVVVSSVVVv....
.vVVVSSSSSSVVVv.
.VVVVVSSSSVVVVV.
..VVV..SS..VVV..
..VV........VV..
................
................
```

**拼装表**

| 部件 | 几何 | 尺寸（世界单位） | 纹理 / 材质 | 备注 |
|---|---|---|---|---|
| 躯干 | `BoxGeometry` | 0.12 × 0.40 × 0.12 | `M` 深棕 | 竖直居中 |
| 左翼 | `PlaneGeometry` | 0.55 × 0.45 | 瓦片 2，`DoubleSide` | 绕躯干 Z 轴扇动 |
| 右翼 | `PlaneGeometry` | 0.55 × 0.45 | 瓦片 2，`DoubleSide` | 镜像对称 |

**行为备注**：草丛上方悬停，上下浮动 + 缓慢转向；白天出没。

### 3.4 猫头鹰（夜晚）`assets/refs/owl.svg`

```
.NN..........NN.
.NNN........NNN.
.NNNN......NNNN.
..NNNNNNNNNNNN..
..NWWKNNNNKWWN..
..NWWKNNNNKWWN..
..NNNNNOONNNN...
..NNBBBBBNNN....
..nBBBBBBBn.....
..nBBBBBBBn.....
..nBBBBBBBn.....
..nBBBBBBBn.....
...nBBBBBn......
....NN..NN......
................
................
```

**拼装表**

| 部件 | 几何 | 尺寸（世界单位） | 纹理 / 材质 | 备注 |
|---|---|---|---|---|
| 身体 | `BoxGeometry` | 0.65 × 0.70 × 0.55 | 瓦片 3，Lambert 棕 | 腹部 `B` 浅色 |
| 头 | `BoxGeometry` | 0.55 × 0.45 × 0.50 | 瓦片 3，正面贴脸 | 身体上沿搭接 |
| 翼 ×2 | `PlaneGeometry` | 0.40 × 0.55 | 瓦片 3，`n` 深棕，`DoubleSide` | 身体两侧收拢 |
| 耳羽 ×2 | `BoxGeometry` | 0.10 × 0.15 × 0.08 | `N` 棕 | 头顶两角 |
| 脚 ×2 | `BoxGeometry` | 0.12 × 0.10 × 0.15 | `O` 橙 | 身体下方 |

**行为备注**：栖息于树枝/高处，偶尔转头；夜间出没。

### 3.5 蝙蝠（夜晚）`assets/refs/bat.svg`

```
................
G..............G
GG............GG
GGG..KK..GGG....
GggVVVVVVVVVVggG
.GggVVVVVVVVggG.
..GgVVVMMVVVgG..
...GvVMMMMVvG...
..GgVVVMMVVVgG..
.GggVVVVVVVVggG.
GggVVVVVVVVVVggG
GG............GG
G..............G
................
................
................
```

**拼装表**

| 部件 | 几何 | 尺寸（世界单位） | 纹理 / 材质 | 备注 |
|---|---|---|---|---|
| 身体 | `BoxGeometry` | 0.40 × 0.45 × 0.25 | 瓦片 4，`M` 深棕躯干 | 流线小块面 |
| 翼 ×2 | `PlaneGeometry` | 0.60 × 0.40 | 瓦片 4，`g`/`V` 膜翼，`DoubleSide` | 绕身体 Z 轴上下拍动 |
| 耳 ×2 | `BoxGeometry` | 0.09 × 0.14 × 0.06 | `G` 灰，耳内 `E` 粉 | 头顶 |

**行为备注**：夜间低空盘旋，翅膀持续轻拍；眼睛 `K` 深色、小而亮。

### 3.6 萤火虫（夜晚）`assets/refs/firefly.svg`

```
................
................
......LL........
.....LllL.......
.....LllL.......
......MM........
.....FFFF.......
.....FFFF.......
......FF........
................
................
................
................
................
................
................
```

**拼装表**

| 部件 | 几何 | 尺寸（世界单位） | 纹理 / 材质 | 备注 |
|---|---|---|---|---|
| 头 / 胸 | `BoxGeometry` | 0.14 × 0.14 × 0.14 | `L`/`l` 绿，Lambert | 虫体前部 |
| 腹部 | `BoxGeometry` | 0.16 × 0.18 × 0.16 | Lambert，`emissive: #FBE97C`，`emissiveIntensity: 0.9` | 发光部位 |
| 辉光 | `PlaneGeometry` | 0.50 × 0.50 | `MeshBasicMaterial`，`#FBE97C`，`transparent`，`opacity 0.35`，`AdditiveBlending`，面向相机 | 不使用真实点光源 |

**行为备注**：夜间草丛上方随机游走，光点明灭；数量建议 12–16 只。

---

## 4. 昼夜天空色板（四关键帧，供线性插值）

周期建议：一个完整昼夜循环 **120 秒**；相位 `t ∈ [0, 1)`，四段均分：`0.00` 黎明 → `0.25` 正午 → `0.50` 黄昏 → `0.75` 深夜 → 回到黎明。

| 关键帧 | 相位 | 天空色 `scene.background` | 雾色 `scene.fog.color` | 雾近 / 雾远 | 环境光颜色 | 环境光强度 | 主光颜色（太阳/月亮） | 主光强度 | 主光位置 |
|---|---|---|---|---|---|---|---|---|---|
| 黎明 dawn | 0.00 | `#FFD9B8` | `#F2C6A6` | 35 / 95 | `#FFE2C8` | 0.45 | `#FFB36B` | 0.50 | `(-26, 14, 10)` |
| 正午 noon | 0.25 | `#87CEEB` | `#87CEEB` | 35 / 95 | `#FFFFFF` | 0.72 | `#FFF4E0` | 0.62 | `(30, 60, 18)` |
| 黄昏 dusk | 0.50 | `#E89BB0` | `#D88FA0` | 32 / 88 | `#D9B8C8` | 0.38 | `#FF8A5C` | 0.45 | `(26, 10, -16)` |
| 深夜 night | 0.75 | `#1B2440` | `#232C4A` | 30 / 80 | `#8FA3C8` | 0.28 | `#BFD4FF` | 0.35 | `(-20, 40, -12)` |

### 4.1 插值方法（可直接照抄）

1. 按相位 `t` 落到相邻两段关键帧之间，取局部 `u ∈ [0,1]`。
2. 颜色：`new THREE.Color().lerpColors(cA, cB, u)`，分别写入背景色、雾色、环境光颜色、主光颜色。
3. 数值：强度、雾近/雾远、主光位置分量均按 `A + (B - A) * u` 线性插值；主光位置直接 `Vector3.lerpVectors(pA, pB, u)`。
4. 过渡平滑：`u` 可过一次 `u*u*(3-2*u)`（smoothstep），避免分段处明暗跳变。
5. 白天/夜间生物可见性由“夜间系数”控制：`nightFactor = 0` 白天、`1` 深夜；蝴蝶/小鸡/兔子在 `nightFactor > 0.5` 隐藏，猫头鹰/蝙蝠/萤火虫反之。

---

## 5. 发光体视觉定义

### 5.1 太阳（白天）

| 项 | 定义 |
|---|---|
| 几何 | `PlaneGeometry` 6 × 6，面向相机（billboard） |
| 颜色 | `#FFF4D6` |
| 材质 | `MeshBasicMaterial`，`fog: false`，不透明 |
| 光晕 | 第二层 `PlaneGeometry` 10 × 10，`#FFF4D6`，`opacity 0.25`，`AdditiveBlending`，`transparent` |
| 亮度 / 可见 | 随主光强度变化；深夜隐藏（透明度 0） |
| 位置 | 沿主光方向远距离放置（与第 4 节主光位置同向） |

### 5.2 月亮（夜晚）

| 项 | 定义 |
|---|---|
| 几何 | `PlaneGeometry` 5 × 5，billboard |
| 颜色 | `#E8EEFF` |
| 材质 | `MeshBasicMaterial`，`fog: false`，`transparent` |
| 亮度 / 可见 | 透明度随 `nightFactor` 0 → 1；白天隐藏 |
| 表面 | 可在纹理内点 2–3 个浅灰圆斑 `#C9D4EA` 示意环形山；不强制 |

### 5.3 星星（夜晚）

| 项 | 定义 |
|---|---|
| 几何 | `THREE.Points`，约 120 个顶点，分布在半球穹顶（半径 100） |
| 颜色 | `#FFFFFF`（可少量 `#BFD4FF`） |
| 尺寸 | `size 0.12`，`sizeAttenuation: true` |
| 材质 | `PointsMaterial`，`transparent`，`depthWrite: false`，`opacity` 随 `nightFactor` |
| 闪烁 | 可选：透明度按正弦轻微波动；不做每颗独立动画以控性能 |

### 5.4 萤火虫（夜晚，性能约束）

| 项 | 定义 |
|---|---|
| 发光方式 | **emissive 面片 + 加法混合辉光**，**不挂真实 `PointLight`**（点光源数量会直接拖垮 WebGL 性能） |
| 腹部材质 | `MeshLambertMaterial`，`color: #4A6B3A`，`emissive: #FBE97C`，`emissiveIntensity: 0.9` |
| 辉光面片 | `PlaneGeometry` 0.5 × 0.5，`MeshBasicMaterial`，`#FBE97C`，`transparent`，`opacity 0.35`，`AdditiveBlending`，`depthWrite: false`，面向相机 |
| 数量 | 12–16 只；在出生点附近草丛上方小半径随机游走 |
| 明灭 | 辉光 `opacity` 按个体相位正弦变化（0.15–0.35）；仅夜间 `nightFactor > 0.5` 显示 |

---

## 6. 图集追加方案（程序化生成，无图片依赖）

### 6.1 方案选择

- **不扩宽**现有世界图集（256×16 已满，且世界材质 UV 按 256×16 写死）。
- 新建**独立生物图集** canvas：`256×32`（2 行 × 16 格，每格 `16×16`），生成自己的 `CanvasTexture`。

### 6.2 瓦片索引（建议固定）

| 索引 | 瓦片内容 | 行 |
|---|---|---|
| 0 | 兔子正面 | 0 |
| 1 | 小鸡正面 | 0 |
| 2 | 蝴蝶翼（左右通用） | 0 |
| 3 | 猫头鹰正面 / 翼 | 0 |
| 4 | 蝙蝠翼 / 躯干 | 0 |
| 5 | 萤火虫身体 / 发光腹 | 0 |

### 6.3 纹理与 UV 换算

- 纹理设置与世界图集一致：`NearestFilter`、`minFilter = NearestFilter`、`generateMipmaps = false`、`transparent: true`。
- 某瓦片 `tile`、行 `row` 的 UV 范围：
  - `u0 = (tile * 16 + 0.5) / 256`，`u1 = (tile * 16 + 15.5) / 256`
  - `v0 = (row * 16 + 0.5) / 32`，`v1 = (row * 16 + 15.5) / 32`
- 生物面片/盒体整面贴一张瓦片；不需要像世界方块那样按面拆不同瓦片。

### 6.4 材质隔离清单

| 用途 | 材质 | 说明 |
|---|---|---|
| 生物主体 | `MeshLambertMaterial({ map: creatureTex, vertexColors: false, transparent: true })` | 不复用 `worldMat` |
| 发光腹 / 辉光 | `MeshLambertMaterial`（emissive）或 `MeshBasicMaterial`（加法混合） | 见 5.4 |
| 太阳 / 月亮 / 星星 | `MeshBasicMaterial` / `PointsMaterial`，`fog: false` | 不受雾遮蔽 |

### 6.5 图集绘制代码草图（接入开发照此实现）

```js
// 生物图集：256×32，2 行 × 16 格
const creatureCanvas = document.createElement("canvas");
creatureCanvas.width = 256;
creatureCanvas.height = 32;
const cctx = creatureCanvas.getContext("2d");

// PALETTE 与第 3.0 节一致；GRIDS[ tile ] 为 16×16 字符网格
function drawCreatureAtlas(GRIDS, PALETTE) {
  for (let tile = 0; tile < GRIDS.length; tile += 1) {
    const ox = tile * 16;
    const row = Math.floor(tile / 16);
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const ch = GRIDS[tile][y][x];
        if (ch === '.') continue;               // 透明
        cctx.fillStyle = PALETTE[ch];
        cctx.fillRect(ox + x, row * 16 + y, 1, 1);
      }
    }
  }
}

const creatureTex = new THREE.CanvasTexture(creatureCanvas);
creatureTex.magFilter = THREE.NearestFilter;
creatureTex.minFilter = THREE.NearestFilter;
creatureTex.generateMipmaps = false;
```

---

## 7. 参考 SVG 预览清单（仅文档用途，游戏运行时不加载）

| 文件 | 生物 | 时段 |
|---|---|---|
| `D:\Documents\GitHub\keythree\game\assets\refs\rabbit.svg` | 白兔 | 白天 |
| `D:\Documents\GitHub\keythree\game\assets\refs\chick.svg` | 小鸡 | 白天 |
| `D:\Documents\GitHub\keythree\game\assets\refs\butterfly.svg` | 蝴蝶 | 白天 |
| `D:\Documents\GitHub\keythree\game\assets\refs\owl.svg` | 猫头鹰 | 夜晚 |
| `D:\Documents\GitHub\keythree\game\assets\refs\bat.svg` | 蝙蝠 | 夜晚 |
| `D:\Documents\GitHub\keythree\game\assets\refs\firefly.svg` | 萤火虫 | 夜晚 |

> 这些 SVG 为 16×16 像素预览，`shape-rendering="crispEdges"`；游戏内纹理以第 6 节程序化图集为准，**不引用这些 SVG 文件**。

---

## 8. 验收清单

- [ ] 六张生物网格均为 16×16，字符均可在 3.0 色板表中查到；透明区不填底色。
- [ ] 生物纹理 `NearestFilter`、无 mipmap、`transparent: true`；未复用世界材质。
- [ ] 昼夜四关键帧颜色 / 强度 / 位置齐全，可按第 4.1 节线性插值；背景与雾同步过渡。
- [ ] 萤火虫仅用 emissive 面片 + 加法辉光，场景中不新增 `PointLight`。
- [ ] 白天生物与夜间生物按 `nightFactor` 显隐；生物不写入 `blocks`、不参与挖掘放置。
- [ ] 本规范只新增本 `.md` 与 `assets/refs/*.svg`，未改动任何既有代码与素材。
