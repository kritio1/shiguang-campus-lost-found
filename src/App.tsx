// 根组件：状态编排、副作用执行、埋点与导航。所有改状态操作都经过这里。
import { useEffect, useMemo, useRef, useState } from 'react'
import type { AppState, BotReply, ChatMessage, Item, ItemStatus, MatchResult, Notice, NoticeStatus, SpanRecord, User, ViewKey } from './types'
import { newId, appendTrace, finishTrace, loadState, maskPhone, resetState, saveState, startTrace } from './engine/store'
import { createInitialState, advance } from './engine/dialog'
import type { DialogState } from './types'
import { findMatches } from './engine/matcher'
import { itemArtwork } from './data/artwork'
import { getGatewayStatus, llmRerank, llmUnderstand } from './engine/llmClient'
import type { GatewayStatus } from './engine/llmClient'
import { Login } from './components/Login'
import { ChatPanel } from './components/ChatPanel'
import { Plaza, PublishForm, MyPosts, Settings, ItemDetail } from './components/Views'
import { NoticeBoard, NoticeDetail, NoticePublish } from './components/Notices'
import { ConfirmDialog, Icon } from './components/ui'

const WELCOME: ChatMessage[] = [
  {
    id: 'welcome',
    role: 'bot',
    text: '你好，我是拾光。丢东西或捡到东西，直接告诉我就行。\n我会引导你填好信息，然后用文字和图片一起找匹配。',
    options: ['我丢了东西', '我捡到了东西', '帮我找东西', '查看匹配'],
    time: '',
  },
]

const NAV: Array<{ key: ViewKey; label: string; icon: 'chat' | 'grid' | 'notice' | 'folder' | 'settings' }> = [
  { key: 'chat', label: '智能助手', icon: 'chat' },
  { key: 'plaza', label: '失物广场', icon: 'grid' },
  { key: 'notices', label: '寻物启事', icon: 'notice' },
  { key: 'mine', label: '我的发布', icon: 'folder' },
  { key: 'settings', label: '个人设置', icon: 'settings' },
]

function clock(): string {
  return new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}

