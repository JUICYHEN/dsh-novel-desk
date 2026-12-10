/**
 * Novel desk — host half.
 *
 * The right-sidebar panel is a browser plugin; it talks to the Host through
 * these routes because the desktop Web profile exposes no general
 * write-a-workspace-file API to plugins.
 *
 * Routes (all under /api/novel-desk, all JSON):
 *   GET  /health                       — liveness + resolved root
 *   GET  /tree?session&depth           — directory tree of the session workspace
 *   GET  /file?session&path            — one text file
 *   POST /save     {session,path,text} — atomic save with .bak snapshot
 *   POST /create   {session,path,kind} — new file or folder
 *   POST /rename   {session,from,to}   — rename / move inside the root
 *   POST /trash    {session,path}      — move to <root>/.novel-desk-trash/<stamp>/
 *   POST /bundle   {session,paths,budget} — concatenate selected files for the AI
 */

import { promises as fsp, existsSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'

export const name = 'dsh-novel-desk'
export const inject = ['webServer']

const API = '/api/novel-desk'
const FENCE = 'x-dsh-novel-desk'
const TRASH = '.novel-desk-trash'
const SKIP_DIRS = new Set(['.git', '.hg', '.svn', 'node_modules', TRASH])
const TEXT_EXT = new Set([
  '.md', '.markdown', '.txt', '.text', '.json', '.jsonl', '.yml', '.yaml', '.toml',
  '.csv', '.tsv', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.css', '.scss',
  '.html', '.htm', '.svg', '.py', '.sh', '.ps1', '.bat', '.ini', '.conf', '.log', '.tex',
])
const MAX_TREE = 3000
const MAX_READ = 4 * 1024 * 1024
const MAX_BODY = 8 * 1024 * 1024
const MAX_BUDGET = 512 * 1024
const DEFAULT_BUDGET = 96 * 1024

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function json(res, status, body) {
  const text = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(text)
}

const ok = (res, value) => json(res, 200, { ok: true, value })
const fail = (res, status, code, message) => json(res, status, { ok: false, error: { code, message } })

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('请求体过大'), { status: 413, code: 'body-too-large' }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!chunks.length) return resolve({})
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) }
      catch { reject(Object.assign(new Error('请求体不是合法 JSON'), { status: 400, code: 'bad-json' })) }
    })
    req.on('error', reject)
  })
}

function hostAllowed(req) {
  const host = String(req.headers.host ?? '').toLowerCase()
  const bare = host.replace(/:\d+$/, '')
  return bare === '127.0.0.1' || bare === 'localhost' || bare === '[::1]' || bare === '::1'
}

function isTextFile(file) {
  return TEXT_EXT.has(path.extname(file).toLowerCase()) || path.basename(file).toLowerCase() === 'license'
}

function relativeInside(root, candidate) {
  const resolved = path.resolve(root, candidate)
  const rootResolved = path.resolve(root)
  const rel = path.relative(rootResolved, resolved)
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) return null
  return { absolute: resolved, relative: rel.split(path.sep).join('/') }
}

