import type { Quarry } from './feats'
import type { Hitbox, MoveId } from './moves'
import type { World } from './world'

/** 七十二变里能变的样子 */
export type FormKind = 'brute' | 'swallow'

export interface FormDef {
  name: string
  /** 皮囊体力，按本体体力上限的倍数算 */
  skin: number
  /** 能维持多少帧 */
  frames: number
  walk: number
  run: number
  /** 跳得多高、多久到顶。变身后没有二段跳，会飞的能连着拍几下翅膀，起跳那一下也算 */
  jump: { height: number; apexFrames: number }
  flaps: number
  /** 挨打的范围，比同类妖怪略小，免得到处蹭到 */
  body: Hitbox
  /** 皮糙肉厚：受到的伤害倍率，以及原始伤害低于多少时打不断动作 */
  guard: number
  sturdy: number
  /** 出到一半也打不断的几招 */
  dogged: readonly MoveId[]
  /** 石头身子：撞得穿竹篱、不怕墨洼、吸不太动，从高处落地会震一下，皮囊破了崩出碎石 */
  solid: boolean
  /** 地面主攻连段的起手和衔接、空中主攻、看家本事 */
  first: MoveId
  chain: Partial<Record<MoveId, MoveId>>
  air: MoveId
  art: MoveId
  artName: string
  artCooldown: number
  /** 图谱上收服满多少只才学得会，null 是一开始就会 */
  learn: { from: Quarry; count: number } | null
}

export const formDefs: Record<FormKind, FormDef> = {
  brute: {
    name: '苔石魈', skin: 1.5, frames: 720, walk: 3.2, run: 5.6,
    jump: { height: 96, apexFrames: 19 }, flaps: 0,
    body: { x: -36, y: -106, w: 72, h: 106 },
    guard: 0.75, sturdy: 15, dogged: ['stoneRush', 'stoneDrop', 'stone3'], solid: true,
    first: 'stone1', chain: { stone1: 'stone2', stone2: 'stone3', stoneRush: 'stone3' }, air: 'stoneDrop',
    art: 'stoneRush', artName: '蛮冲', artCooldown: 170, learn: null,
  },
  swallow: {
    name: '沙燕', skin: 0.6, frames: 720, walk: 3.6, run: 6.6,
    jump: { height: 92, apexFrames: 17 }, flaps: 3,
    body: { x: -20, y: -44, w: 40, h: 40 },
    guard: 1, sturdy: 0, dogged: [], solid: false,
    first: 'wing1', chain: { wing1: 'wing2' }, air: 'wingSnip',
    art: 'wingGale', artName: '剪风', artCooldown: 150, learn: { from: 'swallow', count: 30 },
  },
}

export const formKinds = Object.keys(formDefs) as FormKind[]

/** 学会了没有 */
export const knowsForm = (w: World, kind: FormKind) => {
  const { learn } = formDefs[kind]
  return !learn || w.feats.hunts[learn.from] >= learn.count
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
  /** 还能拍几下翅膀，落地补满；掠地的弯弧从多高起、最低到哪 */
  flaps: number
  arc: { top: number; low: number } | null
}

export type FormEnd = 'key' | 'time' | 'broken'

/** 此刻是不是石头身子 */
export const isSolid = (form: Form | null) => !!form && formDefs[form.kind].solid
