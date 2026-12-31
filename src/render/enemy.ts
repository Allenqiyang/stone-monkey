import Phaser from 'phaser'
import { attackPhase } from '../core/ai'
import type { AttackId } from '../core/attacks'
import { INK_FULL, PARCH_WAIT } from '../core/brush'
import { enemyDefs, type Enemy, type EnemyKind } from '../core/enemies'
import { defaultMoves } from '../core/moves'
import { isFlat, isSunk } from '../core/state'
import { LOOSE_FRAMES } from '../core/weasel'
import { jadeKey, makePart, PART_SCALE, type Bit } from './art'
import { InkMonkey } from './copycat'
import { clamp01, easeOut, lerp, type G } from './draw'

/** 变身后玩家自己的出招姿势，妖怪不会用到 */
export type GuiseAct = 'punch' | 'chop' | 'peck1' | 'snip' | 'gale' | 'float'

/** 驱动动画的状态。wind、strike、rec 分别是前摇、判定、后摇的进度，不在该阶段时为 0 */
interface Mood {
  t: number
  hurt: number
  air: boolean
  /** 行走：1 前进，-1 后退，0 站立 */
  walk: number
  act: AttackId | GuiseAct | null
  wind: number
  strike: number
  rec: number
  dizzy: boolean
  /** 老蜃张口的幅度，0 合拢，1 全开 */
  open: number
  /** 偷油鼠揣着赃物，油灯大亮 */
  loaded: boolean
  /** 秃笔翁笔里的墨还剩几成；断墨时笔毛炸开 */
  ink: number
  parched: boolean
  /** 风囊鼬漏着气乱窜，1 是刚破，0 是瘪了 */
  leak: number
  /** 断线鸢顺着飞的方向低头昂头多少，正的朝下 */
  dip: number
  /** 变成沙燕后刚拍了一下翅膀，1 是刚拍，0 是拍完了 */
  beat: number
}

interface Shift {
  dx?: number
  dy?: number
  rot?: number
  sx?: number
  sy?: number
}

interface Bone {
  key: string
  x: number
  y: number
  flip?: boolean
  dark?: boolean
  move?: (m: Mood) => Shift
}

const sin = Math.sin
const abs = Math.abs
/** 收招时从出招姿势慢慢恢复：前六成保持，后四成复位 */
const settle = (rec: number) => 1 - clamp01((rec - 0.6) / 0.4)

/** 出招姿势的强度：前摇蓄到 from，判定瞬间甩到 to，后摇复位 */
const swing = (m: Mood, from: number, to: number) =>
  m.wind > 0 ? from * easeOut(m.wind) : m.strike > 0 ? lerp(from, to, clamp01(m.strike * 3)) : m.rec > 0 ? to * settle(m.rec) : 0

const step = (m: Mood, offset: number) => (m.walk ? sin(m.t * 0.32 + offset) : 0)

