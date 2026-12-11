# 双人桌游馆（duo-games）

一个**纯静态、免注册、手机优先**的双人小游戏合集：选游戏 → 创建房间 → 把链接发给朋友 → 对方点「准备」→ 房主点「开始」→ 两人进入同一局。

- 现有 11 款游戏：星桥搭档（双人合作）、纸上投环（轮流投掷）、五子棋（回合制）、黑白棋（回合制）、点格棋（回合制）、桌面冰球（实时物理）、你画我猜（创意）、方块对战（实时对战）、贪吃蛇对战（实时）、记忆翻牌（回合制）、反应力抢答（反应）
- 联机：静态网站 + WebRTC 点对点，信令走公共 Nostr 中继，**零后端**
- 房主权威：`trystero` 的 `roles()` 插件让房主成为可验证的唯一权威写者，客人无法伪造棋盘 / 比分 / 开始指令
- 人机：一个人也能玩——房主可以加一个「虚拟客人」占客人座位，大厅另有「单人练习」入口（见下文「人机」）
- 先后手：带先后手的游戏（五子棋、黑白棋、点格棋、记忆翻牌、你画我猜）在准备阶段可以交换先后手，一人提出、双方同意（见下文「交换先后手」）
- 顶栏：房间里的那条「游戏名 · 第几局」可以按住拖到任意位置（位置记在本地），双击归位；拖过之后它变成悬浮的一条，不再占页面高度。手机横屏时顶栏、连接条和信息条会自动压到最薄、半透明，尽量不挡舞台
- 画面：暖纸色大厅、原创手绘风封面、Canvas 2D 与 WebAudio 合成音效

## 两款新游戏

**星桥搭档**由房主转动太阳桥片，客人转动月亮桥片。点一次顺时针转 90°，入口到灯塔连通即过关。每张星图的步数由两人共用，失败可以原图重试。单人练习时人机负责月亮桥片。

**纸上投环**每人向相同的五组目标各投一次。按下锁定方向，按住蓄力，松手出环。同分平局；触控取消不会出环。键盘可在按钮上按住空格或回车。

## 本地运行

需要 Node.js（任意较新版本，无需 npm）。

```bash
node tools/serve.mjs        # 默认 http://localhost:5173/
node tools/serve.mjs 8080   # 指定端口
```

### 改完代码要重新打包

页面加载的是打包后的单文件 `app.js`（把 `js/` 和 `vendor/trystero/` 打在一起）：

```bash
node tools/build.mjs        # 生成 app.js 和 strategy-mqtt.js
```

`tools/build.mjs` 会依次找 esbuild：环境变量 `ESBUILD` → 工作区根目录 `.cache/esbuild.exe` → `tools/.cache/esbuild.exe` → PATH 里的 `esbuild`。打包目标为 es2017（语法降到旧内核也能解析），BigInt 字面量保留（需要 Chrome 67+ / iOS 14+）。

MQTT 信令策略用到的 `mqtt` 库放在工作区根目录 `.cache/node_modules`（不进站点目录），打包时通过 `NODE_PATH` 解析；它被打成单独的 `strategy-mqtt.js`，只有轮到 MQTT 时才由浏览器动态加载。


### 本机双人自测

同一浏览器 profile 的多个标签会共享同一个身份，**必须用无痕窗口**，或者在链接后加 `&identity=none`（临时身份）：

1. 正常窗口：输入昵称 → 点一个游戏 → 复制邀请链接
2. 无痕窗口（或 `链接 + &identity=none`）：打开邀请链接 → 点「我准备好了」
3. 房主点「开始游戏」

## 测试

```bash
node --test "tests/*.test.mjs"
```

纯逻辑单测（胜负判定、物理、消行 / 垃圾行、猜词判定与计分），不依赖浏览器。

## 部署

正式站点使用 `https://duo-games.xyz`。Cloudflare Pages 连接 GitHub 仓库 `kkgttt/duo-games`，使用同一账号下的域名。生产分支为 `main`，功能分支自动生成预览。长期保留的 `preview` 分支使用固定地址 `https://preview.kkgttt-duo-games.pages.dev` 验证跨网联机。

Pages 项目名为 `kkgttt-duo-games`，构建根目录为仓库根，产物目录为 `dist`。Node 版本由 `.node-version` 指定。构建命令如下。

