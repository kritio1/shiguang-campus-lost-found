// 示例图与占位图的统一插画系统。
// 设计规则（也是「别像 AI 生成」的规则）：
//   1. 暖纸底 + 一圈极细的印刷内框 + 一条「台面线」，物体落在线上，像标本卡而非贴纸；
//   2. 物体平涂主色、墨线勾边，只用一种线宽——不做渐变、不做投影、不做渐变光斑；
//   3. 图里不烘任何文字。缩略图里塞一行小字是最廉价的 AI 感来源；
//   4. 先按物品名细化（伞/表/耳机…），再退回类别标志物，避免「手表画成 T 恤」这种错位。
import { COLOR_HEX } from './synonyms'

const PAPER = '#EFE9DC'
const INK = '#3B352B'
const ACCENT = '#B8402F'
const W = 240
const H = 180
const SHELF = 140
const STROKE = 4

function toRgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
}

function toHex(rgb: [number, number, number]): string {
  return `#${rgb.map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')).join('')}`
}

function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex)
  return (r * 0.299 + g * 0.587 + b * 0.114) / 255
}

/** 黑色、深蓝这类暗色平涂会和墨线糊成一块，向纸色提一点亮度，轮廓才立得住。 */
function surface(hex: string): string {
  const paper = toRgb(PAPER)
  const base = toRgb(hex)
  const lift = luminance(hex) < 0.34 ? 0.24 : 0.04
  return toHex([
    base[0] + (paper[0] - base[0]) * lift,
    base[1] + (paper[1] - base[1]) * lift,
    base[2] + (paper[2] - base[2]) * lift,
  ])
}

function specimen(body: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${PAPER}"/>
<rect x="9" y="9" width="${W - 18}" height="${H - 18}" fill="none" stroke="${INK}" stroke-opacity="0.13"/>
<path d="M40 ${SHELF}H200" stroke="${INK}" stroke-opacity="0.16"/>
<path d="M40 ${SHELF}H66" stroke="${ACCENT}" stroke-opacity="0.55" stroke-width="2"/>
${body}
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/\n\s*/g, ''))}`
}

const F = (color: string) => `fill="${color}" stroke="${INK}" stroke-width="${STROKE}" stroke-linejoin="round"`
const LINE = (width = STROKE, extra = '') =>
  `fill="none" stroke="${INK}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra}`

type ShapeKey = 'bag' | 'bottle' | 'lock' | 'key' | 'phone' | 'card' | 'book' | 'tee' | 'tag' | 'umbrella' | 'watch' | 'headphones'

/** 名称优先、类别兜底。顺序有意义：「折叠伞」不该落到「服饰」。 */
function resolveShape(name: string, category: string): ShapeKey {
  if (/伞/.test(name)) return 'umbrella'
  if (/(手表|腕表|表带|怀表)/.test(name)) return 'watch'
  if (/(耳机|耳塞|耳麦)/.test(name)) return 'headphones'
  if (/(钥匙|锁匙)/.test(name)) return 'key'
  if (/(锁|u 盾|U 盾)/i.test(name)) return 'lock'
  if (/(卡|证|照|brp)/i.test(name)) return 'card'
  if (/(书|笔记|本子|教材|册)/.test(name)) return 'book'
  if (/(杯|瓶|壶|饭盒|餐具|碗)/.test(name)) return 'bottle'
  if (/(包|袋|箱|行李)/.test(name)) return 'bag'
  if (/(衣|衫|外套|卫衣|围巾|帽)/.test(name)) return 'tee'

  switch (category) {
    case '箱包': return 'bag'
    case '水杯餐具': return 'bottle'
    case '钥匙锁具': return 'key'
    case '电子数码': return 'phone'
    case '证件卡片': return 'card'
    case '书籍文具': return 'book'
    case '服饰': return 'tee'
    default: return 'tag'
  }
}

