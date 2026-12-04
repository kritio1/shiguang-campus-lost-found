// 复用型 UI 原子：图标、相似度仪表、图片上传/拍照、匹配卡片。
import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
import type { MatchResult } from '../types'
import { toPercent } from '../engine/matcher'

type IconName =
  | 'chat' | 'grid' | 'notice' | 'folder' | 'settings'
  | 'sun' | 'moon' | 'camera' | 'upload' | 'close'
  | 'search' | 'check' | 'image' | 'spark' | 'plus'

// 统一 24 网格、1.7 线宽、圆端点的线性图标。
// 单个 outline 图标比实心色块更适合这套纸本编辑风，缩到 14px 也不会糊。
const ICONS: Record<IconName, ReactNode> = {
  chat: (
    <path d="M20 12.2c0 2.9-3.6 5.2-8 5.2-1 0-2-.1-2.9-.3L5 19.8l1-3.3c-1.2-.9-2-2.2-2-3.6C4 9.3 7.6 7 12 7s8 2.3 8 5.2z" />
  ),
  grid: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2.2" />
      <path d="M9.4 4v16M14.6 4v16M4 9.4h16M4 14.6h16" />
    </>
  ),
  notice: (
    <>
      <path d="M13.6 3.6H7.2A2.6 2.6 0 004.6 6.2v11.6a2.6 2.6 0 002.6 2.6h9.6a2.6 2.6 0 002.6-2.6V9.6z" />
      <path d="M13.6 3.6v6h5.8" />
      <path d="M8.6 13.8h6.8M8.6 17h4.4" />
    </>
  ),
  folder: (
    <path d="M3.6 7.4A1.9 1.9 0 015.5 5.5h4l2 2.5h6.9a1.9 1.9 0 011.9 1.9v6.7a1.9 1.9 0 01-1.9 1.9h-13a1.9 1.9 0 01-1.9-1.9z" />
  ),
  settings: (
    <>
      <path d="M4 8h5.7M14.3 8H20M4 16h8.7M17.3 16H20" />
      <circle cx="12" cy="8" r="2.3" />
      <circle cx="15" cy="16" r="2.3" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.6v2.2M12 19.2v2.2M4.6 12H2.4M21.6 12h-2.2M6.8 6.8L5.2 5.2M18.8 18.8l-1.6-1.6M17.2 6.8l1.6-1.6M5.2 18.8l1.6-1.6" />
    </>
  ),
  moon: (
    <path d="M20.4 14.1A8.5 8.5 0 1110.2 3.7a6.8 6.8 0 0010.2 10.4z" />
  ),
  camera: (
    <>
      <path d="M4 8.6a2 2 0 012-2h2.1l1.3-2.1h5.2l1.3 2.1H18a2 2 0 012 2v7.9a2 2 0 01-2 2H6a2 2 0 01-2-2z" />
      <circle cx="12" cy="12.4" r="3.3" />
    </>
  ),
  upload: (
    <>
      <path d="M12 16.4V4.6" />
      <path d="M7.6 9L12 4.6 16.4 9" />
      <path d="M4.6 15v3.4a1.6 1.6 0 001.6 1.6h11.6a1.6 1.6 0 001.6-1.6V15" />
    </>
  ),
  close: <path d="M6.2 6.2l11.6 11.6M17.8 6.2L6.2 17.8" />,
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="M15.5 15.5l4.9 4.9" />
    </>
  ),
  check: <path d="M4.9 12.7l4.6 4.6L19.1 7.5" />,
  image: (
    <>
      <rect x="3.6" y="5" width="16.8" height="14" rx="2.2" />
      <circle cx="8.7" cy="9.9" r="1.5" />
      <path d="M4.2 16.6l4.5-4.1 3.3 3 3.1-3.3 4.6 4.6" />
    </>
  ),
  spark: (
    <>
      <circle cx="12" cy="12" r="3.3" />
      <path d="M12 2.9v3.1M12 18v3.1M2.9 12h3.1M18 12h3.1" />
    </>
  ),
  plus: <path d="M12 5.4v13.2M5.4 12h13.2" />,
}

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  )
}