function escapeForPrompt(text) {
  return text.includes('```') ? text.replace(/```/g, '```​') : text
}

// ---------------------------------------------------------------------------
// workspace root resolution
// ---------------------------------------------------------------------------

function decodeSessionDir(name) {
  // The Host encodes a workspace path into a `sessions/` directory name:
  // `--<drive>-<seg>-…--`, `-` for every separator, and `~XXXX` for one UTF-16
  // code unit that is not ASCII alphanumeric. Only a fallback: `-` inside a real
  // folder name is indistinguishable from a separator again.
  let body = name
  if (body.startsWith('--')) body = body.slice(2)
  if (body.endsWith('--')) body = body.slice(0, -2)
  body = body.replace(/~([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  const drive = /^([A-Za-z])-(.*)$/.exec(body)
  if (drive) body = `${drive[1]}:\\${drive[2]}`
  return body.split('-').join('\\')
}

function sessionDirs(sessionId) {
  if (!sessionId) return []
  const base = path.join(os.homedir(), '.dsh', 'sessions')
  const bare = sessionId.replace(/^session-/, '')
  const names = [sessionId, `session-${bare}`, bare]
  let entries = []
  try { entries = readdirSync(base, { withFileTypes: true }) } catch { return [] }
  const hits = []
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    if (!names.some((candidate) => existsSync(path.join(base, entry.name, candidate)))) continue
    const decoded = decodeSessionDir(entry.name)
    if (decoded && existsSync(decoded)) hits.push(decoded)
  }
  return hits
}

function apply_(ctx, config, logger) {
  const roots = new Map()

  async function serviceCwd(sessionId) {
    if (!sessionId) return null
    for (const serviceName of ['sessionController', 'sessions', 'workspaceController']) {
      let service
      try { service = ctx.get(serviceName) } catch { continue }
      if (!service || typeof service !== 'object') continue
      try {
        if (typeof service.list === 'function') {
          let listed
          try { listed = await service.list({}, undefined) } catch { listed = await service.list() }
          const rows = listed?.items ?? listed?.sessions ?? (Array.isArray(listed) ? listed : [])
          const row = rows.find((entry) => (entry?.sessionId ?? entry?.id) === sessionId)
          const cwd = row?.cwd ?? row?.header?.cwd ?? row?.identity?.cwd
          if (typeof cwd === 'string' && existsSync(cwd) && statSync(cwd).isDirectory()) return cwd
        }
        if (typeof service.get === 'function') {
          const record = await service.get(sessionId)
          const cwd = record?.header?.cwd ?? record?.cwd ?? record?.identity?.cwd
          if (typeof cwd === 'string' && existsSync(cwd) && statSync(cwd).isDirectory()) return cwd
        }
      } catch { /* a missing or throwing service is simply not a source */ }
    }
    return null
  }

  async function rootFor(sessionId, supplied) {
    const isDir = (p) => typeof p === 'string' && p.length > 0 && existsSync(p) && statSync(p).isDirectory()
    if (typeof config.root === 'string' && config.root.trim()) {
      const configured = path.resolve(config.root.trim())
      if (isDir(configured)) return configured
    }
    const cached = sessionId ? roots.get(sessionId) : null
    if (isDir(cached)) return cached
    for (const candidate of [await serviceCwd(sessionId), ...sessionDirs(sessionId), supplied, process.cwd()]) {
      if (!isDir(candidate)) continue
      const resolved = path.resolve(candidate)
      if (sessionId) roots.set(sessionId, resolved)
      return resolved
    }
    return null
  }

  // -------------------------------------------------------------------------
  // operations
  // -------------------------------------------------------------------------

  async function buildTree(root, depth, budget) {
    let count = 0
    let truncated = false
    const walk = async (dir, rel, level) => {
      let dirents
      try { dirents = await fsp.readdir(dir, { withFileTypes: true }) } catch { return [] }
      const nodes = []
      dirents.sort((a, b) => {
        if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1
        return a.name.localeCompare(b.name, 'zh-Hans-CN')
      })
      for (const dirent of dirents) {
        if (count >= MAX_TREE) { truncated = true; break }
        if (dirent.isDirectory() && SKIP_DIRS.has(dirent.name)) continue
        if (dirent.name.startsWith('.') && dirent.name !== '.novel-desk') continue
        const childRel = rel ? `${rel}/${dirent.name}` : dirent.name
        const absolute = path.join(dir, dirent.name)
        if (dirent.isDirectory()) {
          count += 1
          const children = level + 1 <= depth ? await walk(absolute, childRel, level + 1) : null
          nodes.push({ name: dirent.name, path: childRel, type: 'directory', children })
        } else if (dirent.isFile()) {
          count += 1
          let size = 0
          let mtime = 0
          try { const info = await fsp.stat(absolute); size = info.size; mtime = info.mtimeMs } catch {}
          nodes.push({ name: dirent.name, path: childRel, type: 'file', size, mtime, text: isTextFile(dirent.name) })
        }
      }
      return nodes
    }
    const nodes = await walk(root, '', 1)
    return { nodes, truncated, count }
  }

  async function readTextFile(root, rel) {
    const inside = relativeInside(root, rel)
    if (!inside) throw Object.assign(new Error('路径越出工作区'), { status: 400, code: 'outside-root' })
    if (!isTextFile(inside.absolute)) throw Object.assign(new Error('不是文本文件'), { status: 415, code: 'not-text' })
    const info = await fsp.stat(inside.absolute)
    if (!info.isFile()) throw Object.assign(new Error('不是文件'), { status: 400, code: 'not-file' })
    if (info.size > MAX_READ) throw Object.assign(new Error(`文件超过 ${Math.round(MAX_READ / 1024)} KB`), { status: 413, code: 'too-large' })
    const text = await fsp.readFile(inside.absolute, 'utf8')
    return { path: inside.relative, text, bytes: info.size, mtime: info.mtimeMs }
  }

  async function saveFile(root, rel, text) {
    const inside = relativeInside(root, rel)
    if (!inside) throw Object.assign(new Error('路径越出工作区'), { status: 400, code: 'outside-root' })
    if (Buffer.byteLength(text, 'utf8') > MAX_READ) throw Object.assign(new Error('内容过大'), { status: 413, code: 'too-large' })
    await fsp.mkdir(path.dirname(inside.absolute), { recursive: true })
    let backup = false
    if (existsSync(inside.absolute)) {
      try {
        const previous = await fsp.readFile(inside.absolute, 'utf8')
        if (previous !== text) {
          await fsp.writeFile(`${inside.absolute}.bak`, previous, 'utf8')
          backup = true
        }
      } catch { /* unreadable previous content simply gets no snapshot */ }
    }
    const temporary = `${inside.absolute}.${process.pid}.tmp`
    await fsp.writeFile(temporary, text, 'utf8')
    await fsp.rename(temporary, inside.absolute)
    return { path: inside.relative, bytes: Buffer.byteLength(text, 'utf8'), backup }
  }

  async function createEntry(root, rel, kind) {
    const inside = relativeInside(root, rel)
    if (!inside) throw Object.assign(new Error('路径越出工作区'), { status: 400, code: 'outside-root' })
    if (existsSync(inside.absolute)) throw Object.assign(new Error('已存在同名文件或文件夹'), { status: 409, code: 'exists' })
    if (kind === 'directory') await fsp.mkdir(inside.absolute, { recursive: true })
    else {
      await fsp.mkdir(path.dirname(inside.absolute), { recursive: true })
      await fsp.writeFile(inside.absolute, '', 'utf8')
    }
    return { path: inside.relative }
  }

  async function renameEntry(root, fromRel, toRel) {
    const from = relativeInside(root, fromRel)
    const to = relativeInside(root, toRel)
    if (!from || !to) throw Object.assign(new Error('路径越出工作区'), { status: 400, code: 'outside-root' })
    if (!existsSync(from.absolute)) throw Object.assign(new Error('源文件不存在'), { status: 404, code: 'missing' })
    if (existsSync(to.absolute)) throw Object.assign(new Error('目标已存在'), { status: 409, code: 'exists' })
    await fsp.mkdir(path.dirname(to.absolute), { recursive: true })
    await fsp.rename(from.absolute, to.absolute)
    return { from: from.relative, to: to.relative }
  }

  async function trashEntry(root, rel) {
    const inside = relativeInside(root, rel)
    if (!inside) throw Object.assign(new Error('路径越出工作区'), { status: 400, code: 'outside-root' })
    if (!existsSync(inside.absolute)) throw Object.assign(new Error('文件不存在'), { status: 404, code: 'missing' })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const target = path.join(root, TRASH, stamp, inside.relative)
    await fsp.mkdir(path.dirname(target), { recursive: true })
    await fsp.rename(inside.absolute, target)
    return { path: inside.relative, trashed: path.relative(root, target).split(path.sep).join('/') }
  }

  async function bundle(root, paths, budget) {
    const limit = Math.min(Math.max(Number(budget) || DEFAULT_BUDGET, 1024), MAX_BUDGET)
    const files = []
    let used = 0
    const queue = Array.isArray(paths) ? paths.filter((entry) => typeof entry === 'string' && entry) : []
    for (const rel of queue) {
      const inside = relativeInside(root, rel)
      if (!inside || !existsSync(inside.absolute)) continue
      const info = await fsp.stat(inside.absolute)
      const collect = info.isDirectory() ? await collectTextFiles(inside.absolute, inside.relative) : [inside.relative]
      for (const fileRel of collect) {
        if (used >= limit) break
        let entry
        try { entry = await readTextFile(root, fileRel) } catch { continue }
        const remaining = limit - used
        const text = Buffer.byteLength(entry.text, 'utf8') > remaining
          ? entry.text.slice(0, Math.max(0, Math.floor(remaining / 3)))
          : entry.text
        const truncated = text.length < entry.text.length
        used += Buffer.byteLength(text, 'utf8')
        files.push({ path: entry.path, text, truncated })
      }
    }
    return { files, bytes: used, limit }
  }

  async function collectTextFiles(dir, rel) {
    const out = []
    let dirents = []
    try { dirents = await fsp.readdir(dir, { withFileTypes: true }) } catch { return out }
    dirents.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'))
    for (const dirent of dirents) {
      if (out.length >= 400) break
      if (dirent.isDirectory() && SKIP_DIRS.has(dirent.name)) continue
      const childRel = `${rel}/${dirent.name}`
      if (dirent.isDirectory()) out.push(...(await collectTextFiles(path.join(dir, dirent.name), childRel)))
      else if (dirent.isFile() && isTextFile(dirent.name)) out.push(childRel)
    }
    return out
  }

  function renderBundle(result, instruction) {
    const parts = []
    parts.push('【本任务参考文件】以下内容由「小说工作台」按你的勾选直接附上，不必再用工具重复读取；如与磁盘不一致，以磁盘为准。')
    if (result.files.length === 0) parts.push('（本次没有勾选任何参考文件）')
    for (const file of result.files) {
      parts.push(`\n=== 文件：${file.path}${file.truncated ? '（超出预算，已截断）' : ''} ===\n${escapeForPrompt(file.text)}`)
    }
    parts.push(`\n【本次请求】${instruction || '继续写作。'}`)
    parts.push('【硬约束】只写已经确定的内容；未定设定一律标注「待定」，不得自行添加角色、事件、伏笔或设定；修改既有稿件时保留旧版，先给出改动方案。')
    return parts.join('\n')
  }

  // -------------------------------------------------------------------------
  // router
  // -------------------------------------------------------------------------

  async function handle(req, res) {
    if (!hostAllowed(req)) return fail(res, 403, 'bad-host', '只接受本机回环地址的请求')
    if (String(req.headers[FENCE] ?? '') !== '1') return fail(res, 403, 'bad-fence', '缺少插件请求标记')
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const tail = url.pathname.slice(API.length) || '/'
    const sessionId = url.searchParams.get('session') ?? undefined
    try {
      if (req.method === 'GET' && tail === '/health') {
        const root = await rootFor(sessionId, url.searchParams.get('root'))
        return ok(res, { name, root, api: API })
      }
      if (req.method === 'GET' && tail === '/tree') {
        const root = await rootFor(sessionId, url.searchParams.get('root'))
        if (!root) return fail(res, 409, 'no-root', '无法确定当前会话的工作区目录')
        const depth = Math.min(Math.max(Number(url.searchParams.get('depth')) || 6, 1), 12)
        return ok(res, { root, ...(await buildTree(root, depth)) })
      }
      if (req.method === 'GET' && tail === '/file') {
        const root = await rootFor(sessionId, url.searchParams.get('root'))
        if (!root) return fail(res, 409, 'no-root', '无法确定当前会话的工作区目录')
        return ok(res, await readTextFile(root, url.searchParams.get('path') ?? ''))
      }
      if (req.method === 'POST') {
        const body = await readBody(req)
        const root = await rootFor(sessionId ?? body.session, body.root)
        if (!root) return fail(res, 409, 'no-root', '无法确定当前会话的工作区目录')
        if (tail === '/save') return ok(res, await saveFile(root, String(body.path ?? ''), String(body.text ?? '')))
        if (tail === '/create') return ok(res, await createEntry(root, String(body.path ?? ''), body.kind === 'directory' ? 'directory' : 'file'))
        if (tail === '/rename') return ok(res, await renameEntry(root, String(body.from ?? ''), String(body.to ?? '')))
        if (tail === '/trash') return ok(res, await trashEntry(root, String(body.path ?? '')))
        if (tail === '/bundle') {
          const result = await bundle(root, body.paths, body.budget)
          return ok(res, { ...result, prompt: renderBundle(result, String(body.instruction ?? '')) })
        }
      }
      return fail(res, 404, 'not-found', `未知接口 ${req.method} ${tail}`)
    } catch (error) {
      const status = Number(error?.status) || 500
      logger?.warn?.(`novel-desk ${req.method} ${tail} failed: ${error?.message ?? error}`)
      return fail(res, status, error?.code ?? 'internal', error?.message ?? String(error))
    }
  }

  const dispose = ctx.webServer.register({ kind: 'prefix', path: API, handler: handle })
  ctx.on('dispose', () => { try { dispose() } catch {} })
  logger?.info?.(`novel desk routes mounted at ${API}`)
}

export function apply(ctx, config = {}) {
  const logger = typeof ctx.logger === 'function' ? ctx.logger('novel-desk') : undefined
  return apply_(ctx, config ?? {}, logger)
}