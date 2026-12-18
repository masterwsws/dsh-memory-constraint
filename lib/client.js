/**
 * dsh-memory-constraint client bundle.
 *
 * Registers a `sidebar.panellist` entry (the global panel icon + label) and the
 * keyed `main` panel it switches to. The panel reads and writes AGENTS.md
 * through the host route under /dsh-memory-constraint.
 *
 * The primitives table is resolved defensively: if the host does not expose it,
 * the entry and the page still mount with plain elements.
 */
window.__ModuleLoader__.load({
  id: 'dsh-memory-constraint',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement

    let primitives = {}
    try {
      primitives = require('@deepseek-ai/dsh-client-ui-primitives') ?? {}
    } catch (error) {
      console.warn('dsh-memory-constraint: client-ui primitives unavailable', error)
    }

    /** Locale namespace owned by this plugin. */
    const NS = 'memory-constraint'
    /** Main panel key; also the sidebar list id. */
    const PANEL_ID = 'memory-constraint'
    /** Same-origin host route prefix. */
    const API = '/dsh-memory-constraint/api'

    const Button = primitives.Button ?? ((props) => h('button', {
      type: 'button',
      disabled: props.disabled,
      onClick: props.onClick,
      style: { padding: '5px 12px', fontSize: '12px' },
    }, props.children))
    const Tag = primitives.Tag ?? ((props) => h('span', {
      style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' },
    }, props.children))
    const Toast = primitives.Toast ?? null

    const zh = {
      panel: '记忆约束',
      title: '记忆约束',
      subtitle: '编辑全局与各工作区的 AGENTS.md 规则，保存后即时生效。',
      tabGlobal: '全局',
      tabWorkspace: '工作区',
      globalPath: '全局文件',
      loading: '读取中…',
      unused: '尚未创建',
      exists: '已存在',
      chars: '{n} 字符',
      save: '保存',
      revert: '撤销修改',
      saving: '保存中…',
      savedTitle: '已写入，即时生效',
      savedBody: '新规则对所有会话立即生效；清空后保存会撤销注入。',
      loadFailed: '读取失败',
      saveFailed: '写入失败',
      emptyHint: '此文件还不存在。输入内容后保存即可创建。',
      notImplemented: '工作区列表将在下一阶段接入。',
      wsSearch: '搜索工作区',
      refresh: '刷新',
      showHidden: '显示隐藏项',
      wsMissing: '目录不存在',
      wsHidden: '已隐藏',
      wsConfigured: '已配置',
      wsUnconfigured: '未配置',
      wsEmpty: '没有匹配的工作区。打开一个新目录的会话后会自动出现在这里。',
      cancel: '取消',
      unsavedTitle: '有未保存的修改',
      unsavedBody: '请先保存或撤销当前修改，再切换。',
      justNow: '刚刚',
      minutesAgo: ' 分钟前',
      hoursAgo: ' 小时前',
      daysAgo: ' 天前',
      addWorkspace: '添加工作区',
      addCancel: '取消添加',
      addHint: '粘贴工作区绝对路径，例如 D:\\...\\work',
      addConfirm: '添加',
      hide: '隐藏',
      unhide: '取消隐藏',
      hiddenDone: '已隐藏，不会删除任何文件',
      shownDone: '已取消隐藏',
      addedDone: '已添加',
      doneTitle: '已更新',
      lastModified: '最近修改',
      tabSessions: '会话',
      tabMemories: '记忆库',
      sessionUntitled: '未命名会话',
      noSessions: '还没有会话记录',
      noMatch: '没有匹配的会话',
      newMemorySaved: '已保存记忆并绑定到本会话（也可在其他会话选择）',
      newMemoryHint: '保存后自动绑定到本会话，其他会话不受影响',
      remove: '移除',
      searchMemories: '搜索记忆…',
      subagentsShort: '子代理',
      sessionsUnit: '个会话',
      boundCount: '{n} 条记忆',
      noBinding: '未绑定',
      selectMemories: '选择要绑定的记忆（保存后仅该会话生效）',
      noMemories: '还没有记忆，先到「记忆库」新建',
      sessionMemories: '本会话记忆',
      newSessionMemory: '新建会话记忆',
      noSessionMemories: '还没有本会话的记忆',
      sessionMemoryHint: '仅本会话可见；会话删除或归档时会随之消失，不进入记忆库',
      archivedTag: '已归档',
      sessionMemorySaved: '会话记忆已保存',
      sessionMemoryDeleted: '会话记忆已删除',
      nameOrTextRequired: '名称和内容都不能为空',
      level: '级别',
      levelInstruction: '指令级',
      levelUser: '对话级',
      searchSessions: '搜索会话',
      bindingSaved: '绑定已保存',
      bindingSavedBody: '该会话之后发消息时会带入这些记忆。',
      newMemory: '新建记忆',
      memoryName: '记忆名称',
      namePlaceholder: '例如：沟通偏好',
      memoryPlaceholder: '例如：用户偏好先给结论，再给细节。',
      saveMemory: '保存记忆',
      memorySaved: '记忆已保存',
      memoryDeleted: '记忆已删除',
      deleteMemory: '删除',
      confirmDelete: '确认删除',
      edit: '编辑',
      boundTargets: '绑定于 {n} 处',
      emptyMemories: '记忆库为空。新建一条记忆，然后到「会话」里绑定它。',
      includeSubagents: '应用到子代理',
      on: '开',
      off: '关',
      subagentsOn: '已启用：子代理也会注入记忆',
      subagentsOff: '已关闭：只有主会话注入记忆',
      revealed: '已打开文件位置',
      revealFailed: '打开文件位置失败',
      groupUngrouped: '未分组',
    }

    const en = {
      remove: 'Remove',
      searchMemories: 'Search memories…',
      sessionMemories: 'Session memories',
      newSessionMemory: 'New session memory',
      noSessionMemories: 'No session memory yet',
      sessionMemoryHint: 'Only this session sees it; it disappears when the session is deleted or archived and never enters the library',
      archivedTag: 'Archived',
      sessionMemorySaved: 'Session memory saved',
      sessionMemoryDeleted: 'Session memory deleted',
      nameOrTextRequired: 'Name and text are both required',
      level: 'Level',
      levelInstruction: 'Instruction',
      levelUser: 'Conversation',
      subagentsShort: 'Subagent',
      newMemorySaved: 'Saved and bound to this session (available in other sessions too)',
      newMemoryHint: 'Saved memory binds to this session only',
      panel: 'Memory Scope',
      title: 'Memory Scope',
      subtitle: 'Edit the global and per-workspace AGENTS.md rules. Saves take effect immediately.',
      tabGlobal: 'Global',
      tabWorkspace: 'Workspaces',
      globalPath: 'Global file',
      loading: 'Loading…',
      unused: 'Not created',
      exists: 'Exists',
      chars: '{n} chars',
      save: 'Save',
      revert: 'Revert',
      saving: 'Saving…',
      savedTitle: 'Saved — takes effect immediately',
      savedBody: 'The new rules apply to every session right away; saving an empty file removes the injection.',
      loadFailed: 'Read failed',
      saveFailed: 'Write failed',
      revealed: 'Opened file location',
      revealFailed: 'Could not open file location',
      emptyHint: 'This file does not exist yet. Type and save to create it.',
      notImplemented: 'The workspace list arrives in the next stage.',
      wsSearch: 'Search workspaces',
      refresh: 'Refresh',
      showHidden: 'Show hidden',
      wsMissing: 'Folder not found',
      wsHidden: 'Hidden',
      wsConfigured: 'Configured',
      wsUnconfigured: 'Not configured',
      wsEmpty: 'No matching workspaces. Open a session in a new folder and it shows up here.',
      cancel: 'Cancel',
      unsavedTitle: 'Unsaved changes',
      unsavedBody: 'Save or revert the current edits before switching.',
      justNow: 'just now',
      minutesAgo: ' min ago',
      hoursAgo: ' h ago',
      daysAgo: ' d ago',
      addWorkspace: 'Add workspace',
      addCancel: 'Cancel add',
      addHint: 'Paste an absolute workspace path, e.g. D:\\...\\work',
      addConfirm: 'Add',
      hide: 'Hide',
      unhide: 'Unhide',
      hiddenDone: 'Hidden — no files were deleted',
      shownDone: 'Shown again',
      addedDone: 'Added',
      doneTitle: 'Updated',
      lastModified: 'Modified',
      groupUngrouped: 'Ungrouped',
    }

    const pageStyle = {
      display: 'flex',
      flexDirection: 'column',
      gap: '16px',
      height: '100%',
      padding: '28px 32px',
      boxSizing: 'border-box',
      overflowY: 'auto',
    }

    const titleStyle = {
      margin: 0,
      fontSize: '17px',
      lineHeight: '26px',
      fontWeight: 600,
      color: 'var(--dsw-alias-label-primary)',
    }

    const subtitleStyle = {
      margin: 0,
      fontSize: '12px',
      lineHeight: '18px',
      color: 'var(--dsw-alias-label-tertiary)',
    }

    const tabRowStyle = {
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
    }

    const bodyStyle = {
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
      flex: 1,
      minHeight: 0,
    }

    const metaRowStyle = {
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      flexWrap: 'wrap',
      fontSize: '12px',
      lineHeight: '18px',
      color: 'var(--dsw-alias-label-secondary)',
    }

    const monoStyle = {
      fontFamily: 'var(--dsw-font-mono)',
      fontSize: '12px',
      color: 'var(--dsw-alias-label-tertiary)',
    }

    const listRowStyle = (active) => ({
      display: 'flex',
      flexDirection: 'column',
      gap: '2px',
      padding: '8px 10px',
      background: active ? 'var(--dsw-alias-bg-layer-3)' : 'var(--dsw-alias-bg-layer-2, transparent)',
      border: '1px solid var(--dsw-alias-border-l2)',
      borderRadius: 'var(--dsw-radius-md, 8px)',
      cursor: 'pointer',
    })

    const editorBoxStyle = {
      display: 'flex',
      flexDirection: 'column',
      gap: '6px',
      padding: '8px 10px',
      border: '1px solid var(--dsw-alias-border-l2)',
      borderRadius: 'var(--dsw-radius-md, 8px)',
      background: 'var(--dsw-alias-bg-layer-1)',
    }

    const textareaStyle = {
      flex: 1,
      minHeight: '260px',
      width: '100%',
      boxSizing: 'border-box',
      resize: 'vertical',
      padding: '12px 14px',
      fontFamily: 'var(--dsw-font-mono)',
      fontSize: '13px',
      lineHeight: '1.6',
      color: 'var(--dsw-alias-label-primary)',
      background: 'var(--dsw-alias-bg-layer-3)',
      border: '1px solid var(--dsw-alias-border-l2)',
      borderRadius: 'var(--dsw-radius-md, 8px)',
      outline: 'none',
    }

    const actionRowStyle = {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
    }

    const errorStyle = {
      fontSize: '12px',
      lineHeight: '18px',
      color: 'var(--dsw-alias-state-error-primary)',
    }

    const toastStyle = {
      position: 'fixed',
      right: '24px',
      bottom: '24px',
      maxWidth: '360px',
      padding: '10px 14px',
      fontSize: '12px',
      lineHeight: '18px',
      color: 'var(--dsw-alias-label-primary)',
      background: 'var(--dsw-alias-bg-layer-3)',
      border: '1px solid var(--dsw-alias-border-l2)',
      borderRadius: 'var(--dsw-radius-md, 8px)',
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.16)',
      zIndex: 50,
    }

    const inputStyle = {
      flex: '1 1 140px',
      minWidth: '0',
      padding: '4px 8px',
      fontSize: '12px',
      color: 'var(--dsw-alias-label-primary)',
      background: 'var(--dsw-alias-bg-layer-1)',
      border: '1px solid var(--dsw-alias-border-l2)',
      borderRadius: 'var(--dsw-radius-sm, 6px)',
    }

    const checkboxRowStyle = {
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      padding: '3px 0',
    }

    const emptyHintStyle = {
      fontSize: '12px',
      lineHeight: '18px',
      color: 'var(--dsw-alias-label-secondary)',
    }

    /** Format one locale string with `{n}` substitution. */
    function withCount(template, count) {
      return String(template).replace('{n}', String(count))
    }

    /**
     * Same-origin JSON call against the host route.
     * @param path - Path under API.
     * @param init - Optional fetch init.
     * @returns Parsed JSON body.
     */
    async function apiJson(path, init) {
      const options = Object.assign({ headers: { Accept: 'application/json' } }, init ?? {})
      if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
        options.body = JSON.stringify(options.body)
        options.headers = Object.assign({ 'content-type': 'application/json' }, options.headers)
      }
      const response = await fetch(API + path, options)
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(payload?.error ?? `HTTP ${response.status}`)
      }
      return payload
    }

    /**
     * The Memory Scope page mounted in the main column.
     * @param props - Slot props; `t` is the bound locale translator.
     * @returns The panel element tree.
     */
    function formatRelative(ms, t) {
      if (!ms) return '—'
      const minutes = Math.round((Date.now() - ms) / 60000)
      if (minutes < 1) return t('justNow')
      if (minutes < 60) return `${minutes}${t('minutesAgo')}`
      const hours = Math.round(minutes / 60)
      if (hours < 24) return `${hours}${t('hoursAgo')}`
      const days = Math.round(hours / 24)
      if (days < 30) return `${days}${t('daysAgo')}`
      const date = new Date(ms)
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      return `${date.getFullYear()}-${month}-${day}`
    }

    /** 毫秒时间：数字或 ISO 字符串转数字，无效返回 0。 */
    function toMs(value) {
      if (typeof value === 'number' && Number.isFinite(value)) return value
      if (typeof value === 'string' && value !== '') {
        const parsed = Date.parse(value)
        if (Number.isFinite(parsed)) return parsed
      }
      return 0
    }

    /** 左栏组内默认顺序：updatedAt 降序，tie 按 id 升序（dsh-client-ui-workspace tree.ts orderByRecency）。 */
    function sortByRecency(members) {
      return members.slice().sort((a, b) => {
        const ra = Number(a.updatedAt) || 0
        const rb = Number(b.updatedAt) || 0
        if (ra !== rb) return rb - ra
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
      })
    }

    /** 当前查看的会话：保留在 mainView 中的那条（tree.ts currentRowSessionId）。 */
    function currentRowSessionId(list) {
      if (!list || !list.byId) return undefined
      const hit = Object.values(list.byId).find((row) => Number(row && row.retainedBy && row.retainedBy.mainView) > 0)
      return hit ? hit.id : undefined
    }

    /** 左栏会话可见性（tree.ts sessionVisible）：排除 subagent/side；blank 只保留当前会话；归档按开关过滤。 */
    function sessionVisible(session, currentId, archivedSet, filter) {
      if (session.origin === 'subagent' || session.origin === 'side') return false
      if (session.blank && session.id !== currentId) return false
      if (filter === 'show') return true
      return !archivedSet.has(session.id)
    }

    /** 左栏组内分区（tree.ts sectionMembers）：blank 占位 → 置顶（未归档）→ 其余，各分区保持原顺序。 */
    function sectionMembers(members, pinnedSet, archivedSet) {
      const placeholders = []
      const leading = []
      const rest = []
      for (const member of members) {
        if (member.blank) placeholders.push(member)
        else if (!archivedSet.has(member.id) && pinnedSet.has(member.id)) leading.push(member)
        else rest.push(member)
      }
      return placeholders.concat(leading, rest)
    }

    /** 工作区显示标题：注册表 title 优先，其次路径最后一段。 */
    function workspaceDisplayName(title, p) {
      if (typeof title === 'string' && title.trim() !== '') return title
      const parts = String(p || '').split(/[\\/]/).filter(Boolean)
      return parts[parts.length - 1] || String(p || '')
    }

    function WorkspacePanel(props) {
      const { t, h, primitives, apiJson, onToast, onDirtyChange } = props
      const Button = primitives.Button
      const inputStyle = {
        flex: '1 1 140px',
        minWidth: '0',
        padding: '4px 8px',
        fontSize: '12px',
        color: 'var(--dsw-alias-label-primary)',
        background: 'var(--dsw-alias-bg-layer-1)',
        border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: 'var(--dsw-radius-sm, 6px)',
      }
      const [items, setItems] = React.useState(null)
      const [loading, setLoading] = React.useState(true)
      const [error, setError] = React.useState(null)
      const [query, setQuery] = React.useState('')
      const [showHidden, setShowHidden] = React.useState(false)
      const [editing, setEditing] = React.useState(null)
      const [adding, setAdding] = React.useState(false)
      const [addPath, setAddPath] = React.useState('')

      // DSH 全局标准 hooks（dsh-client-ui-workspace provideRoot）：订阅后左栏/面板同源实时更新。
      const useWsHook = typeof props.useWorkspaces === 'function' ? props.useWorkspaces : null
      const useSessHook = typeof props.useSessions === 'function' ? props.useSessions : null
      const wsSnap = useWsHook ? useWsHook((s) => s) : null
      const sessSnap = useSessHook ? useSessHook((s) => s) : null

      const dirty = editing !== null && editing.text !== editing.baseline

      React.useEffect(() => {
        onDirtyChange(dirty)
      }, [dirty, onDirtyChange])

      const load = React.useCallback(async () => {
        setLoading(true)
        setError(null)
        try {
          const data = await apiJson('/list')
          setItems(Array.isArray(data.workspaces) ? data.workspaces : [])
        } catch (err) {
          setError(`${t('loadFailed')}: ${err?.message ?? err}`)
        } finally {
          setLoading(false)
        }
      }, [apiJson, t])

      React.useEffect(() => { void load() }, [load])

      // 实时工作区：以 DSH workspaces 快照为准（顺序/标题/成员数实时），Host /list 补充规则文件与隐藏状态。
      const liveItems = React.useMemo(() => {
        if (!wsSnap || !Array.isArray(wsSnap.items) || wsSnap.items.length === 0) return null
        const hostRows = Array.isArray(items) ? items : []
        const byId = new Map()
        for (const row of hostRows) {
          if (!row) continue
          if (row.workspaceId) byId.set(row.workspaceId, row)
          if (row.id) byId.set(row.id, row)
        }
        const byPath = new Map()
        for (const row of hostRows) if (row && typeof row.path === 'string') byPath.set(row.path.toLowerCase(), row)
        const sessById = sessSnap && sessSnap.byId ? sessSnap.byId : null
        const out = []
        // Host /list 已加载完成后，用它判断空壳工作区：会话数为 0 且 Host 判定目录不存在
        // （host 行缺失说明已被 Host 过滤，或 host.missing 为真）。这类条目左栏已不展示，
        // 实时快照（useWorkspaces）可能仍残留登记，这里一并跳过，避免幽灵条目。
        const hostListLoaded = Array.isArray(items)
        for (const w of wsSnap.items) {
          const host = byId.get(w.workspaceId)
            || (typeof w.path === 'string' ? byPath.get(w.path.toLowerCase()) : undefined)
            || byId.get('ws-' + (w.workspaceId || '').slice(0, 4))
          const memberCount = Array.isArray(w.sessionIds) ? w.sessionIds.length : 0
          if (hostListLoaded && memberCount === 0 && (!host || host.missing === true)) continue
          let lastActive = host ? host.lastActive : null
          if (sessById && Array.isArray(w.sessionIds)) {
            let newest = 0
            for (const id of w.sessionIds) {
              const s = sessById[id]
              if (s && Number(s.updatedAt) > newest) newest = Number(s.updatedAt)
            }
            if (newest > 0) lastActive = newest
          }
          if (!lastActive) lastActive = toMs(w.updatedAt) || toMs(w.createdAt) || null
          const exists = host ? host.exists !== false : true
          out.push({
            id: w.workspaceId,
            workspaceId: w.workspaceId,
            path: w.path,
            dirName: host ? host.dirName : null,
            displayName: workspaceDisplayName(w.title, w.path),
            exists,
            hasRules: Boolean(host && host.hasRules),
            stSize: host ? host.stSize || 0 : 0,
            lastActive,
            source: 'auto',
            hidden: Boolean(host && host.hidden),
            missing: host ? Boolean(host.missing) || !exists : false,
            sessionCount: Array.isArray(w.sessionIds) ? w.sessionIds.length : 0,
          })
        }
        const seen = new Set(out.map((row) => String(row.path || '').toLowerCase()))
        for (const row of hostRows) {
          if (!row || row.source !== 'manual') continue
          const key = String(row.path || '').toLowerCase()
          if (seen.has(key)) continue
          seen.add(key)
          out.push(row)
        }
        return out
      }, [wsSnap, sessSnap, items])

      const open = React.useCallback(async (item) => {
        const isActive = editing !== null && editing.id === item.id
        if (isActive) {
          if (dirty) {
            onToast(t('unsavedTitle'), t('unsavedBody'))
            return
          }
          setEditing(null)
          return
        }
        if (dirty) {
          onToast(t('unsavedTitle'), t('unsavedBody'))
          return
        }
        if (!item.path || item.missing) {
          onToast(t('wsMissing'), item.dirName ?? '')
          return
        }
        setEditing({ id: item.id, path: item.path, text: '', baseline: '', exists: false, loading: true, saving: false, error: null })
        try {
          const data = await apiJson(`/read?scope=workspace&path=${encodeURIComponent(item.path)}`)
          const nextText = data.text ?? ''
          setEditing({ id: item.id, path: item.path, text: nextText, baseline: nextText, exists: Boolean(data.exists), loading: false, saving: false, error: null })
        } catch (err) {
          setEditing({ id: item.id, path: item.path, text: '', baseline: '', exists: false, loading: false, saving: false, error: `${t('loadFailed')}: ${err?.message ?? err}` })
        }
      }, [editing, dirty, apiJson, t, onToast])

      const save = React.useCallback(async () => {
        if (editing === null) return
        setEditing((prev) => (prev === null ? prev : { ...prev, saving: true, error: null }))
        try {
          await apiJson('/save', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ scope: 'workspace', path: editing.path, text: editing.text }),
          })
          setEditing((prev) => (prev === null ? prev : { ...prev, baseline: prev.text, exists: true, saving: false }))
          onToast(t('savedTitle'), t('savedBody'))
          void load()
        } catch (err) {
          setEditing((prev) => (prev === null ? prev : { ...prev, saving: false, error: `${t('saveFailed')}: ${err?.message ?? err}` }))
        }
      }, [editing, apiJson, onToast, t, load])

      const cancel = React.useCallback(() => {
        setEditing(null)
      }, [])

      const revealItem = async (item) => {
        const target = item.path ?? item.dirName ?? ''
        if (!target) return
        try {
          await apiJson('/reveal', { method: 'POST', body: { path: target } })
          onToast(t('revealed'), target)
        } catch (err) {
          onToast(t('revealFailed'), err?.message ?? String(err))
        }
      }

      const manage = React.useCallback(async (op, item) => {
        const body = {
          op,
          path: item?.path ?? addPath,
          dirName: item?.dirName ?? null,
        }
        try {
          const data = await apiJson('/manage', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          })
          setItems(Array.isArray(data.workspaces) ? data.workspaces : [])
          onToast(t('doneTitle'), op === 'hide' ? t('hiddenDone') : op === 'unhide' ? t('shownDone') : t('addedDone'))
          return true
        } catch (err) {
          onToast(t('saveFailed'), err?.message ?? String(err))
          return false
        }
      }, [apiJson, addPath, onToast, t])

      const statusOf = (item) => {
        if (item.missing || !item.exists) return { icon: '⚠', label: t('wsMissing'), muted: true }
        if (item.hasRules) return { icon: '●', label: t('wsConfigured'), muted: false }
        return { icon: '○', label: t('wsUnconfigured'), muted: true }
      }

      const sourceItems = liveItems ?? items ?? []
      const visible = sourceItems.filter((item) => {
        if (!showHidden && item.hidden) return false
        const needle = query.trim().toLowerCase()
        if (!needle) return true
        return `${item.displayName ?? ''} ${item.path ?? ''} ${item.dirName ?? ''}`.toLowerCase().includes(needle)
      })

      const renderRow = (item) => {
        const state = statusOf(item)
        const active = editing !== null && editing.id === item.id
        const row = h('div', {
          role: 'button',
          tabIndex: 0,
          onClick: () => { void open(item) },
          onKeyDown: (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              void open(item)
            }
          },
          style: {
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
            padding: '8px 10px',
            background: active ? 'var(--dsw-alias-bg-layer-3)' : 'var(--dsw-alias-bg-layer-2, transparent)',
            border: '1px solid var(--dsw-alias-border-l2)',
            borderRadius: 'var(--dsw-radius-md, 8px)',
            cursor: 'pointer',
          },
        },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
            h('span', { style: { fontSize: '13px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, item.displayName ?? item.id),
            item.hidden ? h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, t('wsHidden')) : null,
            h('span', { style: { marginLeft: 'auto', fontSize: '11px', color: state.muted ? 'var(--dsw-alias-label-secondary)' : 'var(--dsw-alias-label-primary)' } }, `${state.icon} ${state.label}`),
          ),
          h('div', {
            style: { fontSize: '11px', lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)', wordBreak: 'break-all', cursor: 'pointer' },
            title: t('revealed'),
            onClick: (event) => {
              event.stopPropagation()
              if (item.missing || !item.path) { onToast(t('wsMissing'), ''); return }
              revealItem(item)
            },
          }, item.path ?? item.dirName ?? ''),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
            h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, formatRelative(item.lastActive, t)),
            h('span', { style: { marginLeft: 'auto' } },
              h(Button, {
                variant: 'outline',
                size: 'sm',
                onClick: (event) => {
                  event?.stopPropagation?.()
                  void manage(item.hidden ? 'unhide' : 'hide', item)
                },
              }, item.hidden ? t('unhide') : t('hide')),
            ),
          ),
        )
        const editor = active ? h('div', {
          style: {
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            padding: '8px 10px',
            border: '1px solid var(--dsw-alias-border-l2)',
            borderRadius: 'var(--dsw-radius-md, 8px)',
            background: 'var(--dsw-alias-bg-layer-1)',
          },
        },
          h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } },
            h('span', { style: { ...monoStyle, wordBreak: 'break-all' }, title: editing.path }, 'AGENTS.md'),
            h('span', null, withCount(t('chars'), editing.text.length)),
            editing.exists ? null : h('span', null, t('emptyHint')),
          ),
          editing.error ? h('div', { style: errorStyle }, editing.error) : null,
          editing.loading
            ? h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } }, t('loading'))
            : h('textarea', {
                value: editing.text,
                spellCheck: false,
                'aria-label': t('tabWorkspace'),
                placeholder: t('emptyHint'),
                onChange: (event) => {
                  const next = event.target.value
                  setEditing((prev) => (prev === null ? prev : { ...prev, text: next }))
                },
                style: textareaStyle,
              }),
          h('div', { style: actionRowStyle },
            h(Button, {
              variant: 'primary',
              size: 'sm',
              disabled: editing.loading || editing.saving || editing.text === editing.baseline,
              onClick: () => { void save() },
            }, editing.saving ? t('saving') : t('save')),
            h(Button, {
              variant: 'outline',
              size: 'sm',
              disabled: editing.saving,
              onClick: cancel,
            }, t('cancel')),
          ),
        ) : null
        return h('div', { key: item.id, style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, row, editor)
      }

      return h('div', { style: bodyStyle },
        h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' } },
          h('input', {
            value: query,
            placeholder: t('wsSearch'),
            'aria-label': t('wsSearch'),
            onChange: (event) => { setQuery(event.target.value) },
            style: inputStyle,
          }),
          h(Button, {
            variant: 'outline',
            size: 'sm',
            disabled: loading,
            onClick: () => { void load() },
          }, t('refresh')),
          h(Button, {
            variant: 'outline',
            size: 'sm',
            onClick: () => { setAdding((value) => !value) },
          }, adding ? t('addCancel') : t('addWorkspace')),
          h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer' } },
            h('input', {
              type: 'checkbox',
              checked: showHidden,
              onChange: (event) => { setShowHidden(event.target.checked) },
            }),
            t('showHidden'),
          ),
        ),
        adding ? h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' } },
          h('input', {
            value: addPath,
            placeholder: t('addHint'),
            'aria-label': t('addHint'),
            onChange: (event) => { setAddPath(event.target.value) },
            onKeyDown: (event) => {
              if (event.key === 'Enter' && addPath.trim() !== '') {
                event.preventDefault()
                void manage('add', null).then((ok) => {
                  if (ok) {
                    setAdding(false)
                    setAddPath('')
                  }
                })
              }
            },
            style: inputStyle,
          }),
          h(Button, {
            variant: 'primary',
            size: 'sm',
            disabled: addPath.trim() === '',
            onClick: () => {
              void manage('add', null).then((ok) => {
                if (ok) {
                  setAdding(false)
                  setAddPath('')
                }
              })
            },
          }, t('addConfirm')),
        ) : null,
        error ? h('div', { style: errorStyle }, error) : null,
        loading && items === null && liveItems === null
          ? h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } }, t('loading'))
          : null,
        (items !== null || liveItems !== null) && visible.length === 0
          ? h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } }, t('wsEmpty'))
          : null,
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, visible.map(renderRow)),
      )
    }

    /**
     * 会话列表 + 绑定记忆面板。
     */
    function SessionsPanel(props) {
      const { t, h, primitives, apiJson, onToast, onDirtyChange } = props
      const [sessions, setSessions] = React.useState(null)
      const [memories, setMemories] = React.useState([])
      const [bindings, setBindings] = React.useState([])
      const [loading, setLoading] = React.useState(false)
      const [error, setError] = React.useState('')
      const [query, setQuery] = React.useState('')
      const [collapsed, setCollapsed] = React.useState({})
      const [editing, setEditing] = React.useState(null)
      const [selected, setSelected] = React.useState([])
      const [baseline, setBaseline] = React.useState([])
      const [saving, setSaving] = React.useState(false)
      const [subagentsDraft, setSubagentsDraft] = React.useState(false)
      const [subagentsBaseline, setSubagentsBaseline] = React.useState(false)
      const [memoryQuery, setMemoryQuery] = React.useState('')
      const [showHidden, setShowHidden] = React.useState(false)
      const [dropdownOpen, setDropdownOpen] = React.useState(false)
      const [expanded, setExpanded] = React.useState(false)
      const [sessionMemories, setSessionMemories] = React.useState({})
      const [sessionEdit, setSessionEdit] = React.useState(null)
      const [sessionSaving, setSessionSaving] = React.useState(false)
      const [ownConfirm, setOwnConfirm] = React.useState(null)
      const loadedRef = React.useRef(false)
      const selectedRef = React.useRef([])
      const baselineRef = React.useRef([])

      // DSH 全局标准 hooks：与左栏同一个 sessions/workspaces 快照来源，实时同步。
      const useWsHook = typeof props.useWorkspaces === 'function' ? props.useWorkspaces : null
      const useSessHook = typeof props.useSessions === 'function' ? props.useSessions : null
      const wsSnap = useWsHook ? useWsHook((s) => s) : null
      const sessSnap = useSessHook ? useSessHook((s) => s) : null
      // 会话列表以快照为实时来源；HTTP /sessions 兜底且提供已归档标记。快照不可用（如老版宿主）时用 HTTP。
      const liveSessions = React.useMemo(() => {
        if (!sessSnap || !sessSnap.byId || !wsSnap || !Array.isArray(wsSnap.items)) return null
        if (sessSnap.phase === 'pending' && Object.keys(sessSnap.byId).length === 0) return null
        const archivedSet = new Set(Array.isArray(wsSnap.archivedSessionIds) ? wsSnap.archivedSessionIds : [])
        const hostBySession = new Map()
        for (const row of Array.isArray(sessions) ? sessions : []) if (row && row.id) hostBySession.set(row.id, row)
        const currentId = currentRowSessionId(sessSnap)
        const filter = showHidden ? 'show' : 'default'
        const out = []
        const seen = new Set()
        for (const w of wsSnap.items) {
          for (const id of Array.isArray(w.sessionIds) ? w.sessionIds : []) {
            if (seen.has(id)) continue
            const s = sessSnap.byId[id]
            if (!s) continue
            seen.add(id)
            if (!sessionVisible(s, currentId, archivedSet, filter)) continue
            const host = hostBySession.get(id)
            out.push({
              id: s.id,
              title: typeof s.title === 'string' && s.title.trim() ? s.title : (typeof host?.title === 'string' ? host.title : ''),
              workspace: typeof s.cwd === 'string' && s.cwd !== '' ? s.cwd : w.path,
              workspaceDir: host?.dirName ?? null,
              workspaceId: w.workspaceId,
              workspaceTitle: w.title || '',
              lastActive: toMs(s.updatedAt),
              updatedAt: toMs(s.updatedAt),
              archived: archivedSet.has(id),
              blank: s.blank === true,
              origin: s.origin,
            })
          }
        }
        // 未入册的游离会话（strays）按 recency 降序放未分组（与左栏 Ungrouped 一致）。
        const stray = []
        for (const id of Object.keys(sessSnap.byId)) {
          if (seen.has(id)) continue
          const s = sessSnap.byId[id]
          if (!s) continue
          if (!sessionVisible(s, currentId, archivedSet, filter)) continue
          const host = hostBySession.get(id)
          stray.push({
            id: s.id,
            title: typeof s.title === 'string' && s.title.trim() ? s.title : (typeof host?.title === 'string' ? host.title : ''),
            workspace: null,
            workspaceDir: null,
            workspaceId: null,
            workspaceTitle: '',
            lastActive: toMs(s.updatedAt),
            updatedAt: toMs(s.updatedAt),
            archived: archivedSet.has(id),
            blank: s.blank === true,
            origin: s.origin,
          })
        }
        out.push(...sortByRecency(stray))
        // 组内默认顺序 updatedAt 降序，置顶优先，blank 占位最前（各分区）。
        const pinnedSet = new Set(Array.isArray(wsSnap.pinnedSessionIds) ? wsSnap.pinnedSessionIds : [])
        const grouped = new Map()
        for (const row of out) {
          const key = row.workspaceId ?? ''
          if (!grouped.has(key)) grouped.set(key, [])
          grouped.get(key).push(row)
        }
        const ordered = []
        for (const w of wsSnap.items) {
          ordered.push(...sectionMembers(sortByRecency(grouped.get(w.workspaceId) ?? []), pinnedSet, archivedSet))
        }
        ordered.push(...sectionMembers(sortByRecency(grouped.get('') ?? []), pinnedSet, archivedSet))
        return ordered
      }, [sessSnap, wsSnap, sessions, showHidden])
      const displaySessions = liveSessions ?? sessions

      const searchStyle = { flex: '1 1 120px', minWidth: '0', height: '30px', boxSizing: 'border-box', padding: '0 10px', fontSize: '12px', borderRadius: '8px', color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-layer-1)', border: '1px solid var(--dsw-alias-border-l2)' }
      const shortPath = (p) => {
        const parts = String(p || '').split(/[\\/]/).filter(Boolean)
        return parts.slice(-2).join('/') || String(p || '')
      }
      const groupRowStyle = { display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 6px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600, lineHeight: '1.4' }
      const groupSubStyle = { fontSize: '11px', opacity: 0.55, padding: '0 8px 2px 26px', lineHeight: '1.4', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
      const groupBodyStyle = { paddingLeft: '8px' }
      const rowMainStyle = { display: 'flex', alignItems: 'flex-start', gap: '8px' }
      const itemTitleStyle = { display: 'block', fontSize: '13px', lineHeight: '1.5', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
      const pathStyle = { fontSize: '11px', opacity: 0.55, lineHeight: '1.4', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }

      selectedRef.current = selected
      baselineRef.current = baseline

      const load = async () => {
        setLoading(true)
        setError('')
        try {
          const cid = sessSnap ? currentRowSessionId(sessSnap) : undefined
          const cur = cid ? '&current=' + encodeURIComponent(cid) : ''
          const [res, memRes] = await Promise.all([
            apiJson('/sessions' + (loadedRef.current ? '?refresh=1&' : '?') + 'includeArchived=' + (showHidden ? '1' : '0') + cur),
            apiJson('/memories'),
          ])
          setSessions(res.sessions)
          loadedRef.current = true
          setMemories(memRes.memories || [])
          setBindings(memRes.bindings || [])
          setSessionMemories(memRes.sessionMemories || {})
          const target = selectedRef.current.length ? selectedRef.current : baselineRef.current
          const next = []
          for (const id of target) {
            const still = (memRes.memories || []).some((m) => m.id === id)
            if (still && !next.includes(id)) next.push(id)
          }
          setSelected(next)
          setBaseline(next)
        } catch (err) {
          setError(String(err && err.message ? err.message : err))
        } finally {
          setLoading(false)
        }
      }

      React.useEffect(() => { load() }, [showHidden])

      const bindingOf = (sid) => {
        const hit = bindings.find((b) => b.target === 'session:' + sid)
        return hit ? hit.memoryIds : []
      }

      const revealMemoryPath = async (target) => {
        if (!target) return
        try {
          await apiJson('/reveal', { method: 'POST', body: { path: target } })
          onToast(t('revealed'), target)
        } catch (err) {
          onToast(t('revealFailed'), err?.message ?? String(err))
        }
      }

      const titleOf = (sid) => {
        const item = displaySessions ? displaySessions.find((x) => x.id === sid) : null
        return (item && item.title) || t('sessionUntitled')
      }

      const subagentsOf = (sid) => {
        const hit = bindings.find((b) => b.target === 'session:' + sid)
        if (hit) return hit.subagents === true
        const item = displaySessions ? displaySessions.find((x) => x.id === sid) : null
        return Boolean(item && item.subagents === true)
      }

      const sameSet = (a, b) => a.length === b.length && a.every((id) => b.includes(id))

      const isDirty = () => !sameSet(selected, baseline) || subagentsDraft !== subagentsBaseline

      React.useEffect(() => {
        onDirtyChange(isDirty())
      }, [selected, baseline])

      React.useEffect(() => () => { onDirtyChange(false) }, [])

      const toggleRow = (sid) => {
        if (editing && editing.id === sid) {
          if (isDirty()) {
            onToast(t('unsavedTitle'), t('unsavedBody'))
            return
          }
          setEditing(null)
          return
        }
        if (isDirty() && editing) {
          onToast(t('unsavedTitle'), t('unsavedBody'))
          return
        }
        const bound = bindingOf(sid)
        const subagents = subagentsOf(sid)
        setEditing({ id: sid })
        setSelected(bound)
        setBaseline(bound)
        setSubagentsDraft(subagents)
        setSubagentsBaseline(subagents)
        setMemoryQuery('')
        setDropdownOpen(false)
        setExpanded(false)
        setSessionEdit(null)
        setOwnConfirm(null)
      }

      const toggleGroup = (key) => {
        setCollapsed((prev) => {
          const next = { ...prev }
          if (next[key]) delete next[key]
          else next[key] = true
          return next
        })
      }

      const ownMemoriesOf = (sid) => {
        const list = sessionMemories['session:' + sid]
        return Array.isArray(list) ? list : []
      }

      const saveOwnMemory = async () => {
        if (sessionEdit === null || editing === null) return
        const name = sessionEdit.name.trim()
        if (name === '' || sessionEdit.text.trim() === '') {
          onToast(t('saveFailed'), t('nameOrTextRequired'))
          return
        }
        setSessionSaving(true)
        try {
          const data = await apiJson('/session-memory/save', {
            method: 'POST',
            body: {
              sessionId: editing.id,
              id: sessionEdit.isNew ? undefined : sessionEdit.id,
              name,
              text: sessionEdit.text,
              level: sessionEdit.level === 'user' ? 'user' : 'instruction',
            },
          })
          if (data.sessionMemories) setSessionMemories(data.sessionMemories)
          setSessionEdit(null)
          onToast(t('sessionMemorySaved'), '')
        } catch (err) {
          onToast(t('saveFailed'), String(err && err.message ? err.message : err))
        } finally {
          setSessionSaving(false)
        }
      }

      const removeOwnMemory = async (memory) => {
        if (editing === null) return
        if (ownConfirm !== memory.id) {
          setOwnConfirm(memory.id)
          return
        }
        try {
          const data = await apiJson('/session-memory/delete', {
            method: 'POST',
            body: { sessionId: editing.id, id: memory.id },
          })
          if (data.sessionMemories) setSessionMemories(data.sessionMemories)
          setOwnConfirm(null)
          onToast(t('sessionMemoryDeleted'), '')
        } catch (err) {
          onToast(t('saveFailed'), String(err && err.message ? err.message : err))
        }
      }

      const save = async () => {
        if (!editing) return
        setSaving(true)
        try {
          await apiJson('/bind', { method: 'POST', body: { target: 'session:' + editing.id, memoryIds: selected, subagents: subagentsDraft } })
          setBaseline(selected)
          setSubagentsBaseline(subagentsDraft)
          setBindings((prev) => {
            const target = 'session:' + editing.id
            const next = prev.filter((b) => b.target !== target)
            const binding = { target, memoryIds: selected }
            if (subagentsDraft) binding.subagents = true
            next.push(binding)
            return next
          })
          setSessions((prev) => prev === null ? prev : prev.map((x) => x.id === editing.id ? { ...x, subagents: subagentsDraft } : x))
          onToast(t('bindingSaved'), t('bindingSavedBody'))
          setEditing(null)
        } catch (err) {
          onToast(t('toBeImplemented'), String(err && err.message ? err.message : err))
        } finally {
          setSaving(false)
        }
      }

      if (displaySessions === null) return h('div', { style: { padding: '16px 0', fontSize: '12px', opacity: 0.6 } }, t('loading'))
      if (error && liveSessions === null) return h('div', { style: errorStyle }, error)

      const q = query.trim().toLowerCase()
      // 工作区分组：以 DSH 工作区注册表顺序为准（与左栏分组顺序一致），保留空组；
      // 未入册会话进入末尾「未分组」。取不到 workspaces 快照时退回按会话 cwd 聚合。
      const groupList = []
      if (wsSnap && Array.isArray(wsSnap.items) && wsSnap.items.length > 0) {
        const byPath = new Map()
        for (const s of displaySessions) {
          const key = s.workspaceId ?? (s.workspace || s.workspaceDir || 'unknown')
          if (!byPath.has(key)) byPath.set(key, [])
          byPath.get(key).push(s)
        }
        for (const w of wsSnap.items) {
          const members = byPath.get(w.workspaceId) ?? []
          // 空壳工作区（登记里无会话成员、面板里也无会话行，如已删除文件夹的「测试」）：
          // 不建组，避免留下点开也没内容的空分组。
          if (members.length === 0 && (!Array.isArray(w.sessionIds) || w.sessionIds.length === 0)) continue
          groupList.push({
            key: w.workspaceId,
            dir: w.path,
            title: workspaceDisplayName(w.title, w.path),
            items: members,
          })
        }
        const strayGroup = byPath.get('') ?? byPath.get('unknown') ?? []
        // 兜底：非空且不归属已列工作区的行也进未分组
        const listedWs = new Set(wsSnap.items.map((w) => w.workspaceId))
        for (const [key, rows] of byPath) {
          if (listedWs.has(key)) continue
          if (key === '' || key === 'unknown') continue
          strayGroup.push(...rows)
        }
        if (strayGroup.length > 0) groupList.push({ key: 'ungrouped', dir: '', title: t('groupUngrouped'), items: sortByRecency(strayGroup) })
      } else {
        const byKey = new Map()
        for (const s of displaySessions) {
          const key = s.workspace || s.workspaceDir || 'unknown'
          if (!byKey.has(key)) {
            const g = { key, dir: s.workspace || s.workspaceDir, title: workspaceDisplayName(s.workspaceTitle, s.workspace || s.workspaceDir), items: [] }
            byKey.set(key, g)
            groupList.push(g)
          }
          byKey.get(key).items.push(s)
        }
      }
      const visibleGroups = groupList
        .map((g) => ({
          key: g.key,
          dir: g.dir,
          title: g.title,
          all: g.items,
          items: q ? g.items.filter((s) => String(s.title || '').toLowerCase().includes(q)) : g.items,
        }))
        .filter((g) => (q ? g.items.length > 0 : true))

      const workspaceName = (dir) => String(dir || '').split(/[\\/]/).filter(Boolean).pop() || String(dir || '')

      return h('div', null,
        h('div', { style: actionRowStyle },
          h('input', {
            style: searchStyle,
            placeholder: t('searchSessions'),
            value: query,
            onChange: (e) => { setQuery(e.target.value) },
          }),
          h(Button, { small: true, disabled: loading, onClick: load }, loading ? t('refreshing') : t('refresh')),
          h('label', { style: { display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', cursor: 'pointer', opacity: 0.85, flexShrink: 0 } },
            h('input', { type: 'checkbox', checked: showHidden, onChange: (e) => { setShowHidden(e.target.checked) } }),
            t('showHidden'),
          ),
        ),
        displaySessions.length === 0
          ? h('div', { style: emptyHintStyle }, t('noSessions'))
          : visibleGroups.length === 0
            ? h('div', { style: emptyHintStyle }, t('noMatch'))
            : h('div', null, visibleGroups.map((g) => {
              const open = q !== '' || collapsed[g.key] === true
              const boundCount = g.all.filter((s) => bindingOf(s.id).length > 0).length
              return h('div', { key: 'g:' + g.key, style: { marginBottom: '10px' } },
                h('div', { style: groupRowStyle, onClick: () => { toggleGroup(g.key) } },
                  primitives.Icon ? h(primitives.Icon, { name: open ? 'IconArrowDown' : 'IconArrowRight', size: 14 }) : h('span', { style: { fontSize: '10px', width: '14px', display: 'inline-block' } }, open ? '▾' : '▸'),
                  h('span', { title: g.dir || g.key, style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, g.title || workspaceName(g.dir)),
                  h(Tag, { tone: 'info' }, String(g.all.length) + ' ' + t('sessionsUnit')),
                  boundCount > 0 ? h(Tag, { tone: 'success' }, withCount(t('boundCount'), boundCount)) : null,
                ),
                open
                  ? h('div', { style: groupBodyStyle }, g.items.map((s) => renderSession(s)))
                  : null,
              )
            })),
      )

      function renderSession(s) {
        const bound = bindingOf(s.id)
        const open = editing && editing.id === s.id
        return h('div', { key: s.id, style: { marginBottom: '4px' } },
          h('div', { style: { ...listRowStyle(open), marginLeft: '6px' }, onClick: () => { toggleRow(s.id) } },
            h('div', { style: rowMainStyle },
              h('div', { style: { flex: 1, minWidth: 0 } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
                  h('span', { style: { ...itemTitleStyle, flex: 1, minWidth: 0 } }, s.title || t('sessionUntitled')),
                  s.archived ? h(Tag, { tone: 'info' }, t('archivedTag')) : null,
                ),
                h('div', { style: pathStyle, title: s.workspace || '' },
                  formatRelative(s.lastActive, t) + ' · ' + shortPath(s.workspace)),
              ),
              bound.length > 0
                ? h('div', { style: { display: 'flex', gap: '4px', alignItems: 'center' } },
                  h(Tag, { tone: 'success' }, withCount(t('boundCount'), bound.length)),
                  subagentsOf(s.id) ? h(Tag, { tone: 'info' }, t('subagentsShort')) : null)
                : h(Tag, { tone: 'info' }, t('noBinding')),
            ),
          ),
          open ? renderEditor(s) : null,
        )
      }

      function renderEditor(s) {
        const selectedMemories = memories.filter((m) => selected.includes(m.id))
        const ownMemories = ownMemoriesOf(s.id)
        const q = memoryQuery.trim().toLowerCase()
        const filtered = q ? memories.filter((m) => m.name.toLowerCase().includes(q)) : memories
        const chipStyle = { display: 'inline-flex', alignItems: 'center', padding: '2px 6px', borderRadius: '6px', border: '1px solid var(--dsw-alias-border-l2)', fontSize: '12px' }
        const dropStyle = { position: 'absolute', top: '34px', left: 0, right: 0, zIndex: 20, maxHeight: '200px', overflowY: 'auto', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: '8px', background: 'var(--dsw-alias-bg-layer-2)', padding: '4px' }
        const itemStyle = { padding: '6px 8px', cursor: 'pointer', borderRadius: '6px', fontSize: '12px' }
        return h('div', {
          style: { ...editorBoxStyle, marginLeft: '6px' },
          onClick: (e) => { e.stopPropagation() },
        },
          h('button', {
            type: 'button',
            style: { display: 'flex', alignItems: 'center', gap: '4px', background: 'transparent', border: 'none', padding: 0, color: 'var(--dsw-alias-label-primary)', cursor: 'pointer', fontSize: '12px' },
            onClick: () => { setExpanded((v) => !v) },
          },
            h('span', { style: { display: 'inline-block', transform: expanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' } }, '▶'),
            h('span', null, t('selectMemories') + '（' + selectedMemories.length + '）'),
          ),
          expanded && selectedMemories.length > 0
            ? h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px', margin: '2px 0 4px' } },
              selectedMemories.map((m) => h('span', { key: m.id, style: chipStyle },
                h('span', null, m.name),
                h('span', {
                  style: { cursor: 'pointer', marginLeft: '4px', opacity: 0.7 },
                  onClick: () => { setSelected((prev) => prev.filter((x) => x !== m.id)) },
                }, '×'),
              )))
            : null,
          h('div', { style: { fontSize: '12px', fontWeight: 600, marginTop: '6px', color: 'var(--dsw-alias-label-primary)' } },
            t('sessionMemories') + '（' + ownMemories.length + '）'),
          ownMemories.length === 0
            ? h('div', { style: emptyHintStyle }, t('noSessionMemories'))
            : h('div', null, ownMemories.map((m) => h('div', { key: m.id, style: { ...listRowStyle(sessionEdit !== null && sessionEdit.id === m.id), marginLeft: '0', padding: '6px 8px' } },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
                h('span', { style: { fontSize: '12px', fontWeight: 600, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, m.name),
                h(Button, { size: 'sm', variant: 'outline', onClick: () => { setSessionEdit({ id: m.id, name: m.name, text: m.text, isNew: false, level: m.level ?? 'instruction' }) } }, t('edit')),
                h(Button, { size: 'sm', variant: 'outline', onClick: () => { void removeOwnMemory(m) } },
                  ownConfirm === m.id ? t('confirmDelete') : t('deleteMemory')),
              ),
              h('div', { style: { fontSize: '11px', opacity: 0.6, lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' } }, m.text),
            ))),
          h('div', { style: { display: 'flex', gap: '6px' } },
            h(Button, {
              variant: 'outline',
              size: 'sm',
              onClick: () => { setSessionEdit({ id: null, name: '', text: '', isNew: true, level: 'instruction' }); setOwnConfirm(null) },
            }, '+ ' + t('newSessionMemory')),
          ),
          sessionEdit !== null
            ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', padding: '4px 0' } },
              sessionEdit.isNew ? h('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, t('sessionMemoryHint')) : null,
              h('input', {
                style: {
                  ...inputStyle,
                  flex: 'none',
                  width: '100%',
                  height: '32px',
                  boxSizing: 'border-box',
                  fontSize: '13px',
                  lineHeight: '20px',
                  padding: '0 10px',
                  background: 'var(--dsw-alias-bg-layer-3)',
                },
                value: sessionEdit.name,
                placeholder: t('memoryName'),
                onChange: (e) => { setSessionEdit((prev) => ({ ...prev, name: e.target.value })) },
              }),
              h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
                h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, t('level')),
                h('div', { style: { display: 'flex', gap: '4px' } },
                  ['instruction', 'user'].map((value) => h('button', {
                    key: value,
                    type: 'button',
                    onClick: () => { setSessionEdit((prev) => ({ ...prev, level: value })) },
                    style: {
                      fontSize: '11px',
                      padding: '2px 10px',
                      borderRadius: '999px',
                      border: '1px solid var(--dsw-alias-border-l2)',
                      background: (sessionEdit.level ?? 'instruction') === value ? 'var(--dsw-alias-bg-layer-3)' : 'transparent',
                      color: 'var(--dsw-alias-label-primary)',
                      cursor: 'pointer',
                    },
                  }, value === 'user' ? t('levelUser') : t('levelInstruction'))),
                ),
              ),
              h('textarea', {
                style: {
                  ...inputStyle,
                  flex: 'none',
                  width: '100%',
                  boxSizing: 'border-box',
                  minHeight: '90px',
                  fontSize: '12px',
                  lineHeight: 1.6,
                  resize: 'vertical',
                  background: 'var(--dsw-alias-bg-layer-1)',
                },
                value: sessionEdit.text,
                spellCheck: false,
                placeholder: t('memoryPlaceholder'),
                onChange: (e) => { setSessionEdit((prev) => ({ ...prev, text: e.target.value })) },
              }),
              h('div', { style: actionRowStyle },
                h(Button, { type: 'primary', size: 'sm', disabled: sessionSaving, onClick: () => { void saveOwnMemory() } }, sessionSaving ? t('saving') : t('saveMemory')),
                h(Button, { size: 'sm', onClick: () => { setSessionEdit(null) } }, t('cancel')),
              ),
            )
            : null,
          h('div', { style: { position: 'relative' } },
            h('input', {
              style: { ...searchStyle, height: '30px', marginBottom: 0, width: '100%', boxSizing: 'border-box' },
              placeholder: t('searchMemories'),
              value: memoryQuery,
              onFocus: () => { setDropdownOpen(true) },
              onBlur: () => { setTimeout(() => setDropdownOpen(false), 150) },
              onChange: (e) => { setMemoryQuery(e.target.value); setDropdownOpen(true) },
            }),
            dropdownOpen
              ? h('div', { style: dropStyle },
                memories.length === 0
                  ? h('div', { style: emptyHintStyle }, t('noMemories'))
                  : filtered.length === 0
                    ? h('div', { style: emptyHintStyle }, t('noMatch'))
                    : filtered.map((m) => h('div', {
                      key: m.id,
                      style: { ...itemStyle, opacity: selected.includes(m.id) ? 0.45 : 1 },
                      onClick: () => {
                        setSelected((prev) => prev.includes(m.id) ? prev : prev.concat([m.id]))
                        setExpanded(true)
                        setMemoryQuery('')
                        setDropdownOpen(false)
                      },
                    }, h('span', { style: { flex: 1, minWidth: 0 } },
                      h('div', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, m.name),
                      m.path
                        ? h('div', {
                          style: { fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' },
                          title: t('revealed'),
                          onClick: (event) => { event.stopPropagation(); revealMemoryPath(m.path) },
                        }, m.path)
                        : null,
                    ))))
              : null,
          ),
          h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } },
            h(Button, {
              variant: 'outline',
              size: 'sm',
              onClick: () => { setSubagentsDraft((v) => !v) },
            }, t('includeSubagents') + '：' + (subagentsDraft ? t('on') : t('off'))),
          ),
          h('div', { style: actionRowStyle },
            h(Button, { type: 'primary', disabled: saving, onClick: save }, saving ? t('saving') : t('save')),
            h(Button, { onClick: () => { setEditing(null); setSelected(baseline); setSubagentsDraft(subagentsBaseline); setDropdownOpen(false) } }, t('cancel')),
          ),
        )
      }
    }

    function MemoryPanel(props) {
      const { t, h, primitives, apiJson, onToast, onDirtyChange } = props
      const Button = primitives.Button
      const [memories, setMemories] = React.useState(null)
      const [bindings, setBindings] = React.useState([])
      const [includeSubagents, setIncludeSubagents] = React.useState(false)
      const [loading, setLoading] = React.useState(true)
      const [error, setError] = React.useState(null)
      const [editing, setEditing] = React.useState(null)
      const [confirming, setConfirming] = React.useState(null)

      const dirty = editing !== null
        && (editing.name !== editing.baselineName || editing.text !== editing.baselineText
          || (editing.level ?? 'instruction') !== (editing.baselineLevel ?? 'instruction'))

      React.useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
      React.useEffect(() => () => { onDirtyChange(false) }, [onDirtyChange])

      const load = React.useCallback(async () => {
        setLoading(true)
        setError(null)
        try {
          const data = await apiJson('/memories')
          setMemories(Array.isArray(data.memories) ? data.memories : [])
          setBindings(Array.isArray(data.bindings) ? data.bindings : [])
          setIncludeSubagents(data.includeSubagents === true)
        } catch (err) {
          setError(`${t('loadFailed')}: ${err?.message ?? err}`)
        } finally {
          setLoading(false)
        }
      }, [apiJson, t])

      React.useEffect(() => { void load() }, [load])

      function renderMemoryForm() {
        return h('div', { style: { ...editorBoxStyle, marginTop: '6px' }, onClick: (event) => { event.stopPropagation() } },
          h('input', {
            value: editing.name,
            onChange: (event) => { setEditing({ ...editing, name: event.target.value }) },
            placeholder: t('namePlaceholder'),
            style: {
              ...inputStyle,
              flex: 'none',
              width: '100%',
              height: '32px',
              boxSizing: 'border-box',
              fontSize: '13px',
              lineHeight: '20px',
              padding: '0 10px',
              background: 'var(--dsw-alias-bg-layer-3)',
            },
          }),
          h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
            h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, t('level')),
            h('div', { style: { display: 'flex', gap: '4px' } },
              ['instruction', 'user'].map((value) => h('button', {
                key: value,
                type: 'button',
                onClick: () => { setEditing({ ...editing, level: value }) },
                style: {
                  fontSize: '11px',
                  padding: '2px 10px',
                  borderRadius: '999px',
                  border: '1px solid var(--dsw-alias-border-l2)',
                  background: (editing.level ?? 'instruction') === value ? 'var(--dsw-alias-bg-layer-3)' : 'transparent',
                  color: 'var(--dsw-alias-label-primary)',
                  cursor: 'pointer',
                },
              }, value === 'user' ? t('levelUser') : t('levelInstruction'))),
            ),
          ),
          h('textarea', {
            value: editing.text,
            spellCheck: false,
            onChange: (event) => { setEditing({ ...editing, text: event.target.value }) },
            placeholder: t('memoryPlaceholder'),
            style: {
              ...textareaStyle,
              flex: 'none',
              width: '100%',
              boxSizing: 'border-box',
              minHeight: '120px',
              fontSize: '12px',
              lineHeight: 1.6,
              resize: 'vertical',
              background: 'var(--dsw-alias-bg-layer-1)',
            },
          }),
          h('div', { style: actionRowStyle },
            h(Button, {
              variant: 'primary',
              size: 'sm',
              disabled: !dirty || editing.text.trim() === '',
              onClick: () => { void save() },
            }, t('saveMemory')),
            h(Button, {
              variant: 'outline',
              size: 'sm',
              onClick: () => { setEditing(null) },
            }, t('cancel')),
          ),
        )
      }

      const targetsOf = (memoryId) => bindings.filter((entry) => entry.memoryIds.includes(memoryId)).length

      const startNew = () => {
        if (dirty) {
          onToast(t('unsavedTitle'), t('unsavedBody'))
          return
        }
        setEditing({ id: null, name: '', text: '', baselineName: '', baselineText: '', level: 'instruction' })
      }

      const revealMemory = async (memory) => {
        if (!memory.path) return
        try {
          await apiJson('/reveal', { method: 'POST', body: { path: memory.path } })
          onToast(t('revealed'), memory.path)
        } catch (err) {
          onToast(t('revealFailed'), err?.message ?? String(err))
        }
      }

      const startEdit = (memory) => {
        if (dirty) {
          onToast(t('unsavedTitle'), t('unsavedBody'))
          return
        }
        setEditing({ id: memory.id, name: memory.name, text: memory.text, baselineName: memory.name, baselineText: memory.text, level: memory.level ?? 'instruction' })
      }

      const save = async () => {
        if (editing === null) return
        try {
          await apiJson('/memory/save', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id: editing.id, name: editing.name.trim() || t('memoryName'), text: editing.text, level: editing.level === 'user' ? 'user' : 'instruction' }),
          })
          setEditing(null)
          onToast(t('memorySaved'), '')
          await load()
        } catch (err) {
          setError(`${t('saveFailed')}: ${err?.message ?? err}`)
        }
      }

      const remove = async (memory) => {
        if (confirming !== memory.id) {
          setConfirming(memory.id)
          return
        }
        try {
          await apiJson('/memory/delete', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id: memory.id }),
          })
          setConfirming(null)
          onToast(t('memoryDeleted'), '')
          await load()
        } catch (err) {
          setError(`${t('saveFailed')}: ${err?.message ?? err}`)
        }
      }

      return h('div', { style: bodyStyle },
        h('div', { style: actionRowStyle },
          h(Button, { variant: 'primary', size: 'sm', onClick: startNew }, t('newMemory')),
        ),
        error ? h('div', { style: errorStyle }, error) : null,
        loading ? h('div', { style: emptyHintStyle }, t('loading')) : null,
        (!loading && (memories ?? []).length === 0 && editing === null)
          ? h('div', { style: emptyHintStyle }, t('emptyMemories'))
          : null,
        ...((memories ?? []).map((memory) => h('div', {
          key: memory.id,
          style: listRowStyle(editing !== null && editing.id === memory.id),
          onClick: () => {
            if (editing !== null) {
              if (dirty) { onToast(t('unsavedTitle'), t('unsavedBody')); return }
              if (editing.id === memory.id) { setEditing(null); return }
            }
            startEdit(memory)
          },
        },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
            h('span', { style: { fontSize: '13px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, memory.name),
            h('span', {
              style: {
                fontSize: '10px',
                padding: '1px 6px',
                borderRadius: '999px',
                border: '1px solid var(--dsw-alias-border-l2)',
                color: 'var(--dsw-alias-label-secondary)',
              },
            }, memory.level === 'user' ? t('levelUser') : t('levelInstruction')),
            h('span', { style: { marginLeft: 'auto', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } },
              withCount(t('boundTargets'), targetsOf(memory.id))),
          ),
          memory.path
            ? h('div', {
              style: { fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)', wordBreak: 'break-all', cursor: 'pointer', marginTop: '2px' },
              title: t('revealed'),
              onClick: (event) => { event.stopPropagation(); revealMemory(memory) },
            }, memory.path)
            : null,
          editing === null || editing.id !== memory.id
            ? h('div', {
              style: {
                fontSize: '11px',
                lineHeight: 1.5,
                color: 'var(--dsw-alias-label-secondary)',
                overflow: 'hidden',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
              },
            }, memory.text)
            : null,
          editing !== null && editing.id === memory.id ? renderMemoryForm() : null,
          h('div', { style: actionRowStyle },
            h(Button, { variant: 'outline', size: 'sm', onClick: () => { void remove(memory) } },
              confirming === memory.id ? t('confirmDelete') : t('deleteMemory')),
          ),
        ))),
        editing !== null && editing.id === null ? renderMemoryForm() : null,
      )
    }

    /**
     * 面板错误边界：任何渲染异常都显示在面板里，而不是让整块主面板变白。
     */
    class PanelBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }

      static getDerivedStateFromError(error) {
        return { error }
      }

      componentDidCatch(error) {
        console.error('dsh-memory-constraint: panel render failed', error)
      }

      render() {
        if (this.state.error) {
          const detail = String(this.state.error?.stack ?? this.state.error?.message ?? this.state.error)
          return h('div', {
            style: {
              padding: '16px 12px',
              fontSize: '12px',
              lineHeight: 1.6,
              color: 'var(--dsw-alias-state-error-primary, #d84a4a)',
            },
          },
            '面板渲染失败：',
            h('pre', { style: { whiteSpace: 'pre-wrap', fontSize: '11px', marginTop: '8px' } }, detail.slice(0, 1500)),
            h('div', { style: { marginTop: '10px' } },
              h('button', {
                type: 'button',
                onClick: () => { this.setState({ error: null }) },
                style: { padding: '4px 10px', fontSize: '12px', cursor: 'pointer' },
              }, '重试')),
          )
        }
        return this.props.children
      }
    }

    function SafePage(props) {
      return h(PanelBoundary, null, h(MemoryScopePage, props))
    }

    function MemoryScopePage(props) {
      /** Slot may not forward a translator; fall back to the bundled zh strings. */
      const t = typeof props.t === 'function' ? props.t : ((key) => zh[key] ?? key)
      const [tab, setTab] = React.useState('global')
      const [workspaceDirty, setWorkspaceDirty] = React.useState(false)
      const [sessionsDirty, setSessionsDirty] = React.useState(false)
      const [memoriesDirty, setMemoriesDirty] = React.useState(false)
      const [text, setText] = React.useState('')
      const [baseline, setBaseline] = React.useState('')
      const [exists, setExists] = React.useState(false)
      const [pathLabel, setPathLabel] = React.useState('')
      const [globalMtime, setGlobalMtime] = React.useState(null)
      const [globalOpen, setGlobalOpen] = React.useState(false)
      const [loading, setLoading] = React.useState(true)
      const [saving, setSaving] = React.useState(false)
      const [error, setError] = React.useState(null)
      const [toast, setToast] = React.useState(null)

      const revealGlobalPath = async (target) => {
        try {
          await apiJson('/reveal', { method: 'POST', body: target ? { path: target } : { scope: 'global' } })
          setToast({ seq: Date.now(), title: t('revealed'), body: target || '~/.dsh/AGENTS.md' })
        } catch (err) {
          setToast({ seq: Date.now(), title: t('revealFailed'), body: err?.message ?? String(err) })
        }
      }

      const dirty = text !== baseline

      const load = React.useCallback(async () => {
        setLoading(true)
        setError(null)
        try {
          const data = await apiJson('/read?scope=global')
          setText(data.text ?? '')
          setBaseline(data.text ?? '')
          setExists(Boolean(data.exists))
          setPathLabel(data.path ?? '')
          setGlobalMtime(data.mtime ?? null)
        } catch (err) {
          setError(`${t('loadFailed')}: ${err?.message ?? err}`)
        } finally {
          setLoading(false)
        }
      }, [t])

      React.useEffect(() => { void load() }, [load])

      const save = React.useCallback(async () => {
        setSaving(true)
        setError(null)
        try {
          const data = await apiJson('/save', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ scope: 'global', text }),
          })
          setBaseline(text)
          setExists(true)
          setPathLabel(data.path ?? pathLabel)
          setGlobalMtime(data.mtime ?? null)
          setToast({ seq: Date.now(), title: t('savedTitle'), body: t('savedBody') })
        } catch (err) {
          setError(`${t('saveFailed')}: ${err?.message ?? err}`)
        } finally {
          setSaving(false)
        }
      }, [text, pathLabel, t])

      const revert = React.useCallback(() => {
        setText(baseline)
        setError(null)
      }, [baseline])

      const currentDirty = tab === 'global' ? dirty
        : tab === 'workspace' ? workspaceDirty
          : tab === 'sessions' ? sessionsDirty
            : memoriesDirty

      const switchTab = (next) => {
        if (next === tab) return
        if (currentDirty) {
          setToast({ seq: Date.now(), title: t('unsavedTitle'), body: t('unsavedBody') })
          return
        }
        setTab(next)
      }

      const items = [
        { value: 'global', label: t('tabGlobal'), id: 'memory-constraint-tab-global', panelId: 'memory-constraint-panel-global' },
        { value: 'workspace', label: t('tabWorkspace'), id: 'memory-constraint-tab-workspace', panelId: 'memory-constraint-panel-workspace' },
        { value: 'sessions', label: t('tabSessions'), id: 'memory-constraint-tab-sessions', panelId: 'memory-constraint-panel-sessions' },
        { value: 'memories', label: t('tabMemories'), id: 'memory-constraint-tab-memories', panelId: 'memory-constraint-panel-memories' },
      ]

      const TabBar = primitives.SegmentedTabs
      const tabBar = TabBar ? h(TabBar, {
        size: 'sm',
        label: t('title'),
        value: tab,
        onChange: switchTab,
        items,
      }) : h('div', { role: 'tablist', style: { display: 'flex', gap: '6px' } },
        items.map(item => h('button', {
          key: item.value,
          type: 'button',
          onClick: () => { switchTab(item.value) },
          style: {
            padding: '4px 10px',
            fontSize: '12px',
            color: item.value === tab ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
            background: item.value === tab ? 'var(--dsw-alias-bg-layer-3)' : 'transparent',
            border: '1px solid var(--dsw-alias-border-l2)',
            borderRadius: 'var(--dsw-radius-sm, 6px)',
            cursor: 'pointer',
          },
        }, item.label)),
      )

      const toggleGlobal = () => {
        if (globalOpen && dirty) {
          setToast({ seq: Date.now(), title: t('unsavedTitle'), body: t('unsavedBody') })
          return
        }
        setGlobalOpen(!globalOpen)
        if (!globalOpen) void load()
      }

      const globalBody = h('div', { style: bodyStyle },
        h('div', {
          role: 'button',
          tabIndex: 0,
          onClick: toggleGlobal,
          onKeyDown: (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              toggleGlobal()
            }
          },
          style: listRowStyle(globalOpen),
        },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
            h('span', { style: { fontSize: '13px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, t('tabGlobal')),
            h('span', { style: { marginLeft: 'auto', fontSize: '11px', color: exists ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)' } }, `${exists ? '●' : '○'} ${exists ? t('wsConfigured') : t('wsUnconfigured')}`),
          ),
          h('div', {
            style: { fontSize: '11px', lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)', wordBreak: 'break-all', cursor: 'pointer' },
            title: t('revealed'),
            onClick: (event) => { event.stopPropagation(); revealGlobalPath('') },
          }, pathLabel || '~/.dsh/AGENTS.md'),
          h('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, globalMtime ? `${t('lastModified')} ${formatRelative(globalMtime, t)}` : t('unused')),
        ),
        globalOpen ? h('div', { style: editorBoxStyle },
          h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } },
            h('span', { style: { ...monoStyle, wordBreak: 'break-all' }, title: pathLabel || '~/.dsh/AGENTS.md' }, `${t('tabGlobal')} · AGENTS.md`),
            loading ? h('span', null, t('loading')) : h('span', null, withCount(t('chars'), text.length)),
            exists ? null : h('span', null, t('emptyHint')),
          ),
          error ? h('div', { style: errorStyle }, error) : null,
          h('textarea', {
            value: text,
            spellCheck: false,
            'aria-label': t('tabGlobal'),
            onChange: (event) => { setText(event.target.value) },
            placeholder: exists ? '' : t('emptyHint'),
            style: textareaStyle,
          }),
          h('div', { style: actionRowStyle },
            h(Button, {
              variant: 'primary',
              size: 'sm',
              disabled: loading || saving || !dirty,
              onClick: () => { void save() },
            }, saving ? t('saving') : t('save')),
            h(Button, {
              variant: 'outline',
              size: 'sm',
              disabled: saving || !dirty,
              onClick: revert,
            }, t('revert')),
          ),
        ) : null,
      )

      const workspaceBody = h(WorkspacePanel, {
        t,
        h,
        primitives,
        apiJson,
        onToast: (title, body) => { setToast({ seq: Date.now(), title, body }) },
        onDirtyChange: setWorkspaceDirty,
        useSessions: props.useSessions,
        useWorkspaces: props.useWorkspaces,
      })

      const sessionsBody = h(SessionsPanel, {
        t,
        h,
        primitives,
        apiJson,
        onToast: (title, body) => { setToast({ seq: Date.now(), title, body }) },
        onDirtyChange: setSessionsDirty,
        useSessions: props.useSessions,
        useWorkspaces: props.useWorkspaces,
      })

      const memoriesBody = h(MemoryPanel, {
        t,
        h,
        primitives,
        apiJson,
        onToast: (title, body) => { setToast({ seq: Date.now(), title, body }) },
        onDirtyChange: setMemoriesDirty,
      })

      return h('div', { style: pageStyle },
        h('header', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
          h('div', { style: titleStyle }, t('title')),
          h('p', { style: subtitleStyle }, t('subtitle')),
        ),
        h('div', { style: tabRowStyle }, tabBar,
          (tab === 'global' || tab === 'workspace') ? h(Tag, { tone: 'info' }, 'AGENTS.md') : null),
        tab === 'global' ? globalBody
          : tab === 'workspace' ? workspaceBody
            : tab === 'sessions' ? sessionsBody : memoriesBody,
        toast === null
          ? null
          : (Toast
            ? h(Toast, {
              key: toast.seq,
              text: `${toast.title} — ${toast.body}`,
              holdMs: 4000,
              onDone: () => { setToast(null) },
            })
            : h('div', { style: toastStyle }, `${toast.title} — ${toast.body}`)),
      )
    }

    /**
     * Sidebar glyph at the size the shell asks for.
     * @param props - `size` in pixels, `active` selection flag.
     * @returns The panel icon element.
     */
    function MemoryScopeIcon({ size }) {
      const OfficialIcon = primitives.IconContextInjectionOutlineRegular
      if (OfficialIcon) return h(OfficialIcon, { size })
      const edge = size ?? 16
      return h('svg', {
        width: edge,
        height: edge,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
      }, h('path', {
        d: 'M2.5 4.2h11M2.5 8h11M2.5 11.8h6.5',
        stroke: 'currentColor',
        strokeWidth: 1.3,
        strokeLinecap: 'round',
      }))
    }

    const inject = ['slots', 'locale']

    /**
     * Register the sidebar entry and the main panel.
     * @param ctx - Client context.
     */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'memory-constraint: dictionaries')
      const bound = typeof ctx.locale?.bind === 'function' ? ctx.locale.bind(NS) : null
      const t = typeof bound === 'function' ? bound : ((key) => zh[key] ?? key)
      ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 4,
        label: () => t('panel'),
        locale: NS,
      }, MemoryScopeIcon)), 'memory-constraint: sidebar entry')
      ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        locale: NS,
      }, SafePage)), 'memory-constraint: main panel')
    }

    return { inject, apply }
  },
})
