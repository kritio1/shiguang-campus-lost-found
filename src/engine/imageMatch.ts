// 图像特征：32×32 采样 → HSV 直方图 + 差值哈希 + 主色。
// 只在浏览器运行（依赖 Image / canvas）；Node 评测用纯函数 imageSimilarity 注入特征。
import type { ImageFeatures } from '../types'
import { COLOR_RGB } from '../data/synonyms'

const featureCache = new Map<string, ImageFeatures>()

function keyOf(src: string): string {
  let hash = 0
  for (let i = 0; i < src.length; i += 29) hash = (hash * 31 + src.charCodeAt(i)) | 0
  return String(hash)
}

function rgbToHs(r: number, g: number, b: number): [number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const delta = max - min
  let h = 0
  if (delta > 0) {
    if (max === rn) h = ((gn - bn) / delta) % 6
    else if (max === gn) h = (bn - rn) / delta + 2
    else h = (rn - gn) / delta + 4
    h = (h * 60 + 360) % 360
  }
  return [h, max === 0 ? 0 : delta / max]
}

function nearestColorName(r: number, g: number, b: number): string {
  let best = '灰色'
  let bestDistance = Number.POSITIVE_INFINITY
  for (const [name, [cr, cg, cb]] of Object.entries(COLOR_RGB)) {
    const distance = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2
    if (distance < bestDistance) {
      bestDistance = distance
      best = name
    }
  }
  return best
}

/** 失败时返回 null，由调用方降级为纯文本匹配，绝不抛出到 UI。 */
export async function tryExtractImageFeatures(src: string): Promise<ImageFeatures | null> {
  if (!src) return null
  const key = keyOf(src)
  const cached = featureCache.get(key)
  if (cached) return cached

  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('image_decode_failed'))
      image.src = src
    })

    const size = 32
    const canvas = document.createElement('canvas')
    canvas.width = size + 1
    canvas.height = size
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(image, 0, 0, size + 1, size)
    const pixels = ctx.getImageData(0, 0, size + 1, size).data

    const histogram = new Array<number>(16).fill(0)
    const gray = new Array<number>((size + 1) * size).fill(0)
    let sumR = 0
    let sumG = 0
    let sumB = 0
    let count = 0

    // 用四角小块的平均色估算背景。背景像素会淹没主体颜色，必须先剔掉，
    // 否则任何两张图都会因为同一张纸底而得到虚高的相似度。
    let bgR = 0
    let bgG = 0
    let bgB = 0
    let bgCount = 0
    const corners: Array<[number, number]> = [[1, 1], [size - 3, 1], [1, size - 3], [size - 3, size - 3]]
    for (const [cx, cy] of corners) {
      for (let dy = 0; dy < 3; dy += 1) {
        for (let dx = 0; dx < 3; dx += 1) {
          const offset = ((cy + dy) * (size + 1) + (cx + dx)) * 4
          bgR += pixels[offset]
          bgG += pixels[offset + 1]
          bgB += pixels[offset + 2]
          bgCount += 1
        }
      }
    }
    bgR /= bgCount
    bgG /= bgCount
    bgB /= bgCount

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x <= size; x += 1) {
        const offset = (y * (size + 1) + x) * 4
        const r = pixels[offset]
        const g = pixels[offset + 1]
        const b = pixels[offset + 2]
        const alpha = pixels[offset + 3]
        gray[y * (size + 1) + x] = (r * 299 + g * 587 + b * 114) / 1000
        if (alpha < 24) continue
        const backgroundDistance = (r - bgR) ** 2 + (g - bgG) ** 2 + (b - bgB) ** 2
        if (backgroundDistance < 700) continue
        const [hue, saturation] = rgbToHs(r, g, b)
        histogram[Math.min(11, Math.floor(hue / 30))] += 1
        histogram[12 + Math.min(3, Math.floor(saturation / 0.25))] += 1
        sumR += r
        sumG += g
        sumB += b
        count += 1
      }
    }

    const total = histogram.reduce((sum, value) => sum + value, 0) || 1
    const normalized = histogram.map((value) => value / total)
    let dhash = ''
    for (let i = 0; i < size; i += 1) {
      for (let j = 0; j < size; j += 1) {
        const left = gray[i * (size + 1) + j] ?? 0
        const right = gray[i * (size + 1) + j + 1] ?? 0
        dhash += left > right ? '1' : '0'
      }
    }

    const features: ImageFeatures = {
      hist: normalized,
      dhash,
      dominant: count ? nearestColorName(sumR / count, sumG / count, sumB / count) : '灰色',
    }
    featureCache.set(key, features)
    return features
  } catch {
    return null
  }
}

export function imageSimilarity(a: ImageFeatures, b: ImageFeatures): number {
  const length = Math.min(a.hist.length, b.hist.length)
  let intersection = 0
  for (let i = 0; i < length; i += 1) intersection += Math.min(a.hist[i] ?? 0, b.hist[i] ?? 0)
  const histogramSimilarity = Math.min(1, intersection * 1.3)

  const hashLength = Math.min(a.dhash.length, b.dhash.length)
  let diff = 0
  for (let i = 0; i < hashLength; i += 1) if (a.dhash[i] !== b.dhash[i]) diff += 1
  const hashSimilarity = hashLength ? 1 - diff / hashLength : 0

  const dominantBonus = a.dominant === b.dominant ? 0.06 : 0
  return Math.min(1, histogramSimilarity * 0.78 + hashSimilarity * 0.22 + dominantBonus)
}