/** 所有小怪都是原创设计，数组顺序就是前后遮挡关系 */
const bones: Record<EnemyKind, Bone[]> = {
  shroom: [
    { key: 'shroomArm', x: -14, y: -30, dark: true, move: (m) => ({ rot: 0.35 + sin(m.t * 0.07) * 0.12 + m.hurt * 1.4 + (m.air ? 1.5 : 0) + m.wind * 0.8 }) },
    { key: 'shroomFoot', x: -9, y: -7, dark: true, move: (m) => ({ rot: m.air ? sin(m.t * 0.5) * 0.7 : 0, dy: -Math.max(0, step(m, 0)) * 7, dx: step(m, 1.6) * 5 }) },
    { key: 'shroomFoot', x: 7, y: -7, move: (m) => ({ rot: m.air ? -sin(m.t * 0.5) * 0.7 : 0, dy: -Math.max(0, step(m, 3.14)) * 7, dx: step(m, 4.7) * 5 }) },
    { key: 'shroomBody', x: 0, y: -4, move: (m) => ({ sx: 1 - sin(m.t * 0.07) * 0.02, sy: 1 + sin(m.t * 0.07) * 0.03, dy: -abs(step(m, 0)) * 3 }) },
    { key: 'shroomArm', x: 15, y: -30, flip: true, move: (m) => ({ rot: -0.35 - sin(m.t * 0.07) * 0.12 - m.hurt * 1.4 - (m.air ? 1.5 : 0) + m.wind * 0.8 }) },
    { key: 'shroomCap', x: 0, y: -36, move: (m) => ({ dy: -sin(m.t * 0.07) * 1.4 - m.hurt * 7 + m.wind * 5 - abs(step(m, 0)) * 4, rot: sin(m.t * 0.05) * 0.05 - m.hurt * 0.3 - m.wind * 0.2 + (m.rec > 0 ? sin(m.t * 0.4) * 0.2 * (1 - m.rec) : 0) }) },
  ],
  jar: [
    { key: 'jarHand', x: -44, y: -36, flip: true, dark: true, move: (m) => ({ dy: sin(m.t * 0.06) * 4 - m.hurt * 10 - swing(m, 26, -4), dx: -m.hurt * 10 + swing(m, 14, 22), rot: sin(m.t * 0.05) * 0.2 }) },
    { key: 'jarSmoke', x: 0, y: -58, move: (m) => ({ sy: 1 + sin(m.t * 0.09) * 0.14 + m.hurt * 0.5 + swing(m, 0.7, 0.2), sx: 1 + sin(m.t * 0.07 + 1) * 0.1 + swing(m, 0.3, 0), rot: sin(m.t * 0.045) * 0.1 }) },
    { key: 'jarBody', x: 0, y: 0, move: (m) => ({ rot: sin(m.t * 0.05) * 0.025 + m.hurt * 0.06, dx: m.wind * sin(m.t * 1.9) * 2 }) },
    { key: 'jarLid', x: 0, y: -66, move: (m) => ({ dy: -5 - sin(m.t * 0.09) * 2.5 - m.hurt * 18 - swing(m, 20, 6), rot: sin(m.t * 0.07) * 0.09 - m.hurt * 0.6 - swing(m, 0.5, 0.1) }) },
    { key: 'jarHand', x: 42, y: -34, move: (m) => ({ dy: -sin(m.t * 0.06) * 4 - m.hurt * 10 - swing(m, 24, 6), dx: m.hurt * 10 + swing(m, -20, 16), rot: -sin(m.t * 0.05) * 0.2 - swing(m, 0.8, -0.3) }) },
  ],
  vine: [
    { key: 'vineArm', x: -6, y: -50, flip: true, dark: true, move: (m) => ({ rot: -0.35 + sin(m.t * 0.05) * 0.16 - m.hurt * 0.7 + (m.act === 'snare' ? swing(m, -1.1, 0.8) : swing(m, 0.4, -0.3)) }) },
    { key: 'vineRoots', x: 0, y: 0, move: (m) => ({ sx: 1 + abs(step(m, 0)) * 0.12, sy: 1 - abs(step(m, 0)) * 0.1 }) },
    { key: 'vineStem', x: 0, y: -14, move: (m) => ({ rot: sin(m.t * 0.045) * 0.05 - m.hurt * 0.2 + (m.act === 'whip' ? swing(m, -0.25, 0.25) : swing(m, 0.22, -0.1)) }) },
    { key: 'vineHead', x: 3, y: -62, move: (m) => ({ rot: sin(m.t * 0.05 + 0.7) * 0.08 - m.hurt * 0.45 + swing(m, m.act === 'whip' ? -0.3 : 0.32, 0.1), dx: sin(m.t * 0.045) * 2.4 + (m.act === 'whip' ? swing(m, -12, 12) : swing(m, 9, -4)), dy: m.act === 'snare' ? swing(m, 10, -4) : 0 }) },
    {
      key: 'vineArm', x: 5, y: -48,
      // 施法时双臂插进土里，抽鞭时整条甩直伸长
      move: (m) => ({ rot: 0.3 - sin(m.t * 0.05) * 0.16 + m.hurt * 0.7 + (m.act === 'snare' ? swing(m, 1.1, -1.2) : swing(m, -2.4, -0.12)), sx: m.act === 'whip' ? 1 + (m.strike > 0 ? 1.15 : 0) + (m.rec > 0 ? 1.15 * settle(m.rec * 2.4) : 0) : 1 }),
    },
  ],
  brute: [
    { key: 'bruteArm', x: -38, y: -92, dark: true, move: (m) => ({ rot: bruteArm(m, 0.1) }) },
    { key: 'bruteLeg', x: -17, y: -34, dark: true, move: (m) => ({ rot: m.air ? 0.4 : bruteStep(m, 0), dy: -Math.max(0, bruteStep(m, 1.6)) * 9 }) },
    { key: 'bruteLeg', x: 14, y: -34, move: (m) => ({ rot: m.air ? -0.4 : bruteStep(m, 3.14), dy: -Math.max(0, bruteStep(m, 4.7)) * 9 }) },
    { key: 'bruteBody', x: 0, y: -30, move: (m) => ({ sy: 1 + sin(m.t * 0.04) * 0.015, rot: -m.hurt * 0.08 + (m.act === 'slam' || m.act === 'chop' ? swing(m, -0.12, 0.22) : m.act === 'punch' ? swing(m, -0.2, 0.16) : 0), dy: -abs(bruteStep(m, 0)) * 5 }) },
    { key: 'bruteHead', x: 12, y: -86, move: bruteHead },
    { key: 'bruteArm', x: 41, y: -90, flip: true, move: (m) => ({ rot: bruteArm(m, -0.1) }) },
  ],
  bell: [
    { key: 'bellHand', x: -78, y: -70, flip: true, dark: true, move: (m) => bellHand(m, -1) },
    { key: 'bellClapper', x: 0, y: -34, move: (m) => ({ rot: sin(m.t * 0.07 + 0.8) * 0.3 + (m.act === 'toll' ? sin(m.t * 0.5) * 0.7 : 0), dy: bellFloat(m) }) },
    { key: 'bellBody', x: 0, y: -14, move: (m) => ({ rot: bellSwing(m), dy: bellFloat(m), sx: 1 + m.hurt * 0.04 }) },
    { key: 'bellCrown', x: 0, y: -138, move: (m) => ({ rot: bellSwing(m) * 1.3, dy: bellFloat(m), dx: -bellSwing(m) * -124 }) },
    { key: 'bellHand', x: 78, y: -70, move: (m) => bellHand(m, 1) },
  ],
  dummy: [
    { key: 'dummyPost', x: 0, y: 0 },
    { key: 'dummyBody', x: 0, y: -22, move: (m) => ({ rot: sin(m.t * 0.03) * 0.015 - m.hurt * 0.1 }) },
  ],
  heron: [
    { key: 'heronTail', x: -14, y: -58, move: (m) => ({ rot: sin(m.t * 0.05) * 0.08 - m.hurt * 0.3 + (m.act === 'dive' ? swing(m, 0.4, -0.5) : 0) }) },
    { key: 'heronWing', x: -8, y: -76, dark: true, move: (m) => ({ rot: heronWing(m, -1) }) },
    { key: 'heronLeg', x: -7, y: -43, dark: true, move: (m) => heronLeg(m, 0) },
    { key: 'heronLeg', x: 9, y: -43, move: (m) => heronLeg(m, 3.14) },
    { key: 'heronBody', x: 0, y: -38, move: (m) => ({ sy: 1 + sin(m.t * 0.05) * 0.02, rot: heronLean(m) * 0.4, dy: -abs(step(m, 0)) * 3 }) },
    { key: 'heronNeck', x: 7, y: -70, move: (m) => ({ rot: heronLean(m), dx: heronLunge(m) * 0.35, dy: -abs(step(m, 0)) * 3, sy: 1 + Math.max(0, heronLunge(m)) * 0.008 }) },
    { key: 'heronHead', x: 13, y: -97, move: (m) => ({ rot: heronLean(m) * 0.25 + sin(m.t * 0.05 + 1) * 0.04 - m.hurt * 0.5, dx: heronLunge(m) + sin(m.t * 0.05) * 1.5, dy: abs(heronLunge(m)) * 0.3 + sin(m.t * 0.05 + 0.6) * 1.6 - abs(step(m, 0)) * 3 }) },
    { key: 'heronWing', x: 5, y: -75, move: (m) => ({ rot: heronWing(m, 1) }) },
  ],
  puffer: [
    { key: 'pufferTail', x: -24, y: -28, move: (m) => ({ rot: sin(m.t * 0.16) * 0.3 + m.hurt * 0.5, dx: -puff(m) * 26 }) },
    { key: 'pufferFin', x: 3, y: -22, dark: true, move: (m) => ({ rot: -0.5 + sin(m.t * 0.22) * 0.4 }) },
    { key: 'pufferTassel', x: 0, y: -5, move: (m) => ({ rot: sin(m.t * 0.09) * 0.22 - m.walk * 0.2 + m.hurt * 0.6, dy: puff(m) * 24 }) },
    { key: 'pufferBody', x: 0, y: -28, move: (m) => ({ sx: 1 + puff(m) + sin(m.t * 0.07) * 0.02, sy: 1 + puff(m) * 0.92 - sin(m.t * 0.07) * 0.02 - (m.act === 'drip' ? swing(m, 0.16, -0.12) : 0), rot: -m.hurt * 0.4 }) },
    { key: 'pufferFin', x: 0, y: -16, move: (m) => ({ rot: sin(m.t * 0.22 + 1) * 0.45, dx: -puff(m) * 14 }) },
  ],
  catfish: [
    { key: 'fishArm', x: -36, y: -74, dark: true, move: (m) => ({ rot: fishArm(m, 0.12) }) },
    { key: 'fishLeg', x: -17, y: -27, dark: true, move: (m) => ({ rot: m.air ? 0.4 : step(m, 0) * 0.3, dy: -Math.max(0, step(m, 1.6)) * 7 }) },
    { key: 'fishLeg', x: 15, y: -27, move: (m) => ({ rot: m.air ? -0.4 : step(m, 3.14) * 0.3, dy: -Math.max(0, step(m, 4.7)) * 7 }) },
    { key: 'fishBody', x: 0, y: -22, move: (m) => ({ sx: 1 + sin(m.t * 0.045) * 0.02, sy: 1 - sin(m.t * 0.045) * 0.02, rot: -m.hurt * 0.08 + (m.act === 'slam' ? swing(m, -0.14, 0.22) : m.act === 'hook' ? swing(m, -0.16, 0.14) : 0), dy: -abs(step(m, 0)) * 4 }) },
    { key: 'fishHead', x: 14, y: -84, move: (m) => ({ rot: (m.dizzy ? sin(m.t * 0.11) * 0.3 : sin(m.t * 0.04) * 0.04) - m.hurt * 0.3, dy: sin(m.t * 0.045) * 1.6 - abs(step(m, 0)) * 4 + (m.act === 'slam' ? swing(m, -4, 12) : 0), dx: m.act === 'slam' || m.act === 'hook' ? swing(m, -7, 12) : 0 }) },
    { key: 'anchor', x: 38, y: -72, move: heldAnchor },
    { key: 'fishArm', x: 38, y: -72, flip: true, move: (m) => ({ rot: fishArm(m, -0.2) }) },
  ],
  lotus: [
    { key: 'lotusLeaf', x: -12, y: -106, move: (m) => ({ rot: sin(m.t * 0.045) * 0.06 - m.hurt * 0.5 + (m.act === 'petal' ? swing(m, -0.25, 0.3) : 0), dy: lotusFloat(m) * 1.2 }) },
    { key: 'lotusRobe', x: 0, y: -13, move: (m) => ({ rot: sin(m.t * 0.045 + 0.6) * 0.05 - m.hurt * 0.2 - m.walk * 0.1, sx: 1 + sin(m.t * 0.06) * 0.03, dy: lotusFloat(m) }) },
    { key: 'lotusHead', x: 1, y: -56, move: (m) => ({ rot: sin(m.t * 0.045) * 0.05 - m.hurt * 0.4, dy: lotusFloat(m) * 1.1 + (m.act === 'bless' ? swing(m, 5, -4) : 0) }) },
    { key: 'lotusLamp', x: 15, y: -40, move: (m) => ({ rot: sin(m.t * 0.05 + 1) * 0.08 + m.hurt * 0.6 + (m.act === 'bless' ? swing(m, -1.25, -0.7) : m.act === 'petal' ? swing(m, -0.8, 0.35) : 0), dy: lotusFloat(m) }) },
  ],
  clam: [
    { key: 'clamFlesh', x: 0, y: -4, move: (m) => ({ sy: 0.72 + m.open * 0.4 }) },
    { key: 'clamPearl', x: 24, y: -40, move: (m) => ({ dy: -m.open * 12 + sin(m.t * 0.06) * 2, sx: 0.5 + m.open * 0.55, sy: 0.5 + m.open * 0.55, rot: m.dizzy ? m.t * 0.12 : 0 }) },
    { key: 'clamLid', x: -62, y: -36, move: (m) => ({ rot: -m.open * 0.62 - m.hurt * 0.04 + (m.act === 'gulp' && m.strike > 0 ? sin(m.t * 0.7) * 0.03 : 0) }) },
    { key: 'clamBase', x: 0, y: -4 },
  ],
  tadpole: [
    { key: 'tadTail', x: -20, y: -20, move: (m) => ({ rot: sin(m.t * (m.walk ? 0.34 : 0.12)) * 0.32 + m.hurt * 0.5 - (m.act === 'lurk' && m.strike > 0 ? 1.1 : 0) }) },
    { key: 'tadFoot', x: -9, y: -7, dark: true, move: (m) => ({ rot: m.air ? 0.7 : 0, dy: -Math.max(0, step(m, 0)) * 6, dx: step(m, 1.6) * 5 }) },
    { key: 'tadFoot', x: 8, y: -7, move: (m) => ({ rot: m.air ? 0.5 : 0, dy: -Math.max(0, step(m, 3.14)) * 6, dx: step(m, 4.7) * 5 }) },
    { key: 'tadBody', x: 0, y: -4, move: (m) => ({ sx: 1 - sin(m.t * 0.08) * 0.025, sy: 1 + sin(m.t * 0.08) * 0.035, dy: -abs(step(m, 0)) * 4, rot: -m.hurt * 0.25 }) },
  ],
  rat: [
    { key: 'ratTail', x: -13, y: -12, move: (m) => ({ rot: sin(m.t * (m.walk ? 0.3 : 0.08)) * 0.24 - m.hurt * 0.4 }) },
    { key: 'ratFoot', x: -7, y: -6, dark: true, move: (m) => ratFoot(m, 0) },
    { key: 'ratFoot', x: 6, y: -6, move: (m) => ratFoot(m, 3.14) },
    { key: 'ratBody', x: 0, y: -6, move: (m) => ({ rot: ratLean(m), sy: 1 + sin(m.t * 0.1) * 0.03, dy: -abs(ratStep(m, 0)) * 4 }) },
    { key: 'ratArm', x: 5, y: -30, dark: true, move: (m) => ({ rot: 0.25 + ratLean(m) + ratRub(m) }) },
    { key: 'ratHead', x: 4, y: -36, move: (m) => ({ rot: ratLean(m) * 0.5 + sin(m.t * 0.07) * 0.04 - m.hurt * 0.4 + (m.act === 'burrow' ? 0.6 + sin(m.t * 0.7) * 0.12 : 0), dx: ratLean(m) * 26, dy: -abs(ratStep(m, 0)) * 5 + (m.act === 'burrow' ? 12 : 0) }) },
    // 平时捧在身前；得了手，灯油满得直晃
    { key: 'ratLamp', x: 26, y: -13, move: (m) => ratLamp(m) },
    { key: 'ratArm', x: 3, y: -26, move: (m) => ({ rot: 0.1 + ratLean(m) - ratRub(m) }) },
  ],
  guard: [
    { key: 'guardFlag', x: -13, y: -66, move: (m) => ({ rot: sin(m.t * 0.07) * 0.08 - m.hurt * 0.3 - m.walk * 0.08 }) },
    { key: 'guardFlag', x: 13, y: -66, flip: true, move: (m) => ({ rot: -sin(m.t * 0.07 + 1) * 0.08 + m.hurt * 0.3 - m.walk * 0.08 }) },
    { key: 'guardArm', x: -24, y: -64, flip: true, dark: true, move: (m) => ({ rot: 0.34 + sin(m.t * 0.05) * 0.04 + m.hurt * 0.6 + (m.act === 'shut' ? swing(m, 0.5, -1.2) : 0) }) },
    { key: 'guardBoot', x: -12, y: -8, dark: true, move: (m) => ({ rot: m.air ? 0.4 : 0, dy: -Math.max(0, step(m, 0)) * 7, dx: step(m, 1.6) * 5 }) },
    { key: 'guardBoot', x: 9, y: -8, move: (m) => ({ rot: m.air ? 0.3 : 0, dy: -Math.max(0, step(m, 3.14)) * 7, dx: step(m, 4.7) * 5 }) },
    { key: 'guardBody', x: 0, y: -13, move: (m) => ({ sy: 1 + sin(m.t * 0.05) * 0.012, dy: -abs(step(m, 0)) * 3 }) },
    { key: 'guardHead', x: 1, y: -70, move: (m) => ({ rot: sin(m.t * 0.05 + 0.8) * 0.03 - m.hurt * 0.35 + (m.dizzy ? sin(m.t * 0.12) * 0.25 : 0) + (m.act === 'repaint' ? 0.16 : 0), dy: -abs(step(m, 0)) * 4 }) },
    { key: 'guardMace', x: 24, y: -62, move: guardMace },
    { key: 'guardArm', x: 24, y: -62, move: (m) => ({ rot: guardArm(m) }) },
  ],
  // 借石猴的骨架，见 copycat.ts
  copycat: [],
  brush: [
    { key: 'brushArm', x: -31, y: -78, flip: true, dark: true, move: (m) => ({ rot: brushArm(m, -1), dx: brushDip(m) * 4, dy: brushDip(m) * 12 }) },
    // 腾空时把砚台托在手里
    { key: 'brushSlab', x: 0, y: 0, move: (m) => (aloft(m) ? { dx: -52, dy: -58 + sin(m.t * 0.1) * 3, sx: 0.6, sy: 0.6, rot: -0.12 } : { rot: m.walk ? sin(m.t * 0.24) * 0.02 : 0 }) },
    { key: 'brushFray', x: 0, y: -58, move: (m) => { const k = m.parched ? 1.14 + sin(m.t * 0.5) * 0.04 : m.ink < 0.02 ? 0.8 : 0; return { sx: k, sy: k } } },
    { key: 'brushTuft', x: 0, y: -88, move: (m) => ({ rot: tuftSway(m), sx: 1 + brushDip(m) * 0.12 + (m.parched ? 0.2 : 0), sy: 1 + sin(m.t * 0.05) * 0.015 - brushDip(m) * 0.14 - (m.parched ? 0.1 : 0) }) },
    { key: 'brushInk', x: 2, y: -13, move: (m) => { const k = m.parched ? 0 : Math.min(1, 0.34 + m.ink * 0.66) * (m.ink > 0 ? 1 : 0); return { sx: 0.7 * k + 0.3 * Math.sign(k), sy: k, dx: -sin(tuftSway(m)) * 74, dy: brushDip(m) * -2 } } },
    { key: 'brushPole', x: 0, y: -124, move: (m) => ({ rot: sin(m.t * 0.045 + 0.5) * 0.025 - m.hurt * 0.12 + (m.dizzy ? sin(m.t * 0.1) * 0.12 : 0), dy: brushBob(m) * 1.3 + brushDip(m) * 13 }) },
    { key: 'brushFace', x: 0, y: -96, move: (m) => ({ rot: sin(m.t * 0.045) * 0.02 - m.hurt * 0.08, dy: brushBob(m) + brushDip(m) * 12 }) },
    { key: 'brushArm', x: 37, y: -76, move: (m) => ({ rot: brushArm(m, 1), dx: brushDip(m) * -4, dy: brushDip(m) * 12 }) },
  ],
  swallow: [
    { key: 'swallowTail', x: -20, y: -20, move: (m) => ({ rot: sin(m.t * 0.13) * 0.12 - m.hurt * 0.5 + (m.act === 'skim' && m.strike > 0 ? sin(m.t * 0.8) * 0.05 : 0), sy: m.act === 'skim' ? 1 - swing(m, 0.45, 0.5) : m.act === 'snip' ? 1 + swing(m, 0.7, -0.6) : m.act === 'gale' ? 1 - swing(m, -0.3, 0.55) : 1 }) },
    { key: 'swallowWing', x: 5, y: -25, dark: true, move: (m) => ({ rot: swallowWing(m) + 0.42, sx: 0.9, sy: 0.9 }) },
    { key: 'swallowBody', x: 0, y: -19, move: (m) => ({ sy: 1 + sin(m.t * 0.16) * 0.03 }) },
    { key: 'swallowHead', x: 18, y: -24, move: swallowHead },
    { key: 'swallowWing', x: 0, y: -22, move: (m) => ({ rot: swallowWing(m) }) },
  ],
  weasel: [
    { key: 'weaselTail', x: -9, y: -10, move: (m) => ({ rot: sin(m.t * (m.walk ? 0.26 : 0.08)) * 0.2 - m.hurt * 0.4 + (m.leak ? sin(m.t * 0.9) * 0.5 : 0) }) },
    { key: 'weaselBag', x: -8, y: -32, move: weaselBag },
    { key: 'weaselFoot', x: -8, y: -7, dark: true, move: (m) => ({ rot: m.air ? 0.6 : 0, dy: -Math.max(0, step(m, 0)) * 7, dx: step(m, 1.6) * 6 }) },
    { key: 'weaselFoot', x: 5, y: -7, move: (m) => ({ rot: m.air ? 0.4 : 0, dy: -Math.max(0, step(m, 3.14)) * 7, dx: step(m, 4.7) * 6 }) },
    { key: 'weaselBody', x: 0, y: -7, move: (m) => ({ sy: 1 + sin(m.t * 0.09) * 0.025, rot: weaselLean(m) * 0.5, dy: -abs(step(m, 0)) * 3 }) },
    { key: 'weaselArm', x: 3, y: -33, dark: true, move: (m) => ({ rot: -0.1 + weaselLean(m) - m.hurt * 0.8 }) },
    { key: 'weaselHead', x: 5, y: -43, move: (m) => ({ rot: weaselLean(m) * 0.6 + sin(m.t * 0.07) * 0.04 - m.hurt * 0.45 + (m.dizzy ? sin(m.t * 0.12) * 0.25 : 0), dx: weaselLean(m) * 18, dy: -abs(step(m, 0)) * 4, sx: 1 + weaselPuff(m) * 0.07, sy: 1 + weaselPuff(m) * 0.05 }) },
    // 吹风时把竹嘴举到嘴边，平时垂在身前
    { key: 'weaselPipe', x: 22, y: -30, move: (m) => (m.act === 'bellow' ? { dx: 9 + weaselLean(m) * 18, dy: -10, rot: m.strike > 0 ? sin(m.t * 1.3) * 0.05 : 0 } : { rot: 0.5 + m.hurt * 0.4 + (m.leak ? sin(m.t * 1.1) * 0.6 : 0), dx: -4 }) },
    { key: 'weaselArm', x: 1, y: -30, move: (m) => ({ rot: 0.16 + weaselLean(m) - m.hurt * 0.8 + (m.act === 'bellow' ? -0.3 : 0) }) },
  ],
  flyer: [
    { key: 'flyerLeg', x: -7, y: -17, dark: true, move: (m) => flyerLeg(m, 0) },
    { key: 'flyerLeg', x: 6, y: -17, move: (m) => flyerLeg(m, 3.14) },
    { key: 'flyerArm', x: -5, y: -37, dark: true, move: (m) => ({ rot: flyerArm(m) + 0.14, dy: flyerSit(m) }) },
    { key: 'flyerBody', x: 0, y: -16, move: (m) => ({ sy: 1 + sin(m.t * 0.07) * 0.02, rot: flyerPull(m) * 0.5, dy: flyerSit(m) - abs(step(m, 0)) * 3 }) },
    { key: 'flyerHead', x: 1, y: -44, move: (m) => ({ rot: sin(m.t * 0.06) * 0.04 - m.hurt * 0.4 + (m.dizzy ? -0.34 + sin(m.t * 0.5) * 0.06 : m.act === 'stoop' ? -0.16 : 0), dx: flyerPull(m) * 12, dy: flyerSit(m) - abs(step(m, 0)) * 4 }) },
    // 断了线，线拐扔在脚边
    { key: 'flyerReel', x: 19, y: -44, move: (m) => (m.dizzy ? { dx: 12, dy: 38, rot: 1.4 } : { rot: 0.24 + flyerPull(m) * 1.4 + (m.act === 'stoop' && m.wind > 0 ? sin(m.t * 0.5) * 0.12 : 0), dy: -abs(step(m, 0)) * 3 }) },
    { key: 'flyerArm', x: 5, y: -36, move: (m) => ({ rot: flyerArm(m) - 0.1, dy: flyerSit(m) }) },
  ],
  bamboo: [
    { key: 'bambooFlag', x: -12, y: -84, dark: true, move: (m) => splay(m, -30, -26, -0.7, { rot: -0.42 + sin(m.t * 0.06) * 0.05 }) },
    { key: 'bambooFlag', x: -3, y: -88, move: (m) => splay(m, 6, -40, 0.5, { rot: -0.12 + sin(m.t * 0.06 + 1) * 0.05 }) },
    { key: 'bambooArm', x: -27, y: -90, dark: true, move: (m) => splay(m, -34, 4, 1.2, { rot: bambooArm(m, -1) }) },
    { key: 'bambooLeg', x: -14, y: -44, dark: true, move: (m) => splay(m, -22, 14, 0.7, { rot: step(m, 0) * 0.34, dy: -Math.max(0, step(m, 1.6)) * 7 }) },
    { key: 'bambooLeg', x: 13, y: -44, move: (m) => splay(m, 22, 16, -0.8, { rot: step(m, 3.14) * 0.34, dy: -Math.max(0, step(m, 4.7)) * 7 }) },
    // 合骨时整个架子像折扇一样朝前一合
    { key: 'bambooTorso', x: 0, y: -42, move: (m) => splay(m, 0, 0, 0.16, { rot: bambooLean(m), sx: m.act === 'fold' ? 1 + swing(m, 0.18, -0.44) : 1, dy: -abs(step(m, 0)) * 3 }) },
    { key: 'bambooHead', x: 3, y: -101, move: (m) => splay(m, 14, -30, 0.6, { rot: bambooLean(m) * 0.7 + sin(m.t * 0.05) * 0.03 - m.hurt * 0.2, dx: bambooLean(m) * 58, dy: -abs(step(m, 0)) * 4 + abs(bambooLean(m)) * 8 }) },
    { key: 'bambooArm', x: 28, y: -90, move: (m) => splay(m, 36, -6, -1.3, { rot: bambooArm(m, 1), dx: bambooLean(m) * 46 }) },
  ],
  kite: [
    { key: 'kiteMane', x: -14, y: -50, dark: true, move: (m) => ({ rot: sin(m.t * 0.07) * 0.05 - m.hurt * 0.12, sx: 1 + sin(m.t * 0.13) * 0.03, sy: 1 + sin(m.t * 0.11) * 0.04 }) },
    { key: 'kiteHorn', x: -2, y: -86, dark: true, move: (m) => ({ rot: 0.22 + sin(m.t * 0.06) * 0.03 }) },
    { key: 'kiteWhisker', x: 48, y: -46, dark: true, move: (m) => ({ rot: 0.5 + sin(m.t * 0.1 + 1) * 0.2 + m.dip * 0.4 }) },
    { key: 'kiteBeard', x: 6, y: -28, move: (m) => ({ rot: 0.16 + sin(m.t * 0.08) * 0.1 + m.dip * 0.5 + kiteJaw(m) * 0.5, dy: kiteJaw(m) * 14 }) },
    { key: 'kiteJaw', x: -4, y: -36, move: (m) => ({ rot: 0.04 + kiteJaw(m) }) },
    { key: 'kiteHead', x: 0, y: -48, move: (m) => ({ rot: -kiteJaw(m) * 0.3 - m.hurt * 0.12 }) },
    { key: 'kiteHorn', x: -14, y: -84, move: (m) => ({ rot: sin(m.t * 0.06) * 0.03 }) },
    { key: 'kiteWhisker', x: 54, y: -44, move: (m) => ({ rot: 0.2 + sin(m.t * 0.1) * 0.2 + m.dip * 0.4 }) },
  ],
}

