// 全局数据契约。所有持久化结构都在这里定义，避免各模块各写一套。

export type ItemKind = 'lost' | 'found'
export type ItemStatus = 'published' | 'matched' | 'recovered' | 'closed'
export type NoticeStatus = 'searching' | 'recovered'
export type Theme = 'light' | 'dark'
export type ViewKey = 'chat' | 'plaza' | 'notices' | 'mine' | 'settings'

export interface User {
  id: string
  name: string
  studentId: string
  college: string
  phone: string
  avatarColor: string
  theme: Theme
  notify: boolean
}

/** 图像特征：HSV 直方图（12 个色相桶 + 4 个饱和度桶）+ 差值哈希 + 主色名。 */
export interface ImageFeatures {
  hist: number[]
  dhash: string
  dominant: string
}

export interface Item {
  id: string
  ownerId: string
  ownerName: string
  kind: ItemKind
  name: string
  category: string
  color: string
  brand: string
  location: string
  occurredAt: string
  description: string
  contact: string
  image: string
  status: ItemStatus
  createdAt: string
  matchedWith: string | null
  /** 图像特征缓存的键（image data URI 的短哈希），避免重复解码。 */
  featureKey?: string
}

/** 寻物启事：面向"我要找东西"的公开求助，与失物/招领的双向匹配相互独立。 */
export interface Notice {
  id: string
  ownerId: string
  ownerName: string
  title: string
  itemName: string
  category: string
  color: string
  location: string
  occurredAt: string
  description: string
  contact: string
  image: string
  status: NoticeStatus
  urgent: boolean
  createdAt: string
}

export interface MatchResult {
  item: Item
  score: number
  textScore: number
  imageScore: number | null
  reasons: string[]
  fieldHits: string[]
}

export interface ChatMessage {
  id: string
  role: 'bot' | 'user' | 'system'
  text: string
  time: string
  options?: string[]
  matches?: MatchResult[]
  itemId?: string
  tone?: 'normal' | 'warn' | 'success'
}

export type Intent =
  | 'publish_lost'
  | 'publish_found'
  | 'search'
  | 'confirm_match'
  | 'update_status'
  | 'help'
  | 'human'
  | 'unknown'

/** 服务端 LLM 解析出的意图与槽位。 */
export interface LlmUnderstanding {
  intent: Intent
  confidence: number
  name: string
  category: string
  color: string
  location: string
  occurredAt: string
  description: string
  query: string
}

/** 对话状态机。step 与 maxSteps 是有界自主的硬护栏。 */
export interface DialogState {
  phase: 'idle' | 'collecting' | 'confirming' | 'done'
  intent: Intent | null
  slots: Record<string, string>
  missing: string[]
  image: string | null
  step: number
  maxSteps: number
  pendingAction: 'publish' | 'match' | 'status' | null
  pendingTargetId: string | null
  pendingStatus: ItemStatus | null
}

export interface BotReply {
  text: string
  options?: string[]
  matches?: MatchResult[]
  tone?: ChatMessage['tone']
  /** 需要前端执行的副作用，例如创建物品或改状态（均已过二次确认）。 */
  action?:
    | { type: 'create_item'; draft: Partial<Item> }
    | { type: 'set_status'; itemId: string; status: ItemStatus }
    | { type: 'confirm_match'; itemId: string; targetId: string }
    | { type: 'reset' }
}

export interface SpanRecord {
  span: string
  latency_ms: number
  status: 'ok' | 'warn' | 'error'
  detail?: string
}

export interface TraceRecord {
  trace_id: string
  action: string
  started_at: string
  latency_ms: number
  status: 'ok' | 'warn' | 'error'
  spans: SpanRecord[]
}

export interface AppState {
  schemaVersion: number
  users: User[]
  items: Item[]
  notices: Notice[]
  currentUserId: string | null
  chats: Record<string, ChatMessage[]>
  traces: TraceRecord[]
}
