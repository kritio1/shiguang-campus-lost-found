// 示例账号与示例物品。所有物品图片由 SVG 现场生成，不依赖外部网络资源。
import type { AppState, Item, Notice, User } from '../types'
import { itemArtwork } from './artwork'

const DEMO_PASSWORD = 'demo123'
export const DEMO_ACCOUNTS = [
  { studentId: '2022140101', password: DEMO_PASSWORD },
  { studentId: '2022150203', password: DEMO_PASSWORD },
  { studentId: '2022110308', password: DEMO_PASSWORD },
]

const USERS: User[] = [
  {
    id: 'u1',
    name: '林小满',
    studentId: '2022140101',
    college: '计算机学院',
    phone: '13856785678',
    avatarColor: '#b8402f',
    theme: 'light',
    notify: true,
  },
  {
    id: 'u2',
    name: '陈亦飞',
    studentId: '2022150203',
    college: '软件学院',
    phone: '13912345678',
    avatarColor: '#2e5e8c',
    theme: 'light',
    notify: true,
  },
  {
    id: 'u3',
    name: '苏念',
    studentId: '2022110308',
    college: '文学院',
    phone: '13798765432',
    avatarColor: '#3f7a5a',
    theme: 'dark',
    notify: false,
  },
]

/** 生成示例物品的标本卡插画（见 data/artwork.ts）。物品名参与细化，避免手表被画成 T 恤。 */
function svgFor(category: string, colorName: string, label: string): string {
  return itemArtwork(category, colorName, label)
}

function item(base: Omit<Item, 'image'> & { label: string }): Item {
  const { label, ...rest } = base
  return { ...rest, image: svgFor(rest.category, rest.color, label) }
}

const NOW = '2026-12-04T09:00:00+08:00'

const ITEMS: Item[] = [
  item({
    id: 'L1', ownerId: 'u1', ownerName: '林小满', kind: 'lost', name: '黑色双肩包',
    category: '箱包', color: '黑色', brand: '联想', location: '图书馆三楼',
    occurredAt: '2026-12-02', description: '黑色双肩包，里面有课本和充电器，侧面挂着一个小熊挂件。',
    contact: '138****5678', status: 'published', createdAt: NOW, matchedWith: null, label: '黑色双肩包',
  }),
  item({
    id: 'L2', ownerId: 'u2', ownerName: '陈亦飞', kind: 'lost', name: '蓝色保温杯',
    category: '水杯餐具', color: '蓝色', brand: '膳魔师', location: '食堂一楼',
    occurredAt: '2026-12-03', description: '深蓝色保温杯，杯盖边缘有一处磕碰的痕迹。',
    contact: '139****5678', status: 'published', createdAt: NOW, matchedWith: null, label: '蓝色保温杯',
  }),
  item({
    id: 'L3', ownerId: 'u3', ownerName: '苏念', kind: 'lost', name: '钥匙串',
    category: '钥匙锁具', color: '银色', brand: '', location: '宿舍六号楼楼道',
    occurredAt: '2026-12-01', description: '一串钥匙，上面挂着小熊玩偶挂件，有三把钥匙和一张门禁卡。',
    contact: '137****5432', status: 'published', createdAt: NOW, matchedWith: null, label: '钥匙串',
  }),
  item({
    id: 'L4', ownerId: 'u1', ownerName: '林小满', kind: 'lost', name: '白色无线耳机',
    category: '电子数码', color: '白色', brand: '苹果 AirPods', location: '操场看台',
    occurredAt: '2026-12-02', description: '白色无线耳机连着充电盒，盒子外侧有细微划痕。',
    contact: '138****5678', status: 'published', createdAt: NOW, matchedWith: null, label: '白色耳机',
  }),
  item({
    id: 'L5', ownerId: 'u2', ownerName: '陈亦飞', kind: 'lost', name: '校园卡',
    category: '证件卡片', color: '蓝色', brand: '', location: '教学楼 A301',
    occurredAt: '2026-12-03', description: '校园卡，卡面写着林小满，蓝色底。',
    contact: '139****5678', status: 'published', createdAt: NOW, matchedWith: null, label: '校园卡',
  }),
  item({
    id: 'L6', ownerId: 'u3', ownerName: '苏念', kind: 'lost', name: '高等数学教材',
    category: '书籍文具', color: '黄色', brand: '', location: '图书馆二楼',
    occurredAt: '2026-11-28', description: '高等数学上册，封面上写有名字。',
    contact: '137****5432', status: 'closed', createdAt: NOW, matchedWith: null, label: '高等数学',
  }),
  item({
    id: 'F1', ownerId: 'u2', ownerName: '陈亦飞', kind: 'found', name: '黑色双肩包',
    category: '箱包', color: '黑色', brand: '', location: '图书馆三楼',
    occurredAt: '2026-12-02', description: '在图书馆三楼捡到黑色双肩包，里面有课本和充电器，侧面有小熊挂件。',
    contact: '139****5678', status: 'published', createdAt: NOW, matchedWith: null, label: '黑色双肩包',
  }),
  item({
    id: 'F2', ownerId: 'u3', ownerName: '苏念', kind: 'found', name: '蓝色保温杯',
    category: '水杯餐具', color: '蓝色', brand: '膳魔师', location: '食堂一楼',
    occurredAt: '2026-12-03', description: '食堂一楼捡到蓝色保温杯，杯盖有一处磕痕，和照片里很像。',
    contact: '137****5432', status: 'published', createdAt: NOW, matchedWith: null, label: '蓝色保温杯',
  }),
  item({
    id: 'F3', ownerId: 'u1', ownerName: '林小满', kind: 'found', name: '钥匙串',
    category: '钥匙锁具', color: '银色', brand: '', location: '宿舍六号楼',
    occurredAt: '2026-12-01', description: '在宿舍六号楼门口捡到一串钥匙，挂着小熊玩偶。',
    contact: '138****5678', status: 'published', createdAt: NOW, matchedWith: null, label: '钥匙串',
  }),
  item({
    id: 'F4', ownerId: 'u2', ownerName: '陈亦飞', kind: 'found', name: '白色无线耳机',
    category: '电子数码', color: '白色', brand: '苹果', location: '操场看台',
    occurredAt: '2026-12-02', description: '操场看台捡到白色蓝牙耳机和充电盒，盒子上有划痕。',
    contact: '139****5678', status: 'published', createdAt: NOW, matchedWith: null, label: '白色耳机',
  }),
  item({
    id: 'F5', ownerId: 'u3', ownerName: '苏念', kind: 'found', name: '学生卡',
    category: '证件卡片', color: '蓝色', brand: '', location: '教学楼 A301',
    occurredAt: '2026-12-03', description: '在教学楼 A301 捡到一张学生卡，卡面写着林小满。',
    contact: '137****5432', status: 'published', createdAt: NOW, matchedWith: null, label: '学生卡',
  }),
  item({
    id: 'F6', ownerId: 'u1', ownerName: '林小满', kind: 'found', name: '红色折叠伞',
    category: '其他', color: '红色', brand: '', location: '快递驿站',
    occurredAt: '2026-12-02', description: '快递站门口捡到一把红色折叠伞。',
    contact: '138****5678', status: 'published', createdAt: NOW, matchedWith: null, label: '红色雨伞',
  }),
  item({
    id: 'F7', ownerId: 'u2', ownerName: '陈亦飞', kind: 'found', name: '银色手表',
    category: '服饰', color: '银色', brand: '', location: '图书馆一楼',
    occurredAt: '2026-11-30', description: '图书馆一楼捡到银色手表，已经交给失主。',
    contact: '139****5678', status: 'recovered', createdAt: NOW, matchedWith: null, label: '银色手表',
  }),
]