/** 断线鸢的嘴张多大：出手前张开，冲过来时咧着，晕了就耷拉着 */
function kiteJaw(m: Mood) {
  if (m.dizzy) return 0.34 + sin(m.t * 0.2) * 0.05
  if (m.act === 'rattle') return m.wind > 0 ? 0.1 : m.strike > 0 ? 0.24 + sin(m.t * 1.2) * 0.12 : 0.1 * settle(m.rec)
  // 线轴卡住了，咬着牙往回扯
  if (m.act === 'lash') return m.wind > 0 ? 0.3 * m.wind : m.strike > 0 ? 0.4 : sin(m.t * 0.9) * 0.03
  if (m.act) return m.wind > 0 ? 0.32 * easeOut(m.wind) : m.strike > 0 ? 0.36 : 0.36 * settle(m.rec)
  return 0.06 + sin(m.t * 0.05) * 0.04
}

/** 秃笔翁正悬在墙前画龙或者点睛 */
const aloft = (m: Mood) => (m.act === 'dragon' || m.act === 'dot') && m.rec === 0 && m.air
const brushBob = (m: Mood) => sin(m.t * 0.05) * 1.6
/** 蘸墨时整个人往砚台里压下去多少 */
const brushDip = (m: Mood) => (m.act === 'dip' ? (m.wind > 0 ? easeOut(m.wind) * (0.85 + sin(m.t * 0.35) * 0.15) : m.strike > 0 ? 1 : settle(m.rec)) : 0)
/** 胡子往前甩多少：负的往前 */
function tuftSway(m: Mood) {
  if (m.act === 'swab') return swing(m, 0.5, -1.05)
  if (m.act === 'dragon') return m.wind > 0.16 ? sin(m.t * 0.46) * 0.42 : 0.2
  if (m.act === 'dot') return m.wind > 0 ? sin(m.t * 0.24) * 0.1 : 0
  if (m.act === 'splash') return m.strike > 0 ? -0.5 + sin(m.strike * 19) * 0.5 : swing(m, 0.42, -0.3)
  if (m.act === 'glyph') return m.wind > 0 ? sin(m.t * 0.2) * 0.14 : m.strike > 0 ? sin(m.t * 0.42) * 0.3 : 0.1 * settle(m.rec)
  return sin(m.t * 0.05 + 0.6) * 0.045 + m.hurt * 0.2 - m.walk * 0.12
}
/** side 为 1 是前手。写字时前手高举着，一笔一挥 */
function brushArm(m: Mood, side: 1 | -1) {
  const idle = side * (-0.16 + sin(m.t * 0.05 + side) * 0.05) - m.hurt * 0.4 * side + (m.dizzy ? sin(m.t * 0.1 + side) * 0.2 : 0)
  if (m.act === 'glyph') {
    if (side < 0) return idle + 0.3
    return m.wind > 0 ? -2.3 * easeOut(Math.min(1, m.wind * 1.6)) + sin(m.t * 0.22) * 0.12 : m.strike > 0 ? -1.7 + sin(m.t * 0.42) * 0.7 : -1.2 * settle(m.rec)
  }
  if (m.act === 'summon') return side * swing(m, -2.5, -2.1)
  // 一手托砚，一手挥着袖子
  if (aloft(m)) return side < 0 ? 0.9 : m.act === 'dragon' ? -1.2 + sin(m.t * 0.46) * 0.8 : -0.9 - m.wind * 0.5
  if (m.act === 'swab') return idle + swing(m, side * -0.7, side > 0 ? -1.2 : 0.9)
  if (m.act === 'splash') return idle + swing(m, side * -1.1, side > 0 ? -1.4 : 0.5)
  return idle
}

