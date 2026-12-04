// 多模态匹配编排：只在「失物 ↔ 招领」之间比对，文本为主、图像为辅，输出可解释理由。
import type { ImageFeatures, Item, ItemKind, MatchResult } from '../types'
import { fieldHits, itemTextSimilarity, queryFieldHits, queryTextSimilarity } from './textMatch'
import { imageSimilarity, tryExtractImageFeatures } from './imageMatch'
import { isGeneratedArt } from '../data/artwork'

export interface MatchOptions {
  textWeight?: number
  minScore?: number
  limit?: number
}

/** 生成插画之间最高只给到 0.5：它们同底同笔触，像素相似度必然虚高，不能当外观证据。 */
const ARTWORK_IMAGE_CAP = 0.5

/**
 * 计算图像相似度，并按图像性质分级：
 * - 双方都是真实照片：照常打分，可作为外观证据；
 * - 双方都是生成插画：只保留弱信号并封顶，避免「包和钥匙」也被算成 98%；
 * - 一边是插画一边是照片：不具可比性，返回 null，退化为纯文本匹配。
 */
async function scoreImages(a: string, b: string): Promise<{ score: number | null; bothArtwork: boolean }> {
  if (!a || !b) return { score: null, bothArtwork: false }
  const bothArtwork = isGeneratedArt(a) && isGeneratedArt(b)
  if (isGeneratedArt(a) !== isGeneratedArt(b)) return { score: null, bothArtwork: false }

  const [fa, fb]: Array<ImageFeatures | null> = await Promise.all([
    tryExtractImageFeatures(a),
    tryExtractImageFeatures(b),
  ])
  if (!fa || !fb) return { score: null, bothArtwork }
  const raw = imageSimilarity(fa, fb)
  return { score: bothArtwork ? Math.min(raw, ARTWORK_IMAGE_CAP) : raw, bothArtwork }
}

function isCandidate(item: Item): boolean {
  return item.status === 'published' || item.status === 'matched'
}

function buildReasons(a: Item, b: Item, hits: string[], imageScore: number | null, bothArtwork = false): string[] {
  const reasons: string[] = []
  if (hits.includes('物品名称')) reasons.push('名称高度吻合')
  if (hits.includes('物品类别')) reasons.push(`同属「${a.category}」类`)
  if (hits.includes('颜色')) reasons.push(`颜色一致（${a.color}）`)
  if (hits.includes('地点')) reasons.push('出现地点接近')
  if (hits.includes('品牌')) reasons.push('品牌信息吻合')
  if (hits.includes('细节描述')) reasons.push('细节描述有重合')
  if (imageScore !== null && imageScore >= 0.62) reasons.push('图片视觉特征接近')
  if (bothArtwork && imageScore !== null && imageScore >= 0.42) reasons.push('示例插画主色接近')
  if (reasons.length === 0) reasons.push('特征弱相关，建议人工核对')
  return reasons.slice(0, 4)
}

interface ScoreInput {
  textScore: number
  imageScore: number | null
}

function fuse(input: ScoreInput, textWeight: number): number {
  if (input.imageScore === null) return input.textScore
  return input.textScore * textWeight + input.imageScore * (1 - textWeight)
}

/** 失物 ↔ 招领的跨类型匹配。 */
export async function findMatches(source: Item, pool: Item[], options: MatchOptions = {}): Promise<MatchResult[]> {
  const textWeight = options.textWeight ?? 0.72
  const minScore = options.minScore ?? 0.28
  const limit = options.limit ?? 6

  const candidates = pool.filter(
    (candidate) => candidate.id !== source.id && candidate.kind !== source.kind && isCandidate(candidate),
  )
  if (candidates.length === 0) return []

  const results: MatchResult[] = []

  for (const candidate of candidates) {
    const textScore = itemTextSimilarity(source, candidate)
    const images = await scoreImages(source.image, candidate.image)
    const imageScore = images.score

    const score = fuse({ textScore, imageScore }, textWeight)
    if (score < minScore) continue

    const hits = fieldHits(source, candidate)
    results.push({
      item: candidate,
      score,
      textScore,
      imageScore,
      reasons: buildReasons(source, candidate, hits, imageScore, images.bothArtwork),
      fieldHits: hits,
    })
  }

  return results.sort((a, b) => b.score - a.score).slice(0, limit)
}

/** 对话式检索：用户给一段文字 + 可选图片，按指定类型（或不 restricting）搜索。 */
export async function searchByQuery(
  query: string,
  image: string | null,
  pool: Item[],
  kind?: ItemKind,
  options: MatchOptions = {},
): Promise<MatchResult[]> {
  const textWeight = options.textWeight ?? 0.72
  const minScore = options.minScore ?? 0.22
  const limit = options.limit ?? 5

  const candidates = pool.filter((candidate) => isCandidate(candidate) && (!kind || candidate.kind === kind))
  if (candidates.length === 0 || !query.trim()) return []

  const results: MatchResult[] = []

  for (const candidate of candidates) {
    const textScore = queryTextSimilarity(candidate, query)
    const images = image ? await scoreImages(image, candidate.image) : { score: null, bothArtwork: false }
    const imageScore = images.score

    const score = fuse({ textScore, imageScore }, textWeight)
    if (score < minScore) continue
    const hits = queryFieldHits(candidate, query)
    results.push({
      item: candidate,
      score,
      textScore,
      imageScore,
      reasons: buildReasons(candidate, candidate, hits, imageScore, images.bothArtwork),
      fieldHits: hits,
    })
  }

  return results.sort((a, b) => b.score - a.score).slice(0, limit)
}

/** 给 UI 展示用的百分比，避免出现 100% 这种误导性表述。 */
export function toPercent(score: number): number {
  return Math.round(Math.min(0.99, Math.max(0, score)) * 100)
}
