# 莓莓消消 · 抖音小游戏测试版

`game.js` 使用抖音小游戏的 Canvas、触控、音频与存储接口。三消规则和 50 章共 500 关由 `src/engine.js` 与 `src/campaign.js` 提供。`preview.html` 是浏览器适配器，构建后会嵌入同一份游戏代码及全部本地资源。

## 试玩

- 双击 `dist/莓莓消消-双击试玩.html`，点击开始游戏。鼠标拖动、手指滑动或依次点选相邻两格都能交换。
- 首关需要收集 12 颗草莓和 12 颗星糖。提示会高亮一组可以交换的糖果。点右上角齿轮可以查看玩法或关闭声音。
- 进度和星级保存在本地。更换浏览器、换设备或清除浏览器数据可能导致进度无法读取。试玩文件与抖音小游戏各自存档。
- 抖音侧边栏入口只在支持它的运行环境中显示。通过侧边栏返回时，每天自动获得一根额外魔法棒。

## 普通引擎项目

用[抖音开发者工具](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/developer-instrument-update-and-download)导入 `dist/minigame`。使用压缩包时先解压，选择直接含 `game.js`、`game.json`、`project.config.json` 和 `assets` 的目录。在对应账号下检查项目与 AppID 后可按[开发指南](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/develop)预览。

## 开发与验证

使用 Node.js 和 esbuild 0.28.2。从项目根目录执行以下命令。构建时从环境变量 `DOUYIN_APP_ID` 读取自己的 AppID，留空则生成未绑定的工程。重新构建会覆盖生成目录的工程配置。

```sh
npm install --prefix douyin
node douyin/build.cjs
node --test tools/engine.test.js douyin/native.test.cjs
```

原生代码测试在独立 JS 上下文中使用模拟的抖音接口，向构建产物发送按下、滑动和松开事件，验证通关、解锁、重试、恢复与侧边栏逻辑。提交前仍需使用抖音开发者工具和实际设备验证启动、声音、刘海屏与菜单区域、前后台切换、侧边栏和账号对应的适龄设置。
