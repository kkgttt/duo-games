# AGENTS.md

双人小游戏合集（duo-games）：纯静态站 + WebRTC 点对点的双人对战（五子棋 / 黑白棋 / 点格棋 / 桌面冰球 / 你画我猜 / 方块对战 / 贪吃蛇对战 / 记忆翻牌 / 反应力抢答 / 星桥搭档 / 纸上投环）。无后端、无 npm 依赖、无构建框架；建房 → 发链接 → 对方准备 → 房主开始 → 结算 → 再来一局。带人机（房主本机的虚拟客人，可以单人练习），带先后手的游戏在准备阶段可以交换先后手。

## Setup commands

- 安装依赖：**无**（不要 `npm install`）。
- 本地运行：`node tools/serve.mjs [端口]`（默认 5173）
- 重新打包：`node tools/build.mjs`（生成 `app.js` 和 `strategy-mqtt.js`）
- 测试：`node --test "tests/*.test.mjs"`

不改 `js/` 就不需要打包：`index.html` 直接引用已生成的 `app.js`。

### 重新打包需要两样不在仓库里的东西

- **esbuild**：`tools/build.mjs` 依次找 环境变量 `ESBUILD` → `../.cache/esbuild(.exe)` → `tools/.cache/esbuild(.exe)` → `PATH` 里的 `esbuild`。
- **mqtt 依赖**（只有打包 `strategy-mqtt.js` 需要）：放在 `../.cache/node_modules`，打包时通过 `NODE_PATH` 解析；缺了 mqtt 入口会打包失败。
- 两者都只放在仓库外的 `.cache/`，**不要放进站点目录**。

## Project layout

- `index.html` — 单页入口（query 路由 `?room=` / `?game=`），内联兼容垫片与启动守卫
- `css/` — `tokens.css` 设计变量、`layout.css`、`components.css`、`games.css`（各游戏样式分段）
- `js/main.js` — 大厅 / 房间 / 对局 / 结算视图与启动流程
- `js/core/` — `net.js`（trystero 房间封装）、`room.js`（准备/开始/结束/断线/交换先后手）、`bot.js`（人机：难度档、虚拟客人的本地用户状态）、`turn.js`（TURN 凭证与续期）、`netcheck.js`（网络自检）、`chat.js`（聊天与表情）、`gamekit.js`（画布适配、信息条、倒计时、fitBox）、`ui.js` `audio.js` `fx.js` `haptics.js` `art.js` `router.js` `storage.js`
- `art/` 和 `css/club.css` — 纸本插画与手机优先的大厅。
- `js/games/registry.js` — 游戏注册表（`matchTarget` / `hasBot` / `hasFirstMover` / `lobbyPanel` / `botLoadout` / `load`）
- `js/games/<id>/` — `logic.js` 纯逻辑（可单测，不碰 DOM）、`view.js` Canvas 绘制、`index.js` 挂载与联机动作、`bot.js` 人机 AI（只有带人机的游戏才有）
- `js/main.js` 里的顶栏可以拖动（`setupTopbarDrag`，位置记在 `topbarPos`）
- `js/strategy-mqtt.js` — MQTT 信令策略入口（按需加载）
- `vendor/trystero/` — 固定版本的联机库（trystero 0.27 + nostr/torrent/mqtt 策略 + `@noble/secp256k1`）
- `vendor/_dl/` — 上述库的下载包与解包目录（来源留档，不要改）
- `tests/` — `node --test` 单测（只测纯逻辑）
- `tools/` — `serve.mjs` 零依赖静态服务器、`build.mjs` 打包脚本
- `server/turn-worker.js` — Cloudflare Worker 参考实现（签发 TURN 凭证），不随站点部署
- `turn-config.js` — 站点独立配置脚本（用户自己维护，改完不需要打包）
- `app.js` / `strategy-mqtt.js` — 打包产物，**不要手改**

## 硬约束（改代码前必读）

- 不引入 npm 依赖、构建框架或新的打包器；不升级、不替换 `vendor/trystero/`（版本已固定，换了会破坏 `roles()` 房主权威和旧内核兼容）。
- 页面只加载一个 `app.js`（es2017 / iife / minify）。目标包含微信内置浏览器（安卓 X5 ≈ Chrome 86、iOS 为系统 WKWebView），**不要写依赖更新语法或新 API 的代码**；需要的能力由 `index.html` 里的垫片提供。
- 布局不要用 `aspect-ratio`、`inset`、`dvh`；统一用 `padding-top` 百分比 + `--app-h`（`window.innerHeight`）。棋盘类尺寸用 `gamekit.js` 的 `fitBox()` 按舞台实际宽高取小的一边。
- 对局中或已连上对端时，`peer-connect-failed` / `handshake-failed` / `decrypt-failed` / `peer-error` **只提示，不拆房间**（`room.js`）。
- 用户内容（聊天文字、表情、昵称）一律用 `ui.js` 的 `el()` 文本节点渲染；`innerHTML` 只用于自己的静态图标与封面（防 XSS）。
- 新增瞬时动作通道必须在 `js/core/net.js` 的 `ACTION_NAMES` 里登记。
- `turn-config.js` 里的地址与密钥由用户维护，不要替用户改。

## 多人协作：按文件所有权分工

同一时间一个文件只能有一个负责人；跨模块改动先声明再动手。

