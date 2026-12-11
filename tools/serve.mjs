// 零依赖静态文件服务器（本地开发用）。
// 用法：node tools/serve.mjs [port]
import {createServer} from 'node:http'
import {attachPreviewRelay} from './preview-relay.mjs'
import {readFile, stat} from 'node:fs/promises'
import {extname, join, normalize, resolve, sep} from 'node:path'
import {fileURLToPath} from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const port = Number(process.argv[2] || process.env.PORT || 5173)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
    let rel = decodeURIComponent(url.pathname)
    if (rel.split(/[\\/]/).some(part => part.startsWith('.'))) {
      res.writeHead(404).end('not found')
      return
    }
    if (rel.endsWith('/')) rel += 'index.html'
    const file = normalize(join(root, rel))
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403).end('forbidden')
      return
    }
    const info = await stat(file)
    if (info.isDirectory()) {
      res.writeHead(302, {location: url.pathname + '/'}).end()
      return
    }
    let body = await readFile(file)
    if (previewRelay && rel === '/index.html') {
      body = body.toString('utf8').replace('<head>', '<head><script>window.__duoPreviewRelay = true</script>')
    }
    res.writeHead(200, {
      'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-store'
    })
    res.end(body)
  } catch {
    res.writeHead(404, {'content-type': 'text/plain; charset=utf-8'}).end('not found')
  }
})

const previewRelay = attachPreviewRelay(server)
server.listen(port, () => {
  console.log(`双人桌游馆已启动： http://localhost:${port}/`)
  console.log('两人联机自测：正常窗口建房 + 无痕窗口打开邀请链接（或在链接后加 &identity=none）')
})