/** 握锏的那只手。平时竖着锏立在身前，劈下去时先举过头顶；补画时拿锏当笔，一上一下地描 */
function guardArm(m: Mood) {
  if (m.act === 'swat') return -0.85 + swing(m, -1.9, -0.55)
  if (m.act === 'shut') return -0.85 + swing(m, 0.5, -0.7)
  if (m.act === 'repaint') return -1.35 + sin(m.t * 0.16) * 0.5
  return -0.85 + sin(m.t * 0.05) * 0.04 + m.hurt * 0.7 + (m.dizzy ? 0.6 : 0)
}
function guardMace(m: Mood): Shift {
  const a = guardArm(m)
  const rot =
    m.act === 'swat' ? -1.36 + swing(m, -1.1, 1.5)
      : m.act === 'shut' ? -1.36 + swing(m, -0.3, 1.36)
        : m.act === 'repaint' ? -0.35 + sin(m.t * 0.16) * 0.55
          : -1.36 + sin(m.t * 0.05) * 0.03 + m.hurt * 0.5 + (m.dizzy ? 1.5 : 0)
  return { dx: -sin(a) * 28, dy: Math.cos(a) * 28, rot }
}

/** 长喙前刺的位移，正数向前 */
function heronLunge(m: Mood) {
  if (m.act === 'peck') return swing(m, -20, 34)
  return m.act === 'riposte' ? swing(m, -10, 40) : 0
}
const heronLean = (m: Mood) => (m.act === 'peck' || m.act === 'riposte' ? swing(m, -0.35, 0.75) : sin(m.t * 0.05) * 0.04 - m.hurt * 0.4)