```sh
npm ci --prefix tools/pages --no-audit --no-fund && npm run pages:build
```

这条命令先检查全部测试，再编译两个浏览器脚本，最后把网页、样式、插画和公开联机配置放进 `dist/`。域名与 HTTPS 首次绑定后，在 Cloudflare 的 Single Redirects 中使用 `tools/pages/www-redirect.json` 的规则，将 www 以 301 转到根域，并保留原路径及房间参数。域名自动续费在域名注册商处查看。

既有 TURN Worker 使用 `server/turn-worker.js`，保留已部署的密钥与绑定。两个 TURN 入口共用正式站、原 MiniMax 站和固定预览站的允许来源。若 Cloudflare 分配的项目名称有变化，可通过 Worker 变量 `DUO_PREVIEW_ORIGIN` 指定完整的固定预览来源。上线验收时分别验证直连与 TURN 中继，在 `www` 的房间链接核对跳转后的房间号。生产版本可在 Pages 的 Deployments 中回退。

注意事项：

- 不要改动 `vendor/trystero/`（已固定 trystero 0.27.0 + `@trystero-p2p/nostr` 0.27.0 + `@trystero-p2p/core` 0.27.0 + `@noble/secp256k1` 3.2.0）
- `app.js` 已把这些库打包进去，不要替换成 CDN 链接，也不要手改 `app.js`（改 `js/` 后重新打包）
- `appId` 取自 `location.hostname`，换域名后房间不会和旧域名串在一起

## 目录结构

```
index.html            单页入口（query 路由：?room=… / ?game=…）
css/                  tokens / layout / components / games
js/
  main.js             大厅、房间、结算视图与启动流程
  core/
    net.js            trystero 房间封装（状态、事件、错误、ping）
    room.js           房间会话：准备 / 开始 / 结束 / 再来一局 / 断线处理 / 交换先后手
    bot.js            人机（虚拟客人）：难度档、本地用户状态仓库
    gamekit.js        画布适配、rAF 循环、信息条、倒计时
    audio.js fx.js haptics.js ui.js router.js storage.js art.js
  games/
    registry.js       游戏注册表（matchTarget / hasBot / hasFirstMover）
    gomoku/ reversi/ dots/ airhockey/ drawguess/ blockbattle/ snake/ memory/ react/ starbridge/ rings/
      logic.js        纯逻辑（可单测）
      view.js         Canvas 绘制
      index.js        模块入口：createInitial + mount
      bot.js          人机 AI（只有带人机的游戏才有）
vendor/trystero/      固定版本的联机库（MIT）
tools/serve.mjs       零依赖静态服务器
tests/                node --test 单测
```

## 数据分工

| 数据 | 载体 | 谁能写 |
| --- | --- | --- |
| 昵称 / 头像 / 准备状态 | `makeUserState('profile')` | 本人 |
| 房间阶段 / 游戏 / 比分 / 回合 / 先后手 `first` | `makeState('room')` | 房主 |
| 权威对局状态（棋盘、题面掩码、比分） | `makeState('game')` | 房主 |
| 自己的棋盘快照、球拍位置 | `makeUserState('board' / 'paddle')` | 本人 |
| 落子、笔画、垃圾行、猜词、球状态、表情 | `makeAction` | 按需限制 |
| 你画我猜的答案 | `makeAction('word')` + `{target}` | 房主只发给画手 |
| 交换先后手的请求 / 答复 | `makeAction('swapfirst')` | 双方 |
| 人机的动作 / 用户状态 | `ctx.botSend` / 本地 `createBotStore` | 人机（只在房主本机，不走网络） |

## 兼容性（微信内置浏览器等旧内核）

针对微信内置浏览器（安卓 X5 内核约 Chrome/86、iOS 为系统 WKWebView）做了这些处理：

- **单文件脚本**：页面只加载一个 `app.js`（`node tools/build.mjs` 把 `js/` 与 `vendor/trystero/` 打在一起，语法降到 es2017），不再有 40 多个模块请求，也不再依赖 import map
- **兼容垫片**：`index.html` 顶部内联了一段经典脚本，补上 `Promise.withResolvers`、`crypto.randomUUID`、`Object.hasOwn`、`Array.prototype.toSorted`、`String.prototype.replaceAll`、`Array.prototype.at`
- **启动守卫**：应用 12 秒内没跑起来（或能力缺失）时，页面会显示「这里打不开游戏」，列出缺少的能力、给出「在浏览器中打开」的指引、可复制的链接，以及一段诊断信息（UA / 缺失 API / 报错），而不是白屏
- **布局不依赖新特性**：去掉了 `aspect-ratio`、`inset`、`dvh`，改用 `padding-top` 百分比与 `window.innerHeight`（`--app-h`）
- **history API 容错**：改地址一律 `try/catch`，并把房间号记到 `sessionStorage`，刷新后即使地址没变也能回到房间

