// 对话状态机：意图路由 + 槽位填充 + 有界自主（maxSteps）+ L2 操作二次确认 + 人工接管。
// 所有分支可穷举，属于 Routing + 状态机模式，不使用无上限自主循环。
import type { BotReply, DialogState, Intent, Item, ItemStatus, LlmUnderstanding, User } from '../types'
import { CATEGORIES, COLORS, normalizeColor } from '../data/synonyms'
import { findMatches, searchByQuery, toPercent } from './matcher'

export interface DialogContext {
  items: Item[]
  user: User
  image: string | null
  /** 服务端 LLM 的意图/槽位解析结果；为空则完全走本地规则。 */
  understanding?: LlmUnderstanding | null
}

interface SlotDef {
  key: string
  label: string
  hint: string
  options?: readonly string[]
}

const PUBLISH_SLOTS: SlotDef[] = [
  { key: 'name', label: '物品名称', hint: '比如：黑色双肩包' },
  { key: 'category', label: '物品类别', hint: '选一个最接近的类别', options: CATEGORIES },
  { key: 'color', label: '颜色', hint: '比如：黑色', options: COLORS },
  { key: 'brand', label: '品牌型号', hint: '没有就回复「无」' },
  { key: 'location', label: '地点', hint: '比如：图书馆三楼' },
  { key: 'occurredAt', label: '日期', hint: '比如：2026-12-02 或昨天' },
  { key: 'description', label: '细节特征', hint: '比如：侧面有小熊挂件' },
  { key: 'contact', label: '联系方式', hint: '比如：手机号或微信' },
]

const MAX_INPUT_CHARS = 500
const DEFAULT_MAX_STEPS = 20

export function statusLabel(status: ItemStatus): string {
  const labels: Record<ItemStatus, string> = {
    published: '已发布',
    matched: '已匹配',
    recovered: '已找回',
    closed: '已关闭',
  }
  return labels[status]
}

export function createInitialState(): DialogState {
  return {
    phase: 'idle',
    intent: null,
    slots: {},
    missing: [],
    image: null,
    step: 0,
    maxSteps: DEFAULT_MAX_STEPS,
    pendingAction: null,
    pendingTargetId: null,
    pendingStatus: null,
  }
}

/** 意图路由。置信度低于 0.3 一律走「无法归类」分支，禁止默认归到第一类。 */
export function classifyIntent(rawText: string): { intent: Intent; confidence: number } {
  const text = rawText.trim().toLowerCase()
  if (!text) return { intent: 'unknown', confidence: 0 }

  const rules: Array<[Intent, RegExp, number]> = [
    ['human', /(人工|客服|辅导员|管理员|转接)/, 0.95],
    ['help', /(帮助|怎么用|能做什么|你会什么|help|示例)/, 0.9],
    ['confirm_match', /(确认匹配|认领|就是这个|匹配成功|确认是|领取|查看匹配)/, 0.88],
    ['update_status', /(设为|改成|更新状态|状态改|已找回|找回了|关闭发布|结案|重新发布)/, 0.86],
    ['publish_found', /(捡到|捡了|拾到|捡获|发现一个)/, 0.84],
    ['publish_lost', /(丢了|丢失|不见了|找不到了|遗失|弄丢)/, 0.82],
    ['search', /(帮我找|找一下|找找|搜一下|搜索|查一下|有没有人捡到)/, 0.8],
  ]

  for (const [intent, pattern, confidence] of rules) {
    if (pattern.test(text)) return { intent, confidence }
  }
  return { intent: 'unknown', confidence: 0.1 }
}