| 模块 | 文件 | 说明 |
| --- | --- | --- |
| 联机与房间 | `js/core/net.js` `room.js` `turn.js` `netcheck.js` | 改动影响所有游戏，单独一个人负责；`room.js` 还管准备阶段的交换先后手（`swapfirst`） |
| 人机 | `js/core/bot.js` + 各游戏 `js/games/<id>/bot.js` | 基础设施只有一份；新增人机只加自己游戏的 `bot.js` 并在 `registry.js` 标 `hasBot: true` |
| 视图与启动 | `js/main.js` `js/core/router.js` `storage.js` | 大厅 / 房间 / 结算、启动流程 |
| 聊天与表情 | `js/core/chat.js` + `css/games.css` 的 `.chat` 段 | 短语与表情表在文件顶部 |
| 对局部件 | `js/core/gamekit.js` `ui.js` `audio.js` `fx.js` `haptics.js` `art.js` | 公共能力，改动要向后兼容 |
| 五子棋 | `js/games/gomoku/*` + `tests/gomoku.test.mjs` | 含悔棋规则（每局 3 次、双方同意）和黑方禁手（`forbiddenReason`：长连 / 双四 / 双三，成五优先；禁手点在棋盘上标红叉） |
| 桌面冰球 | `js/games/airhockey/*` + `tests/airhockey.test.mjs` | 房主权威模拟 |
| 你画我猜 | `js/games/drawguess/*` + `tests/drawguess.test.mjs` | 答案只发给需要的一方 |
| 方块对战 | `js/games/blockbattle/*` + `tests/blockbattle.test.mjs` | 实时对战 + 垃圾行；人机自己维护一份棋盘，消行 / 顶出走 `garbage` / `topout` |
| 贪吃蛇对战 | `js/games/snake/*` + `tests/snake.test.mjs` | 房主权威模拟；客人发方向（`snakein`），房主广播地图（`snakestate`） |
| 记忆翻牌 | `js/games/memory/*` + `tests/memory.test.mjs` | 回合制、有先后手；牌面在权威状态里，客人发 `flip` |
| 黑白棋 | `js/games/reversi/*` + `tests/reversi.test.mjs` | 回合制、有先后手；夹子翻转、无落点自动跳过；客人发 `reversi`；样式在 `css/reversi.css` |
| 点格棋 | `js/games/dots/*` + `tests/dots.test.mjs` | 回合制、有先后手；补全格子后继续自己回合；客人发 `dots`；样式在 `css/dots.css` |
| 反应力抢答 | `js/games/react/*` + `tests/react.test.mjs` | 按房主时钟亮灯；每轮随机亮绿灯或炸弹（`kind`，`BOMB_CHANCE`）：绿灯先拍者 +1，炸弹先拍者 -1；亮灯后 `AUTO_NEXT_MS` 没人拍自动下一轮；客人发 `buzz`，房主判定先后 |
| 样式 | `css/*.css` | `games.css` 分段，各游戏只改自己那段 |
| 第三方 | `vendor/**` | 不要动 |
| 工具与部署辅助 | `tools/` `server/turn-worker.js` `package.json` | |

共享文件（`main.js`、`room.js`、`net.js`、`games.css`、`registry.js`）最容易冲突，改之前先确认没有别人在改。

## Code style

- 纯 ES 模块，无框架、无 TypeScript；2 空格缩进、单引号、句尾不加分号（跟随现有文件）。
- 逻辑与绘制分离：`logic.js` 不碰 DOM、`view.js` 只画、`index.js` 负责挂载和收发动作。
- 对局模块的 `onState(next)` 先确认状态是自己的（`next.t === '<游戏 id>'`）再处理：换游戏时上一局的模块可能还没拆，会收到新游戏的状态。
- 人机：`bot.js` = 纯逻辑（选点 / 选目标，可单测）+ 薄外壳（`update` / `onAction` / `destroy`），通过 `ctx.setBot` 登记、动作走 `ctx.botSend`（和真实对端同一个入口）。
- 先后手：有先后手的游戏在 `createInitial(ctx)` 里读 `ctx.room().first`，并在 `registry.js` 标 `hasFirstMover: true`。
- 注释和用户可见文案用中文。

## Testing instructions

- `node --test "tests/*.test.mjs"`（`node:test`，以当前测试输出为准）。
- 新增或修改规则必须补单测；提交前全部测试通过。
- 本机双端验证：同一浏览器开两个标签时，第二个标签的链接要加 `&identity=none`，否则会被当成房主。

## 仓库与协作

- 仓库：https://github.com/kkgttt/duo-games ，默认分支 `main`。
- 每个智能体 / 开发者从 `main` 开分支：`feat/<模块>-<简述>`、`fix/<模块>-<简述>`；改完开 PR 合并，**不要直接推 `main`**。
- 动手前先看上面「多人协作：按文件所有权分工」，确认要改的文件没有别人在改。
- `app.js` / `strategy-mqtt.js` 已入库（没有 esbuild 的人也能直接运行和部署），但**只有重新打包的人才改这两个文件**；PR 里如果带上它们，必须是 `node tools/build.mjs` 的产物。
- `.gitignore` 已排除 `.cache/`、`node_modules/`、`tools/.cache/`。

## 部署

- Cloudflare Pages 使用 HTTPS，正式网址为 `https://duo-games.xyz`。测试通过、PR 合并到 `main` 后自动发布，功能分支使用预览。
- 云端构建工具单独锁定在 `tools/pages/`。使用 README 中的 Pages 构建命令，产物取 `dist/`。本机开发可继续使用便携工具。
- 原 MiniMax 网站继续服务旧链接。需要独立更新该站时使用原节点 `470761308594374`。

## Security

- 仓库里没有密钥。`turn-config.js` 里的 `window.__duoTurnKey`（若启用）是公开请求头，不是秘密。
- `server/turn-worker.js` 用到的 Cloudflare 密钥必须放进 Worker secret（`wrangler secret put`），不要写进代码。
- 不要把 `.cache/`（esbuild 二进制、`node_modules`）放进站点目录或提交。
