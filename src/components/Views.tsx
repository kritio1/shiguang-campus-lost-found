// 主要视图：广场、发布表单、我的发布、设置、物品详情弹层。
import { useMemo, useState } from 'react'
import type { Item, ItemKind, ItemStatus, MatchResult, TraceRecord, User } from '../types'
import { CATEGORIES, COLORS } from '../data/synonyms'
import { queryTextSimilarity } from '../engine/textMatch'
import { statusLabel } from '../engine/dialog'
import { Icon, ImageUploader, MatchCard, SimilarityGauge } from './ui'

function StatusTag({ status }: { status: ItemStatus }) {
  const className = status === 'published' ? 'tag tag-accent' : status === 'closed' ? 'tag' : 'tag tag-success'
  return <span className={className}>{statusLabel(status)}</span>
}

/* ---------------- 广场 ---------------- */
export function Plaza({ items, onOpenItem, onGoPublish }: { items: Item[]; onOpenItem: (id: string) => void; onGoPublish: () => void }) {
  const [kind, setKind] = useState<'all' | ItemKind>('all')
  const [query, setQuery] = useState('')

  const visible = useMemo(() => {
    const active = items.filter((item) => item.status === 'published' || item.status === 'matched')
    const filtered = kind === 'all' ? active : active.filter((item) => item.kind === kind)
    if (!query.trim()) return filtered
    return filtered
      .map((item) => ({ item, score: queryTextSimilarity(item, query) }))
      .filter((row) => row.score >= 0.18)
      .sort((a, b) => b.score - a.score)
      .map((row) => row.item)
  }, [items, kind, query])

  return (
    <section>
      <div className="view-head">
        <h2>失物招领广场</h2>
        <p>校园里的每一件东西，都在等一个认领它的人。当前展示 {visible.length} 条。</p>
      </div>
      <div className="filter-bar">
        <input className="search-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜名称、颜色、地点，比如「蓝色保温杯 食堂」" aria-label="搜索物品" />
        {(['all', 'lost', 'found'] as const).map((value) => (
          <button key={value} className={`btn btn-sm ${kind === value ? 'btn-primary' : ''}`} onClick={() => setKind(value)}>
            {value === 'all' ? '全部' : value === 'lost' ? '失物' : '招领'}
          </button>
        ))}
      </div>
      {visible.length === 0 ? (
        <div className="empty-state"><strong>这里还没有记录</strong>换个关键词，或者发布第一条信息。</div>
      ) : (
        <div className="item-grid">
          {visible.map((item) => (
            <article className="item-card" key={item.id} onClick={() => onOpenItem(item.id)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter') onOpenItem(item.id) }}>
              <img src={item.image} alt={item.name} loading="lazy" />
              <div className="item-card-body">
                <div className="item-card-title">
                  <h3>{item.name}</h3>
                  <span className={`tag ${item.kind === 'lost' ? 'tag-accent' : 'tag-success'}`}>{item.kind === 'lost' ? '失物' : '招领'}</span>
                </div>
                <p>{item.description || `${item.color} · ${item.category}`}</p>
                <div className="item-card-foot">
                  <span className="tag">{item.location}</span>
                  <StatusTag status={item.status} />
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      <div style={{ marginTop: 24 }}>
        <button className="btn btn-primary" onClick={onGoPublish}><Icon name="plus" size={16} />发布失物或招领</button>
      </div>
    </section>
  )
}

/* ---------------- 发布表单 ---------------- */
export function PublishForm({ onPublish }: { onPublish: (draft: Partial<Item>) => void }) {
  const [kind, setKind] = useState<ItemKind>('lost')
  const [form, setForm] = useState({
    name: '', category: '其他', color: '黑色', brand: '', location: '', occurredAt: '', description: '', contact: '',
  })
  const [image, setImage] = useState('')
  const [error, setError] = useState('')

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function submit() {
    if (!form.name.trim()) { setError('请填写物品名称。'); return }
    if (!form.location.trim()) { setError('请填写地点。'); return }
    setError('')
    onPublish({ ...form, name: form.name.trim(), location: form.location.trim(), kind, image })
  }

  return (
    <section>
      <div className="view-head">
        <h2>发布信息</h2>
        <p>信息越具体，匹配越准。图片能帮我看清颜色和外形。</p>
      </div>
      <div className="publish-card">
        <div className="kind-toggle">
          <button className={kind === 'lost' ? 'active' : ''} onClick={() => setKind('lost')}>我丢了东西</button>
          <button className={kind === 'found' ? 'active' : ''} onClick={() => setKind('found')}>我捡到了东西</button>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="p-name">物品名称 *</label>
            <input id="p-name" value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="黑色双肩包" />
          </div>
          <div className="field">
            <label htmlFor="p-category">类别</label>
            <select id="p-category" value={form.category} onChange={(event) => update('category', event.target.value)}>
              {CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="p-color">颜色</label>
            <select id="p-color" value={form.color} onChange={(event) => update('color', event.target.value)}>
              {COLORS.map((color) => <option key={color} value={color}>{color}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="p-brand">品牌型号</label>
            <input id="p-brand" value={form.brand} onChange={(event) => update('brand', event.target.value)} placeholder="苹果 AirPods，没有可留空" />
          </div>
          <div className="field">
            <label htmlFor="p-location">地点 *</label>
            <input id="p-location" value={form.location} onChange={(event) => update('location', event.target.value)} placeholder="图书馆三楼" />
          </div>
          <div className="field">
            <label htmlFor="p-date">日期</label>
            <input id="p-date" type="date" value={form.occurredAt} onChange={(event) => update('occurredAt', event.target.value)} />
          </div>
          <div className="field wide">
            <label htmlFor="p-desc">细节特征</label>
            <textarea id="p-desc" value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="比如侧面有小熊挂件、杯盖有一处磕痕" />
          </div>
          <div className="field wide">
            <label htmlFor="p-contact">联系方式</label>
            <input id="p-contact" value={form.contact} onChange={(event) => update('contact', event.target.value)} placeholder="手机号或微信，展示时会脱敏" />
          </div>
          <div className="field wide">
            <label>物品图片</label>
            <ImageUploader value={image} onChange={setImage} />
          </div>
        </div>
        {error ? <p className="login-error" role="alert">{error}</p> : null}
        <button className="btn btn-primary" onClick={submit} style={{ marginTop: 16 }}>发布并查找匹配</button>
      </div>
    </section>
  )
}

/* ---------------- 我的发布 ---------------- */
export function MyPosts({ items, onOpenItem, onStatusChange, onFindMatches }: {
  items: Item[]
  onOpenItem: (id: string) => void
  onStatusChange: (id: string, status: ItemStatus) => void
  onFindMatches: (id: string) => void
}) {
  const [filter, setFilter] = useState<'all' | ItemStatus>('all')
  const stats = {
    total: items.length,
    published: items.filter((item) => item.status === 'published').length,
    recovered: items.filter((item) => item.status === 'recovered').length,
    closed: items.filter((item) => item.status === 'closed').length,
  }
  const visible = filter === 'all' ? items : items.filter((item) => item.status === filter)

  if (items.length === 0) {
    return <div className="empty-state"><strong>还没有发布记录</strong>在对话里说一句，或用表单发布第一条。</div>
  }
  return (
    <section>
      <div className="view-head">
        <h2>我的发布</h2>
        <p>管理状态、查看匹配。确认匹配后，双方状态会同步更新。</p>
      </div>

      <div className="stat-strip">
        <div className="stat-cell"><span className="stat-num">{stats.total}</span><span className="stat-label">全部发布</span></div>
        <div className="stat-cell"><span className="stat-num">{stats.published}</span><span className="stat-label">进行中</span></div>
        <div className="stat-cell"><span className="stat-num">{stats.recovered}</span><span className="stat-label">已找回</span></div>
        <div className="stat-cell"><span className="stat-num">{stats.closed}</span><span className="stat-label">已关闭</span></div>
      </div>

      <div className="filter-bar" style={{ marginTop: 16 }}>
        {([
          ['all', '全部'], ['published', '进行中'], ['recovered', '已找回'], ['closed', '已关闭'],
        ] as const).map(([key, label]) => (
          <button key={key} className={`btn btn-sm ${filter === key ? 'btn-primary' : ''}`} onClick={() => setFilter(key)}>
            {label}<span className="filter-count">{key === 'all' ? stats.total : stats[key]}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="empty-state"><strong>这个分类下还没有记录</strong>换个筛选条件看看。</div>
      ) : (
        <div className="list-card">
          {visible.map((item) => (
            <div className="mine-row" key={item.id}>
              <div className="mine-thumb">
                <img src={item.image} alt={item.name} />
                <span className={`tag ${item.kind === 'lost' ? 'tag-accent' : 'tag-success'}`}>{item.kind === 'lost' ? '失物' : '招领'}</span>
              </div>
              <div className="mine-row-main">
                <h4>{item.name}</h4>
                <p className="mine-meta">{item.category} · {item.color} · {item.location}</p>
                <p className="mine-meta">发生于 {item.occurredAt}</p>
                <div style={{ marginTop: 8 }}><StatusTag status={item.status} /></div>
              </div>
              <div className="mine-row-actions">
                <button className="btn btn-sm" onClick={() => onFindMatches(item.id)} title="查看可能的匹配"><Icon name="search" size={14} />查匹配</button>
                {item.status !== 'recovered' ? <button className="btn btn-sm" onClick={() => onStatusChange(item.id, 'recovered')} title="标记为已找回"><Icon name="check" size={14} />已找回</button> : null}
                {item.status !== 'closed' ? <button className="btn btn-sm" onClick={() => onStatusChange(item.id, 'closed')} title="关闭这条发布"><Icon name="close" size={14} />关闭</button> : null}
                {item.status === 'closed' ? <button className="btn btn-sm" onClick={() => onStatusChange(item.id, 'published')} title="重新发布"><Icon name="plus" size={14} />重新发布</button> : null}
                <button className="btn btn-sm btn-ghost" onClick={() => onOpenItem(item.id)} title="查看详情">详情 →</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

/* ---------------- 设置 ---------------- */
export function Settings({ user, traces, onUpdateUser, onReset, onLogout }: {
  user: User
  traces: TraceRecord[]
  onUpdateUser: (patch: Partial<User>) => void
  onReset: () => void
  onLogout: () => void
}) {
  return (
    <section>
      <div className="view-head">
        <h2>个人设置</h2>
        <p>主题偏好会保存在本机。运行日志只记脱敏摘要，不记录图片和完整联系方式。</p>
      </div>
      <div className="settings-card">
        <div className="settings-row">
          <div><strong>昵称</strong><div className="field-hint">用于展示在你的发布上</div></div>
          <input aria-label="昵称" value={user.name} onChange={(event) => onUpdateUser({ name: event.target.value })} style={{ maxWidth: 200, minHeight: 44, padding: '8px 12px', border: '1px solid var(--color-border-strong)', borderRadius: 'var(--radius-sm)', background: 'var(--color-surface)' }} />
        </div>
        <div className="settings-row">
          <div><strong>学院</strong><div className="field-hint">{user.college} · {user.studentId}</div></div>
          <span className="tag">{user.college}</span>
        </div>
        <div className="settings-row">
          <div><strong>夜间护眼模式</strong><div className="field-hint">深色低对比背景，夜里看着不刺眼</div></div>
          <button className={`switch ${user.theme === 'dark' ? 'on' : ''}`} role="switch" aria-checked={user.theme === 'dark'} aria-label="切换夜间模式" onClick={() => onUpdateUser({ theme: user.theme === 'dark' ? 'light' : 'dark' })} />
        </div>
        <div className="settings-row">
          <div><strong>匹配通知</strong><div className="field-hint">示例开关，演示个人偏好持久化</div></div>
          <button className={`switch ${user.notify ? 'on' : ''}`} role="switch" aria-checked={user.notify} aria-label="切换匹配通知" onClick={() => onUpdateUser({ notify: !user.notify })} />
        </div>
        <div className="settings-row">
          <div><strong>示例数据</strong><div className="field-hint">恢复到初始账号与物品，本人发布的内容会丢失</div></div>
          <button className="btn btn-sm" onClick={onReset}>重置</button>
        </div>
        <div className="settings-row">
          <div><strong>退出登录</strong><div className="field-hint">本地会话清除</div></div>
          <button className="btn btn-sm" onClick={onLogout}>退出</button>
        </div>
      </div>
      <div className="settings-card" style={{ marginTop: 16 }}>
        <h3 style={{ fontSize: 'var(--text-lg)' }}>运行日志（脱敏）</h3>
        <div className="trace-list">
          {traces.length === 0 ? <p className="field-hint">暂无记录。发一条消息或发布物品后会出现。</p> : traces.map((trace) => (
            <div className="trace-item" key={trace.trace_id}>
              <code>{trace.action}</code> · {trace.latency_ms}ms · {trace.status} · {trace.trace_id.slice(0, 18)}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ---------------- 物品详情 ---------------- */
export function ItemDetail({ item, matches, user, onClose, onOpenItem, onStatusChange, onConfirmMatch }: {
  item: Item
  matches: MatchResult[]
  user: User
  onClose: () => void
  onOpenItem: (id: string) => void
  onStatusChange: (id: string, status: ItemStatus) => void
  onConfirmMatch: (id: string, targetId: string) => void
}) {
  const rows: Array<[string, string]> = [
    ['类型', item.kind === 'lost' ? '失物' : '招领'],
    ['类别', item.category],
    ['颜色', item.color],
    ['品牌型号', item.brand || '未填写'],
    ['地点', item.location],
    ['日期', item.occurredAt],
    ['发布者', `${item.ownerName}${item.ownerId === user.id ? '（我）' : ''}`],
    ['联系方式', item.contact || '未填写'],
  ]

  return (
    <div className="overlay" onClick={onClose} role="presentation">
      <div className="detail-modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={`${item.name} 详情`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <h3 style={{ fontSize: 'var(--text-xl)' }}>{item.name}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="关闭详情"><Icon name="close" size={18} /></button>
        </div>
        <div className="detail-hero">
          <img src={item.image} alt={item.name} />
          <div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              <span className={`tag ${item.kind === 'lost' ? 'tag-accent' : 'tag-success'}`}>{item.kind === 'lost' ? '失物' : '招领'}</span>
              <StatusTag status={item.status} />
            </div>
            <p style={{ color: 'var(--color-muted)', fontSize: 'var(--text-sm)' }}>{item.description || '没有更多细节描述。'}</p>
            <div className="detail-meta">
              {rows.map(([label, value]) => <div key={label}><span>{label}</span>{value}</div>)}
            </div>
          </div>
        </div>
        <div style={{ marginTop: 20 }}>
          <h4 style={{ fontSize: 'var(--text-base)', marginBottom: 10 }}>可能匹配的记录</h4>
          {matches.length === 0 ? <p className="field-hint">暂时没有匹配项。</p> : (
            <div className="match-list">
              {matches.map((match) => (
                <div key={match.item.id}>
                  <MatchCard match={match} onOpen={onOpenItem} />
                  {item.ownerId === user.id && item.status === 'published' ? (
                    <button className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => onConfirmMatch(item.id, match.item.id)}>确认是同一件</button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
        {item.ownerId === user.id ? (
          <div className="detail-actions">
            {item.status !== 'recovered' ? <button className="btn btn-sm btn-primary" onClick={() => onStatusChange(item.id, 'recovered')}>设为已找回</button> : null}
            {item.status !== 'closed' ? <button className="btn btn-sm" onClick={() => onStatusChange(item.id, 'closed')}>关闭发布</button> : null}
            {item.status === 'closed' ? <button className="btn btn-sm" onClick={() => onStatusChange(item.id, 'published')}>重新发布</button> : null}
          </div>
        ) : null}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16 }}>
          <SimilarityGauge score={matches[0]?.score ?? 0} size={44} />
          <span className="field-hint">最高相似度仅供参考，请通过联系方式核实后再认领。</span>
        </div>
      </div>
    </div>
  )
}