仍然可能连不上的情况：部分机型的微信内置浏览器对 WebRTC 支持有限，这种情况下页面会明确提示，请点右上角「在浏览器中打开」。

## 连接状态与排查

客人打开链接后会看到分阶段的状态，而不是一直转圈：

| 阶段 | 含义 |
| --- | --- |
| 正在加入房间 / 还在找房主 | 还没通过中继找到房主（下方会显示当前正在尝试的连接方式） |
| 已连上房主，正在同步房间信息 | WebRTC 已连通，正在向房主要房间状态（会自动发 `resync`） |
| 没有找到房主（带「重试」「回大厅」） | 20 秒还没找到人：确认房主页面还开着，或换网络后重试 |

房主在客人连上的瞬间会重发一次房间与对局状态；客人也可以点「重试」重新加入（每个房间自动重试一次）。

## TURN 中继（两台设备打不通时用）

点对点直连在严格 NAT / 校园网 / 企业防火墙 / 部分内置浏览器下会失败，这时需要 TURN 中继转发。配置写在站点根目录的 `turn-config.js`（独立脚本，改完不需要重新打包，只要重新发布）。

### 方式一：自建 coturn（固定账号密码，最稳）

在**一台有公网 IP 的服务器**上跑 coturn，然后把账号密码写进 `turn-config.js`。这样浏览器不用联网取凭证，任何网络都能用。

**1. 安装**

```bash
# Ubuntu / Debian
sudo apt update && sudo apt install -y coturn
# 或 Docker（用 host 网络，配置文件挂进去）
# docker run -d --name coturn --network=host -v /etc/turnserver.conf:/etc/coturn/turnserver.conf coturn/coturn
```

**2. 配置 `/etc/turnserver.conf`**

```
listening-port=3478
tls-listening-port=5349

fingerprint
lt-cred-mech
user=duo:换成你自己的强密码
realm=turn.你的域名.com

# 服务器有独立公网 IP：
external-ip=你的公网IP
# 如果在 NAT 后面（很多云主机）：external-ip=公网IP/内网IP

# 中继端口范围（开防火墙时要一起放行）
min-port=50000
max-port=50100

no-multicast-peers
no-loopback-peers
# 禁止把中继指向内网，避免被拿来打内网
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255

# TLS（可选，建议；需要域名 + 证书）
cert=/etc/letsencrypt/live/turn.你的域名.com/fullchain.pem
pkey=/etc/letsencrypt/live/turn.你的域名.com/privkey.pem
no-tlsv1
no-tlsv1_1

# 简单限流（可选）
user-quota=12
total-quota=120
```

**3. 放行防火墙 / 安全组**

- UDP 3478、TCP 3478（信令与 UDP 中继）
- TCP 5349（TLS 中继）
- UDP 50000–50100（中继端口范围，必须放行，否则连上 TURN 也传不了数据）

**4. 启动并自测**

```bash
sudo systemctl enable --now coturn
# 服务器上自测（把域名/账号密码换成自己的）
turnutils_uclient -u duo -w 换成你自己的强密码 turn.你的域名.com
```

**5. 填 `turn-config.js`**

```js
window.__duoTurn = [
  {
    urls: [
      'turn:turn.你的域名.com:3478?transport=udp',
      'turn:turn.你的域名.com:3478?transport=tcp',
      'turns:turn.你的域名.com:5349?transport=tcp'
    ],
    username: 'duo',
    credential: '换成你自己的强密码'
  }
]
```

没有域名 / 不想配证书时，可以直接用 IP 并去掉 `turns` 那一行：`turn:1.2.3.4:3478?transport=udp` 和 `turn:1.2.3.4:3478?transport=tcp`。

**6. 验证**：打开站点点「网络自检」，TURN 那一行应显示「可用」；两台设备连上后，连接条会显示「经中继」。

注意事项：

