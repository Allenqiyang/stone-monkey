import type { AttackId } from '../core/attacks'
import type { EnemyKind } from '../core/enemies'

interface EnemyLook {
  /** 被打中时迸出的碎屑颜色 */
  debris: number[]
  /** 头上的羽冠、花灯有多高，血条和词条牌要往上让 */
  crest?: number
  /** 起身遁走的样子：钻进地里，或者化成一团这个颜色的烟 */
  escape?: 'roots' | number
  /** Boss 的气浪颜色，不写就是钟声的青色 */
  ring?: number
  /** 带着蜃气的 Boss：登场起雾，发怒时打雷 */
  misty?: boolean
  /** Boss 召来帮手、发怒、倒下时的提示 */
  lines?: { summon: string; rage: string; down?: string }
}

export const enemyLooks: Record<EnemyKind, EnemyLook> = {
  dummy: { debris: [0xffe9a3, 0xe6b857, 0xa87530] },
  shroom: { debris: [0x58d0b4, 0xffd36a, 0xa6d85c] },
  jar: { debris: [0xf0b473, 0xc1703c, 0x7be0d6], escape: 0x4de8d4 },
  vine: { debris: [0xe58bff, 0x8d3fc4, 0xa6d85c], escape: 'roots' },
  brute: { debris: [0xaaa6bd, 0x77718f, 0xb9d65a] },
  bell: { debris: [0xa9e0c0, 0x4f8f7c, 0xffd36a], lines: { summon: '哑钟唤来了帮手', rage: '裂口燃起，哑钟发怒了' } },
  heron: { debris: [0xf6faff, 0xe0bd74, 0xc2cfe4], crest: 22 },
  puffer: { debris: [0xfff3b4, 0xff9d48, 0xd23a2a] },
  catfish: { debris: [0x7fa3a8, 0xc98a5a, 0xfbeecd] },
  lotus: { debris: [0xffd0e0, 0xff9fc0, 0xa6e48c], crest: 22, escape: 0xff9fc0 },
  clam: {
    debris: [0xc7b8ee, 0x6f5fa8, 0xffd98a], ring: 0xc7b8ee, misty: true,
    lines: { summon: '老蜃唤来了帮手', rage: '楼台晃动，老蜃发怒了', down: '满河灯火，重见天日' },
  },
  tadpole: { debris: [0x5b5678, 0x2f2b45, 0xcfc8d8], escape: 0x6a6494 },
  rat: { debris: [0xc9a890, 0x8a6f64, 0xffc060], crest: 6 },
  guard: { debris: [0xfbf0d6, 0xd8432f, 0x3a9a74, 0xf7bd3e], crest: 10 },
  copycat: { debris: [0x5b5678, 0x2f2b45, 0xfbf3e0], crest: 8 },
  brush: {
    debris: [0xfbf3e0, 0x5b5678, 0xe3bd62, 0xb23a32], ring: 0xe3bd62,
    lines: { summon: '秃笔翁添了两笔，添出了帮手', rage: '笔毛炸开，秃笔翁动真格了', down: '龙睛点歪了，满墙墨色各回各位' },
  },
  swallow: { debris: [0x51547e, 0xfffaf0, 0xe0402e, 0xdba057] },
  weasel: { debris: [0xdc9a40, 0xb06a48, 0xfff1d4] },
  flyer: { debris: [0xd8405a, 0xf6cfa3, 0xfff6e2], crest: 22 },
  bamboo: { debris: [0xd9a45c, 0xffe6b0, 0xfffaf0, 0xc9604f], crest: 24 },
  kite: {
    debris: [0xfffaf0, 0xe0402e, 0x4fb4d6, 0xf7bd3e], ring: 0xff9a6a, crest: 6,
    lines: { summon: '断线鸢抖了抖身子，抖下几只沙燕', rage: '龙头涨得通红，断线鸢非要上天不可', down: '线攥在手里，它总算肯落地了' },
  },
}

/** 每种飞行物的贴图与拖尾颜色 */
export const shotLooks: Partial<Record<AttackId, { key: string; trail: number }>> = {
  petal: { key: 'petalShot', trail: 0xff9fc0 },
  drip: { key: 'oilDrop', trail: 0xff8a3c },
  pearls: { key: 'pearlShot', trail: 0xb9a5ff },
  splash: { key: 'inkShot', trail: 0x8d86c8 },
  rattle: { key: 'discShot', trail: 0xffc48a },
}

/** 各档品质的光色和字色 */
export const gradeGlow = [0xd8c7a0, 0x7fe39a, 0xc58bff, 0xffc83d]
export const gradeText = ['#e8dcc0', '#9df0b0', '#dcb4ff', '#ffd75e']