/** 平时一翼横在身前架招，扑击时双翼张开 */
function heronWing(m: Mood, side: 1 | -1) {
  if (m.dizzy) return side * 0.5 + sin(m.t * 0.1 + side) * 0.2
  if (m.act === 'dive') return side === 1 ? swing(m, -2.3, 0.9) + (m.wind > 0 ? sin(m.t * 0.5) * 0.35 : 0) : swing(m, 2.3, 1.2) - (m.wind > 0 ? sin(m.t * 0.5) * 0.35 : 0)
  if (m.act === 'riposte') return side === 1 ? swing(m, -1.5, 0.8) : swing(m, 0.2, 1.1)
  if (m.act === 'peck') return side === 1 ? swing(m, -0.5, 0.9) : swing(m, 0.4, 1)
  return (side === 1 ? -0.62 : 0.12) + sin(m.t * 0.05 + side) * 0.05 + m.hurt * 1.1 + (m.air ? 0.9 * side : 0)
}

function heronLeg(m: Mood, offset: number): Shift {
  if (m.air) return { rot: 0.7 + sin(m.t * 0.2 + offset) * 0.15 }
  return { rot: step(m, offset) * 0.45, dy: -Math.max(0, step(m, offset + 1.6)) * 7 }
}

/** 风囊鼬的皮囊鼓了几成：前摇越吹越大，吹风时一路瘪下去 */
const weaselPuff = (m: Mood) => (m.act !== 'bellow' ? 0 : m.wind > 0 ? easeOut(m.wind) : m.strike > 0 ? 1 - m.strike * 0.7 : 0.3 * (1 - m.rec))
function weaselBag(m: Mood): Shift {
  // 破了之后越漏越瘪，一边漏一边抖；晕着的时候耷拉在背后
  const flat = m.leak ? 0.5 + m.leak * 0.5 + sin(m.t * 1.5) * 0.08 : m.dizzy ? 0.46 : 1
  const k = flat * (1 + weaselPuff(m) * 0.5) + sin(m.t * 0.09) * 0.02
  return { sx: k, sy: k, rot: sin(m.t * 0.07) * 0.03 - m.hurt * 0.2 + (m.act === 'bellow' && m.strike > 0 ? sin(m.t * 1.1) * 0.04 : 0) }
}
/** 身子往前压多少：吹之前先往后仰，再使劲往前送；咬的时候整个探出去 */
const weaselLean = (m: Mood) => (m.act === 'bellow' ? swing(m, -0.26, 0.24) : m.act === 'nip' ? swing(m, -0.3, 0.6) : 0)

/** 离了地就散架：各个零件往四下里飘开，一边飘一边转 */
function splay(m: Mood, dx: number, dy: number, rot: number, base: Shift): Shift {
  const k = m.air && m.hurt > 0.3 ? Math.min(1, m.hurt * 1.5) * (0.86 + sin(m.t * 0.16 + dx) * 0.14) : 0
  return { ...base, dx: (base.dx ?? 0) + dx * k, dy: (base.dy ?? 0) + dy * k, rot: (base.rot ?? 0) + rot * k }
}
/** 身子往前压多少 */
const bambooLean = (m: Mood) => (m.act === 'fold' ? swing(m, -0.16, 0.34) : m.act === 'stake' ? swing(m, -0.1, 0.24) : sin(m.t * 0.045) * 0.025 - m.hurt * 0.06)
/** 合骨：两臂张开再往前一夹；竹刺：前手高高举起，一把插进地里 */
function bambooArm(m: Mood, side: 1 | -1) {
  const idle = side * 0.12 + sin(m.t * 0.045 + side) * 0.05 + step(m, side > 0 ? 0 : 3.14) * 0.26
  if (m.act === 'fold') return idle + swing(m, side * -1.5, side > 0 ? -1.15 : -1.75)
  if (m.act === 'stake') return side > 0 ? idle + swing(m, -2.6, -0.5) + (m.strike > 0 ? sin(m.t * 1.1) * 0.05 : 0) : idle + swing(m, 0.5, 0.3)
  return idle + m.hurt * 0.4 * side
}

/** 牵线童往后拽线的幅度 */
const flyerPull = (m: Mood) => (m.act === 'stoop' ? (m.wind > 0 ? -0.3 * easeOut(m.wind) : m.strike > 0 ? 0.34 : -0.2 + sin(m.t * 0.6) * 0.12) : 0)
/** 断了线就一屁股坐下哭 */
const flyerSit = (m: Mood) => (m.dizzy ? 11 : 0)
const flyerLeg = (m: Mood, offset: number): Shift => (m.dizzy ? { rot: -1.3, dy: 10 } : m.air ? { rot: 0.5 } : { rot: step(m, offset) * 0.55, dy: -Math.max(0, step(m, offset + 1.6)) * 5 })
/** 两手攥着线拐；哭的时候抬手抹眼睛 */
const flyerArm = (m: Mood) => (m.dizzy ? -1.1 + sin(m.t * 0.5) * 0.16 : -0.3 + flyerPull(m) + m.hurt * 0.9 + sin(m.t * 0.06) * 0.04)

/** 啄的时候往前一探 */
function swallowHead(m: Mood): Shift {
  return {
    rot: sin(m.t * 0.09) * 0.06 - m.hurt * 0.4 + (m.act === 'skim' ? swing(m, 0.2, -0.12) : m.act === 'peck1' ? swing(m, -0.3, 0.34) : 0),
    dx: m.act === 'peck1' ? swing(m, -6, 13) : 0,
    dy: sin(m.t * 0.16 + 0.6) * 1.2 + (m.act === 'peck1' ? swing(m, -3, 5) : 0),
  }
}

/** 猴哥变的沙燕：和苔石魈一样系一道朱红束额，缩小了戴 */
const swallowBand: Bone = { key: 'stoneBand', x: 20, y: -22, move: (m) => { const { rot, dx = 0, dy = 0 } = swallowHead(m); return { rot, dx, dy, sx: 0.72, sy: 0.72 } } }

/** 沙燕的翅膀：平时一扇一扇，掠下来时收拢贴着身子，重新飞高时使劲扑 */
function swallowWing(m: Mood) {
  const flap = -0.15 + sin(m.t * 0.24) * 0.55
  if (m.hurt > 0.5) return 0.5 + sin(m.t * 0.7) * 0.6
  // 下面几样只有猴哥变的才用得到：振翅先高高扬起再压到底，滑翔时摊平了微微颤
  if (m.beat > 0) return lerp(-0.7, 0.62, m.beat)
  if (m.act === 'float') return -0.34 + sin(m.t * 0.5) * 0.05
  if (m.act === 'gale') return swing(m, 0.6, -0.8)
  if (m.act === 'snip') return swing(m, 0.2, -0.5)
  if (m.act !== 'skim') return flap
  if (m.wind > 0) return lerp(flap, -0.86, easeOut(m.wind))
  return m.strike > 0 ? -0.86 + sin(m.t * 0.9) * 0.05 : -0.2 + sin(m.t * 0.6) * 0.75
}

/** 鼓气的幅度：自爆前越胀越大，还一抽一抽的 */
const puff = (m: Mood) => (m.act === 'burst' ? m.wind * 0.55 + sin(m.t * (0.3 + m.wind * 0.7)) * 0.07 * m.wind : 0)

function fishArm(m: Mood, rest: number) {
  const idle = rest + sin(m.t * 0.045) * 0.05 + step(m, rest > 0 ? 3.14 : 0) * 0.25
  if (m.act === 'slam') return idle + swing(m, -2.75, -0.55)
  // 抛锚：先向后抡圆，再甩出去
  if (m.act === 'hook') return rest < 0 ? (m.wind > 0 ? 2.5 * easeOut(m.wind) + sin(m.t * 0.6) * 0.25 : m.strike > 0 ? -1.5 : -1.5 * settle(m.rec)) : idle + swing(m, -0.4, 0.5)
  if (m.dizzy) return idle + sin(m.t * 0.09 + rest * 9) * 0.25
  return idle + m.hurt * 0.5 * Math.sign(rest) + (m.air ? Math.sign(rest) * 0.7 : 0)
}

