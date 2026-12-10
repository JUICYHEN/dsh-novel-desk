window.__ModuleLoader__.load({
  id: 'dsh-novel-desk',
  factory(require) {
    const React = require('react')
    const { useCallback, useEffect, useMemo, useRef, useState } = React
    const h = React.createElement

    const TAB_ID = 'dsh-novel-desk'
    const TAB_KIND = 'novel-desk'
    const API = '/api/novel-desk'
    const FENCE = { 'x-dsh-novel-desk': '1' }
    const FONT_KEY = 'dsh-novel-desk.font'
    const STYLE_ID = 'dsh-novel-desk-style'

    // ---------------------------------------------------------------- palette
    const T = {
      text: 'var(--dsw-alias-label-primary, #e9eaec)',
      faint: 'var(--dsw-alias-label-tertiary, #8b9099)',
      line: 'var(--dsw-alias-border-l2, rgba(127,127,127,.22))',
      panel: 'var(--dsw-alias-bg-layer-1, #1a1b1e)',
      soft: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,.10))',
      accent: 'var(--dsw-alias-brand-primary, #7b93ff)',
      warn: 'var(--dsw-alias-danger-primary, #ff7b72)',
      mono: 'var(--dsw-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace)',
      serif: '"Noto Serif SC", "Source Han Serif SC", "Songti SC", STSong, SimSun, serif',
      sans: '-apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
    }

    // Hover / focus / motion cannot live in inline styles, so a scoped sheet is
    // injected once. Every selector is prefixed .nd- to avoid leaking out.
    const CSS = `
.nd-scroll::-webkit-scrollbar{width:8px;height:8px}
.nd-scroll::-webkit-scrollbar-track{background:transparent}
.nd-scroll::-webkit-scrollbar-thumb{background:var(--dsw-alias-border-l2,rgba(127,127,127,.30));border-radius:4px}
.nd-scroll::-webkit-scrollbar-thumb:hover{background:var(--dsw-alias-label-tertiary,rgba(127,127,127,.5))}
.nd-row{border-radius:6px;transition:background .12s ease}
.nd-row:hover{background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.10))}
.nd-row.nd-active{background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.16))}
.nd-actions{opacity:0;transition:opacity .12s ease}
.nd-row:hover .nd-actions,.nd-row:focus-within .nd-actions{opacity:1}
.nd-ibtn{display:inline-flex;align-items:center;justify-content:center;border:none;background:transparent;color:inherit;border-radius:5px;cursor:pointer;padding:3px;line-height:0}
.nd-ibtn:hover{background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.16))}
.nd-btn{transition:filter .12s ease,background .12s ease,border-color .12s ease}
.nd-btn:hover:not(:disabled){filter:brightness(1.12)}
.nd-btn:disabled{opacity:.45;cursor:default}
.nd-ghost:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.10));filter:none}
.nd-field{transition:border-color .12s ease,box-shadow .12s ease}
.nd-field:focus{border-color:var(--dsw-alias-brand-primary,#7b93ff) !important;box-shadow:0 0 0 2px rgba(123,147,255,.22);outline:none}
.nd-chip{transition:border-color .12s ease,color .12s ease}
.nd-chip:hover{border-color:var(--dsw-alias-brand-primary,#7b93ff);color:var(--dsw-alias-label-primary,#e9eaec)}
.nd-badge-on{background:rgba(123,147,255,.16);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7b93ff) 16%,transparent);color:var(--dsw-alias-brand-primary,#7b93ff);border-color:transparent !important}
.nd-caret{transition:transform .15s ease}
.nd-caret-open{transform:rotate(90deg)}
.nd-divider{transition:background .12s ease}
.nd-divider:hover,.nd-divider.nd-dragging{background:var(--dsw-alias-brand-primary,#7b93ff)}
.nd-overlay{animation:nd-fade .12s ease}
.nd-card{animation:nd-pop .14s ease}
@keyframes nd-fade{from{opacity:0}to{opacity:1}}
@keyframes nd-pop{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.nd-pulse{animation:nd-pulse 1.2s ease-in-out infinite}
@keyframes nd-pulse{0%,100%{opacity:1}50%{opacity:.35}}
.nd-editor::selection{background:rgba(123,147,255,.30)}
`

    // ------------------------------------------------------------------ icons
    const ICONS = {
      book: ['M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z', 'M4 19a2 2 0 0 1 2-2h13'],
      folder: ['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
      file: ['M6 3h8l4 4v14H6z', 'M14 3v4h4', 'M9 12h6', 'M9 16h4'],
      refresh: ['M20 12a8 8 0 1 1-2.34-5.66', 'M20 4v4h-4'],
      plus: ['M12 5v14', 'M5 12h14'],
      search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14', 'M21 21l-4.35-4.35'],
      pencil: ['M4 20l4.5-1L20 7.5 16.5 4 5 15.5z'],
      trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v6', 'M14 11v6'],
      send: ['M22 2L11 13', 'M22 2l-7 20-4-9-9-4z'],
      x: ['M6 6l12 12', 'M18 6L6 18'],
      check: ['M5 13l4 4L19 7'],
      chevron: ['M9 6l6 6-6 6'],
    }
    function icon(name, size = 14, style) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { flex: '0 0 auto', display: 'block', ...style },
      }, ...(ICONS[name] ?? []).map((d, index) => h('path', { key: index, d })))
    }

    // ------------------------------------------------------------------ styles
    const S = {
      root: {
        position: 'relative', display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%',
        color: T.text, background: T.panel, fontSize: 12, fontFamily: T.sans,
      },
      header: {
        display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px',
        borderBottom: `1px solid ${T.line}`, flex: '0 0 auto',
      },
      title: { fontWeight: 600, fontSize: 13, flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      badge: (on) => ({
        fontSize: 10.5, padding: '2px 8px', borderRadius: 999, whiteSpace: 'nowrap',
        border: `1px solid ${T.line}`, color: on ? undefined : T.faint,
      }),
      body: { flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column' },
      toolbar: { display: 'flex', gap: 6, padding: '8px 10px 6px', alignItems: 'center', flex: '0 0 auto' },
      searchWrap: { position: 'relative', flex: '1 1 90px', minWidth: 70, display: 'flex', alignItems: 'center' },
      searchIcon: { position: 'absolute', left: 8, color: T.faint, pointerEvents: 'none' },
      field: {
        width: '100%', boxSizing: 'border-box', padding: '5px 8px', fontSize: 12, color: T.text,
        background: T.soft, border: `1px solid ${T.line}`, borderRadius: 7, outline: 'none', fontFamily: 'inherit',
      },
      btn: (kind) => ({
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5,
        padding: '5px 10px', fontSize: 12, lineHeight: 1.3, cursor: 'pointer', borderRadius: 7,
        color: kind === 'primary' ? '#fff' : kind === 'danger' ? '#fff' : T.text,
        background: kind === 'primary' ? T.accent : kind === 'danger' ? T.warn : 'transparent',
        border: `1px solid ${kind === 'primary' ? T.accent : kind === 'danger' ? T.warn : T.line}`,
        whiteSpace: 'nowrap', fontFamily: 'inherit',
      }),
      tree: { minHeight: 80, overflow: 'auto', padding: '2px 6px 6px' },
      row: (active) => ({
        display: 'flex', alignItems: 'center', gap: 5, padding: '4px 6px', cursor: 'pointer',
        minWidth: 0, boxShadow: active ? `inset 2px 0 0 ${T.accent}` : 'none',
      }),
      caret: { width: 12, color: T.faint, flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' },
      name: { flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      meta: { color: T.faint, fontSize: 10, flex: '0 0 auto' },
      divider: { height: 5, flex: '0 0 auto', cursor: 'row-resize', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent' },
      dividerGrip: { width: 36, height: 2, borderRadius: 1, background: T.line, pointerEvents: 'none' },
      editorWrap: { flex: '1 1 auto', minHeight: 120, display: 'flex', flexDirection: 'column', minWidth: 0 },
      editorHead: { display: 'flex', gap: 6, alignItems: 'center', padding: '6px 10px', borderTop: `1px solid ${T.line}`, borderBottom: `1px solid ${T.line}`, flex: '0 0 auto' },
      editorName: { flex: '1 1 auto', minWidth: 0, fontWeight: 600, fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      editor: (serif) => ({
        flex: '1 1 auto', minHeight: 80, resize: 'none', width: '100%', boxSizing: 'border-box',
        padding: '14px 16px', border: 'none', outline: 'none', color: T.text, background: 'transparent',
        fontSize: serif ? 14 : 13, lineHeight: serif ? 1.95 : 1.8,
        fontFamily: serif ? T.serif : T.sans, letterSpacing: '.01em',
      }),
      footer: { flex: '0 0 auto', borderTop: `1px solid ${T.line}`, padding: '8px 10px 10px', display: 'flex', flexDirection: 'column', gap: 7 },
      sectionLabel: { display: 'flex', alignItems: 'center', gap: 6, color: T.faint, fontSize: 11, letterSpacing: '.04em' },
      note: { color: T.faint, fontSize: 11, minHeight: 14, wordBreak: 'break-all' },
      noteWarn: { color: T.warn, fontSize: 11, minHeight: 14, wordBreak: 'break-all' },
      refs: { display: 'flex', flexWrap: 'wrap', gap: 4 },
      chip: {
        fontSize: 10.5, padding: '2px 8px', borderRadius: 999, border: `1px solid ${T.line}`,
        color: T.faint, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        cursor: 'pointer', background: 'transparent', fontFamily: 'inherit',
      },
      empty: { color: T.faint, padding: '18px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, textAlign: 'center' },
      overlay: {
        position: 'absolute', inset: 0, zIndex: 30, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(0,0,0,.45)', padding: 16,
      },
      card: {
        width: '100%', maxWidth: 320, boxSizing: 'border-box', background: T.panel,
        border: `1px solid ${T.line}`, borderRadius: 10, padding: 14,
        display: 'flex', flexDirection: 'column', gap: 10, boxShadow: '0 8px 28px rgba(0,0,0,.35)',
      },
      cardTitle: { fontWeight: 600, fontSize: 13 },
      cardPath: { fontFamily: T.mono, fontSize: 11, color: T.faint, wordBreak: 'break-all' },
      cardButtons: { display: 'flex', gap: 6, justifyContent: 'flex-end' },
    }

    // ------------------------------------------------------------------ utils
    async function request(method, tail, body) {
      const response = await fetch(API + tail, {
        method,
        headers: body ? { 'content-type': 'application/json', ...FENCE } : { ...FENCE },
        body: body ? JSON.stringify(body) : undefined,
      })
      let payload
      try { payload = await response.json() } catch { payload = { ok: false, error: { message: `HTTP ${response.status}` } } }
      if (!response.ok || payload.ok === false) {
        throw new Error(payload?.error?.message ?? `HTTP ${response.status}`)
      }
      return payload.value
    }

    function countWords(text) {
      return String(text ?? '').replace(/\s+/g, '').length
    }

    function flatten(nodes, out = []) {
      for (const node of nodes ?? []) {
        out.push(node)
        if (node.children) flatten(node.children, out)
      }
      return out
    }

    function baseName(path) {
      const parts = String(path).split('/')
      return parts[parts.length - 1] || path
    }

    function formatSize(bytes) {
      if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
      if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
      return `${bytes} B`
    }

    function readFont() {
      try { return window.localStorage.getItem(FONT_KEY) === 'sans' ? 'sans' : 'serif' } catch { return 'serif' }
    }

    // ------------------------------------------------------------- the panel
    function DeskPanel(props) {
      const sessionId = props.sessionId
      const status = props.status
      const inputActions = props.inputActions

      const [tree, setTree] = useState({ root: '', nodes: [], truncated: false })
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState('')
      const [expanded, setExpanded] = useState(() => new Set())
      const [checked, setChecked] = useState(() => new Set())
      const [current, setCurrent] = useState(null)
      const [filter, setFilter] = useState('')
      const [instruction, setInstruction] = useState('')
      const [note, setNote] = useState('')
      const [busy, setBusy] = useState(false)
      const [splitPct, setSplitPct] = useState(44)
      const [dragging, setDragging] = useState(false)
      const [fontMode, setFontMode] = useState(readFont)
      const [dialog, setDialog] = useState(null)
      const editorRef = useRef(null)
      const bodyRef = useRef(null)

      // Scoped stylesheet, injected once per page.
      useEffect(() => {
        if (typeof document === 'undefined') return undefined
        if (document.getElementById(STYLE_ID)) return undefined
        const style = document.createElement('style')
        style.id = STYLE_ID
        style.textContent = CSS
        document.head.appendChild(style)
        return () => { style.remove() }
      }, [])

      // Remember the prose font across sessions.
      useEffect(() => {
        try { window.localStorage.setItem(FONT_KEY, fontMode) } catch { /* private mode */ }
      }, [fontMode])

      // Success notes fade away on their own; errors stay until the next action.
      useEffect(() => {
        if (!note) return undefined
        const timer = setTimeout(() => setNote(''), 5000)
        return () => clearTimeout(timer)
      }, [note])

      const loadTree = useCallback(async () => {
        setLoading(true)
        setError('')
        try {
          const value = await request('GET', `/tree?session=${encodeURIComponent(sessionId ?? '')}&depth=6`)
          setTree({ root: value.root, nodes: value.nodes ?? [], truncated: Boolean(value.truncated) })
        } catch (failure) {
          setError(String(failure.message ?? failure))
        } finally {
          setLoading(false)
        }
      }, [sessionId])

      useEffect(() => { loadTree() }, [loadTree])

      const everyFile = useMemo(() => flatten(tree.nodes).filter((node) => node.type === 'file' && node.text !== false), [tree])
      const checkedFiles = useMemo(() => {
        const picked = new Set()
        const walk = (nodes) => {
          for (const node of nodes ?? []) {
            if (checked.has(node.path)) {
              if (node.type === 'file') picked.add(node.path)
              else for (const leaf of flatten(node.children)) if (leaf.type === 'file') picked.add(leaf.path)
            }
            if (node.children) walk(node.children)
          }
        }
        walk(tree.nodes)
        return [...picked]
      }, [checked, tree])

      const dirty = Boolean(current && current.text !== current.savedText)
      const words = current ? countWords(current.text) : 0

      const openFile = useCallback(async (path, force) => {
        if (dirty && !force) { setDialog({ mode: 'switch', path }); return }
        setBusy(true)
        try {
          const file = await request('GET', `/file?session=${encodeURIComponent(sessionId ?? '')}&path=${encodeURIComponent(path)}`)
          setCurrent({ path: file.path, text: file.text, savedText: file.text, bytes: file.bytes, mtime: file.mtime })
          setError('')
        } catch (failure) {
          setError(String(failure.message ?? failure))
        } finally {
          setBusy(false)
        }
      }, [dirty, sessionId])

      const save = useCallback(async () => {
        if (!current) return
        setBusy(true)
        try {
          const result = await request('POST', '/save', { session: sessionId, path: current.path, text: current.text })
          setCurrent({ ...current, savedText: current.text, bytes: result.bytes })
          setNote(result.backup ? `已保存（旧版留在 ${current.path}.bak）` : '已保存')
          setError('')
        } catch (failure) {
          setError(String(failure.message ?? failure))
        } finally {
          setBusy(false)
        }
      }, [current, sessionId])

      const submitCreate = useCallback(async (kind, raw) => {
        if (!raw || !raw.trim()) return
        setBusy(true)
        try {
          const result = await request('POST', '/create', { session: sessionId, path: raw.trim(), kind })
          setNote(`已创建 ${result.path}`)
          await loadTree()
          if (kind === 'file') await openFile(result.path, true)
        } catch (failure) {
          setError(String(failure.message ?? failure))
        } finally {
          setBusy(false)
        }
      }, [loadTree, openFile, sessionId])

      const submitRename = useCallback(async (node, raw) => {
        if (!raw || raw.trim() === node.path) return
        setBusy(true)
        try {
          const result = await request('POST', '/rename', { session: sessionId, from: node.path, to: raw.trim() })
          setNote(`已移到 ${result.to}`)
          await loadTree()
          setCurrent((previous) => (previous && previous.path === node.path ? null : previous))
        } catch (failure) {
          setError(String(failure.message ?? failure))
        } finally {
          setBusy(false)
        }
      }, [loadTree, sessionId])

      const submitTrash = useCallback(async (node) => {
        setBusy(true)
        try {
          const result = await request('POST', '/trash', { session: sessionId, path: node.path })
          setNote(`已移到回收站`)
          setChecked((previous) => { const next = new Set(previous); next.delete(node.path); return next })
          await loadTree()
          setCurrent((previous) => (previous && previous.path === node.path ? null : previous))
        } catch (failure) {
          setError(String(failure.message ?? failure))
        } finally {
          setBusy(false)
        }
      }, [loadTree, sessionId])

      const buildPrompt = useCallback(async () => {
        const value = await request('POST', '/bundle', {
          session: sessionId,
          paths: checkedFiles,
          instruction: instruction.trim(),
        })
        return value.prompt
      }, [checkedFiles, instruction, sessionId])

      const fillDraft = useCallback(async () => {
        if (!inputActions?.setDraft) { setError('当前版本的会话没有 setDraft 接口，请手动复制。'); return }
        setBusy(true)
        try {
          const prompt = await buildPrompt()
          inputActions.setDraft(prompt)
          setNote(`已填入输入框：${checkedFiles.length} 个参考文件，${Math.round(prompt.length / 100) / 10} 千字`)
          setError('')
        } catch (failure) {
          setError(String(failure.message ?? failure))
        } finally {
          setBusy(false)
        }
      }, [buildPrompt, checkedFiles.length, inputActions])

      const handToAI = useCallback(async () => {
        if (!inputActions?.setDraft) { setError('当前版本的会话没有 setDraft 接口，无法自动交给 AI。'); return }
        setBusy(true)
        try {
          const prompt = await buildPrompt()
          inputActions.setDraft(prompt)
          await new Promise((resolve) => setTimeout(resolve, 120))
          if (typeof inputActions.submit !== 'function') {
            setNote('已填入输入框；这个版本没有 submit 接口，需要按回车发送。')
            return
          }
          inputActions.submit()
          setNote('已交给 AI。')
          setError('')
        } catch (failure) {
          setError(String(failure.message ?? failure))
        } finally {
          setBusy(false)
        }
      }, [buildPrompt, inputActions])

      const toggleDir = (path) => setExpanded((previous) => {
        const next = new Set(previous)
        if (next.has(path)) next.delete(path)
        else next.add(path)
        return next
      })

      const toggleCheck = (path) => setChecked((previous) => {
        const next = new Set(previous)
        if (next.has(path)) next.delete(path)
        else next.add(path)
        return next
      })

      const onEditorKeyDown = (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
          event.preventDefault()
          save()
        }
      }

      // Drag the divider to trade space between the tree and the editor.
      const startDrag = (event) => {
        const body = bodyRef.current
        if (!body || typeof window.addEventListener !== 'function') return
        event.preventDefault()
        const rect = body.getBoundingClientRect()
        const startY = event.clientY
        const startPct = splitPct
        setDragging(true)
        const move = (ev) => {
          const pct = startPct + ((ev.clientY - startY) / rect.height) * 100
          setSplitPct(Math.min(72, Math.max(22, pct)))
        }
        const up = () => {
          setDragging(false)
          window.removeEventListener('mousemove', move)
          window.removeEventListener('mouseup', up)
        }
        window.addEventListener('mousemove', move)
        window.addEventListener('mouseup', up)
      }

      const confirmDialog = () => {
        const pending = dialog
        setDialog(null)
        if (!pending) return
        if (pending.mode === 'create-file') submitCreate('file', pending.value)
        else if (pending.mode === 'create-dir') submitCreate('directory', pending.value)
        else if (pending.mode === 'rename') submitRename(pending.node, pending.value)
        else if (pending.mode === 'trash') submitTrash(pending.node)
        else if (pending.mode === 'switch') openFile(pending.path, true)
      }

      const matches = filter.trim()
        ? everyFile.filter((node) => node.path.toLowerCase().includes(filter.trim().toLowerCase()))
        : null

      const renderNode = (node, depth, flat) => {
        const isDir = node.type === 'directory'
        const open = isDir && !flat && expanded.has(node.path)
        const on = checked.has(node.path)
        const active = Boolean(current && current.path === node.path)
        const nonText = !isDir && node.text === false
        const childCount = isDir ? flatten(node.children).filter((leaf) => leaf.type === 'file').length : 0
        return h(
          React.Fragment,
          { key: node.path },
          h(
            'div',
            {
              className: `nd-row${active ? ' nd-active' : ''}`,
              style: { ...S.row(active), paddingLeft: 6 + depth * 14, opacity: nonText ? 0.6 : 1 },
              title: node.path,
              onClick: () => {
                if (isDir && !flat) toggleDir(node.path)
                else if (!isDir && !nonText) openFile(node.path)
                else if (nonText) setNote('这个文件不是文本，不能在这里编辑。')
              },
            },
            h('input', {
              type: 'checkbox',
              checked: on,
              disabled: nonText,
              title: isDir ? '勾选后，这个文件夹下的所有文本文件都会发给 AI' : '勾选后，这个文件会随指令发给 AI',
              style: { margin: 0, flex: '0 0 auto', accentColor: T.accent, width: 13, height: 13, cursor: 'pointer' },
              onClick: (event) => event.stopPropagation(),
              onChange: () => toggleCheck(node.path),
            }),
            h('span', { style: S.caret }, isDir && !flat
              ? h('span', { className: `nd-caret${open ? ' nd-caret-open' : ''}`, style: { display: 'flex' } }, icon('chevron', 11))
              : null),
            h('span', { style: { color: isDir ? T.accent : T.faint, display: 'flex', flex: '0 0 auto' } }, icon(isDir ? 'folder' : 'file', 13)),
            h('span', { style: { ...S.name, fontWeight: isDir ? 500 : 400 } }, node.name),
            isDir
              ? (childCount ? h('span', { style: S.meta }, childCount) : null)
              : h('span', { style: S.meta }, nonText ? '非文本' : formatSize(node.size)),
            h('span', { className: 'nd-actions', style: { display: 'flex', gap: 2, flex: '0 0 auto' } },
              h('button', {
                className: 'nd-ibtn', style: { color: T.faint }, title: '重命名或移动',
                onClick: (event) => { event.stopPropagation(); setDialog({ mode: 'rename', node, value: node.path }) },
              }, icon('pencil', 12)),
              h('button', {
                className: 'nd-ibtn', style: { color: T.faint }, title: '移到回收站',
                onClick: (event) => { event.stopPropagation(); setDialog({ mode: 'trash', node }) },
              }, icon('trash', 12)),
            ),
          ),
          isDir && open ? node.children.map((child) => renderNode(child, depth + 1, false)) : null,
        )
      }

      const renderDialog = () => {
        if (!dialog) return null
        const isTrash = dialog.mode === 'trash'
        const isSwitch = dialog.mode === 'switch'
        const needsInput = !isTrash && !isSwitch
        const title = dialog.mode === 'create-file' ? '新建章节'
          : dialog.mode === 'create-dir' ? '新建文件夹'
          : dialog.mode === 'rename' ? '重命名 / 移动'
          : isTrash ? '移到回收站'
          : '放弃未保存的修改？'
        return h(
          'div',
          {
            className: 'nd-overlay', style: S.overlay,
            onClick: () => setDialog(null),
          },
          h(
            'div',
            { className: 'nd-card', style: S.card, onClick: (event) => event.stopPropagation() },
            h('div', { style: S.cardTitle }, title),
            isTrash ? h('div', { style: { fontSize: 12, lineHeight: 1.6 } }, '确定把这个条目移到回收站吗？之后可以在 .novel-desk-trash 里找回。') : null,
            isSwitch ? h('div', { style: { fontSize: 12, lineHeight: 1.6 } }, '当前文件还有未保存的修改，切换后会丢失。') : null,
            dialog.node || dialog.path ? h('div', { style: S.cardPath }, dialog.node ? dialog.node.path : dialog.path) : null,
            needsInput ? h('input', {
              className: 'nd-field',
              style: S.field,
              value: dialog.value ?? '',
              autoFocus: true,
              ref: (element) => { if (element && element.focus) element.focus() },
              placeholder: dialog.mode === 'create-dir' ? '例如：正文/卷二/' : '例如：正文/卷二/第6章.md',
              onChange: (event) => setDialog({ ...dialog, value: event.target.value }),
              onKeyDown: (event) => {
                if (event.key === 'Enter') { event.preventDefault(); confirmDialog() }
                if (event.key === 'Escape') { event.preventDefault(); setDialog(null) }
              },
            }) : null,
            h(
              'div',
              { style: S.cardButtons },
              h('button', { className: 'nd-btn nd-ghost', style: S.btn('ghost'), onClick: () => setDialog(null) }, '取消'),
              h('button', {
                className: 'nd-btn', style: S.btn(isTrash || isSwitch ? 'danger' : 'primary'), disabled: busy,
                onClick: confirmDialog,
              }, isTrash ? '移到回收站' : isSwitch ? '放弃修改' : '确定'),
            ),
          ),
        )
      }

      const statusLine = error
        ? h('div', { style: S.noteWarn }, error)
        : h('div', { style: S.note }, note || (tree.truncated ? '目录条目过多，只显示了前 3000 项。' : ''))

      return h(
        'div',
        { style: S.root },
        // ---------------------------------------------------------- header
        h(
          'div',
          { style: S.header },
          h('span', { style: { color: T.accent, display: 'flex' } }, icon('book', 16)),
          h('span', { style: S.title }, '小说工作台'),
          h('span', { className: checkedFiles.length ? 'nd-badge-on' : '', style: S.badge(checkedFiles.length > 0) },
            loading ? '读取中…' : `${checkedFiles.length} 个参考`),
          h('button', { className: 'nd-ibtn', style: { color: T.faint }, onClick: loadTree, title: '重新读取目录' }, icon('refresh', 14)),
        ),
        h(
          'div',
          { style: S.body, ref: bodyRef },
          // -------------------------------------------------------- toolbar
          h(
            'div',
            { style: S.toolbar },
            h('div', { style: S.searchWrap },
              h('span', { style: S.searchIcon }, icon('search', 13)),
              h('input', {
                className: 'nd-field',
                style: { ...S.field, paddingLeft: 27 },
                placeholder: '筛选文件名',
                value: filter,
                onChange: (event) => setFilter(event.target.value),
              }),
            ),
            h('button', { className: 'nd-btn nd-ghost', style: S.btn('ghost'), onClick: () => setDialog({ mode: 'create-file', value: '正文/新的一章.md' }), disabled: busy, title: '新建章节' },
              icon('plus', 12), '章节'),
            h('button', { className: 'nd-btn nd-ghost', style: S.btn('ghost'), onClick: () => setDialog({ mode: 'create-dir', value: '' }), disabled: busy, title: '新建文件夹' },
              icon('folder', 12), '文件夹'),
            checked.size ? h('button', { className: 'nd-btn nd-ghost', style: { ...S.btn('ghost'), color: T.faint }, onClick: () => setChecked(new Set()), title: '清空所有勾选' }, '清空') : null,
          ),
          // ----------------------------------------------------------- tree
          h(
            'div',
            { className: 'nd-scroll', style: { ...S.tree, flex: `0 0 ${splitPct}%` } },
            matches
              ? matches.length
                ? matches.map((node) => renderNode(node, 0, true))
                : h('div', { style: S.empty }, icon('search', 18), h('span', null, '没有匹配的文件'))
              : tree.nodes.length
                ? tree.nodes.map((node) => renderNode(node, 0, false))
                : h('div', { style: S.empty }, icon('book', 20), h('span', null, '这个工作区还没有文件'), h('span', { style: { fontSize: 11 } }, '点「＋章节」开始写第一章')),
          ),
          // -------------------------------------------------------- divider
          h('div', {
            className: `nd-divider${dragging ? ' nd-dragging' : ''}`, style: S.divider,
            onMouseDown: startDrag, title: '拖动调整目录与编辑器的高度',
          }, h('div', { style: S.dividerGrip })),
          // --------------------------------------------------------- editor
          h(
            'div',
            { style: S.editorWrap },
            h(
              'div',
              { style: S.editorHead },
              h('span', { style: { color: T.faint, display: 'flex' } }, icon('file', 13)),
              h('span', { style: S.editorName, title: current ? current.path : '' }, current ? baseName(current.path) : '未打开文件'),
              current ? h('span', { style: { ...S.meta, color: dirty ? T.warn : T.faint }, title: dirty ? '有未保存的修改' : '已保存' }, `${words} 字${dirty ? ' ●' : ''}`) : null,
              h('button', {
                className: 'nd-btn nd-ghost', style: { ...S.btn('ghost'), padding: '3px 7px', fontSize: 11, color: T.faint },
                title: '切换正文字体（宋体 / 黑体）',
                onClick: () => setFontMode(fontMode === 'serif' ? 'sans' : 'serif'),
              }, fontMode === 'serif' ? '宋' : '黑'),
              h('button', {
                className: 'nd-btn', style: { ...S.btn(dirty ? 'primary' : 'ghost'), padding: '3px 9px', fontSize: 11 },
                onClick: save, disabled: !current || busy, title: '保存（Ctrl+S）',
              }, icon('check', 12), '保存'),
            ),
            current
              ? h('textarea', {
                  className: 'nd-editor nd-scroll',
                  style: S.editor(fontMode === 'serif'),
                  ref: editorRef,
                  value: current.text,
                  spellCheck: false,
                  onKeyDown: onEditorKeyDown,
                  onChange: (event) => setCurrent({ ...current, text: event.target.value }),
                })
              : h('div', { style: { ...S.empty, flex: '1 1 auto', justifyContent: 'center' } },
                  icon('book', 22),
                  h('span', null, '从上面的目录里选一章开始改稿'),
                  h('span', { style: { fontFamily: T.mono, fontSize: 10.5 } }, tree.root || '（工作区未知）')),
          ),
        ),
        // ---------------------------------------------------------- footer
        h(
          'div',
          { style: S.footer },
          h(
            'div',
            { style: S.sectionLabel },
            icon('send', 12),
            h('span', null, '交给 AI'),
            status === 'running'
              ? h('span', { className: 'nd-pulse', style: { marginLeft: 'auto', color: T.accent, display: 'flex', alignItems: 'center', gap: 4 } },
                  h('span', { style: { width: 6, height: 6, borderRadius: 3, background: T.accent, display: 'inline-block' } }), 'AI 正在写')
              : null,
          ),
          checkedFiles.length
            ? h('div', { style: S.refs },
                checkedFiles.slice(0, 12).map((path) => h('button', {
                  key: path, className: 'nd-chip', style: S.chip, title: `${path}（点击打开）`,
                  onClick: () => openFile(path),
                }, baseName(path))),
                checkedFiles.length > 12 ? h('span', { style: { ...S.meta, alignSelf: 'center' } }, `+${checkedFiles.length - 12}`) : null)
            : h('div', { style: S.note }, '先在目录里勾选这一章要参考的文件或文件夹。'),
          h('textarea', {
            className: 'nd-field nd-scroll',
            style: { ...S.field, minHeight: 48, resize: 'vertical', lineHeight: 1.6 },
            placeholder: '这章要怎么写？例如：按细纲写第 7 章，2000 字，延续冷判断短句的收束。',
            value: instruction,
            onChange: (event) => setInstruction(event.target.value),
          }),
          h(
            'div',
            { style: { display: 'flex', gap: 6 } },
            h('button', { className: 'nd-btn nd-ghost', style: { ...S.btn('ghost'), flex: '1 1 auto' }, onClick: fillDraft, disabled: busy }, '填入输入框'),
            h('button', { className: 'nd-btn', style: { ...S.btn('primary'), flex: '1.3 1 auto' }, onClick: handToAI, disabled: busy },
              icon('send', 12), '直接交给 AI'),
          ),
          statusLine,
        ),
        renderDialog(),
      )
    }

    // ------------------------------------------------------------- plugin body
    function apply(ctx) {
      const definition = {
        id: TAB_ID,
        kind: TAB_KIND,
        priority: 'extension',
        keepMounted: true,
        title: () => '小说',
        guide: [
          {
            id: 'novel-desk:open',
            order: 40,
            title: () => '小说工作台',
            description: () => '按文件夹整理书稿、勾选参考、就地改稿，并把请求交给当前会话的 AI。',
          },
        ],
      }
      ctx.effect(() => ctx.sidebarRightTabs.register(definition), 'novel-desk: tab type')
      ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
        { name: 'sidebar.right.pane.tab', key: TAB_ID },
        DeskPanel,
      )), 'novel-desk: tab body')
    }

    return {
      inject: ['slots', 'sidebarRightTabs', 'sidebarRight'],
      apply,
    }
  },
})