- 账号密码会出现在公开页面的源码里，请用专门的账号和强密码，并保留上面的端口范围限制与 `denied-peer-ip`。
- 服务器在国内的话，域名解析通常需要备案；先用 IP 也能跑（只是没有 TLS）。
- 手机流量下 UDP 3478 有时会被拦，所以配置里同时给了 TCP 和 TLS。

### 方式二：短期凭证接口（凭证不暴露在页面里）

用 `server/turn-worker.js` 部署一个 Cloudflare Worker（步骤写在文件头），然后：

```js
window.__duoTurnEndpoint = 'https://your-worker.workers.dev/turn'
// 一个接口访问不到时按顺序试下一个
window.__duoTurnEndpoints = ['https://turn.你的域名.com/turn']
```

注意：`workers.dev` 在国内很多网络里会超时；只要配了方式一的静态凭证，就会优先用静态凭证。


## 对局内聊天与小表情

对局中右上角有一个 💬 悬浮按钮，点开是聊天面板：

- **常驻短语**（`js/core/chat.js` 的 `PHRASES`）：催一下 / 鼓励 / 调侃 / 闲聊 四组，点一下直接发
- **小表情**（`EMOTES`）：摸头、哭泣、大笑、生气、点赞、惊讶、困了、得意、害羞、加油、疑问、拜拜
- **输入框**：也可以自己打字（最多 60 字）

面板关着的时候，对方发来的文字会在顶部冒一个气泡、表情会弹一个大图标，按钮上累计未读数；打开面板后清零。消息走 `makeAction('chat' / 'emote')`，不进对局状态，不影响胜负。

## 五子棋悔棋

每人每局 3 次，需双方同意：

- 只能撤回**自己刚下的那一手**，所以轮到自己下的时候不能悔（会提示原因）
- 点「悔棋（剩 N 次）」→ 对方弹窗选「同意 / 拒绝」→ 同意后由房主统一执行，棋盘、轮次一起回退
- 次数用完、对局结束后按钮不可用

规则在 `js/games/gomoku/logic.js`（`UNDO_LIMIT`、`canUndo`、`applyUndo`），有单测覆盖。

## 五子棋禁手（黑方）

为了让先手不至于必胜，五子棋按「禁手」规则下：**黑方（先手）不能下出长连、双四、双三**；白方没有限制。

- **长连**：一步之后连成六子或更多——黑方不能下（也不算赢）；白方连五子以上都算赢。
- **双四**：一步之后同时造出两个「四」（再补一子就成五）。
- **双三**：一步之后同时造出两个「活三」（补一子就变成两端都空的四）。
- **成五优先**：一步棋如果同时成五，就不算禁手，直接获胜。
- 禁手点在轮到黑方时会在棋盘上标成小红叉；硬要下会提示原因，棋子不会落下。人机执黑时也不会选禁手点。

规则在 `js/games/gomoku/logic.js` 的 `forbiddenReason`（`applyMove` 里对黑方调用），有单测覆盖。

## 黑白棋 / 点格棋（回合制博弈）

**黑白棋**（翻转棋）

- 8×8 棋盘，开局中心四子交叉。落子必须能在 8 个方向之一夹住对方的棋子，被夹住的全部翻成自己的颜色；夹不住就不能下。
- 轮到自己但没有合法落点时自动跳过；双方都没有落点时本局结束，棋子多的一方获胜，一样多算平局。
- 轮到自己时，棋盘上会标出所有能下的点。先手执黑，准备阶段可以交换先后手。
- 联机：客人发落子（`reversi`），房主统一改状态。带人机（普通档只看一步、带随机性；困难档会多算一层）。

**点格棋**

- 6×6 个点、25 个格子。轮流连一条相邻两点之间的边；连完如果正好补全格子，格子归自己并且**再连一条**。
- 边全部连完时结束，格子多的一方获胜，一样多算平局。
- 联机：客人发连边（`dots`），房主统一改状态。带人机（普通档会补格、偶尔送格子；困难档会数着链子长度送最少的）。

规则在 `js/games/reversi/logic.js` 和 `js/games/dots/logic.js`，都有单测覆盖。

## 贪吃蛇对战 / 记忆翻牌 / 反应力抢答

**贪吃蛇对战**（实时，房主权威）