/** 铁锚握在前手里，抛出去之后手上就空了 */
function heldAnchor(m: Mood): Shift {
  if (m.act === 'hook' && m.strike > 0) return { sx: 0, sy: 0 }
  const a = fishArm(m, -0.2)
  // 手握绳环，锚身向前拖着
  const rot = a + 0.55
  return { dx: -sin(a) * 52 + Math.cos(rot) * 38, dy: Math.cos(a) * 52 + sin(rot) * 38, rot }
}

const ratStep = (m: Mood, offset: number) => (m.act === 'pilfer' && m.strike > 0 ? sin(m.t * 0.9 + offset) : m.walk ? sin(m.t * (m.loaded ? 0.62 : 0.46) + offset) : 0)
const ratFoot = (m: Mood, offset: number): Shift => ({ rot: m.air ? 0.6 : 0, dy: -Math.max(0, ratStep(m, offset)) * 7, dx: ratStep(m, offset + 1.6) * 8 })
/** 身子往前压多少：偷油时先往后缩，再整个窜出去 */
const ratLean = (m: Mood) => (m.act === 'pilfer' ? swing(m, -0.14, 0.62) : m.act === 'burrow' ? 0.5 : m.loaded && m.walk ? 0.34 : 0)
/** 出手前搓手 */
const ratRub = (m: Mood) => (m.act === 'pilfer' && m.wind > 0 ? sin(m.t * 0.8) * 0.4 : m.act === 'burrow' ? sin(m.t * 0.7) * 0.7 : 0)
function ratLamp(m: Mood): Shift {
  const glow = m.loaded ? 1.3 + sin(m.t * 0.5) * 0.1 : m.act === 'pilfer' ? 1 + m.wind * 0.22 : 1
  // 埋头掏洞时把灯举到背后，别弄灭了
  if (m.act === 'burrow') return { dx: -40, dy: -33 + sin(m.t * 0.7) * 3, rot: -0.2, sx: glow, sy: glow }
  return { dx: ratLean(m) * 20, dy: -abs(ratStep(m, 0)) * 4, rot: sin(m.t * 0.09) * 0.06 + ratStep(m, 0) * 0.1, sx: glow, sy: glow }
}

const lotusFloat = (m: Mood) => -5 + sin(m.t * 0.06) * 4 + (m.dizzy ? 8 : 0)

/** 老蜃的口张多大。合夹是先张后猛地夹拢 */
function clamOpen(e: Enemy, m: Mood) {
  if (m.dizzy || e.state !== 'idle') return 0.75 + sin(m.t * 0.1) * 0.1
  const back = m.rec > 0 ? settle(m.rec) : 0
  if (m.act === 'gulp') return m.wind > 0 ? clamp01((m.wind - 0.3) / 0.5) : m.strike > 0 ? 1 : back * 0.8
  if (m.act === 'pearls') return m.wind > 0 ? clamp01((m.wind - 0.3) / 0.5) * 0.8 : m.strike > 0 ? 0.8 + sin(m.strike * 32) * 0.18 : back * 0.7
  if (m.act === 'snap') return m.wind > 0 ? easeOut(m.wind) * 0.55 : m.strike > 0 ? 0 : back * 0.6
  if (m.act === 'surge') return back * 0.6
  if (m.act === 'summon') return m.wind > 0 ? m.wind * 0.6 : back * 0.6
  return 0.03 + sin(m.t * 0.04) * 0.03
}

/** 哑钟平时离地漂浮，砸进地里和眩晕时落下来 */
const bellFloat = (m: Mood) => (m.dizzy || (m.act === 'drop' && m.wind === 0) ? 14 * (m.rec > 0 ? settle(m.rec) : 1) : sin(m.t * 0.05) * 5)

function bellSwing(m: Mood) {
  if (m.act === 'toll') return m.wind > 0 ? -0.3 * easeOut(m.wind) : m.strike > 0 ? sin(m.strike * 19) * 0.3 * (1 - m.strike * 0.5) : 0
  if (m.act === 'drop') return m.wind > 0 ? sin(m.t * 0.9) * 0.05 * m.wind : m.rec > 0 ? 0.14 * settle(m.rec) + sin(m.t * 0.5) * 0.03 : 0
  return sin(m.t * 0.045) * 0.035 - m.hurt * 0.06
}

/** 双手独立悬浮：合掌时从两侧拍向身前，唤众时高举 */
function bellHand(m: Mood, side: 1 | -1): Shift {
  const idle = { dx: sin(m.t * 0.04 + side) * 4, dy: sin(m.t * 0.05 + side * 1.4) * 8 + (m.dizzy ? 50 : 0), rot: sin(m.t * 0.04) * 0.1 }
  if (m.act === 'clap') {
    const far = side === 1 ? swing(m, 66, 26) : swing(m, 60, 168)
    return { dx: far, dy: swing(m, side === 1 ? -44 : -30, 12), rot: swing(m, -0.6 * side, 0.2 * side) }
  }
  if (m.act === 'summon') return { ...idle, dy: idle.dy + swing(m, -86, -60), rot: swing(m, 0.5 * side, 0.2 * side) }
  if (m.act === 'drop') return { ...idle, dx: idle.dx - side * 22, dy: m.wind > 0 ? -30 * m.wind : 34 * (m.rec > 0 ? settle(m.rec) : 1) }
  return idle
}

function bruteStep(m: Mood, offset: number) {
  if (m.act === 'charge') return m.strike > 0 ? sin(m.t * 0.6 + offset) * 0.7 : m.wind > 0 ? Math.max(0, sin(m.t * 0.4 + offset)) * 0.35 : 0
  return m.walk ? sin(m.t * 0.13 + offset) * 0.34 : 0
}

function bruteHead(m: Mood): Shift {
  return {
    dy: sin(m.t * 0.04) * 1.6 - abs(bruteStep(m, 0)) * 5 + (m.act === 'slam' || m.act === 'chop' ? swing(m, -4, 14) : m.act === 'punch' ? swing(m, 2, 4) : 0),
    dx: m.act === 'slam' || m.act === 'chop' ? swing(m, -6, 16) : m.act === 'punch' ? swing(m, -10, 14) : 0,
    rot: (m.dizzy ? sin(m.t * 0.11) * 0.35 : sin(m.t * 0.03) * 0.03) - m.hurt * 0.35,
  }
}

/** 猴哥变的苔石魈：额头上多一道朱红束额，一眼能和真妖怪分开 */
const bruteBand: Bone = { key: 'stoneBand', x: 12, y: -86, move: bruteHead }

function bruteArm(m: Mood, rest: number) {
  const idle = rest + sin(m.t * 0.04) * 0.04 + bruteStep(m, rest > 0 ? 3.14 : 0) * 0.7
  if (m.act === 'slam') return idle + swing(m, -2.75, -0.55)
  // 抡拳用前手从身后兜上来，劈拳用后手高举过头再砸下
  if (m.act === 'punch') return idle + (rest < 0 ? swing(m, 1.25, -1.62) : swing(m, -0.5, 0.6))
  if (m.act === 'chop') return idle + (rest > 0 ? swing(m, -2.9, -0.95) : swing(m, 0.3, 0.9))
  if (m.act === 'charge') return idle + (m.strike > 0 ? 0.9 : m.wind * 0.5)
  if (m.dizzy) return idle + sin(m.t * 0.09 + rest * 9) * 0.25
  return idle - m.hurt * 0.5 * Math.sign(rest) * -1 + (m.air ? Math.sign(rest) * 0.7 : 0)
}

