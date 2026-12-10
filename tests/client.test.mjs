// Standalone harness for the Novel Desk browser half: fake module loader, fake
// React (hooks with deps), fake fetch. Exercises the real panel render path.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

let captured = null
const disposers = []
const fakeCtx = {
  effect(fn) { const dispose = fn(); if (typeof dispose === 'function') disposers.push(dispose) },
  slots: {
    inject(name, fn) { return fn() },
    register({ name, key }, component) { captured = component; return () => {} },
  },
  sidebarRightTabs: { register() { return () => {} } },
  sidebarRight: { openTab() {} },
}

// ------------------------------------------------------------------ fake react
const states = []
let cursor = 0
let dirty = false
let effects = []
const same = (a, b) => Array.isArray(a) && a.length === b.length && a.every((entry, index) => entry === b[index])

const React = {
  Fragment: 'fragment',
  createElement(type, props, ...children) {
    const merged = { ...(props ?? {}) }
    if (children.length === 1) merged.children = children[0]
    else if (children.length > 1) merged.children = children
    return { type, props: merged }
  },
  useState(initial) {
    const index = cursor++
    if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial
    const set = (value) => {
      states[index] = typeof value === 'function' ? value(states[index]) : value
      dirty = true
    }
    return [states[index], set]
  },
  useMemo(factory, deps) {
    const index = cursor++
    const previous = states[index]
    if (previous && same(previous.deps, deps)) return previous.value
    const value = factory()
    states[index] = { deps, value }
    return value
  },
  useCallback(fn, deps) { return React.useMemo(() => fn, deps) },
  useRef(initial) {
    const index = cursor++
    if (!(index in states)) states[index] = { current: initial }
    return states[index]
  },
  useEffect(fn, deps) {
    const index = cursor++
    const previous = states[index]
    if (!previous || !same(previous.deps, deps)) {
      states[index] = { deps }
      effects.push(fn)
    }
  },
}

// -------------------------------------------------------------------- fake net
const treeValue = {
  root: 'C:\\novel-workspace',
  nodes: [
    {
      name: '大纲', path: '大纲', type: 'directory',
      children: [{ name: '卷一.md', path: '大纲/卷一.md', type: 'file', size: 24, text: true, children: null }],
    },
    {
      name: '正文', path: '正文', type: 'directory',
      children: [{ name: '第1章.md', path: '正文/第1章.md', type: 'file', size: 210, text: true, children: null }],
    },
  ],
  truncated: false,
}

const calls = []
const drafts = []
globalThis.fetch = async (url, init) => {
  const tail = String(url).replace('/api/novel-desk', '')
  calls.push(`${init?.method ?? 'GET'} ${tail}`)
  let value
  if (tail.startsWith('/tree')) value = treeValue
  else if (tail.startsWith('/file')) {
    value = tail.includes(encodeURIComponent('大纲/卷一.md'))
      ? { path: '大纲/卷一.md', text: '# 卷一\n大纲内容', bytes: 20, mtime: 1 }
      : { path: '正文/第1章.md', text: '第一章 起风\n正文正文', bytes: 30, mtime: 1 }
  }
  else if (tail.startsWith('/bundle')) value = { files: [{ path: '大纲/卷一.md', text: '# 卷一' }], bytes: 10, limit: 98304, prompt: '【本任务参考文件】\n=== 文件：大纲/卷一.md ===\n# 卷一\n【本次请求】写第 2 章' }
  else if (tail.startsWith('/create')) value = { path: '正文/新的一章.md', kind: 'file' }
  else if (tail.startsWith('/trash')) value = { trashed: '.novel-desk-trash/2026-12-11/大纲' }
  else if (tail.startsWith('/save')) value = { bytes: 40, backup: true }
  else value = {}
  return { ok: true, status: 200, json: async () => ({ ok: true, value }) }
}

// ------------------------------------------------------------------ load module
const source = readFileSync(fileURLToPath(new URL('../client.js', import.meta.url)), 'utf8')
let moduleExports = null
globalThis.window = {
  __ModuleLoader__: { load({ factory }) { moduleExports = factory((id) => (id === 'react' ? React : {})) } },
}
new Function(source)()
if (!moduleExports) throw new Error('module did not register')
moduleExports.apply(fakeCtx)
if (!captured) throw new Error('panel component was not registered')