- 两条蛇共用一张 21×21 的图，各 3 节出生、同时移动；撞墙、撞自己、撞对方都算输，两颗头撞进同一格算平局。
- 吃食物变长并加速（170ms 一格，最快 100ms）；一局最长 90 秒，到时比长度。
- 操作：屏幕上的十字方向键、键盘方向键 / WASD、在棋盘上滑动。带人机。
- 联机：客人发方向（`snakein`），房主每步广播一次整张地图（`snakestate`）。

**记忆翻牌**（回合制，有先后手）

- 4×4 共 8 对牌。轮到自己翻两张：图案一样就收走、得 1 分并继续翻；不一样就换对方。
- 没配上的那一对会一直亮着，直到下一个人翻牌时才盖回去——不用计时器，两边都有时间记。
- 牌翻完后配对多的人赢，一样多算平局。带人机（普通档会忘牌，困难档记得牢）。
- 联机：客人发翻牌请求（`flip`），房主统一改状态。准备阶段可以交换先后手。

**反应力抢答**（先到先得，带炸弹）

- 每一轮先等一段随机时间（1.2–3.5 秒），然后亮灯——亮出来的可能是**绿灯**，也可能是**炸弹**（约三成）：
  - 绿灯：第一个拍的人得 1 分。
  - 炸弹：第一个拍的人**扣 1 分**（可以扣成负数），按钮上会炸一下（碎片 + 闪光 + 震动）。看到炸弹要忍住。
- 亮灯后 2.5 秒都没人拍，这一轮作废，自动进入下一轮。
- 灯没亮就拍算抢跑，扣 1 分（最低 0 分）并重新开始这一轮的等待。先得 5 分的人赢下这一局。
- 两端都按房主时钟判断「现在是不是亮了」，所以会同一瞬间变色；刚分出胜负的 0.6 秒内后到的拍子直接忽略，不会被误判成抢跑。
- 联机：客人拍一下（`buzz`），由房主判定先后。带人机（普通档偶尔抢跑、看到炸弹有 20% 概率还是拍；困难档反应更快、只有 6% 会拍错）。

## 人机（单人练习）
一个人也能玩：人机是**房主端本地生成的一个虚拟客人**，占客人座位、自动准备，它的动作走和真实对端一样的入口，所以联机层和对局逻辑都不用改。

- **大厅「单人练习」**：把模式切到「单人练习」再选游戏，进房间时自动带上人机。
- **房间里添加**：房主在准备阶段点「🤖 添加人机」。真人朋友进来时人机自动让位。
- **难度**：「普通 / 困难」两档（`js/core/bot.js` 的 `BOT_LEVELS`），在房间准备阶段切换。
- **支持哪些游戏**：看 `js/games/registry.js` 里的 `hasBot`。现在 9 款游戏里 8 款有人机（你画我猜还没有）。
- **AI 在哪**：各游戏自己的 `js/games/<id>/bot.js`，纯逻辑选点 / 选目标 + 一个很薄的外壳（想一下再出手）。

对局模块通过 `ctx` 用到的人机接口：

| 接口 | 作用 |
| --- | --- |
| `ctx.bot` | 当前人机 `{id, level}`；没有人机时为 `null` |
| `ctx.setBot(brain)` | 登记这款游戏的 AI（需要提供 `update()` / `onAction()` / `destroy()`） |
| `ctx.botSend(name, data)` | 人机发动作，和真实对端走同一个 `handleAction` 入口 |
| `ctx.botUserState(namespace, value)` | 人机写自己的「用户状态」（球拍位置等），游戏照常从 `ctx.userState().get(botId)` 读 |

人机在本机，没有网络延迟（连接条显示 0ms）。

## 交换先后手

带先后手的游戏（`registry.js` 里 `hasFirstMover: true`：五子棋、黑白棋、点格棋、记忆翻牌、你画我猜）在**准备阶段**会显示「⇄ 交换先后手」：

- 一人提出 → 对方弹窗选「同意 / 拒绝」 → 同意后由**房主统一执行**，把房间状态里的 `first` 在 `host` / `guest` 之间翻转
- 拒绝就什么都不变；只有准备阶段能换，开局后按钮不显示
- 对局模块在 `createInitial(ctx)` 里读 `ctx.room().first` 决定这一局谁先手
- 走 `makeAction('swapfirst')`（请求 / 答复），不改对局状态
- 房间里只有人机时不用问，人机直接同意