export function SimilarityGauge({ score, size = 64 }: { score: number; size?: number }) {
  const percent = toPercent(score)
  const radius = 26
  const circumference = 2 * Math.PI * radius
  return (
    <svg className="gauge" style={{ width: size, height: size, flexBasis: size }} viewBox="0 0 64 64" role="img" aria-label={`相似度 ${percent}%`}>
      <circle className="gauge-track" cx="32" cy="32" r={radius} />
      <circle
        className="gauge-fill"
        cx="32"
        cy="32"
        r={radius}
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - Math.min(0.99, Math.max(0, score)))}
      />
      <text className="gauge-text" x="32" y="38" textAnchor="middle">{percent}%</text>
    </svg>
  )
}

/** 拍照 / 选图 → 压缩到 480px 的 JPEG data URI，避免 localStorage 被原图撑爆。 */
export function ImageUploader({ value, onChange }: { value: string; onChange: (next: string | null) => void }) {
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)

  async function compress(file: File): Promise<string> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('read_failed'))
      reader.readAsDataURL(file)
    })
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('decode_failed'))
      img.src = dataUrl
    })
    const limit = 480
    const scale = Math.min(1, limit / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas_unavailable')
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.82)
  }

  async function handleFile(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      onChange(await compress(file))
    } catch {
      onChange(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="uploader">
      <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(event) => void handleFile(event.target.files?.[0])} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(event) => void handleFile(event.target.files?.[0])} />
      {value ? (
        <img className="uploader-preview" src={value} alt="已选择的物品图片" />
      ) : (
        <div className="uploader-preview uploader-empty" aria-hidden="true"><Icon name="image" size={20} /></div>
      )}
      <div className="uploader-actions">
        <button type="button" className="btn btn-sm" onClick={() => cameraRef.current?.click()} disabled={busy}><Icon name="camera" size={16} />拍照</button>
        <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()} disabled={busy}><Icon name="upload" size={16} />选图</button>
        {value ? <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange(null)}>移除</button> : null}
        {busy ? <span className="field-hint">处理中…</span> : null}
      </div>
    </div>
  )
}

/** 应用内确认弹窗。替代 window.confirm，避免沙箱环境拦截原生弹窗导致按钮"无响应"。 */
export function ConfirmDialog({
  title,
  message,
  confirmText = '确认',
  cancelText = '取消',
  danger = false,
  onConfirm,
  onCancel,
}: {
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div className="overlay" onClick={onCancel} role="presentation">
      <div className="confirm-card" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="confirm-icon"><Icon name={danger ? 'close' : 'check'} size={22} /></div>
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="confirm-actions">
          <button className="btn" onClick={onCancel}>{cancelText}</button>
          <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm}>{confirmText}</button>
        </div>
      </div>
    </div>
  )
}

export function MatchCard({ match, onOpen, compact = false }: { match: MatchResult; onOpen: (itemId: string) => void; compact?: boolean }) {
  return (
    <article className="match-card" onClick={() => onOpen(match.item.id)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter') onOpen(match.item.id) }}>
      <img src={match.item.image} alt={match.item.name} />
      <div className="match-content">
        <div className="match-head">
          <div>
            <h4>{match.item.name}</h4>
            <p>{match.item.kind === 'lost' ? '失物' : '招领'} · {match.item.location} · {match.item.occurredAt}</p>
          </div>
          <SimilarityGauge score={match.score} size={compact ? 52 : 64} />
        </div>
        {!compact ? (
          <>
            <p className="match-detail">文字 {toPercent(match.textScore)}%{match.imageScore !== null ? ` · 图像 ${toPercent(match.imageScore)}%` : ' · 图像未提供'}</p>
            <div className="reason-list">
              {match.reasons.map((reason) => <span className="tag tag-accent" key={reason}>{reason}</span>)}
            </div>
          </>
        ) : null}
      </div>
    </article>
  )
}