function message(role: ChatMessage['role'], text: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return { id: newId('msg'), role, text, time: clock(), ...extra }
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState())
  const [view, setView] = useState<ViewKey | 'publish' | 'notice_publish'>('chat')
  const [dialog, setDialog] = useState<DialogState>(() => createInitialState())
  const [chatImage, setChatImage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [detailMatches, setDetailMatches] = useState<MatchResult[]>([])
  const [noticeDetailId, setNoticeDetailId] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [gateway, setGateway] = useState<GatewayStatus | null>(null)
  type PendingAction =
    | { kind: 'status'; itemId: string; status: ItemStatus; title: string; message: string }
    | { kind: 'match'; itemId: string; targetId: string; title: string; message: string }
    | { kind: 'notice_status'; noticeId: string; status: NoticeStatus; title: string; message: string }
    | null
  const [pending, setPending] = useState<PendingAction>(null)

  const user = state.users.find((candidate) => candidate.id === state.currentUserId) ?? null

  const stateRef = useRef(state)
  useEffect(() => { stateRef.current = state }, [state])
  useEffect(() => { saveState(state) }, [state])
  useEffect(() => {
    document.documentElement.dataset.theme = user?.theme ?? 'light'
  }, [user?.theme])

  // 后端网关健康检查：不可用时前端自动退回本地规则与本地匹配。
  useEffect(() => {
    let alive = true
    void getGatewayStatus().then((status) => { if (alive) setGateway(status) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  const messages = user ? state.chats[user.id] ?? WELCOME : []
  const myItems = useMemo(
    () => state.items.filter((item) => item.ownerId === user?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.items, user?.id],
  )
  const detailItem = detailId ? state.items.find((item) => item.id === detailId) ?? null : null

  function appendMessage(userId: string, next: ChatMessage) {
    setState((current) => ({
      ...current,
      chats: { ...current.chats, [userId]: [...(current.chats[userId] ?? WELCOME), next] },
    }))
  }

  function handleLogin(account: User) {
    setState((current) => ({
      ...current,
      currentUserId: account.id,
      chats: { ...current.chats, [account.id]: current.chats[account.id] ?? WELCOME },
    }))
    setView('chat')
    setDialog(createInitialState())
  }

  function handleLogout() {
    setState((current) => ({ ...current, currentUserId: null }))
    setView('chat')
    setDetailId(null)
  }

  function updateUser(patch: Partial<User>) {
    if (!user) return
    setState((current) => ({
      ...current,
      users: current.users.map((item) => (item.id === user.id ? { ...item, ...patch } : item)),
    }))
  }

  /** 联系方式只展示脱敏形式，手机号 138****5678，其他账号保留首尾。 */
  function maskContact(raw: string): string {
    const digits = raw.replace(/\D/g, '')
    if (digits.length === 11) return maskPhone(digits)
    if (raw.length > 4) return `${raw.slice(0, 2)}****${raw.slice(-2)}`
    return raw
  }

  function createItemFromDraft(draft: Partial<Item>): Item {
    return {
      id: newId('item'),
      ownerId: user?.id ?? 'unknown',
      ownerName: user?.name ?? '匿名',
      kind: draft.kind ?? 'lost',
      name: draft.name ?? '未命名物品',
      category: draft.category ?? '其他',
      color: draft.color ?? '其他',
      brand: draft.brand ?? '',
      location: draft.location ?? '未填写',
      occurredAt: draft.occurredAt ?? new Date().toISOString().slice(0, 10),
      description: draft.description ?? '',
      contact: draft.contact ? maskContact(draft.contact) : maskPhone(user?.phone ?? ''),
      image: draft.image || itemArtwork(draft.category ?? '其他', draft.color ?? '其他', draft.name ?? ''),
      status: 'published',
      createdAt: new Date().toISOString(),
      matchedWith: null,
    }
  }

  async function applyAction(action: BotReply['action'], spans: SpanRecord[]): Promise<Item | null> {
    if (!action || !user) return null
    if (action.type === 'reset') {
      setChatImage(null)
      return
    }
    if (action.type === 'create_item') {
      const created = createItemFromDraft(action.draft)
      const started = performance.now()
      setState((current) => ({ ...current, items: [created, ...current.items] }))
      spans.push({ span: 'tool.create_item', latency_ms: Math.round(performance.now() - started), status: 'ok' })
      return created
    }
    if (action.type === 'set_status') {
      const started = performance.now()
      setState((current) => ({
        ...current,
        items: current.items.map((item) => (item.id === action.itemId ? { ...item, status: action.status } : item)),
      }))
      spans.push({ span: 'tool.set_status', latency_ms: Math.round(performance.now() - started), status: 'ok', detail: action.status })
      return
    }
    if (action.type === 'confirm_match') {
      const started = performance.now()
      setState((current) => ({
        ...current,
        items: current.items.map((item) => {
          if (item.id === action.itemId) return { ...item, status: 'recovered' as ItemStatus, matchedWith: action.targetId }
          if (item.id === action.targetId) return { ...item, status: 'recovered' as ItemStatus, matchedWith: action.itemId }
          return item
        }),
      }))
      spans.push({ span: 'tool.confirm_match', latency_ms: Math.round(performance.now() - started), status: 'ok' })
      setToast('匹配已确认，双方状态同步为「已找回」')
    }
    return null
  }

  /** 语义重排：本地分 65% + LLM 语义分 35%；LLM 不可用则原样返回。 */
  async function blendWithLlm(matches: MatchResult[], query: string, spans: SpanRecord[]): Promise<MatchResult[]> {
    if (!gateway?.enabled || matches.length === 0) return matches
    const started = performance.now()
    const scores = await llmRerank(query, matches.map((match) => match.item))
    spans.push({
      span: 'llm.rerank',
      latency_ms: Math.round(performance.now() - started),
      status: scores ? 'ok' : 'warn',
    })
    if (!scores) return matches
    return matches
      .map((match, index) => ({ ...match, score: match.score * 0.65 + scores[index] * 0.35 }))
      .sort((a, b) => b.score - a.score)
  }

  async function handleSend(text: string, image: string | null) {
    if (!user) return
    const trace = startTrace('chat.turn')
    const spans: SpanRecord[] = []
    appendMessage(user.id, message('user', text || '（上传了一张图片）'))
    setBusy(true)

    try {
      // LLM 意图解析：失败或不可用即降级为本地规则，不阻断对话。
      let understanding: Awaited<ReturnType<typeof llmUnderstand>> = null
      if (gateway?.enabled && text.trim()) {
        const startedLlm = performance.now()
        understanding = await llmUnderstand(text)
        spans.push({
          span: 'llm.understand',
          latency_ms: Math.round(performance.now() - startedLlm),
          status: understanding ? 'ok' : 'warn',
        })
      }

      let started = performance.now()
      const result = await advance(dialog, text, { items: stateRef.current.items, user, image, understanding })
      spans.push({ span: 'dialog.advance', latency_ms: Math.round(performance.now() - started), status: 'ok' })
      setDialog(result.state)

      let reply = result.reply
      const created = await applyAction(reply.action, spans)

      if (created) {
        started = performance.now()
        let matches = await findMatches(created, stateRef.current.items)
        spans.push({ span: 'retrieval.find_matches', latency_ms: Math.round(performance.now() - started), status: 'ok', detail: `${matches.length} hits` })
        matches = await blendWithLlm(matches, `${created.name} ${created.description}`, spans)
        reply = {
          ...reply,
          matches: matches.length ? matches : undefined,
          text: matches.length
            ? `${reply.text}\n\n找到 ${matches.length} 条可能匹配，最像的是「${matches[0].item.name}」（${Math.round(matches[0].score * 100)}%）。`
            : `${reply.text}\n\n暂时没有匹配项，有新记录时再来查。`,
        }
      }

      appendMessage(user.id, message('bot', reply.text, { options: reply.options, matches: reply.matches, tone: reply.tone }))
      setState((current) => appendTrace(current, finishTrace(trace, spans, 'ok')))
    } catch {
      setState((current) => appendTrace(current, finishTrace(trace, [...spans, { span: 'dialog.advance', latency_ms: 0, status: 'error' }], 'error')))
      appendMessage(user.id, message('bot', '刚才那一步出错了，请再说一次。', { tone: 'warn' }))
    } finally {
      setBusy(false)
    }
  }

  async function openDetail(itemId: string) {
    const item = stateRef.current.items.find((candidate) => candidate.id === itemId)
    if (!item) return
    setDetailId(itemId)
    setDetailMatches([])
    let matches = await findMatches(item, stateRef.current.items)
    matches = await blendWithLlm(matches, `${item.name} ${item.description}`, [])
    setDetailMatches(matches)
  }

  function requestStatusChange(itemId: string, status: ItemStatus) {
    const target = state.items.find((item) => item.id === itemId)
    if (!target) return
    const label = status === 'recovered' ? '已找回' : status === 'closed' ? '已关闭' : '已发布'
    setPending({
      kind: 'status',
      itemId,
      status,
      title: `确认标记为「${label}」？`,
      message: `「${target.name}」的状态会从「${statusLabelLocal(target.status)}」改为「${label}」。确认后立即生效。`,
    })
  }

  function requestMatchConfirm(itemId: string, targetId: string) {
    const source = state.items.find((item) => item.id === itemId)
    const target = state.items.find((item) => item.id === targetId)
    if (!source || !target) return
    setPending({
      kind: 'match',
      itemId,
      targetId,
      title: '确认是同一件物品？',
      message: `「${source.name}」与「${target.name}」将被标记为匹配成功，双方状态同步为「已找回」。`,
    })
  }

  function requestNoticeStatus(noticeId: string, status: NoticeStatus) {
    const target = state.notices.find((notice) => notice.id === noticeId)
    if (!target) return
    setPending({
      kind: 'notice_status',
      noticeId,
      status,
      title: status === 'recovered' ? '确认已经找回？' : '确认重新寻找？',
      message: status === 'recovered'
        ? `「${target.itemName}」将标记为已找回，不再显示在寻找中列表。`
        : `「${target.itemName}」会重新回到寻找中状态。`,
    })
  }

  function publishNotice(draft: Omit<Notice, 'id' | 'ownerId' | 'ownerName' | 'status' | 'createdAt'>) {
    if (!user) return
    const created: Notice = {
      ...draft,
      id: newId('notice'),
      ownerId: user.id,
      ownerName: user.name,
      status: 'searching',
      createdAt: new Date().toISOString(),
      image: draft.image || itemArtwork(draft.category, draft.color, draft.itemName),
    }
    const trace = startTrace('ui.publish_notice')
    setState((current) => ({
      ...current,
      notices: [created, ...current.notices],
      traces: [finishTrace(trace, [{ span: 'ui.publish_notice', latency_ms: 0, status: 'ok' }]), ...current.traces].slice(0, 120),
    }))
    setToast('寻物启事已发布')
    setNoticeDetailId(created.id)
  }

  function executePending() {
    if (!pending) return
    if (pending.kind === 'notice_status') {
      const trace = startTrace('ui.notice_status')
      setState((current) => ({
        ...current,
        notices: current.notices.map((notice) => (notice.id === pending.noticeId ? { ...notice, status: pending.status } : notice)),
        traces: [finishTrace(trace, [{ span: 'ui.notice_status', latency_ms: 0, status: 'ok', detail: pending.status }]), ...current.traces].slice(0, 120),
      }))
      setToast(pending.status === 'recovered' ? '已标记为找回' : '已重新开启寻找')
      setPending(null)
      return
    }
    if (pending.kind === 'status') {
      const trace = startTrace('ui.set_status')
      setState((current) => ({
        ...current,
        items: current.items.map((item) => (item.id === pending.itemId ? { ...item, status: pending.status, matchedWith: pending.status === 'published' ? null : item.matchedWith } : item)),
        traces: [finishTrace(trace, [{ span: 'ui.set_status', latency_ms: 0, status: 'ok', detail: pending.status }]), ...current.traces].slice(0, 120),
      }))
      setToast(`状态已更新为「${pending.status === 'recovered' ? '已找回' : pending.status === 'closed' ? '已关闭' : '已发布'}」`)
    } else {
      const trace = startTrace('ui.confirm_match')
      setState((current) => ({
        ...current,
        items: current.items.map((item) => {
          if (item.id === pending.itemId) return { ...item, status: 'recovered' as ItemStatus, matchedWith: pending.targetId }
          if (item.id === pending.targetId) return { ...item, status: 'recovered' as ItemStatus, matchedWith: pending.itemId }
          return item
        }),
        traces: [finishTrace(trace, [{ span: 'ui.confirm_match', latency_ms: 0, status: 'ok' }]), ...current.traces].slice(0, 120),
      }))
      setToast('匹配已确认，双方状态同步为「已找回」')
    }
    setPending(null)
  }

  function statusLabelLocal(status: ItemStatus): string {
    const labels: Record<ItemStatus, string> = { published: '已发布', matched: '已匹配', recovered: '已找回', closed: '已关闭' }
    return labels[status]
  }

  function publishFromForm(draft: Partial<Item>) {
    const created = createItemFromDraft(draft)
    const trace = startTrace('form.create_item')
    setState((current) => ({
      ...current,
      items: [created, ...current.items],
      traces: [finishTrace(trace, [{ span: 'form.create_item', latency_ms: 0, status: 'ok' }]), ...current.traces].slice(0, 120),
    }))
    setToast('发布成功，正在查找匹配')
    void openDetail(created.id)
    setView('mine')
  }

  if (!user) {
    return <Login users={state.users} onLogin={handleLogin} />
  }

  const activeView = view === 'publish' || view === 'notice_publish' ? (view === 'notice_publish' ? 'notices' : 'plaza') : view
  const content = view === 'publish'
    ? <PublishForm onPublish={publishFromForm} />
    : view === 'notice_publish'
      ? <NoticePublish user={user} onPublish={publishNotice} onCancel={() => setView('notices')} />
      : view === 'notices'
        ? <NoticeBoard notices={state.notices} userId={user.id} onOpen={(id) => setNoticeDetailId(id)} onPublish={() => setView('notice_publish')} />
    : view === 'chat'
      ? <div className="chat-layout">
          <ChatPanel messages={messages} image={chatImage} onImageChange={setChatImage} onSend={(text, image) => void handleSend(text, image)} busy={busy} onOpenItem={(id) => void openDetail(id)} />
          <aside className="settings-card" aria-label="使用提示">
            <h3 style={{ fontSize: 'var(--text-lg)', marginBottom: 8 }}>从一句话开始</h3>
            <p className="field-hint">不用填表。告诉我「丢了什么」或「捡到什么」，我会一项项问清楚。</p>
            <div style={{ marginTop: 12 }}>
              <span className={`tag ${gateway?.enabled ? 'tag-success' : ''}`}>
                {gateway?.enabled ? `语义增强已开启 · ${gateway.model}` : '离线引擎 · 未连接模型服务'}
              </span>
              {gateway?.enabled ? (
                <p className="field-hint" style={{ marginTop: 6 }}>
                  今日剩余 {gateway.remainingCalls} 次调用 / {gateway.remainingTokens.toLocaleString()} tokens，模型不可用时自动降级。
                </p>
              ) : (
                <p className="field-hint" style={{ marginTop: 6 }}>本地文字与图片特征匹配照常工作，无需联网。</p>
              )}
            </div>
            <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--color-border)' }}>
              <p className="field-hint">相似度由文字（名称、颜色、地点、细节）和图片（颜色分布、外形哈希）加权得出，只作参考，认领前请核实。</p>
            </div>
            <button className="btn btn-sm btn-block" style={{ marginTop: 16 }} onClick={() => setView('publish')}>改用表单发布</button>
          </aside>
        </div>
      : view === 'plaza'
        ? <Plaza items={state.items} onOpenItem={(id) => void openDetail(id)} onGoPublish={() => setView('publish')} />
        : view === 'mine'
          ? <MyPosts items={myItems} onOpenItem={(id) => void openDetail(id)} onStatusChange={requestStatusChange} onFindMatches={(id) => void openDetail(id)} />
          : <Settings user={user} traces={state.traces} onUpdateUser={updateUser} onReset={() => { resetState(); window.location.reload() }} onLogout={handleLogout} />

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-mark">
          <span className="brand-seal" aria-hidden="true"><Icon name="spark" size={15} /></span>
          <h1>拾光</h1>
        </div>
        <div className="topbar-actions">
          <button className="icon-btn" onClick={() => updateUser({ theme: user.theme === 'dark' ? 'light' : 'dark' })} aria-label={user.theme === 'dark' ? '切换到日间模式' : '切换到夜间模式'} title={user.theme === 'dark' ? '日间模式' : '夜间模式'}>
            <Icon name={user.theme === 'dark' ? 'sun' : 'moon'} size={18} />
          </button>
          <span className="avatar" style={{ background: user.avatarColor }} aria-hidden="true">{user.name.slice(-1)}</span>
        </div>
      </header>
      <div className="workspace">
        <nav className="side-nav" aria-label="主导航">
          {NAV.map((entry) => (
            <button key={entry.key} className={activeView === entry.key ? 'active' : ''} onClick={() => setView(entry.key)}>
              <Icon name={entry.icon} size={18} />{entry.label}
            </button>
          ))}
          <button onClick={() => setView('publish')}><Icon name="plus" size={18} />发布信息</button>
          <button onClick={() => setView('notice_publish')}><Icon name="plus" size={18} />发布寻物启事</button>
        </nav>
        <main className="main-area">{content}</main>
      </div>
      <nav className="bottom-nav" aria-label="主导航">
        {NAV.map((entry) => (
          <button key={entry.key} className={activeView === entry.key ? 'active' : ''} onClick={() => setView(entry.key)}>
            <Icon name={entry.icon} size={20} />{entry.label}
          </button>
        ))}
      </nav>
      {detailItem ? (
        <ItemDetail
          item={detailItem}
          matches={detailMatches}
          user={user}
          onClose={() => setDetailId(null)}
          onOpenItem={(id) => void openDetail(id)}
          onStatusChange={requestStatusChange}
          onConfirmMatch={requestMatchConfirm}
        />
      ) : null}
      {noticeDetailId ? (() => {
        const notice = state.notices.find((item) => item.id === noticeDetailId)
        return notice ? (
          <NoticeDetail
            notice={notice}
            user={user}
            onClose={() => setNoticeDetailId(null)}
            onStatusChange={requestNoticeStatus}
          />
        ) : null
      })() : null}
      {pending ? (
        <ConfirmDialog
          title={pending.title}
          message={pending.message}
          danger={(pending.kind === 'status' && pending.status === 'closed') || (pending.kind === 'notice_status' && pending.status === 'recovered')}
          confirmText={pending.kind === 'match' ? '确认匹配' : '确认'}
          onConfirm={executePending}
          onCancel={() => setPending(null)}
        />
      ) : null}
      {toast ? <div className="toast" role="status">{toast}</div> : null}
    </div>
  )
}
