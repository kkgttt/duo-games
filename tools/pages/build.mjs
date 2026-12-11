import {spawnSync} from 'node:child_process'
import {cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync} from 'node:fs'
import {createRequire} from 'node:module'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const modules = join(here, 'node_modules')
const requireTool = createRequire(import.meta.url)
const platform = process.platform + '-' + process.arch
const binary = process.platform === 'win32' ? 'esbuild.exe' : 'bin/esbuild'
const esbuild = requireTool.resolve('@esbuild/' + platform + '/' + binary)

function run(args, env = process.env) {
  const child = spawnSync(process.execPath, args, {cwd: root, env, stdio: 'inherit'})
  if (child.error) throw child.error
  if (child.status !== 0) throw new Error('构建步骤失败：' + args.join(' '))
}

run(['--test', 'tests/*.test.mjs'])

const cache = join(root, '.cache')
mkdirSync(cache, {recursive: true})
const staging = mkdtempSync(join(cache, 'pages-'))
const site = join(staging, 'site')
const previous = join(staging, 'previous')
const output = join(root, 'dist')

try {
  mkdirSync(site)
  run(['tools/build.mjs', site], {...process.env, ESBUILD: esbuild, NODE_PATH: modules})
  for (const file of ['index.html', 'turn-config.js']) cpSync(join(root, file), join(site, file))
  for (const [dir, extension] of [['css', '.css'], ['art', '.webp']]) {
    mkdirSync(join(site, dir))
    for (const entry of readdirSync(join(root, dir), {withFileTypes: true})) {
      if (entry.isFile() && entry.name.endsWith(extension)) {
        cpSync(join(root, dir, entry.name), join(site, dir, entry.name))
      }
    }
  }

  // 测试、打包、复制全部完成后，才替换上一次成功的产物。
  if (existsSync(output)) renameSync(output, previous)
  try {
    renameSync(site, output)
  } catch (error) {
    if (existsSync(previous) && !existsSync(output)) renameSync(previous, output)
    throw error
  }
  console.log('Cloudflare Pages 的站点文件已生成至 dist/')
} finally {
  // 在极少见的恢复失败时保留上一版产物，供人工恢复。
  if (!existsSync(previous) || existsSync(output)) rmSync(staging, {recursive: true, force: true})
}
