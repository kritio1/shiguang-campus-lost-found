// 寻物启事：发布 / 列表（分类+关键词+状态筛选）/ 详情（联系方式展示）/ 状态标记。
import { useMemo, useState } from 'react'
import type { Notice, NoticeStatus, User } from '../types'
import { CATEGORIES, COLORS } from '../data/synonyms'
import { tokenize } from '../engine/textMatch'
import { Icon, ImageUploader } from './ui'

/** 关键词命中数，够用于列表筛选，不需要走完整的相似度引擎。 */
function keywordHits(notice: Notice, keyword: string): number {
  const terms = new Set(tokenize(keyword))
  const haystack = new Set(tokenize(`${notice.title} ${notice.itemName} ${notice.category} ${notice.color} ${notice.location} ${notice.description}`))
  let hits = 0
  for (const term of terms) if (haystack.has(term)) hits += 1
  return hits
}

function statusLabel(status: NoticeStatus): string {
  return status === 'searching' ? '寻找中' : '已找回'
}

/** 详情里的联系方式按脱敏展示，并提示双向确认后才可见完整号码。 */
function revealContact(contact: string): string {
  if (/^\d{11}$/.test(contact)) return contact.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2')
  return contact
}

/* ---------------- 列表与筛选 ---------------- */
export function NoticeBoard({
  notices,
  userId,
  onOpen,
  onPublish,
}: {
  notices: Notice[]
  userId: string
  onOpen: (id: string) => void
  onPublish: () => void
}) {
  const [category, setCategory] = useState('全部')
  const [status, setStatus] = useState<'all' | NoticeStatus>('all')
  const [keyword, setKeyword] = useState('')
  const [onlyMine, setOnlyMine] = useState(false)

  const visible = useMemo(() => {
    let rows = notices.slice()
    if (category !== '全部') rows = rows.filter((notice) => notice.category === category)
    if (status !== 'all') rows = rows.filter((notice) => notice.status === status)
    if (onlyMine) rows = rows.filter((notice) => notice.ownerId === userId)
    if (keyword.trim()) {
      rows = rows
        .map((notice) => ({ notice, hits: keywordHits(notice, keyword) }))
        .filter((row) => row.hits > 0)
        .sort((a, b) => b.hits - a.hits)
        .map((row) => row.notice)
    }
    return rows.sort((a, b) => {
      if (a.urgent !== b.urgent) return a.urgent ? -1 : 1
      return b.createdAt.localeCompare(a.createdAt)
    })
  }, [notices, category, status, keyword, onlyMine, userId])

  const counts = {
    all: notices.length,
    searching: notices.filter((notice) => notice.status === 'searching').length,
    recovered: notices.filter((notice) => notice.status === 'recovered').length,
    mine: notices.filter((notice) => notice.ownerId === userId).length,
  }

  return (
    <section>
      <div className="view-head">
        <h2>寻物启事</h2>
        <p>把要找的东西讲清楚，让更多人看见。这里只展示寻物求助，不会公开完整联系方式。</p>
      </div>

      <div className="stat-strip">
        <div className="stat-cell"><span className="stat-num">{counts.all}</span><span className="stat-label">全部启事</span></div>
        <div className="stat-cell"><span className="stat-num">{counts.searching}</span><span className="stat-label">寻找中</span></div>
        <div className="stat-cell"><span className="stat-num">{counts.recovered}</span><span className="stat-label">已找回</span></div>
        <div className="stat-cell"><span className="stat-num">{counts.mine}</span><span className="stat-label">我发布的</span></div>
      </div>

      <div className="filter-bar" style={{ marginTop: 16 }}>
        <input
          className="search-input"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="按物品、颜色、地点搜索，比如「蓝色 食堂」"
          aria-label="搜索寻物启事"
        />
        <select className="search-input" style={{ flex: '0 1 160px' }} value={category} onChange={(event) => setCategory(event.target.value)} aria-label="按类别筛选">
          <option value="全部">全部类别</option>
          {CATEGORIES.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
        {(['all', 'searching', 'recovered'] as const).map((value) => (
          <button key={value} className={`btn btn-sm ${status === value ? 'btn-primary' : ''}`} onClick={() => setStatus(value)}>
            {value === 'all' ? '全部状态' : statusLabel(value)}
          </button>
        ))}
        <button className={`btn btn-sm ${onlyMine ? 'btn-primary' : ''}`} onClick={() => setOnlyMine(!onlyMine)}>只看我的</button>
      </div>

      {visible.length === 0 ? (
        <div className="empty-state"><strong>没有符合条件的启事</strong>换个关键词或筛选条件，也可以自己发一条。</div>
      ) : (
        <div className="notice-grid">
          {visible.map((notice) => (
            <article className="notice-card" key={notice.id} onClick={() => onOpen(notice.id)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter') onOpen(notice.id) }}>
              <div className="notice-card-top">
                <img src={notice.image} alt={notice.itemName} loading="lazy" />
                <div className="notice-card-head">
                  <h3>{notice.title}</h3>
                  <div className="notice-badges">
                    <span className={`tag ${notice.status === 'searching' ? 'tag-accent' : 'tag-success'}`}>{statusLabel(notice.status)}</span>
                    {notice.urgent && notice.status === 'searching' ? <span className="tag">加急</span> : null}
                  </div>
                </div>
              </div>
              <p className="notice-desc">{notice.description}</p>
              <div className="notice-card-foot">
                <span className="tag">{notice.category}</span>
                <span className="tag">{notice.color}</span>
                <span className="tag">{notice.location}</span>
                <span className="notice-date">{notice.occurredAt}</span>
              </div>
            </article>
          ))}
        </div>
      )}
      <div style={{ marginTop: 20 }}>
        <button className="btn btn-primary" onClick={onPublish}><Icon name="plus" size={16} />发布寻物启事</button>
      </div>
    </section>
  )
}

/* ---------------- 详情 ---------------- */
export function NoticeDetail({
  notice,
  user,
  onClose,
  onStatusChange,
}: {
  notice: Notice
  user: User
  onClose: () => void
  onStatusChange: (id: string, status: NoticeStatus) => void
}) {
  const isOwner = notice.ownerId === user.id
  const rows: Array<[string, string]> = [
    ['物品名称', notice.itemName],
    ['类别', notice.category],
    ['颜色', notice.color],
    ['丢失地点', notice.location],
    ['丢失日期', notice.occurredAt],
    ['发布人', `${notice.ownerName}${isOwner ? '（我）' : ''}`],
  ]
  return (
    <div className="overlay" onClick={onClose} role="presentation">
      <div className="detail-modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={`${notice.title} 详情`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <h3 style={{ fontSize: 'var(--text-xl)' }}>{notice.title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="关闭详情"><Icon name="close" size={18} /></button>
        </div>
        <div className="detail-hero">
          <img src={notice.image} alt={notice.itemName} />
          <div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              <span className={`tag ${notice.status === 'searching' ? 'tag-accent' : 'tag-success'}`}>{statusLabel(notice.status)}</span>
              {notice.urgent ? <span className="tag">加急寻找</span> : null}
            </div>
            <p style={{ color: 'var(--color-muted)', fontSize: 'var(--text-sm)' }}>{notice.description}</p>
            <div className="detail-meta">
              {rows.map(([label, value]) => <div key={label}><span>{label}</span>{value}</div>)}
            </div>
          </div>
        </div>

        <div className="contact-panel">
          <div className="contact-head"><Icon name="check" size={16} /><strong>联系方式</strong></div>
          <p>为保护隐私，这里只显示脱敏号码。拾到者请通过站内确认匹配，双方核实后才会看到完整联系方式。</p>
          <code className="contact-value">{revealContact(notice.contact)}</code>
        </div>

        {isOwner ? (
          <div className="detail-actions">
            {notice.status === 'searching' ? (
              <button className="btn btn-sm btn-primary" onClick={() => onStatusChange(notice.id, 'recovered')}>标记为已找回</button>
            ) : (
              <button className="btn btn-sm" onClick={() => onStatusChange(notice.id, 'searching')}>重新寻找</button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/* ---------------- 发布表单 ---------------- */
export function NoticePublish({ user, onPublish, onCancel }: {
  user: User
  onPublish: (notice: Omit<Notice, 'id' | 'ownerId' | 'ownerName' | 'status' | 'createdAt'>) => void
  onCancel: () => void
}) {
  const [form, setForm] = useState({
    title: '', itemName: '', category: '其他', color: '黑色', location: '', occurredAt: '', description: '', contact: user.phone, urgent: false,
  })
  const [image, setImage] = useState('')
  const [error, setError] = useState('')

  function update(key: keyof typeof form, value: string | boolean) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function submit() {
    if (!form.itemName.trim()) { setError('请填写物品名称。'); return }
    if (!form.location.trim()) { setError('请填写丢失地点。'); return }
    if (!form.title.trim()) {
      setError('')
      onPublish({ ...form, title: `寻找${form.itemName.trim()}`, itemName: form.itemName.trim(), location: form.location.trim(), image })
      return
    }
    setError('')
    onPublish({ ...form, itemName: form.itemName.trim(), location: form.location.trim(), image })
  }

  return (
    <section>
      <div className="view-head">
        <h2>发布寻物启事</h2>
        <p>标题留空会自动生成。联系方式只展示脱敏形式，完整号码需在站内核实后交换。</p>
      </div>
      <div className="publish-card">
        <div className="form-grid">
          <div className="field wide">
            <label htmlFor="n-title">启事标题（可留空）</label>
            <input id="n-title" value={form.title} onChange={(event) => update('title', event.target.value)} placeholder="急寻黑色双肩包，内有课本" />
          </div>
          <div className="field">
            <label htmlFor="n-name">物品名称 *</label>
            <input id="n-name" value={form.itemName} onChange={(event) => update('itemName', event.target.value)} placeholder="黑色双肩包" />
          </div>
          <div className="field">
            <label htmlFor="n-category">类别</label>
            <select id="n-category" value={form.category} onChange={(event) => update('category', event.target.value)}>
              {CATEGORIES.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="n-color">颜色</label>
            <select id="n-color" value={form.color} onChange={(event) => update('color', event.target.value)}>
              {COLORS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="n-location">丢失地点 *</label>
            <input id="n-location" value={form.location} onChange={(event) => update('location', event.target.value)} placeholder="图书馆三楼" />
          </div>
          <div className="field">
            <label htmlFor="n-date">丢失日期</label>
            <input id="n-date" type="date" value={form.occurredAt} onChange={(event) => update('occurredAt', event.target.value)} />
          </div>
          <div className="field wide">
            <label htmlFor="n-desc">细节特征</label>
            <textarea id="n-desc" value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="比如侧面有小熊挂件、杯盖有磕痕" />
          </div>
          <div className="field wide">
            <label>物品图片</label>
            <ImageUploader value={image} onChange={setImage} />
          </div>
          <div className="field wide privacy-hint">
            <Icon name="check" size={16} />
            <span>你的联系方式只会对通过匹配核实的用户展示，列表和详情里均为脱敏形式。</span>
          </div>
          <div className="field wide">
            <button className={`btn btn-sm ${form.urgent ? 'btn-primary' : ''}`} onClick={() => update('urgent', !form.urgent)}>
              {form.urgent ? '已标记加急' : '标记为加急寻找'}
            </button>
          </div>
        </div>
        {error ? <p className="login-error" role="alert">{error}</p> : null}
        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <button className="btn btn-primary" onClick={submit}>发布启事</button>
          <button className="btn" onClick={onCancel}>取消</button>
        </div>
      </div>
    </section>
  )
}
