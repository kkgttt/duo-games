// Cloudflare Worker：为前端签发短期 TURN 凭证（Cloudflare Realtime / Calls TURN）。
//
// 为什么需要它：TURN 凭证不能长期写在前端页面里（页面公开，别人能抄走用你的额度）。
// 正确做法是密钥留在服务端，浏览器每次来要一个短期凭证（本文件取 Cloudflare 允许的上限 48 小时）。
//
// 部署步骤（需要 Cloudflare 账号，Realtime TURN 有免费额度）：
//   1) 创建 TURN Key（任选其一）：
//      - 控制台：Cloudflare Dashboard → Calls / Realtime → TURN → 新建，拿到 Key ID 和 Secret
//      - 或命令行：npx cf realtime turn keys create --name duo-games
//        输出里的 uid 就是 TURN_KEY_ID，secret 就是 TURN_KEY_API_TOKEN（只显示一次，记得保存）
//   2) 新建 Worker（npx wrangler init turn-worker），把本文件内容覆盖到 src/index.js
//   3) 设置密钥（不要写进代码）：
//        npx wrangler secret put TURN_KEY_ID
//        npx wrangler secret put TURN_KEY_API_TOKEN
//   4) 部署：npx wrangler deploy
//   5) 把 https://<你的worker>.workers.dev/turn 填到站点根目录的 turn-config.js：
//        window.__duoTurnEndpoint = 'https://<你的worker>.workers.dev/turn'
//
// 注意：Cloudflare TURN 没有中国大陆节点，国内访问可能很慢或连不上；
// 如果主要在国内用，建议在国内能访问的服务器上自建 coturn，再走「方式一」写静态凭证。

const SITE_ORIGINS = new Set(['https://duo-games.xyz', 'https://vzw4wcndjtwuu.space.mcode.cn'])
const PREVIEW_ORIGIN = 'https://preview.kkgttt-duo-games.pages.dev'
const TURN_KEY_HEADER = 'x-duo-turn-key'

// 凭证有效期：Cloudflare 上限 48 小时。
// 取上限是为了「一局玩几小时」不会撞上凭证过期——已经建立的中继分配在凭证到期时会被断开，
// 续期只能保证之后的连接协商用新凭证，救不了已经连上的那一条。
const TTL_SECONDS = 48 * 3600

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname !== '/turn') return new Response('not found', {status: 404})

    const origin = request.headers.get('origin')
    const cors = {
      vary: 'Origin',
      'access-control-allow-methods': 'GET, OPTIONS',
      // 浏览器带自定义请求头（X-Duo-Turn-Key）会先发 OPTIONS 预检，
      // 这里必须放行这个头，否则预检失败、真正的请求根本发不出去。
      'access-control-allow-headers': `content-type, ${TURN_KEY_HEADER}`,
      'cache-control': 'no-store'
    }

    if (origin !== null) {
      if (!SITE_ORIGINS.has(origin) && origin !== (env.DUO_PREVIEW_ORIGIN || PREVIEW_ORIGIN)) {
        return Response.json({error: 'origin not allowed'}, {status: 403, headers: cors})
      }
      cors['access-control-allow-origin'] = origin
    }
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors})

    // 防护：没带正确密钥头的请求直接拒绝。
    // 上线顺序很重要：
    //   1) 先部署「只放行预检、不拒绝」的这一版（不设 DUO_TURN_KEY 就是这样）；
    //   2) 等前端带上请求头并发布后，再 npx wrangler secret put DUO_TURN_KEY 启用拒绝。
    // 密钥放在 Worker 的 secret 里，不要写进代码。
    if (env.DUO_TURN_KEY) {
      const got = request.headers.get(TURN_KEY_HEADER)
      if (got !== env.DUO_TURN_KEY) {
        return Response.json({error: 'forbidden'}, {status: 403, headers: cors})
      }
    }

    if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) {
      return Response.json({error: 'missing TURN_KEY_ID / TURN_KEY_API_TOKEN'}, {status: 500, headers: cors})
    }

    // 官方文档里两个端点名都出现过，先试新的，404 再退回旧的
    const endpoints = ['generate-ice-servers', 'generate']
    let lastStatus = 0

    for (const name of endpoints) {
      const res = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/${name}`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`,
            'content-type': 'application/json'
          },
          body: JSON.stringify({ttl: TTL_SECONDS})
        }
      )
      lastStatus = res.status
      if (!res.ok) continue

      const data = await res.json()
      const servers = (data.iceServers || []).map((server) => ({
        ...server,
        // 浏览器会静默屏蔽 53 端口，过滤掉免得白等
        urls: (Array.isArray(server.urls) ? server.urls : [server.urls]).filter((u) => !/:53(\?|$)/.test(u))
      }))
      // Cloudflare 签发的用户名是不带时间戳的随机串，前端没法自己看出过期时间，
      // 所以这里把过期时间一起返回，前端据此提前续期。
      return Response.json({iceServers: servers, expiresAt: Date.now() + TTL_SECONDS * 1000}, {headers: cors})
    }

    return Response.json({error: 'failed to generate TURN credentials', status: lastStatus}, {status: 502, headers: cors})
  }
}
