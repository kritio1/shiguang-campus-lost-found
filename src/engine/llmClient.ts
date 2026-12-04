// 前端 LLM 客户端：只调用同源 /api/*，从不接触 key。
// 任何失败（未配置 key、超时、限流）都返回 null，由调用方降级到本地引擎。
import type { LlmUnderstanding, Item } from '../types'

const TIMEOUT_MS = 20000

async function post<T>(path: string, payload: unknown): Promise<T | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
    if (!response.ok) return null
    const data = await response.json()
    if (!data?.ok) return null
    return data as T
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export interface GatewayStatus {
  ok: boolean
  enabled: boolean
  model: string
  remainingCalls: number
  remainingTokens: number
}

export async function getGatewayStatus(): Promise<GatewayStatus | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)
  try {
    const response = await fetch('/api/health', { signal: controller.signal })
    if (!response.ok) return null
    return (await response.json()) as GatewayStatus
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function llmUnderstand(text: string): Promise<LlmUnderstanding | null> {
  const data = await post<{ result: LlmUnderstanding }>('/api/understand', { text })
  return data?.result ?? null
}

export async function llmRerank(query: string, candidates: Item[]): Promise<number[] | null> {
  if (candidates.length === 0) return null
  const data = await post<{ scores: number[] }>('/api/rerank', {
    query,
    candidates: candidates.map((item) => ({
      name: item.name,
      category: item.category,
      color: item.color,
      location: item.location,
      description: item.description,
    })),
  })
  if (!data?.scores || !Array.isArray(data.scores)) return null
  if (data.scores.length !== candidates.length) return null
  return data.scores.map((score) => Math.min(0.99, Math.max(0, Number(score) || 0)))
}
