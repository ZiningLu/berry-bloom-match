# 🍓 莓莓消消乐 · Berry Bloom Match

和莓莓兔一起穿过春日莓园、云朵茶会和星糖花宴。用有限的步数收集糖果、敲碎冰块、让樱花落下，共 18 关、54 颗星。

**[下载游戏 ZIP](https://github.com/ZiningLu/berry-bloom-match/archive/refs/heads/main.zip)**，解压后双击 `index.html` 就能玩。请保留同一目录下的 `assets` 和 `src` 文件夹。游戏无需联网、注册或安装依赖。

![莓莓消消乐第一关，收集 12 颗草莓和 12 颗星糖](docs/board.webp)

<img src="docs/mobile.webp" alt="手机竖屏布局" align="right" width="180">

## 怎么玩

左右或上下交换相邻糖果。横竖三个相同即可消除，掉落后再次连成一排会自动连消。未能消除的交换会退回，不扣步数。

| 组合 | 效果 |
| --- | --- |
| 四个排成一线 | 合成条纹糖，再次消除可清一行或一列 |
| T 形或 L 形 | 合成爆炸糖，清除周围 3 × 3 区域 |
| 五个排成一线 | 合成彩虹糖，交换后清除同色糖果 |
| 两颗特殊糖互换 | 同时触发效果，两颗彩虹糖能清全屏 |

冰块要消除上面的糖果。樱花要落到最底行，或被特殊糖和魔法棒击中。每关有三次魔法棒、两次重排，灯泡提示不限次数。完成目标后，每个剩余步数奖励 90 分。

<br clear="right">

## 操作和存档

- **手机和鼠标**　滑动交换，或依次点两颗相邻的糖果。
- **键盘**　用 Tab 聚焦棋盘，方向键移动，回车或空格选取。按住 Shift 再按方向键可直接交换。H 提示，Esc 取消选择或打开设置。
- **设置**　背景音乐、音效、自动提示和减少动态效果可分别开关。首次操作后才会播放声音。
- **存档**　每次操作结束后保存在当前浏览器的本地存储中。更换浏览器、移动文件或清除网站数据，可能无法继续原来的进度。

## 本地开发

游戏用原生 HTML、CSS 和 JavaScript 实现。直接打开入口即可游玩。可选的开发命令使用 Node.js 18 或更新版本，无需 npm 依赖。

```sh
node --test tools/engine.test.js
node tools/balance.js 50 3
node tools/build.js
```

第一条运行消除规则测试。第二条每关模拟 50 局，每步从前三个推荐走法中抽取一个，便于调整难度。第三条将脚本、样式、图片和配乐打包到 `dist/莓莓消消乐.html`，可以单独拷走。

如需运行界面测试，请准备 Python、Chrome 和 Playwright for Python。

```sh
python -m pip install playwright
python tools/smoke.py
python tools/smoke.py "dist/莓莓消消乐.html"
```

| 文件 | 用途 |
| --- | --- |
| [src/engine.js](src/engine.js) | 关卡配置、交换判定、特殊糖连锁、掉落和提示 |
| [src/game.js](src/game.js) | 输入、演出、音效、存档和界面 |
| [src/game.css](src/game.css) | 横屏和竖屏布局、动画与视觉样式 |
| [assets](assets) | 离线运行所需的图片与背景音乐 |

## 素材与许可

代码与随附游戏素材采用 [MIT 许可](LICENSE)，仅涵盖项目作者有权许可的部分。分发时请保留许可声明。花园背景、角色和糖果由 OpenAI 内置图像工具生成，详见[美术提示词](artwork/prompts.md)。背景音乐由 OpenAI Sound 生成，交互音效通过 Web Audio 合成。
