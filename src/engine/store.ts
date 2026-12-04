// 本地持久化、鉴权、脱敏埋点。无后端、无凭据落盘，符合离线演示定位。
import type { AppState, Item, Notice, SpanRecord, TraceRecord } from '../types'
import { createSeedState } from '../data/seed'
import { itemArtwork } from '../data/artwork'

const STORAGE_KEY = 'shiguang-state-v1'
const MAX_TRACES = 120

/** 插画是代码生成的（data:image/svg+xml），换画风后必须重算；用户上传的照片是 jpeg，保持不动。 */
function isGeneratedArt(src: string): boolean {
  return src.startsWith('data:image/svg+xml')
}

export function newId(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}-${random}`
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AppState
      if ((parsed.schemaVersion === 1 || parsed.schemaVersion === 2 || parsed.schemaVersion === 3) && Array.isArray(parsed.items) && Array.isArray(parsed.users)) {
        // v1 → v2：补寻物启事字段，保留用户已有的发布与对话。
        // 老用户本地没有启事数据，用示例启事填充，否则新功能看起来是空的。
        if (!Array.isArray(parsed.notices) || parsed.notices.length === 0) {
          parsed.notices = createSeedState().notices
        }
        // v2 → v3：插画换成标本卡风格。旧方图在 4:3 容器里会被 cover 放大裁切，
        // 所以重算生成图；用户自己拍的照片不动。
        if (parsed.schemaVersion < 3) {
          parsed.items = parsed.items.map((item: Item) =>
            isGeneratedArt(item.image) ? { ...item, image: itemArtwork(item.category, item.color, item.name) } : item,
          )
          parsed.notices = parsed.notices.map((notice: Notice) =>
            isGeneratedArt(notice.image) ? { ...notice, image: itemArtwork(notice.category, notice.color, notice.itemName) } : notice,
          )
        }
        parsed.schemaVersion = 3
        return parsed
      }
    }
  } catch {
    // 存储损坏时静默回到示例数据，不把异常抛给 UI。
  }
  return createSeedState()
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // 隐私模式或配额不足时降级为内存态，不阻断交互。
  }
}

export function resetState(): AppState {
  const fresh = createSeedState()
  saveState(fresh)
  return fresh
}

/** 日志脱敏：手机号只保留前 3 后 4。 */
export function maskPhone(phone: string): string {
  return phone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2')
}

export function startTrace(action: string): TraceRecord {
  return {
    trace_id: newId('trace'),
    action,
    started_at: new Date().toISOString(),
    latency_ms: 0,
    status: 'ok',
    spans: [],
  }
}

export function finishTrace(trace: TraceRecord, spans: SpanRecord[], status: TraceRecord['status'] = 'ok'): TraceRecord {
  return {
    ...trace,
    spans,
    status,
    latency_ms: Math.max(0, Date.now() - new Date(trace.started_at).getTime()),
  }
}

export function appendTrace(state: AppState, trace: TraceRecord): AppState {
  return { ...state, traces: [trace, ...state.traces].slice(0, MAX_TRACES) }
}
