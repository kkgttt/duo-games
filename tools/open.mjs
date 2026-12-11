// Windows 便携启动入口。已有桌游馆时复用它，其他端口占用时寻找下一个端口。
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'

async function status(url) {
  try {
    const response = await fetch(url, {signal: AbortSignal.timeout(700)})
    return (await response.text()).includes('<title>双人桌游馆</title>') ? 'club' : 'busy'
  } catch (error) {
    return error.cause?.code === 'ECONNREFUSED' ? 'free' : 'busy'
  }
}

const first = Number(process.argv[2]) || 5173
let opened = false
for (let port = first; port < first + 12; port++) {
  const url = 'http://localhost:' + port + '/'
  const found = await status(url)
  if (found === 'busy') continue
  if (found === 'free') {
    const server = spawn(
      process.execPath,
      [fileURLToPath(new URL('./serve.mjs', import.meta.url)), String(port)],
      {stdio: 'inherit'}
    )
    let ready = false
    for (let i = 0; i < 30 && server.exitCode === null; i++) {
      await delay(160)
      if ((await status(url)) === 'club') {
        ready = true
        break
      }
    }
    if (!ready) {
      server.kill()
      continue
    }
  }
  console.log('双人桌游馆  ' + url)
  if (process.platform === 'win32') {
    const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {
      stdio: 'ignore',
      windowsHide: true,
      detached: true
    })
    browser.on('error', () => console.log('请在浏览器打开上面的地址。'))
    browser.unref()
  }
  opened = true
  break
}
if (!opened) {
  console.error('预览端口均被占用，请指定其他端口。')
  process.exitCode = 1
}