function localDate(offsetDays = 0): string {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function parseDate(text: string): string | null {
  const iso = text.match(/20\d{2}-\d{1,2}-\d{1,2}/)
  if (iso) {
    const parts = iso[0].split('-')
    return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`
  }
  if (/前天/.test(text)) return localDate(-2)
  if (/昨天/.test(text)) return localDate(-1)
  if (/今天/.test(text)) return localDate(0)
  return null
}

function extractLocation(text: string): string | null {
  const keywords = ['图书馆', '食堂', '宿舍', '操场', '体育馆', '教学楼', '快递站', '驿站', '教室', '校园']
  for (const keyword of keywords) {
    const index = text.indexOf(keyword)
    if (index >= 0) {
      const window = text.slice(Math.max(0, index - 4), Math.min(text.length, index + 10))
      return window.replace(/^(我|在|的|了|是|把)+/, '').trim() || keyword
    }
  }
  return null
}

/** 首轮宽松抽取，让用户一句话就能填掉多个槽位。 */
function autoFill(text: string): Record<string, string> {
  const slots: Record<string, string> = {}
  const color = COLORS.find((candidate) => text.includes(candidate))
  if (color) slots.color = color
  const category = CATEGORIES.find((candidate) => text.includes(candidate))
  if (category) slots.category = category
  const date = parseDate(text)
  if (date) slots.occurredAt = date
  const location = extractLocation(text)
  if (location) slots.location = location
  const cleaned = text
    .replace(/(我|丢了|丢失|捡到|捡了|一个|一只|一把|的|了|在|昨天|今天|前天)/g, '')
    .split(/[，,。；;]/)[0]
    .replace(/(图书馆|食堂|宿舍|操场|体育馆|教学楼|快递站|驿站|教室).*$/, '')
    .replace(/\s+/g, '')
    .slice(0, 16)
  if (cleaned) slots.name = cleaned
  return slots
}

function applyAnswer(slots: Record<string, string>, slot: SlotDef, answer: string): Record<string, string> {
  const next = { ...slots }
  const value = answer.trim()
  if (slot.key === 'color') next.color = normalizeColor(value)
  else if (slot.key === 'category') {
    next.category = CATEGORIES.find((category) => value.includes(category)) ?? '其他'
  } else if (slot.key === 'occurredAt') next.occurredAt = parseDate(value) ?? localDate(0)
  else if (slot.key === 'brand' && /^(无|没有|不知道|none)$/i.test(value)) next.brand = ''
  else next[slot.key] = value.slice(0, 120)
  return next
}

function nextMissing(slots: Record<string, string>): string[] {
  return PUBLISH_SLOTS.map((slot) => slot.key).filter((key) => slots[key] === undefined || slots[key] === '')
}

function slotLabel(key: string): string {
  return PUBLISH_SLOTS.find((slot) => slot.key === key)?.label ?? key
}

function slotHint(key: string): string {
  return PUBLISH_SLOTS.find((slot) => slot.key === key)?.hint ?? ''
}

function slotOptions(key: string): string[] | undefined {
  return PUBLISH_SLOTS.find((slot) => slot.key === key)?.options as string[] | undefined
}

function helpReply(): BotReply {
  return {
    text: '我可以帮你做四件事，直接说就行：\n1. 发布失物：「我丢了黑色双肩包，图书馆三楼」\n2. 发布招领：「我在食堂捡到一个蓝色保温杯」\n3. 找东西：「帮我找找我的钥匙串」\n4. 改状态：「把黑色双肩包设为已找回」\n也可以上传图片，我会一起比对颜色和外形。',
    options: ['我丢了东西', '我捡到了东西', '帮我找东西', '查看匹配'],
  }
}

function buildDraft(state: DialogState, kind: 'lost' | 'found'): Partial<Item> {
  return {
    kind,
    name: state.slots.name || '未命名物品',
    category: state.slots.category || '其他',
    color: state.slots.color || '其他',
    brand: state.slots.brand || '',
    location: state.slots.location || '未填写',
    occurredAt: state.slots.occurredAt || localDate(0),
    description: state.slots.description || '',
    contact: state.slots.contact || '',
    image: state.image ?? '',
  }
}

function summarizePublish(state: DialogState, kind: 'lost' | 'found'): BotReply {
  const draft = buildDraft(state, kind)
  return {
    text: `信息收齐了：${draft.name} · ${draft.color} · ${draft.location}。确认发布吗？发布后我会立刻帮你找出可能对应的${kind === 'lost' ? '招领' : '失物'}信息。`,
    options: ['确认发布', '重新填写'],
  }
}

function statusFromText(text: string): ItemStatus | null {
  if (/(已找回|找回了|认领成功|物归原主)/.test(text)) return 'recovered'
  if (/(关闭|结案|下架)/.test(text)) return 'closed'
  if (/(重新发布|恢复发布)/.test(text)) return 'published'
  return null
}

function findOwnItem(text: string, items: Item[], user: User): Item | null {
  const own = items.filter((item) => item.ownerId === user.id && item.status !== 'closed')
  let best: Item | null = null
  let bestScore = 0
  for (const item of own) {
    let score = 0
    for (const char of item.name) if (text.includes(char)) score += 1
    if (score > bestScore) {
      bestScore = score
      best = item
    }
  }
  return bestScore >= 2 ? best : null
}

const reset = (step: number): DialogState => ({ ...createInitialState(), step })

/** 推进一步。返回新状态与机器人回复；副作用通过 reply.action 交给 UI 执行。 */
export async function advance(
  state: DialogState,
  rawText: string,
  context: DialogContext,
): Promise<{ state: DialogState; reply: BotReply }> {
  const text = rawText.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_INPUT_CHARS)
  const hasImage = Boolean(context.image)

  if (!text && !hasImage) {
    return { state, reply: { text: '请说点什么，或者上传一张图片。' } }
  }

  if (state.step >= state.maxSteps) {
    return {
      state: { ...state, phase: 'done', pendingAction: null },
      reply: {
        text: '这轮对话到步数上限了。已填的信息我会保留，你可以点「我的发布」用表单补完，或说「重新开始」。',
        tone: 'warn',
        action: { type: 'reset' },
      },
    }
  }

  const stepped: DialogState = { ...state, step: state.step + 1, image: context.image ?? state.image }

  if (/^(取消|算了|退出|不弄了|重新开始|重来)$/.test(text)) {
    return { state: createInitialState(), reply: { text: '好，已取消。需要时再叫我。', action: { type: 'reset' } } }
  }

  if (/(人工|客服|辅导员|转接)/.test(text)) {
    return {
      state: { ...stepped, phase: 'done', pendingAction: null },
      reply: {
        text: '已为你标记人工接管。校园服务中心值班电话：010-1234 5678（示例）。当前对话我会保留下来。',
        tone: 'warn',
      },
    }
  }

  // 二次确认分支：所有 L2 操作都在这里才真正放行。
  if (stepped.phase === 'confirming') {
    const agreed = /^(确认|确定|是|对|好的|发布|执行|是的)$/.test(text)
    if (!agreed) {
      return {
        state: reset(stepped.step),
        reply: { text: '已撤销这次操作，什么都没改。', action: { type: 'reset' } },
      }
    }
    if (stepped.pendingAction === 'publish') {
      const kind = stepped.intent === 'publish_found' ? 'found' : 'lost'
      return {
        state: reset(stepped.step),
        reply: {
          text: `已发布「${buildDraft(stepped, kind).name}」。正在为你查找可能匹配的信息，结果会显示在对话里和「我的发布」中。`,
          tone: 'success',
          action: { type: 'create_item', draft: buildDraft(stepped, kind) },
        },
      }
    }
    if (stepped.pendingAction === 'status' && stepped.pendingTargetId && stepped.pendingStatus) {
      const target = context.items.find((item) => item.id === stepped.pendingTargetId)
      return {
        state: reset(stepped.step),
        reply: {
          text: `已把「${target?.name ?? '该物品'}」更新为「${statusLabel(stepped.pendingStatus)}」。`,
          tone: 'success',
          action: { type: 'set_status', itemId: stepped.pendingTargetId, status: stepped.pendingStatus },
        },
      }
    }
    if (stepped.pendingAction === 'match' && stepped.pendingTargetId && stepped.slots._target) {
      const source = context.items.find((item) => item.id === stepped.pendingTargetId)
      const target = context.items.find((item) => item.id === stepped.slots._target)
      return {
        state: reset(stepped.step),
        reply: {
          text: `已确认「${source?.name ?? '该物品'}」与「${target?.name ?? '匹配项'}」是同一件。双方状态会同步为「已找回」。`,
          tone: 'success',
          action: { type: 'confirm_match', itemId: stepped.pendingTargetId, targetId: stepped.slots._target },
        },
      }
    }
  }

  // 发布流程：逐槽位补齐。
  if (stepped.phase === 'collecting' && stepped.pendingAction === 'publish') {
    const currentKey = stepped.missing[0]
    const slot = PUBLISH_SLOTS.find((candidate) => candidate.key === currentKey)
    if (!slot) return { state: reset(stepped.step), reply: helpReply() }
    const slots = applyAnswer(stepped.slots, slot, text)
    const missing = nextMissing(slots)
    const updated: DialogState = { ...stepped, slots, missing }
    if (missing.length === 0) {
      const kind = stepped.intent === 'publish_found' ? 'found' : 'lost'
      return { state: { ...updated, phase: 'confirming' }, reply: summarizePublish(updated, kind) }
    }
    const first = missing[0]
    return {
      state: updated,
      reply: {
        text: `记下了 ${slotLabel(currentKey)}。还差「${slotLabel(first)}」，${slotHint(first)}。`,
        options: slotOptions(first),
      },
    }
  }

  // 确认匹配流程：先选自己发布的物品，再展示 top 匹配并二次确认。
  if (stepped.phase === 'collecting' && stepped.intent === 'confirm_match') {
    const flow = stepped.slots._flow
    if (flow === 'pick') {
      const own = context.items.filter((item) => item.ownerId === context.user.id && item.status !== 'closed')
      const index = Number.parseInt(text.replace(/[^\d]/g, ''), 10) - 1
      const picked = index >= 0 && index < own.length ? own[index] : findOwnItem(text, context.items, context.user)
      if (!picked) {
        return { state: stepped, reply: { text: '没找到对应的发布记录。请回复列表里的序号，或说出物品名称。' } }
      }
      const matches = await findMatches(picked, context.items)
      if (matches.length === 0) {
        return { state: reset(stepped.step), reply: { text: `暂时没找到和「${picked.name}」匹配的信息，可以晚点再试。` } }
      }
      const top = matches[0]
      return {
        state: {
          ...stepped,
          phase: 'confirming',
          pendingAction: 'match',
          pendingTargetId: picked.id,
          slots: { ...stepped.slots, _target: top.item.id },
        },
        reply: {
          text: `最接近的是「${top.item.name}」（相似度 ${toPercent(top.score)}%，${top.reasons.join('、')}）。确认是同一件物品吗？`,
          options: ['确认', '取消'],
        },
      }
    }
  }

  if (stepped.phase === 'idle') {
    const local = classifyIntent(text)
    const understanding = context.understanding
    // LLM 置信度达 0.6 时优先采用其意图与槽位；否则保持本地规则，保证确定性行为。
    const intent = understanding && understanding.confidence >= 0.6 ? understanding.intent : local.intent
    const confidence = understanding && understanding.confidence >= 0.6 ? understanding.confidence : local.confidence
    if (confidence < 0.3 || intent === 'unknown' || intent === 'help') {
      return { state: stepped, reply: helpReply() }
    }

    if (intent === 'publish_lost' || intent === 'publish_found') {
      const slots = autoFill(text)
      if (understanding) {
        const fromLlm: Record<string, string> = {
          name: understanding.name,
          category: understanding.category,
          color: understanding.color,
          location: understanding.location,
          occurredAt: understanding.occurredAt,
          description: understanding.description,
        }
        for (const [key, value] of Object.entries(fromLlm)) {
          if (value && !slots[key]) slots[key] = value
        }
      }
      const missing = nextMissing(slots)
      const kind = intent === 'publish_found' ? 'found' : 'lost'
      if (missing.length === 0) {
        return {
          state: { ...stepped, phase: 'confirming', intent, slots, missing, pendingAction: 'publish' },
          reply: summarizePublish({ ...stepped, slots }, kind),
        }
      }
      const first = missing[0]
      return {
        state: { ...stepped, phase: 'collecting', intent, slots, missing, pendingAction: 'publish' },
        reply: {
          text: `好，我先记下「${slots.name ?? text.slice(0, 10)}」。还差「${slotLabel(first)}」，${slotHint(first)}。`,
          options: slotOptions(first),
        },
      }
    }

    if (intent === 'search') {
      const fallbackQuery = text.replace(/(帮我找|找一下|找找|搜一下|搜索|查一下|有没有人捡到|我的)/g, '').trim() || text
      const query = understanding?.query?.trim() || fallbackQuery
      const matches = await searchByQuery(query, stepped.image, context.items)
      if (matches.length === 0) {
        return { state: reset(stepped.step), reply: { text: `没有找到和「${query}」相关的记录。你可以发布一条失物或招领信息，我会持续帮你比对。` } }
      }
      return {
        state: reset(stepped.step),
        reply: {
          text: `找到 ${matches.length} 条可能相关的记录，按相似度排序：`,
          matches,
          options: ['继续找', '发布失物', '发布招领'],
        },
      }
    }

    if (intent === 'confirm_match') {
      const own = context.items.filter((item) => item.ownerId === context.user.id && item.status !== 'closed')
      if (own.length === 0) {
        return { state: reset(stepped.step), reply: { text: '你还没有发布中的物品，先发布一条再来确认匹配吧。' } }
      }
      const lines = own.map((item, index) => `${index + 1}. ${item.name}（${item.kind === 'lost' ? '失物' : '招领'}）`)
      return {
        state: { ...stepped, phase: 'collecting', intent, slots: { _flow: 'pick' } },
        reply: { text: `要确认哪一条？回复序号：\n${lines.join('\n')}`, options: own.slice(0, 4).map((_item, index) => String(index + 1)) },
      }
    }

    if (intent === 'update_status') {
      const status = statusFromText(text)
      const target = findOwnItem(text, context.items, context.user)
      if (!status || !target) {
        return { state: stepped, reply: { text: '请说清楚要改哪一件、改成什么状态。比如：「把黑色双肩包设为已找回」。' } }
      }
      return {
        state: {
          ...stepped,
          phase: 'confirming',
          intent,
          pendingAction: 'status',
          pendingTargetId: target.id,
          pendingStatus: status,
        },
        reply: {
          text: `确认把「${target.name}」的状态改为「${statusLabel(status)}」吗？这一步会同步影响它的匹配记录。`,
          options: ['确认', '取消'],
        },
      }
    }
  }

  return { state: stepped, reply: helpReply() }
}
