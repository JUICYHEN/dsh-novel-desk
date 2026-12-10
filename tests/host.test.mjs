// Standalone harness for the Novel Desk host half: no DSH process involved.
import http from 'node:http'
import { promises as fsp, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const plugin = await import(new URL('../index.js', import.meta.url))

let route = null
const ctx = {
  webServer: { register(r) { route = r; return () => { route = null } } },
  on() {},
  get() { return undefined },
  logger() { return { info() {}, warn() {} } },
}

const workspace = path.join(os.tmpdir(), 'novel-desk-test')
rmSync(workspace, { recursive: true, force: true })
mkdirSync(path.join(workspace, '大纲'), { recursive: true })
mkdirSync(path.join(workspace, '正文'), { recursive: true })
writeFileSync(path.join(workspace, '大纲', '卷一.md'), '# 卷一\n灰烬与回声。\n')
writeFileSync(path.join(workspace, '正文', '第1章.md'), '第一章 起风\n' + '字'.repeat(200))
writeFileSync(path.join(workspace, '正文', '第2章.md'), '第二章 灰烬\n')
writeFileSync(path.join(workspace, '说明.txt'), '写作规则：只写已定。\n')

plugin.apply(ctx, { root: workspace })

const server = http.createServer((req, res) => route.handler(req, res))
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const port = server.address().port

async function call(method, tail, body) {
  const response = await fetch(`http://127.0.0.1:${port}/api/novel-desk${tail}`, {
    method,
    headers: { 'x-dsh-novel-desk': '1', ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: response.status, body: await response.json() }
}

const checks = []
function check(name, condition, detail) {
  checks.push({ name, ok: Boolean(condition), detail })
}

const health = await call('GET', '/health')
check('health ok', health.status === 200 && health.body.ok)
check('health root', health.body.value?.root === workspace, health.body.value?.root)

const tree = await call('GET', '/tree?depth=4')
check('tree ok', tree.status === 200 && tree.body.ok)
const names = JSON.stringify(tree.body.value?.nodes ?? [])
check('tree has 大纲', names.includes('大纲'))
check('tree has 正文', names.includes('正文'))

const file = await call('GET', '/file?path=' + encodeURIComponent('大纲/卷一.md'))
check('file text', file.body.value?.text?.includes('灰烬'), file.status)

const outside = await call('GET', '/file?path=' + encodeURIComponent('../escape.md'))
check('outside rejected', outside.status === 400 && outside.body.error?.code === 'outside-root', outside.status + ' ' + JSON.stringify(outside.body.error))

const binary = await call('GET', '/file?path=' + encodeURIComponent('novel.png'))
check('binary rejected', binary.status !== 200, binary.status)

const saved = await call('POST', '/save', { path: '正文/第1章.md', text: '第一章 改过\n' })
check('save ok', saved.status === 200 && saved.body.value?.bytes > 0, JSON.stringify(saved.body))

const reread = await call('GET', '/file?path=' + encodeURIComponent('正文/第1章.md'))
check('save persisted', reread.body.value?.text === '第一章 改过\n', reread.body.value?.text?.slice(0, 20))

const created = await call('POST', '/create', { path: '正文/第3章.md', kind: 'file' })
check('create ok', created.status === 200, JSON.stringify(created.body))
const dup = await call('POST', '/create', { path: '正文/第3章.md', kind: 'file' })
check('create dup rejected', dup.status === 409)

const renamed = await call('POST', '/rename', { from: '正文/第3章.md', to: '正文/第3章-起风.md' })
check('rename ok', renamed.status === 200, JSON.stringify(renamed.body))

const bundled = await call('POST', '/bundle', { paths: ['大纲', '正文/第1章.md'], instruction: '写第 2 章' })
const prompt = bundled.body.value?.prompt ?? ''
check('bundle ok', bundled.status === 200 && bundled.body.value?.files?.length === 2, JSON.stringify(bundled.body.value?.files?.map((f) => f.path)))
check('bundle carries instruction', prompt.includes('写第 2 章'))
check('bundle carries constraint', prompt.includes('不得自行添加角色'))
check('bundle carries outline', prompt.includes('灰烬与回声'))

const trashed = await call('POST', '/trash', { path: '正文/第2章.md' })
check('trash ok', trashed.status === 200 && trashed.body.value?.trashed?.startsWith('.novel-desk-trash'), JSON.stringify(trashed.body.value))
check('trash moved away', !existsSync(path.join(workspace, '正文', '第2章.md')))

const noFence = await fetch(`http://127.0.0.1:${port}/api/novel-desk/health`)
check('fence required', noFence.status === 403, String(noFence.status))

// A second instance has no configured root and no session hint: it must fall
// back to the process working directory instead of crashing.
let route2 = null
const ctx2 = {
  webServer: { register(r) { route2 = r; return () => { route2 = null } } },
  on() {},
  get() { return undefined },
  logger() { return { info() {}, warn() {} } },
}
plugin.apply(ctx2, {})
const server2 = http.createServer((req, res) => route2.handler(req, res))
await new Promise((resolve) => server2.listen(0, '127.0.0.1', resolve))
const port2 = server2.address().port
const probe = await fetch(`http://127.0.0.1:${port2}/api/novel-desk/health`, {
  headers: { 'x-dsh-novel-desk': '1' },
}).then((r) => r.json())
check('cwd fallback root', probe.value?.root === process.cwd(), probe.value?.root)
server2.close()

server.close()
for (const item of checks) console.log(`${item.ok ? 'PASS' : 'FAIL'}  ${item.name}${item.ok ? '' : '  <- ' + (item.detail ?? '')}`)
const failed = checks.filter((item) => !item.ok).length
console.log(`\n${checks.length - failed}/${checks.length} passed`)
process.exitCode = failed ? 1 : 0
