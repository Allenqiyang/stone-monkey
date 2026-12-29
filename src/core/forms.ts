import type { Hitbox, MoveId } from './moves'

/** 七十二变里能变的样子 */
export type FormKind = 'brute'

export interface FormDef {
  name: string
  /** 皮囊体力，按本体体力上限的倍数算 */
  skin: number
  /** 能维持多少帧 */
  frames: number
  walk: number
  run: number
  /** 跳得多高、多久到顶。变身后没有二段跳 */
  jump: { height: number; apexFrames: number }
  /** 挨打的范围，比同类妖怪略小，免得到处蹭到 */
  body: Hitbox
  /** 皮糙肉厚：受到的伤害倍率，以及原始伤害低于多少时打不断动作 */
  guard: number
  sturdy: number
  /** 地面主攻连段的起手和衔接、空中主攻、看家本事 */
  first: MoveId
  chain: Partial<Record<MoveId, MoveId>>
  air: MoveId
  art: MoveId
  artName: string
  artCooldown: number
}

export const formDefs: Record<FormKind, FormDef> = {
  brute: {
    name: '苔石魈', skin: 1.5, frames: 720, walk: 3.2, run: 5.6,
    jump: { height: 96, apexFrames: 19 },
    body: { x: -36, y: -106, w: 72, h: 106 },
    guard: 0.75, sturdy: 15,
    first: 'stone1', chain: { stone1: 'stone2', stone2: 'stone3', stoneRush: 'stone3' }, air: 'stoneDrop',
    art: 'stoneRush', artName: '蛮冲', artCooldown: 170,
  },
}

/** 变身耗掉的怒气，和擎天柱抢同一管 */
export const FORM_FURY = 100
/** 变身时定格亮相的帧数，这段时间谁也打不到 */
export const FORM_INTRO = 24
/** 刚变身时妖怪认不出来的时长，自己先动手就露馅 */
export const FORM_VEIL = 300
/** 露馅那一下是偷袭，伤害更高 */
export const AMBUSH = 1.6

export interface Form {
  kind: FormKind
  hp: number
  maxHp: number
  /** 还能维持多少帧 */
  left: number
  /** 已经变了多少帧 */
  age: number
  /** 伪装还剩多少帧，以及当前这一招是不是偷袭 */
  veil: number
  ambush: boolean
  /** 看家本事的冷却 */
  art: number
}

export type FormEnd = 'key' | 'time' | 'broken'