const NOTICES: Notice[] = [
  {
    id: 'N1', ownerId: 'u1', ownerName: '林小满', title: '急寻黑色双肩包，内有课本和校园卡',
    itemName: '黑色双肩包', category: '箱包', color: '黑色', location: '图书馆三楼',
    occurredAt: '2026-12-02', description: '昨天下午在图书馆三楼自习后离开，回来时发现包不见了。侧面挂着一个棕色小熊挂件，内有高等数学课本和校园卡。',
    contact: '138****5678', image: svgFor('箱包', '黑色', '急寻双肩包'), status: 'searching', urgent: true, createdAt: NOW,
  },
  {
    id: 'N2', ownerId: 'u2', ownerName: '陈亦飞', title: '寻找深蓝色保温杯',
    itemName: '保温杯', category: '水杯餐具', color: '蓝色', location: '食堂一楼',
    occurredAt: '2026-12-03', description: '午饭时放在食堂一楼靠窗的座位上，杯盖边缘有一处磕痕。杯身贴着一张小小的篮球贴纸。',
    contact: '139****5678', image: svgFor('水杯餐具', '蓝色', '寻找保温杯'), status: 'searching', urgent: false, createdAt: NOW,
  },
  {
    id: 'N3', ownerId: 'u3', ownerName: '苏念', title: '寻找钥匙串，带小熊挂件',
    itemName: '钥匙串', category: '钥匙锁具', color: '银色', location: '宿舍六号楼',
    occurredAt: '2026-12-01', description: '晚上回宿舍时发现钥匙不见了，可能是掉在六号楼楼道或门口。三把钥匙加一张门禁卡，挂着小熊玩偶。',
    contact: '137****5432', image: svgFor('钥匙锁具', '银色', '寻找钥匙串'), status: 'searching', urgent: false, createdAt: NOW,
  },
  {
    id: 'N4', ownerId: 'u1', ownerName: '林小满', title: '寻找白色无线耳机',
    itemName: '白色无线耳机', category: '电子数码', color: '白色', location: '操场看台',
    occurredAt: '2026-12-02', description: '跑步时摘下耳机放在看台长椅上，忘了拿走。苹果 AirPods，充电盒外侧有细微划痕。',
    contact: '138****5678', image: svgFor('电子数码', '白色', '寻找耳机'), status: 'recovered', urgent: false, createdAt: NOW,
  },
]

export function createSeedState(): AppState {
  return {
    schemaVersion: 3,
    users: USERS.map((u) => ({ ...u })),
    items: ITEMS.map((i) => ({ ...i })),
    notices: NOTICES.map((n) => ({ ...n })),
    currentUserId: null,
    chats: {},
    traces: [],
  }
}

export function verifyDemoAccount(studentId: string, password: string): boolean {
  return DEMO_ACCOUNTS.some((a) => a.studentId === studentId.trim() && a.password === password)
}