相关代码：`js/core/room.js`（`firstMover` / `canSwapFirst` / `requestSwapFirst` / `onSwapFirst` / `applySwapFirst`）、`js/main.js`（准备阶段按钮与座位上的「先手 / 后手」标记）。

## TURN 凭证自动续期

短期凭证接口（方式二）签发的凭证会过期。**Cloudflare 签发的用户名是 64 位随机串，不带时间戳**，前端自己看不出过期时间，所以过期时间按下面的顺序取：

1. 接口响应里的 `expiresAt`（毫秒时间戳）或 `ttl`（秒）——`server/turn-worker.js` 会带上 `expiresAt`；
2. 用户名里的时间戳前缀（`1738035200:user` 这种，部分 TURN 服务会用）；
3. 都看不出来就按「取到后满 40 分钟」重取。

房间每 60 秒检查一次：

- 距离过期不足 10 分钟（或看不出过期时间时满 40 分钟）就重新请求一次接口，把新凭证写进**已有连接**的配置（`setConfiguration`），不影响当前连接
- 房主续期成功后会把新凭证和过期时间通过 `turnshare` 发给客人；邀请链接里的 `turn=` 也带过期时间，客人不用自己访问接口
- 续期失败（接口访问不到等）时**保留旧凭证**，旧凭证在过期前仍然可用，不会因为一次失败把中继弄丢；隔 5 分钟再试
- 固定账号密码（方式一）没有过期时间，不参与续期

注意：**续期只影响之后的连接协商**。已经建立的中继分配在凭证到期时仍会被 Cloudflare 断开，所以 Worker 申请的是 Cloudflare 允许的上限 48 小时（`TTL_SECONDS`），正常玩几小时不会撞上。

相关代码：`js/core/turn.js`（`turnExpiryOf` / `turnRenewDue` / `maybeRenewTurn` / `applyTurnToRoom`）、`js/core/room.js`（`tickTurn`）。

## 多路信令（提高「找到房主」的概率）

国内移动网络下公共 Nostr 中继经常连不上，所以准备了三套公共中继，按 12 秒一个时间片轮换：

| 策略 | 说明 |
| --- | --- |
| `nostr` | trystero 默认的公共 Nostr 中继池 |
| `torrent` | 公共 BitTorrent trackers（WebSocket） |
| `mqtt` | 公共 MQTT broker（按需加载 `strategy-mqtt.js`） |

- 两端都按各自的时钟计算同一个时间片，所以即使房主和客人不是同时进房间，也会在同一个时间片里用同一种中继。
- 已经连上对端后就不再切换；连上却迟迟拿不到房间状态时，会先向房主要一次，超过 10 秒再换下一种。
- 某一种中继全部连不上（`relay-failed`）时，立刻换下一种，不等时间片。
- 排查时可以在链接后加 `&strategy=nostr|torrent|mqtt` 固定只用一种。

注意：多路信令只解决「找到对方」。如果两台设备之间的网络确实打不通（严格 NAT / 防火墙 / 微信内置浏览器限制 WebRTC），还需要 TURN 中继或自建转发服务器。

## 已知限制

- **连通率**：默认只用 STUN，约 10–15% 的网络（严格企业防火墙、校园网、运营商 CGNAT、部分 VPN）无法直连，这时需要 TURN 中继（见上文「TURN 中继」）。双方换网络（如手机热点）通常也能解决。
- **房主关闭页面 = 房间结束**（v1 不做房主转移）。
- **切到后台会暂停**：对局中请保持页面在前台；实时游戏在后台会停住。
- **断线 / 刷新 = 本局作废**，回到准备阶段，累计比分保留。
- **隐藏信息不是密码学保证**：答案只发给需要的一方，但对手仍可在浏览器里开调试工具查看——适合朋友之间玩。记忆翻牌的牌面也一样（在房主的权威状态里，对手开调试工具能看到）。
- 你画我猜每局 2 个回合（两人各画一次）；先赢 2 局者胜（可在 `registry.js` 里调 `matchTarget`）。
- v1 没有房间二维码、房间密码、语音、观战、账号与排行榜。

## 第三方许可

- [trystero](https://github.com/dmotz/trystero) 0.27.0 — MIT（`vendor/trystero/LICENSE`）
- [@noble/secp256k1](https://github.com/paulmillr/noble-secp256k1) 3.2.0 — MIT（`vendor/trystero/LICENSE-noble-secp256k1`）
