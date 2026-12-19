# 数学世界 · 天气系统 视觉规范

> 适用范围：`games/math-world.html` + `js/math-world.js`（Three.js r128 本地 vendor，程序化粒子 / 体素世界）。
> 本规范**定义视觉参数**：粒子造型 / 颜色 / 大小 / 透明度 / 运动参数，天空、雾、云与光照的偏移方向与数值。
> 天气种类、概率、时长、粒子数量上限、生成范围、存档规则以 `docs/design-weather.md` 为准；本文已与其数值对齐，粒子色板与造型归美术。
> 硬约束：零 CDN、零图片依赖；不新增真实光源；不修改既有代码与既有素材。

---

## 1. 衔接原则（对照现有实现）

现有昼夜系统（`SKY_KEYS` 五关键帧）已完成：背景色 / 雾色 / 环境光 / 主光颜色与强度 / 雾远近 / 星星透明度的线性插值。天气视觉**叠加在昼夜插值结果之上**，顺序不可颠倒：

1. 先按现有 `updateDayNight(dt)` 算出昼夜基准值（背景 `baseSky`、雾 `baseFog`、ambient、sun）。
2. 再按当前天气强度 `w ∈ [0,1]` 施加天气偏移（天空 overlay、雾远近、光照系数、云表现、粒子显隐）。
3. 天气切换用 `w` 平滑过渡（设计文档：5 秒过渡），粒子数量与透明度渐变，不硬切。

**可复用的现有实现**

| 现有对象 | 做法 | 天气复用方式 |
|---|---|---|
| 萤火虫 `Points`（`ffMat` 加法混合、`sizeAttenuation`、`depthWrite:false`） | 单组 Points 游走 | 雨雪粒子照此结构做单组持久 Points，预分配 `Float32Array` 原地更新 |
| `burst()` 临时粒子 | `PointsMaterial({ color, size: 0.14, transparent, opacity })`，随寿命淡出 | 雨雪为持久粒子，不进 `burst` 临时池 |
| 6 朵 `BoxGeometry` 云 + 共享 `cloudMat` | 白色 `MeshBasicMaterial`，opacity 随夜色压暗 | 多云/雨/雪只改云材质颜色/透明度/现有云网格缩放，**不新建几何体** |
| 光源 | 仅 `AmbientLight` + `DirectionalLight` | 天气**不新增 `PointLight`/`DirectionalLight`**，只调既有两盏灯的强度系数 |

> 天气粒子为非体素实体：不写入 `blocks`，不触发 `rebuildMesh()`，与火把/生物同一模式；不进体素射线判定。

---

## 2. 通用天气粒子约定

| 项 | 约定 |
|---|---|
| 生成范围 | 以玩家为中心，水平 `x ±14`、`z ±14`；垂直从地表以上 12 格落到地表（允许掠过树冠） |
| 回收方式 | 落出下界或飘出水平范围时，回到范围顶部重新随机水平位置；不删除粒子、不重建几何体 |
| 材质 | `PointsMaterial`，`transparent: true`，`depthWrite: false`，`sizeAttenuation: true`，无贴图 |
| 显隐 | `points.visible = w > 0.03`；材质 opacity = 基准 opacity × `w`；未激活点位置留原位、透明度 0 |
| 更新 | 每帧 `attributes.position.needsUpdate = true`；粒子更新与生物、萤火虫、火把更新并列在主循环内 |
| 性能 | 单组 Points；雨雪不同时叠加；粒子不产生碰撞体、不进体素射线 |

---

## 3. 雨（rain）

### 3.1 粒子视觉参数

| 项 | 数值 | 说明 |
|---|---|---|
| 粒子数量上限 | 桌面 `RAIN_MAX = 300`；触屏 / 低性能档 `180`（上限见设计文档） | 活动数 = 上限 × `w`，单组 Points |
| 颜色 | `#BFD9E8` | 浅蓝灰雨滴 |
| 点大小 | `0.09` | `sizeAttenuation: true` |
| 透明度 | `0.70` | 再乘天气强度 `w` |
| 下落速度 | `12 ~ 16` 单位/秒（逐粒随机） | `vy` 为负 |
| 水平风漂移 | `vx ≈ 0.6`，`vz ≈ 0.3` | 固定风向，轻微斜落 |
| 形状建议 | **主方案**：Points 圆点（与现有粒子体系一致）；**可选增强**：`LineSegments` 短线段，每粒 2 顶点、线段长 `0.35`，颜色 `#C8DEEA`，opacity `0.55` | 线段更像雨丝，代价是额外一组几何体 |

