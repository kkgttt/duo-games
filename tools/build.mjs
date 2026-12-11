// 打包：把 js/main.js 及其依赖（含 vendor/trystero）打成一个经典脚本 app.js。
//
// 为什么需要：微信内置浏览器等旧内核对 ES 模块 + import map 支持差，而且 40 多个模块文件
// 在手机网络上要一个个请求，很容易超时。打成一个脚本后只有 1 个请求，语法也统一降到 es2017。
//
// 用法：node tools/build.mjs
// esbuild 来源：环境变量 ESBUILD > ../.cache/esbuild(.exe)（工作区根目录的缓存）> tools/.cache/esbuild(.exe) > PATH 里的 esbuild
import {spawnSync} from 'node:child_process'
import {existsSync, statSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const output = process.argv[2] ? resolve(process.argv[2]) : root

const candidates = [
  process.env.ESBUILD,
  resolve(root, '..', '.cache', 'esbuild.exe'),
  resolve(root, '..', '.cache', 'esbuild'),
  join(root, 'tools', '.cache', 'esbuild.exe'),
  join(root, 'tools', '.cache', 'esbuild'),
  'esbuild'
].filter(Boolean)

const bin = candidates.find((candidate) => candidate === 'esbuild' || existsSync(candidate))
if (!bin) {
  console.error('找不到 esbuild。请把 esbuild 放到 tools/.cache/esbuild.exe，或设置环境变量 ESBUILD。')
  process.exit(1)
}

const shared = ['--bundle', '--format=iife', '--target=es2017', '--charset=utf8', '--minify', '--legal-comments=eof']

// mqtt 策略用到的 mqtt 库放在工作区根目录的 .cache/node_modules（不进站点目录），
// 打包时通过 NODE_PATH 让 esbuild 能解析到
const nodePath = resolve(root, '..', '.cache', 'node_modules')
const env = {...process.env}
if (!env.NODE_PATH && existsSync(nodePath)) env.NODE_PATH = nodePath

function build(entry, outfile) {
  const file = join(output, outfile)
  const result = spawnSync(bin, [entry, ...shared, '--outfile=' + file], {cwd: root, stdio: 'inherit', env})
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
  const size = statSync(file).size
  console.log(`${outfile} 已生成：${(size / 1024).toFixed(1)} KB`)
}

build('js/main.js', 'app.js')
build('js/strategy-mqtt.js', 'strategy-mqtt.js')
