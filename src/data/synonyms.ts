// 中文文本匹配用的同义词组。同一组内的词会被归一化到组首词，
// 这样"双肩包/书包/backpack"能命中同一个语义槽，不依赖外部分词服务。

export const CATEGORIES = [
  '证件卡片',
  '电子数码',
  '钥匙锁具',
  '箱包',
  '书籍文具',
  '服饰',
  '水杯餐具',
  '其他',
] as const

export const COLORS = [
  '黑色',
  '白色',
  '银色',
  '灰色',
  '红色',
  '蓝色',
  '绿色',
  '黄色',
  '粉色',
  '紫色',
  '棕色',
  '橙色',
  '透明',
  '金色',
] as const

export const COLOR_HEX: Record<string, string> = {
  黑色: '#2b2620',
  白色: '#f2eee5',
  银色: '#c6c8c4',
  灰色: '#8b8880',
  红色: '#b8402f',
  蓝色: '#2e5e8c',
  绿色: '#3f7a5a',
  黄色: '#d0a021',
  粉色: '#d98ca0',
  紫色: '#7a5c9e',
  棕色: '#7a5230',
  橙色: '#cf6b2c',
  透明: '#a9c6cd',
  金色: '#c2a02c',
}

export const COLOR_RGB: Record<string, [number, number, number]> = Object.fromEntries(
  Object.entries(COLOR_HEX).map(([name, hex]) => [
    name,
    [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16),
    ] as [number, number, number],
  ]),
)

export const SYNONYM_GROUPS: string[][] = [
  ['背包', '双肩包', '书包', '包', 'backpack', 'bag', '背包包'],
  ['电脑包', '笔记本包', '手提包', '公文包'],
  ['耳机', '耳麦', '蓝牙耳机', '无线耳机', 'airpods', 'headphone', '耳机盒'],
  ['手机', 'iphone', '华为', '小米', '手机机', 'phone'],
  ['钥匙', '钥匙串', '门禁卡', 'key', '锁匙'],
  ['校园卡', '饭卡', '一卡通', '学生卡', 'studentcard', 'idcard', '卡片'],
  ['身份证', '证件', '银行卡', '证件卡'],
  ['水杯', '保温杯', '杯子', 'bottle', '水壶', '杯'],
  ['书', '教材', '课本', '笔记本', 'book', '资料', '复习资料'],
  ['眼镜', '近视镜', 'glasses', '镜框'],
  ['手表', 'watch', '手环', '腕表'],
  ['钱包', 'wallet', '卡包'],
  ['雨伞', '伞', 'umbrella'],
  ['充电宝', '移动电源', 'powerbank'],
  ['鼠标', 'mouse', '无线鼠标'],
  ['平板', 'ipad', 'tablet', '平板电脑'],
  ['黑色', '黑', 'black'],
  ['白色', '白', 'white'],
  ['蓝色', '蓝', 'blue'],
  ['红色', '红', 'red'],
  ['绿色', '绿', 'green'],
  ['黄色', '黄', 'yellow'],
  ['银色', '银', 'silver'],
  ['灰色', '灰', 'gray', 'grey'],
  ['粉色', '粉', 'pink'],
  ['棕色', '棕', 'brown'],
  ['橙色', '橙', 'orange'],
  ['紫色', '紫', 'purple'],
  ['金色', '金', 'gold'],
  ['图书馆', 'library', '阅览室'],
  ['食堂', 'canteen', '餐厅', '饭堂'],
  ['宿舍', '寝室', 'dorm', '寝室楼'],
  ['操场', '体育馆', 'gym', '体育场', '跑道'],
  ['教学楼', '教室', 'classroom', '教学楼a'],
  ['快递站', '菜鸟', '驿站', '取件点'],
  ['小熊', '熊挂件', '挂件', '玩偶', '钥匙扣'],
]

/** token → 归一化代表词。 */
export const SYNONYM_MAP: Map<string, string> = new Map()
for (const group of SYNONYM_GROUPS) {
  for (const word of group) SYNONYM_MAP.set(word, group[0])
}

export function canonical(token: string): string {
  return SYNONYM_MAP.get(token) ?? token
}

/** 把用户自由输入的颜色词收敛到标准色名，匹配不到返回原词。 */
export function normalizeColor(text: string): string {
  const clean = text.trim().toLowerCase()
  for (const group of SYNONYM_GROUPS) {
    if (COLORS.includes(group[0] as (typeof COLORS)[number]) && group.some((w) => clean.includes(w))) {
      return group[0]
    }
  }
  for (const color of COLORS) {
    if (clean.includes(color.toLowerCase())) return color
  }
  return text.trim()
}