const inputActions = {
  setDraft(text) { drafts.push(text) },
  submit() { drafts.push('<submit>') },
}

async function settle(component, props, rounds = 12) {
  let output
  for (let round = 0; round < rounds; round += 1) {
    cursor = 0
    dirty = false
    effects = []
    output = component(props)
    for (const effect of effects) {
      const returned = effect()
      if (returned && typeof returned.then === 'function') await returned
    }
    // State set inside a promise chain lands after the effect returns.
    await new Promise((resolve) => setTimeout(resolve, 5))
    if (!dirty) break
  }
  return output
}

const first = await settle(captured, { sessionId: 'session-test', inputActions, status: 'idle' })
const serialized = JSON.stringify(first)
const results = []
const check = (name, condition, detail) => results.push({ name, ok: Boolean(condition), detail })

check('renders 大纲', serialized.includes('大纲'))
check('renders 正文', serialized.includes('正文'))
check('tree collapsed by default', !serialized.includes('第1章.md'))
check('tree fetched once', calls.filter((entry) => entry.startsWith('GET /tree')).length === 1, calls.join(' | '))

// Open a chapter through the row's click handler.
function kids(node) {
  const children = node?.props?.children
  return (Array.isArray(children) ? children : [children]).flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false)
}

function containsText(node, text) {
  if (typeof node === 'string') return node === text
  if (!node || typeof node !== 'object') return false
  return kids(node).some((child) => containsText(child, text))
}

function findClickable(node, text) {
  if (!node || typeof node !== 'object') return null
  if (node.props?.onClick && containsText(node, text)) return node
  for (const child of kids(node)) {
    const found = findClickable(child, text)
    if (found) return found
  }
  return null
}

const folder = findClickable(first, '正文')
check('folder row clickable', Boolean(folder))
let opened = first
if (folder) {
  await folder.props.onClick()
  opened = await settle(captured, { sessionId: 'session-test', inputActions, status: 'idle' })
  check('expanded folder shows chapter', JSON.stringify(opened).includes('第1章.md'))
}

function collect(node, out = '') {
  if (typeof node === 'string') return out + node
  if (!node || typeof node !== 'object') return out
  for (const child of kids(node)) out = collect(child, out)
  return out
}
function dump(node, out = []) {
  if (!node || typeof node !== 'object') return out
  if (node.props?.onClick) out.push(`${typeof node.type === 'string' ? node.type : 'fn'} title=${node.props.title ?? ''} text=${JSON.stringify(collect(node))}`)
  for (const child of kids(node)) dump(child, out)
  return out
}
const row = findClickable(opened, '第1章.md')
check('chapter row clickable', Boolean(row))
let last = opened
if (row) {
  await row.props.onClick()
  last = await settle(captured, { sessionId: 'session-test', inputActions, status: 'idle' })
  const text = JSON.stringify(last)
  check('editor shows chapter', text.includes('第一章 起风'))
  check('file fetched', calls.some((entry) => entry.startsWith('GET /file')))
}

// Ticking a folder checkbox turns every text file under it into a reference.
const checkbox = (function find(node) {
  if (!node || typeof node !== 'object') return null
  if (node.type === 'input' && node.props?.type === 'checkbox' && node.props.title?.includes('文件夹')) return node
  for (const child of kids(node)) { const found = find(child); if (found) return found }
  return null
})(last)
if (checkbox) {
  checkbox.props.onChange()
  last = await settle(captured, { sessionId: 'session-test', inputActions, status: 'idle' })
  check('checked folder listed as reference', JSON.stringify(last).includes('个参考'))
}

const fill = findClickable(last, '填入输入框')
if (fill) {
  await fill.props.onClick()
  await new Promise((resolve) => setTimeout(resolve, 10))
  check('bundle requested', calls.some((entry) => entry.startsWith('POST /bundle')), calls.join(' | '))
  check('draft filled', drafts.length > 0 && drafts[0].includes('本任务参考文件'), String(drafts[0] ?? '').slice(0, 40))
} else {
  check('fill button present', false)
}

const hand = findClickable(last, '直接交给 AI')

