// 文本相似度：中文 bigram 切分 + 同义词归一化 + 字段加权余弦 + 结构化规则加成。
// 全程纯函数、零外部依赖，浏览器与 Node 评测脚本共用。
import type { Item } from '../types'
import { canonical } from '../data/synonyms'

const FIELD_WEIGHTS: Record<string, number> = {
  name: 3.2,
  category: 2.6,
  color: 2.0,
  brand: 1.4,
  location: 1.6,
  description: 1.0,
}

// 只过滤虚词，像"捡到""丢失"这类业务词保留，因为它们能区分失物/招领语境。
const STOPWORDS = new Set(['的', '了', '和', '在', '有', '是', '我', '一个', '一下', '这', '那', '把', '被', '都', '也'])

export function tokenize(text: string): string[] {
  const raw = (text || '').toLowerCase()
  const out: string[] = []
  for (const word of raw.match(/[a-z0-9]+/g) ?? []) {
    if (word.length >= 2) out.push(canonical(word))
  }
  for (const segment of raw.match(/[\u4e00-\u9fa5]+/g) ?? []) {
    if (segment.length === 1) {
      out.push(canonical(segment))
      continue
    }
    for (let i = 0; i < segment.length - 1; i += 1) {
      out.push(canonical(segment.slice(i, i + 2)))
    }
  }
  return out.filter((token) => token && !STOPWORDS.has(token))
}

function addTokens(vec: Map<string, number>, text: string, weight: number): void {
  for (const token of tokenize(text)) vec.set(token, (vec.get(token) ?? 0) + weight)
}

export function itemVector(item: Item): Map<string, number> {
  const vec = new Map<string, number>()
  addTokens(vec, item.name, FIELD_WEIGHTS.name)
  addTokens(vec, item.category, FIELD_WEIGHTS.category)
  addTokens(vec, item.color, FIELD_WEIGHTS.color)
  addTokens(vec, item.brand, FIELD_WEIGHTS.brand)
  addTokens(vec, item.location, FIELD_WEIGHTS.location)
  addTokens(vec, item.description, FIELD_WEIGHTS.description)
  return vec
}

export function queryVector(query: string): Map<string, number> {
  const vec = new Map<string, number>()
  addTokens(vec, query, FIELD_WEIGHTS.name)
  return vec
}

function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0
  let normA = 0
  let normB = 0
  for (const [key, value] of a) {
    normA += value * value
    const other = b.get(key)
    if (other !== undefined) dot += value * other
  }
  for (const value of b.values()) normB += value * value
  if (normA === 0 || normB === 0) return 0
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

function overlap(a: string, b: string): boolean {
  const setA = new Set(tokenize(a))
  const setB = new Set(tokenize(b))
  if (!setA.size || !setB.size) return false
  for (const token of setA) if (setB.has(token)) return true
  return false
}

function structuralBonus(a: Item, b: Item): number {
  let bonus = 0
  if (a.category === b.category) bonus += 0.06
  if (a.color === b.color) bonus += 0.05
  if (overlap(a.location, b.location)) bonus += 0.04
  if (a.brand && b.brand && overlap(a.brand, b.brand)) bonus += 0.03
  return bonus
}

export function itemTextSimilarity(a: Item, b: Item): number {
  const base = cosine(itemVector(a), itemVector(b))
  return Math.min(1, base * 1.35 + structuralBonus(a, b))
}

export function queryTextSimilarity(item: Item, query: string): number {
  const base = cosine(itemVector(item), queryVector(query))
  const q = query.toLowerCase()
  let bonus = 0
  if (q.includes(item.category)) bonus += 0.06
  if (q.includes(item.color)) bonus += 0.05
  if (q && overlap(item.location, q)) bonus += 0.04
  return Math.min(1, base * 1.4 + bonus)
}

/** 输出命中的结构化字段，供匹配理由使用。 */
export function fieldHits(a: Item, b: Item): string[] {
  const hits: string[] = []
  if (overlap(a.name, b.name)) hits.push('物品名称')
  if (a.category === b.category) hits.push('物品类别')
  if (a.color === b.color) hits.push('颜色')
  if (overlap(a.location, b.location)) hits.push('地点')
  if (a.brand && b.brand && overlap(a.brand, b.brand)) hits.push('品牌')
  if (overlap(a.description, b.description)) hits.push('细节描述')
  return hits
}

/** 查询串与单条物品的字段命中（检索场景）。 */
export function queryFieldHits(item: Item, query: string): string[] {
  const hits: string[] = []
  if (overlap(item.name, query)) hits.push('物品名称')
  if (query.includes(item.category)) hits.push('物品类别')
  if (query.includes(item.color)) hits.push('颜色')
  if (overlap(item.location, query)) hits.push('地点')
  if (item.brand && query.toLowerCase().includes(item.brand.toLowerCase())) hits.push('品牌')
  return hits
}