### 3.2 天空 / 雾偏移（在昼夜基准色上施加）

| 项 | 偏移方式 | 数值 |
|---|---|---|
| 背景色 overlay | `lerpColors(baseSky, weatherSky, w)` | overlay 目标 `#5E7186`（灰蓝） |
| 雾色 | 与天空同源 | `fog.color.copy(scene.background)` |
| 雾近 / 雾远 | 按 `w` 插值到雨天值 | `near 24`，`far 70`（雨天能见度下降） |
| 云色 | 深灰蓝 `#8A98A8` | 云 opacity `0.95` |

### 3.3 光照微调

| 灯 | 压暗系数 | 说明 |
|---|---|---|
| `AmbientLight` 强度 | ×`0.80` | 阴天散射偏暗 |
| `DirectionalLight` 强度 | ×`0.80` | 云层遮日；颜色仍取昼夜插值结果，不另改 |

---

## 4. 雪（snow）

### 4.1 粒子视觉参数

| 项 | 数值 | 说明 |
|---|---|---|
| 粒子数量上限 | 桌面 `SNOW_MAX = 150`；触屏 / 低性能档 `100`（上限见设计文档） | 活动数 = 上限 × `w` |
| 颜色 | `#FFFFFF` | 纯白雪花 |
| 点大小 | `0.16` | 比雨滴大，`sizeAttenuation: true` |
| 透明度 | `0.90` | 再乘天气强度 `w` |
| 下落速度 | `1.5 ~ 2.5` 单位/秒（逐粒随机） | 缓慢飘落 |
| 水平摆动 | `x = sin(t·1.5 + phase) · 0.8`；`vx ≈ 0.4` | 左右轻摆，`phase` 逐粒随机 `[0, 2π)` |
| 形状 | Points 圆点；不做线段 | 雪花为团状小点 |

### 4.2 天空 / 雾偏移

| 项 | 偏移方式 | 数值 |
|---|---|---|
| 背景色 overlay | `lerpColors(baseSky, weatherSky, w)` | overlay 目标 `#DDE3E8`（浅灰白） |
| 雾色 | 与天空同源 | 同雨天逻辑 |
| 雾近 / 雾远 | 按 `w` 插值到雪天值 | `near 28`，`far 85` |
| 云色 | 浅灰 `#E2E6EA` | 云 opacity `0.90` |

### 4.3 光照微调

| 灯 | 压暗系数 |
|---|---|
| `AmbientLight` 强度 | ×`0.90` |
| `DirectionalLight` 强度 | ×`0.90` |

---

## 5. 多云（cloudy）

**不新建几何体**：复用现有 6 朵 `BoxGeometry` 云与共享 `cloudMat`，只改材质颜色、透明度与现有云网格的缩放。

### 5.1 云表现参数

| 项 | 数值 | 说明 |
|---|---|---|
| 云材质颜色 | `#D9DCE2` | 灰白（晴天为 `#FFFFFF`） |
| 云透明度 | `0.95 - nightFactor · 0.35` | 保留现有“随夜色压暗”逻辑，基准值由 0.85 提到 0.95 |
| 云缩放 | 现有云网格统一 `scale ×1.30` | 放大现有云体，营造“云量增多”；不增加云数量 |
| 云漂移速度 | 沿用现有循环速度（约 `0.6` 单位/秒） | 不另调轨迹 |

### 5.2 天空 / 雾偏移

| 项 | 偏移方式 | 数值 |
|---|---|---|
| 背景色 overlay | `lerpColors(baseSky, weatherSky, w)` | overlay 目标 `#C9D2D8`（灰白） |
| 雾色 | 与天空同源 | 同晴天逻辑 |
| 雾近 / 雾远 | 按 `w` 插值到多云值 | `near 28`，`far 80` |

### 5.3 光照微调

| 灯 | 压暗系数 |
|---|---|
| `AmbientLight` 强度 | ×`0.95` |
| `DirectionalLight` 强度 | ×`0.95` |

