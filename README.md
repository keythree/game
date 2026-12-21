# 小游戏合集

这是一组可直接在浏览器中游玩的单机小游戏。页面全部使用 HTML、CSS 和 JavaScript 编写，无需服务器、无需构建步骤，也不依赖外部 CDN。「数学世界」的 3D 渲染使用本地内置的 Three.js r128（MIT 许可，位于 `js/vendor/`）。

## 游戏

列表页按用途分成两组：休闲小游戏、一年级数学。

### 休闲小游戏

- [贪吃蛇](games/snake.html)：方向键或 WASD 移动，空格暂停，R 重新开始。支持滑动和屏幕方向键。
- [2048](games/2048.html)：方向键或 WASD 滑动合并数字，Z 撤销一步，R 重新开始。支持滑动和屏幕方向键。
- [记忆翻牌](games/memory.html)：点击或轻触翻牌；键盘可用方向键选择，回车或空格翻开，R 重新开始。
- [打砖块](games/brick.html)：方向键或 A/D 移动挡板，空格发球或暂停，R 重新开始。支持鼠标、触屏拖动和屏幕左右键。

### 一年级数学

- [凑十翻牌](games/ten-match.html)：翻开两张牌，数字相加等于 10 就配对成功。
- [算术贪吃蛇](games/math-snake.html)：看题目，吃掉写着正确答案的苹果。
- [数轴青蛙跳](games/frog-jump.html)：帮小青蛙在数轴上跳到正确答案的荷叶。
- [数学世界](games/math-world.html)：Minecraft 风格 3D 方块世界，寻找 5 个数学宝箱（一年级：20 以内加减、凑十、找规律、认钟表），答题赢方块自由建造，全部答对打开城堡大门。电脑 WASD+鼠标，手机/平板虚拟摇杆+按钮。进度自动保存。

打开仓库根目录的 [index.html](index.html) 即可从列表进入各游戏。所有链接都是相对路径，适合作为项目站点发布在 `/game/` 路径下。

本地预览时，可在仓库根目录启动任意静态服务器，例如：

```bash
python3 -m http.server 8000
```

然后访问 `http://localhost:8000/`。

## 启用 GitHub Pages

站点地址将是：https://keythree.github.io/game/

如果尚未开启 GitHub Pages：

1. 打开仓库的 **Settings → Pages**
2. 在 **Build and deployment** 中选择 **Deploy from a branch**
3. Branch 选择 **main**，文件夹选择 **/ (root)**
4. 保存后等待一两分钟，再访问 https://keythree.github.io/game/

这些游戏会在合并到 `main` 并且 Pages 从根目录发布后上线。