function draw(shape: ShapeKey, fill: string): string {
  switch (shape) {
    case 'bag':
      return `
<path d="M92 92V74Q92 48 120 48Q148 48 148 74V92" ${LINE(6)}/>
<rect x="60" y="76" width="120" height="64" rx="14" ${F(fill)}/>
<path d="M60 100H180" ${LINE(STROKE, ' stroke-opacity="0.45"')}/>
<rect x="109" y="104" width="22" height="13" rx="3" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>`

    case 'bottle':
      return `
<path d="M152 84Q172 84 172 102Q172 120 152 120" ${LINE()}/>
<rect x="86" y="64" width="68" height="76" rx="20" ${F(fill)}/>
<rect x="96" y="46" width="48" height="19" rx="6" ${F(fill)}/>
<path d="M108 56H132" stroke="${INK}" stroke-opacity="0.35" stroke-width="3" stroke-linecap="round"/>
<path d="M96 92H144" stroke="${INK}" stroke-opacity="0.3" stroke-width="3"/>`

    case 'lock':
      return `
<path d="M96 98V78Q96 60 120 60Q144 60 144 78V98" ${LINE(7)}/>
<rect x="74" y="94" width="92" height="46" rx="10" ${F(fill)}/>
<circle cx="120" cy="114" r="7" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>
<path d="M120 121V128" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`

    case 'key':
      return `
<circle cx="86" cy="112" r="17" fill="none" stroke="${INK}" stroke-width="7"/>
<rect x="102" y="108" width="76" height="9" rx="4" ${F(fill)}/>
<rect x="150" y="117" width="9" height="15" rx="2" ${F(fill)}/>
<rect x="164" y="117" width="9" height="10" rx="2" ${F(fill)}/>
<circle cx="86" cy="112" r="5" fill="${PAPER}"/>`

    case 'phone':
      return `
<rect x="82" y="38" width="76" height="102" rx="13" ${F(fill)}/>
<rect x="91" y="52" width="58" height="70" rx="5" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>
<path d="M112 44H128" stroke="${PAPER}" stroke-width="4" stroke-linecap="round"/>
<path d="M112 129H128" stroke="${PAPER}" stroke-width="4" stroke-linecap="round"/>`

    case 'headphones':
      return `
<path d="M78 110V92Q78 56 120 56Q162 56 162 92V110" ${LINE(7)}/>
<rect x="62" y="98" width="30" height="42" rx="13" ${F(fill)}/>
<rect x="148" y="98" width="30" height="42" rx="13" ${F(fill)}/>
<path d="M77 108V130M163 108V130" stroke="${INK}" stroke-opacity="0.3" stroke-width="3"/>`

    case 'card':
      return `
<rect x="58" y="66" width="124" height="68" rx="8" ${F(fill)}/>
<rect x="70" y="78" width="36" height="42" rx="3" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>
<circle cx="88" cy="91" r="7" fill="${INK}" fill-opacity="0.4"/>
<path d="M78 110Q88 101 98 110" fill="${INK}" fill-opacity="0.4"/>
<path d="M116 86H168M116 98H160M116 110H152" stroke="${INK}" stroke-opacity="0.45" stroke-width="3" stroke-linecap="round"/>`

    case 'book':
      return `
<rect x="74" y="44" width="96" height="96" rx="5" ${F(fill)}/>
<path d="M89 44V140" stroke="${INK}" stroke-opacity="0.4" stroke-width="3"/>
<path d="M150 44V72L141 65L132 72V44" fill="${ACCENT}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
<path d="M106 72H134M106 88H134" stroke="${PAPER}" stroke-opacity="0.55" stroke-width="3" stroke-linecap="round"/>`

    case 'tee':
      return `
<path d="M98 58L84 65L68 83L82 97L94 87V140H146V87L158 97L172 83L156 65L142 58Q120 71 98 58Z" ${F(fill)}/>
<path d="M98 58Q120 71 142 58" ${LINE(STROKE, ' stroke-opacity="0.4"')}/>`

    case 'umbrella':
      return `
<path d="M120 44V130Q120 140 110 140Q102 140 102 132" ${LINE(5)}/>
<path d="M62 98Q120 40 178 98Q156 90 149 98Q134 88 120 98Q106 88 91 98Q84 90 62 98Z" ${F(fill)}/>
<path d="M120 50V96" stroke="${INK}" stroke-opacity="0.3" stroke-width="3"/>`

    case 'watch':
      return `
<rect x="104" y="38" width="32" height="104" rx="10" ${F(fill)}/>
<circle cx="120" cy="92" r="31" ${F(fill)}/>
<circle cx="120" cy="92" r="22" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>
<path d="M120 92V79M120 92L131 97" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`

    default:
      return `
<path d="M104 70Q92 52 76 46" ${LINE(STROKE, ' stroke-opacity="0.55"')}/>
<path d="M96 62H152L180 90V134A6 6 0 0 1 174 140H96A6 6 0 0 1 90 134V68A6 6 0 0 1 96 62Z" ${F(fill)}/>
<circle cx="110" cy="78" r="6" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>`
  }
}

export function itemArtwork(category: string, colorName: string, name = ''): string {
  return specimen(draw(resolveShape(name, category), surface(COLOR_HEX[colorName] ?? '#8b8880')))
}

/**
 * 判断一张图是不是应用自己生成的插画。
 * 插画只编码了「类别 + 主色」，不是物品的照片，因此不能当作外观证据参与相似度打分。
 */
export function isGeneratedArt(src: string): boolean {
  return src.startsWith('data:image/svg+xml')
}