/** 整个身体的姿态 */
function stance(kind: EnemyKind, m: Mood): Required<Shift> {
  const out = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 }
  if (m.dizzy) out.rot = sin(m.t * 0.08) * 0.12
  if (kind === 'shroom' && m.act === 'butt') {
    if (m.wind > 0) Object.assign(out, { dx: -7 * m.wind, sx: 1 + 0.2 * m.wind, sy: 1 - 0.28 * m.wind, rot: -0.12 * m.wind })
    else if (m.strike > 0) Object.assign(out, { rot: 0.95, sx: 0.92, sy: 1.12 })
    else if (m.rec > 0) Object.assign(out, { rot: 0.7 * settle(m.rec) + sin(m.t * 0.35) * 0.12 * (1 - m.rec), sy: 1 - 0.16 * settle(m.rec) })
  } else if (kind === 'jar') {
    if (m.walk) Object.assign(out, { dy: -abs(sin(m.t * 0.2)) * 8, rot: m.walk * 0.09 })
    if (m.strike > 0) out.rot = -0.16
  } else if (kind === 'brute' && (m.act === 'punch' || m.act === 'chop')) {
    out.dx = swing(m, -9, 14)
  } else if (kind === 'brute' && m.act === 'charge') {
    out.rot = m.wind > 0 ? -0.16 * m.wind : m.strike > 0 ? 0.3 : 0
  } else if (kind === 'heron' && m.act === 'dive') {
    // 头朝下扎下来，落地后长喙卡在地里挣扎
    out.rot = m.wind > 0 ? 0.25 * m.wind : m.strike > 0 ? 1.35 : 1.35 * settle(m.rec) + sin(m.t * 0.5) * 0.05
    if (m.rec > 0) out.dy = 10 * settle(m.rec)
  } else if (kind === 'heron' && m.act === 'peck') {
    out.dx = swing(m, -8, 6)
  } else if (kind === 'puffer') {
    out.rot = m.walk * 0.12
  } else if (kind === 'bamboo') {
    if (m.act === 'fold') out.dx = swing(m, -10, 20)
    else if (m.act === 'stake') out.dy = swing(m, -4, 9)
    // 走起来一步一咯吱
    else if (m.walk) out.rot = sin(m.t * 0.32) * 0.03
  } else if (kind === 'weasel') {
    if (m.leak) Object.assign(out, { rot: m.t * 0.42, sx: 0.94, sy: 0.94 })
    else if (m.act === 'nip') out.dx = swing(m, -8, 16)
  } else if (kind === 'kite') {
    // 顺着飞的方向低头昂头；摔在地上就歪着；扯线的时候一下一下往后挣；抖节时整个身子打摆子
    if (m.dizzy) Object.assign(out, m.air ? { rot: 0.7 } : { rot: 0.24 + sin(m.t * 0.08) * 0.03, dy: -7 })
    else if (m.act === 'lash' && m.rec > 0) Object.assign(out, { rot: -0.2 + sin(m.t * 0.42) * 0.09, dx: -abs(sin(m.t * 0.21)) * 13 })
    else if (m.act === 'lash') Object.assign(out, { rot: swing(m, -0.34, 0.5), dx: swing(m, -14, 16) })
    else if (m.act === 'rattle' && (m.strike > 0 || m.wind > 0.6)) Object.assign(out, { rot: sin(m.t * 1.1) * 0.12, dx: sin(m.t * 1.6) * 4 })
    else out.rot = m.dip + sin(m.t * 0.05) * 0.04
  } else if (kind === 'swallow') {
    // 身子顺着弯弧转：先扎下去，过了最低处再昂起头
    // 剪：翻个身，把剪刀尾甩到前头去；剪风：收紧身子拉得细长
    if (m.act === 'snip') out.rot = -Math.PI * 2 * easeOut(m.wind > 0 ? m.wind * 0.2 : m.strike > 0 ? 0.2 + m.strike * 0.5 : 0.7 + m.rec * 0.3)
    else if (m.act === 'gale') Object.assign(out, { rot: swing(m, -0.3, 0.06), dx: swing(m, -10, 8), sx: 1 + swing(m, -0.12, 0.34), sy: 1 - swing(m, -0.1, 0.24) })
    else if (m.act === 'peck1') Object.assign(out, { rot: swing(m, -0.16, 0.2), dx: swing(m, -8, 12) })
    else if (m.act === 'float') out.rot = m.beat > 0 ? -0.34 * m.beat : 0.05
    else out.rot = m.act !== 'skim' ? m.walk * 0.1 : m.wind > 0 ? -0.3 * sin(m.wind * Math.PI) + 0.7 * m.wind ** 3 : m.strike > 0 ? 0.95 * (1 - m.strike * 2) : -0.4 * settle(m.rec)
  } else if (kind === 'tadpole' && m.act === 'lurk') {
    // 先往下一沉，再整个摊成一汪；蹿出来时拉得细长，落地拍扁了趴着
    if (m.wind > 0) Object.assign(out, { sx: 1 + 0.75 * m.wind ** 2.4, sy: 1 - 0.82 * m.wind ** 2.4 })
    else if (m.strike > 0) Object.assign(out, { sx: 0.8, sy: 1.3 })
    else {
      const flat = clamp01((m.rec - 0.2) / 0.1) * settle(m.rec)
      Object.assign(out, { sx: 1 + 0.32 * flat, sy: 1 - 0.36 * flat, rot: flat * sin(m.t * 0.3) * 0.05 })
    }
  } else if (kind === 'rat' && m.act === 'pilfer' && m.wind > 0) {
    Object.assign(out, { dx: -8 * m.wind, sy: 1 - 0.16 * m.wind, sx: 1 + 0.08 * m.wind })
  } else if (kind === 'guard') {
    // 薄薄一片纸：走起来左右晃，冲的时候斜着身子切过去
    if (m.act === 'shut') Object.assign(out, { rot: swing(m, -0.18, 0.3), sx: 1 - swing(m, 0.1, 0.16) })
    else if (m.act === 'swat') Object.assign(out, { rot: swing(m, -0.1, 0.16), dx: swing(m, -7, 13) })
    else if (m.act === 'repaint') out.rot = 0.08
    else if (m.air) out.rot = -0.2
    else if (m.walk) Object.assign(out, { rot: sin(m.t * 0.16) * 0.075, dy: -abs(sin(m.t * 0.16)) * 4, sx: 0.94 + abs(sin(m.t * 0.16)) * 0.06 })
    else if (!m.dizzy) out.rot = sin(m.t * 0.045) * 0.02
  } else if (kind === 'brush' && aloft(m)) {
    // 点睛时整支笔慢慢提起，再往下一顿
    Object.assign(out, m.act === 'dragon' ? { rot: 0.16 + sin(m.t * 0.23) * 0.06 } : { dy: m.wind > 0 ? -16 * m.wind + sin(m.t * 0.12) * 2 : 12 })
  } else if (kind === 'brush') {
    if (m.act === 'swab') Object.assign(out, { rot: swing(m, -0.14, 0.2), dx: swing(m, -12, 24) })
    else if (m.act === 'splash') out.rot = swing(m, -0.16, 0.1)
    else if (m.act === 'glyph') Object.assign(out, { rot: m.strike > 0 ? sin(m.t * 0.42) * 0.07 : -0.05 * m.wind, dy: m.strike > 0 ? -abs(sin(m.t * 0.21)) * 6 : 0 })
    // 踩着砚台，一颠一颠地滑
    else if (m.walk) Object.assign(out, { rot: m.walk * 0.05 + sin(m.t * 0.24) * 0.03, dy: -abs(sin(m.t * 0.24)) * 5 })
  } else if (kind === 'clam') {
    if (m.act === 'surge') out.dy = m.wind > 0 ? -34 * easeOut(m.wind) : 0
    if (m.act === 'snap') out.dx = swing(m, -16, 26)
    if (m.act === 'mirage') Object.assign(out, { sx: 1 + sin(m.t * 0.9) * 0.04, sy: 1 - m.wind * 0.12 })
    if (m.walk) Object.assign(out, { rot: sin(m.t * 0.16) * 0.03, dy: -abs(sin(m.t * 0.16)) * 5 })
  }
  return out
}

const POP_FRAMES = 14
/** 这些招不伤人，前摇里不泛红，也不冒惊叹号 */
const harmless: ReadonlySet<AttackId> = new Set(['repaint', 'dip', 'dragon', 'soar'])

/** 沙燕拍一下翅膀用多少帧 */
const FLAP_FRAMES = 15

/** 玩家变成的妖怪：出招进度由招式帧直接给，不看妖怪自己的招式表 */
export interface Guise {
  act: AttackId | GuiseAct | null
  wind: number
  strike: number
  rec: number
  /** 步子的快慢，跑起来要倒腾得更勤 */
  pace: number
}

/** 站着不动，什么也没做 */
const still: Mood = { t: 0, hurt: 0, air: false, walk: 0, act: null, wind: 0, strike: 0, rec: 0, dizzy: false, open: 0, loaded: false, ink: 1, parched: false, leak: 0, dip: 0, beat: 0 }

/** 站定时各个零件的位置，图谱拿去拼立绘。老蜃半张着口。临摹生借的是石猴的骨架，不在这里 */
export const standing = (kind: EnemyKind): Bit[] =>
  bones[kind].map(({ key, x, y, flip, dark, move }) => {
    const { dx = 0, dy = 0, rot = 0, sx = 1, sy = 1 } = move?.({ ...still, open: kind === 'clam' ? 0.55 : 0 }) ?? {}
    return { key, x: x + dx, y: y + dy, rot: (rot * 180) / Math.PI, sx: flip ? -sx : sx, sy, dark }
  })

export class EnemyRig {
  readonly root: Phaser.GameObjects.Container
  private inner: Phaser.GameObjects.Container
  private images: Phaser.GameObjects.Image[]
  private mark: Phaser.GameObjects.Image
  private stars: Phaser.GameObjects.Image[]
  /** 莲灯婆给的灯罩 */
  private shade: Phaser.GameObjects.Image
  private bones: Bone[]
  /** 临摹生不按零件表拼，借的是石猴的骨架 */
  private ape: InkMonkey | null
  private base = PART_SCALE
  private height: number
  private width: number
  private rot = 0
  private flash = 0
  private shake = 0
  private hurt = 0
  private squash = 0
  private pop = POP_FRAMES
  private time = Math.random() * 200
  private mood: Mood = still
  private beat = 0
  /** 上一帧在哪，用来看断线鸢正往哪边飞 */
  private was = { x: 0, y: 0 }
  /** 血条的延迟扣血部分 */
  lagHp: number
  guise: Guise | null = null

