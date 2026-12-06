/*
 * TURN 中继配置（可选）。填好之后告诉我，我重新发布即可——这个文件是独立脚本，不需要重新打包。
 *
 * ── 方式一：静态凭证（自建 coturn，最稳）──────────────────────────────
 * 浏览器不用联网取凭证，任何网络都能用。账号密码会出现在页面源码里，
 * 请用专门的账号和强密码（coturn 侧保留端口范围限制和 denied-peer-ip）。
 *
 * window.__duoTurn = [
 *   {
 *     urls: [
 *       'turn:turn.你的域名.com:3478?transport=udp',
 *       'turn:turn.你的域名.com:3478?transport=tcp',
 *       'turns:turn.你的域名.com:5349?transport=tcp'
 *     ],
 *     username: 'duo',
 *     credential: '换成你自己的强密码'
 *   }
 * ]
 *
 * 没有域名 / 不配证书时，用 IP 并去掉 turns 那一行。
 * 完整部署步骤见 README.md 的「TURN 中继」一节。
 *
 * ── 方式二：短期凭证接口（推荐，凭证不暴露在页面里）────────────────────
 * 指向一个返回 {iceServers:[{urls, username, credential}]} 的接口，
 * 例如 server/turn-worker.js（Cloudflare Worker，现场签发 1 小时有效的凭证）。
 *
 * window.__duoTurnEndpoint = 'https://your-worker.workers.dev/turn'
 *
 * 如果一个接口在某些网络里访问不到（比如 workers.dev 在国内经常超时），
 * 可以多配几个备选，按顺序尝试：
 *
 * window.__duoTurnEndpoints = [
 *   'https://turn.your-domain.com/turn',
 *   'https://your-worker.workers.dev/turn'
 * ]
 */

window.__duoTurn = window.__duoTurn || []
// Cloudflare Worker 现场签发 TURN 凭证（密钥不暴露在页面里）
// 走自己的域名：workers.dev 在国内经常被拦，自定义域名不受影响
window.__duoTurnEndpoint = 'https://turn.duo-games.xyz/turn'
// 备选：自定义域名访问不到时再试旧的 workers.dev 地址（国内多半超时，境外网络可用）
window.__duoTurnEndpoints = ['https://duo-turn.kkgt182.workers.dev/turn']
// 凭证接口的防护请求头（暂时没启用）：把下面这行取消注释并填上值，前端每次请求 /turn 就会带上
// X-Duo-Turn-Key；Worker 侧要先在预检里放行这个头，再设 DUO_TURN_KEY secret 启用拒绝。
// window.__duoTurnKey = '在这里填密钥'