// ------------------------------------------------------- new UI interactions
function findButton(node, text) {
  if (!node || typeof node !== 'object') return null
  if (node.type === 'button' && node.props?.onClick && containsText(node, text)) return node
  for (const child of kids(node)) {
    const found = findButton(child, text)
    if (found) return found
  }
  return null
}
function findByTitle(node, title) {
  if (!node || typeof node !== 'object') return null
  if (node.type === 'button' && node.props?.title === title) return node
  for (const child of kids(node)) {
    const found = findByTitle(child, title)
    if (found) return found
  }
  return null
}
function findEditor(node) {
  if (!node || typeof node !== 'object') return null
  if (node.type === 'textarea' && String(node.props?.className ?? '').includes('nd-editor')) return node
  for (const child of kids(node)) {
    const found = findEditor(child)
    if (found) return found
  }
  return null
}
const rerender = () => settle(captured, { sessionId: 'session-test', inputActions, status: 'idle' })

// Font toggle 宋 -> 黑.
const serifBtn = findButton(last, '宋')
check('font toggle present', Boolean(serifBtn))
if (serifBtn) {
  await serifBtn.props.onClick()
  last = await rerender()
  check('font toggled to sans', Boolean(findButton(last, '黑')))
  const editorNode = findEditor(last)
  check('editor font follows toggle', Boolean(editorNode && String(editorNode.props.style.fontFamily).includes('Segoe UI')))
}

// Unsaved edits guard: switching files asks before discarding.
const editorNode = findEditor(last)
if (editorNode) {
  editorNode.props.onChange({ target: { value: '第一章 起风\n手改了一段' } })
  last = await rerender()
  check('dirty marker shown', JSON.stringify(last).includes('●'))
  const outlineFolder = findClickable(last, '大纲')
  if (outlineFolder) {
    await outlineFolder.props.onClick()
    last = await rerender()
    const outlineFile = findClickable(last, '卷一.md')
    if (outlineFile) {
      await outlineFile.props.onClick()
      last = await rerender()
      check('discard dialog shown', JSON.stringify(last).includes('放弃未保存的修改'))
      const discard = findButton(last, '放弃修改')
      if (discard) {
        await discard.props.onClick()
        last = await rerender()
        check('switched after confirm', JSON.stringify(last).includes('大纲内容'))
      } else check('discard confirm button', false)
    } else check('outline file row', false)
  } else check('outline folder row', false)
} else check('editor textarea present', false)

// Inline create dialog replaces window.prompt.
const createBtn = findButton(last, '章节')
check('create chapter button', Boolean(createBtn))
if (createBtn) {
  await createBtn.props.onClick()
  last = await rerender()
  check('create dialog shown', JSON.stringify(last).includes('新建章节'))
  const ok = findButton(last, '确定')
  if (ok) {
    await ok.props.onClick()
    last = await rerender()
    check('create requested', calls.some((entry) => entry.startsWith('POST /create')), calls.join(' | '))
  } else check('create confirm button', false)
}

// Trash asks in-panel instead of window.confirm.
const trashBtn = findByTitle(last, '移到回收站')
check('trash action present', Boolean(trashBtn))
if (trashBtn) {
  await trashBtn.props.onClick({ stopPropagation() {} })
  last = await rerender()
  check('trash dialog shown', JSON.stringify(last).includes('确定把这个条目移到回收站吗'))
  const confirmTrash = findButton(last, '移到回收站')
  if (confirmTrash) {
    await confirmTrash.props.onClick()
    last = await rerender()
    check('trash requested', calls.some((entry) => entry.startsWith('POST /trash')), calls.join(' | '))
  } else check('trash confirm button', false)
}

// Save button posts the edited text.
const saveBtn = findButton(last, '保存')
if (saveBtn && !saveBtn.props.disabled) {
  await saveBtn.props.onClick()
  await new Promise((resolve) => setTimeout(resolve, 10))
  check('save requested', calls.some((entry) => entry.startsWith('POST /save')), calls.join(' | '))
}

for (const result of results) console.log(`${result.ok ? 'PASS' : 'FAIL'}  ${result.name}${result.ok ? '' : '  <- ' + (result.detail ?? '')}`)
const failed = results.filter((result) => !result.ok).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exitCode = failed ? 1 : 0