  /** jade 是成对的门神里绿的那扇 */
  constructor(scene: Phaser.Scene, private kind: EnemyKind, mine = false, jade = false) {
    const { body, hp } = enemyDefs[kind]
    this.height = body.h
    this.width = body.w
    this.lagHp = hp
    this.bones = mine ? [...bones[kind].slice(0, -1), kind === 'swallow' ? swallowBand : bruteBand, bones[kind].at(-1)!] : bones[kind]
    this.images = this.bones.map((b) => (jade ? makePart(scene, b.key).setTexture(jadeKey(b.key)) : makePart(scene, b.key)))
    this.ape = kind === 'copycat' ? new InkMonkey(scene) : null
    this.inner = scene.add.container(0, this.height / 2, this.ape ? [this.ape.root] : this.images)
    this.mark = makePart(scene, 'alertMark').setVisible(false)
    this.stars = [0, 1, 2].map(() => scene.add.image(0, 0, 'star_04').setTint(0xffe14d).setBlendMode(Phaser.BlendModes.ADD).setVisible(false))
    this.shade = makePart(scene, 'lampShade').setVisible(false)
    this.root = scene.add.container(0, 0, [this.inner, this.shade, this.mark, ...this.stars])
  }

  /** 霸体挨打只闪一下，不后仰 */
  hit(final: boolean, armored: boolean) {
    this.flash = final ? 5 : 3
    if (armored) return
    this.hurt = 1
    this.squash = final ? 0.26 : 0.14
  }

  respawn() {
    this.pop = 0
    this.rot = 0
  }

  tick(e: Enemy, slowed: boolean, moves = defaultMoves) {
    if (this.flash > 0) this.flash--
    this.lagHp = e.hp > this.lagHp ? e.hp : Math.max(e.hp, this.lagHp - Math.max(0.8, (this.lagHp - e.hp) * 0.07))
    // 命中停顿时左右抖动，强调被打中
    this.shake = e.hitstop > 0 && !this.guise ? (e.hitstop % 2 ? 1 : -1) * Math.min(5, 1.5 + e.hitstop * 0.4) : 0
    if (e.state === 'dead') {
      this.pop = Math.max(0, Math.min(this.pop, 8) - 1)
      return
    }
    if (this.pop < POP_FRAMES) this.pop++
    // 倒成轮廓后身子已经不在了，散掉时别再冒出来
    if (isFlat(e)) {
      this.pop = 0
      return
    }
    // 玩家变的妖怪要定格在拳头打实的那一刻，所以停顿时也得更新姿势
    if (e.hitstop > 0 && !this.guise) return
    this.squash *= 0.8
    this.beat = Math.max(0, this.beat - 1 / FLAP_FRAMES)
    if (e.bound > 0) return
    this.time += slowed ? 0.33 : e.hitstop > 0 ? 0 : (this.guise?.pace ?? 1)
    this.hurt = e.state === 'idle' ? this.hurt * 0.85 : Math.max(0.55, this.hurt * 0.95)

    const phase = attackPhase(e)
    const { guise } = this
    this.mood = {
      t: this.time, hurt: this.hurt, air: !e.grounded, walk: Math.sign(e.walk) * e.facing, act: guise ? guise.act : e.act, dizzy: e.dizzy > 0 && e.state === 'idle',
      wind: phase?.phase === 'windup' ? phase.k : 0,
      strike: phase?.phase === 'active' ? phase.k : 0,
      rec: phase?.phase === 'recovery' ? phase.k : 0,
      open: this.mood.open,
      loaded: !!e.loot,
      ink: lerp(this.mood.ink, e.ink / INK_FULL, 0.12), parched: e.dizzy > 0 && e.thirst >= PARCH_WAIT,
      leak: e.loose ? Math.max(0.02, e.loose.left / LOOSE_FRAMES) : 0,
      dip: e.kite ? this.heading(e) : 0,
      beat: this.beat,
      ...(guise && { wind: guise.wind, strike: guise.strike, rec: guise.rec }),
    }
    this.ape?.tick(e, this.time, this.mood.dizzy, moves)
    // 合夹要一下子夹拢，其余时候平滑过渡
    if (this.kind === 'clam') this.mood.open = lerp(this.mood.open, clamOpen(e, this.mood), e.act === 'snap' && this.mood.strike > 0 ? 0.8 : 0.22)

    // 被打飞时向击退方向翻倒；自己跳起来扑人不算
    const away = -e.facing
    if (e.state === 'idle') this.rot += -this.rot * 0.25
    else if (!e.grounded) this.rot += (away * (1.3 + Math.min(0.5, e.juggle * 0.08)) - this.rot) * 0.09
    else if (e.state === 'down') this.rot += (away * (e.stun > 12 ? 1.45 : 0) - this.rot) * (e.stun > 12 ? 0.4 : 0.22)
    else this.rot += (away * 0.24 - this.rot) * 0.5
  }

  /** 变成沙燕时拍了一下翅膀 */
  flap() {
    this.beat = 1
  }

  /** 身子此刻歪了多少，围巾和尾巴要跟着转 */
  get lean() {
    return stance(this.kind, this.mood).rot
  }

  /** 飞得快的时候头朝着飞的方向，慢下来就放平 */
  private heading(e: Enemy) {
    const [dx, dy] = [e.x - this.was.x, e.y - this.was.y]
    this.was = { x: e.x, y: e.y }
    const flying = (e.act === 'glide' || e.act === 'weave' || e.act === 'soar' || e.away > 0) && Math.hypot(dx, dy) > 4
    const want = flying ? Math.max(-1.25, Math.min(1.25, Math.atan2(dy, abs(dx)))) : 0
    return lerp(this.mood.dip, want, flying ? 0.45 : 0.16)
  }

  draw(e: Enemy, x: number, y: number) {
    const scale = this.pop / POP_FRAMES
    // 潜在地下时只看得见墨包，倒成轮廓时只剩地上几笔，都是另外画的
    const shown = scale > 0.02 && !isSunk(e) && !isFlat(e)
    this.root.setVisible(shown)
    if (!shown) return
    const m = this.mood
    const pose = stance(this.kind, m)
    // 倒地时身体中心随角度降低，保证始终贴着地面
    const lift = lerp(this.height / 2, this.width * 0.42, Math.min(1, abs(sin(this.rot))))
    const bounce = scale < 1 ? scale * (1 + sin(scale * Math.PI) * 0.35) : 1
    const sy = bounce * (1 - this.squash) * pose.sy
    this.root
      .setPosition(x + this.shake + pose.dx * e.facing, y - (lift * sy - pose.dy) * e.size)
      .setRotation(this.rot + pose.rot * e.facing)
      .setScale(e.facing * bounce * (1 + this.squash) * pose.sx * e.size, sy * e.size)

    // 起身无敌期间半透明闪烁
    this.root.setAlpha(e.phantom ? 0.88 : e.safe > 0 && e.safe % 6 < 3 ? 0.5 : 1)
    const bound = e.bound > 0
    // 出手前越来越急促地泛红，提醒玩家躲避
    const danger = !this.guise && m.wind > 0 && sin(this.time * (0.3 + m.wind * 0.9)) > 0.1 && !harmless.has(e.act!)
    const [light, dark, fill] = this.paint(e, danger)
    this.ape?.draw(e.facing, light, dark, fill)
    this.images.forEach((image, i) => {
      const b = this.bones[i]
      const s = b.move?.(m) ?? {}
      image
        .setPosition(b.x + (s.dx ?? 0), b.y + (s.dy ?? 0))
        .setRotation(s.rot ?? 0)
        .setScale((b.flip ? -1 : 1) * this.base * (s.sx ?? 1), this.base * (s.sy ?? 1))
        .setTint(b.dark ? dark : light)
        .setTintMode(fill ? Phaser.TintModes.FILL : Phaser.TintModes.MULTIPLY)
    })

    this.shade.setVisible(e.shield > 0)
    // 快碎的时候闪得更急
    if (e.shield > 0) this.shade.setScale((this.base * Math.max(this.width, this.height) * 1.28) / 100).setRotation(this.time * 0.012).setAlpha(0.8 + sin(this.time * (e.shield < 35 ? 0.6 : 0.12)) * 0.2)
    this.mark.setVisible(m.wind > 0 && !bound && !this.guise && !harmless.has(e.act!))
    if (m.wind > 0) {
      const pop = Math.min(1, m.wind * 5)
      this.mark.setPosition(0, -this.height / 2 - 14).setScale(this.base * (1.6 - 0.6 * pop) * pop, this.base * (1.6 - 0.6 * pop) * pop)
    }
    this.stars.forEach((star, i) => {
      star.setVisible(m.dizzy && !bound)
      const a = this.time * 0.1 + (i * Math.PI * 2) / 3
      star.setPosition(Math.cos(a) * this.width * 0.42, -this.height / 2 - 14 + sin(a) * 7).setScale((30 + sin(a) * 7) / 256)
    })
  }

  /** 身子此刻的颜色：前后两种深浅，以及是不是整个闪白 */
  private paint(e: Enemy, danger: boolean): [light: number, dark: number, fill: boolean] {
    if (this.flash > 0) return [0xffffff, 0xffffff, true]
    // 幻身只比真身略冷一点，主要还是靠影子分辨
    if (e.phantom) return [0xe6c2dc, 0xe6c2dc, false]
    if (e.bound > 0) return [0xffe3a0, 0xffe3a0, false]
    if (danger) return [0xff9c8c, 0xd07a78, false]
    return e.rage ? [0xffc4b4, 0xc08890, false] : [0xffffff, 0xa49cc0, false]
  }

  /** 临摹生挥棍的墨痕，画在世界坐标里 */
  drawTrail(g: G) {
    this.ape?.drawTrail(g)
  }
}