---

## 6. 晴天（clear，基准恢复）

晴天为无偏移基准态，天气强度 `w = 0`：

| 项 | 恢复值 |
|---|---|
| 背景 / 雾色 | 完全交给昼夜关键帧插值，不做 overlay |
| 雾近 / 雾远 | 取昼夜关键帧原值（35 / 95 等） |
| 云材质颜色 | `#FFFFFF` |
| 云透明度 | `0.85 - nightFactor · 0.4`（现有公式） |
| 云缩放 | `×1.00` |
| 环境光 / 主光 | 系数 ×`1.00`，强度取昼夜插值原值 |
| 雨雪粒子 | 隐藏（`visible = false`） |

---

## 7. 光照与天空偏移汇总

天气系数乘在昼夜插值结果**之上**，只乘强度、不改灯光颜色；天空用 overlay 色按 `w` 线性插值。

| 天气 | 光照压暗系数（ambient / sun 同值） | 雾近 | 雾远 | 天空 overlay 目标 | 云色 | 云透明度 |
|---|---|---|---|---|---|---|
| 晴 clear | 1.00 | 昼夜原值 | 昼夜原值 | — | `#FFFFFF` | `0.85 - nightFactor·0.4` |
| 多云 cloudy | 0.95 | 28 | 80 | `#C9D2D8` | `#D9DCE2` | `0.95 - nightFactor·0.35` |
| 雨 rain | 0.80 | 24 | 70 | `#5E7186` | `#8A98A8` | `0.95` |
| 雪 snow | 0.90 | 28 | 85 | `#DDE3E8` | `#E2E6EA` | `0.90` |

```js
// 示意：昼夜基准值已由 updateDayNight 算出后再施加
ambient.intensity = dayNightAmbI * lightMult;
sun.intensity     = dayNightSunI * lightMult;
scene.background.lerpColors(baseSky, weatherSkyColor, w);
scene.fog.color.copy(scene.background);
scene.fog.near = THREE.MathUtils.lerp(dayNightNear, fogNear, w);
scene.fog.far  = THREE.MathUtils.lerp(dayNightFar,  fogFar,  w);
```

---

## 8. 色板汇总（与现有世界一致）

| 用途 | hex |
|---|---|
| 雨滴主体 | `#BFD9E8` |
| 雨丝（可选线段） | `#C8DEEA` |
| 雨天天空 overlay 目标 | `#5E7186` |
| 雨天云体 | `#8A98A8` |
| 雪花 | `#FFFFFF` |
| 雪天天空 overlay 目标 | `#DDE3E8` |
| 雪天云体 | `#E2E6EA` |
| 多云云体 | `#D9DCE2` |
| 多云天空 overlay 目标 | `#C9D2D8` |
| 晴天云体（现有） | `#FFFFFF` |
| 基准晴空（现有关键帧） | `#87CEEB` |

> 夜晚下雨/下雪时，粒子颜色不另行压暗；夜间基准天空已由昼夜插值压暗，粒子透明度再乘 `w` 与 `nightFactor` 即可，避免夜色里雪粒过亮。雪花在夜晚保持白色可见，不被夜色吞掉。

---

## 9. 验收清单

- [ ] 雨雪为单组持久 Points，不进 `burst` 临时粒子池；非体素实体，不写 `blocks`、不触发网格重建。
- [ ] 粒子数量上限、速度、生成范围与 `design-weather.md` 一致；活动粒子数随 `w` 渐变。
- [ ] 天气偏移施加在昼夜插值之后；只乘光照强度，不改灯光颜色；`SKY_KEYS` 关键帧数值不动。
- [ ] 多云/雨/雪复用现有 6 朵云与共享材质，未新建几何体；云量感通过颜色、透明度与缩放实现。
- [ ] 晴天恢复全部基准值（云色 `#FFFFFF`、opacity 公式、缩放 1.0、无天空/雾 overlay）。
- [ ] 所有粒子与雾参数均有明确 hex / 数值；天气切换经 `w` 平滑过渡，不跳变。
- [ ] 本次只新增本 `.md`；未新增参考 SVG（天气粒子为纯色点，无需贴图预览），未改动任何既有代码与素材。
