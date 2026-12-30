import type { HeroMove, MoveDef, MoveId } from '../core/moves'
import { clamp01, easeInOut, easeOut, lerp } from './draw'

/** 局部坐标：x 朝前，y 向下为正，脚底为 0。角度 0 指向前方，-PI/2 指向上方 */
export interface Pose {
  hipX: number
  hipY: number
  lean: number
  staffX: number
  staffY: number
  staffA: number
  staffLen: number
  footFx: number
  footFy: number
  footBx: number
  footBy: number
  /** 绕身体中心翻跟头 */
  spin: number
  /** 绕竖轴转身，用左右压扁来表现 */
  turn: number
  /** 前手离开棍子的程度，以及此时手的位置 */
  free: number
  handX: number
  handY: number
}

export const STAFF = 98
const TAU = Math.PI * 2

const base: Pose = {
  hipX: -2, hipY: -32, lean: 0.16,
  staffX: 14, staffY: -46, staffA: -1.95, staffLen: STAFF,
  footFx: 13, footFy: 0, footBx: -14, footBy: 0,
  spin: 0, turn: 0, free: 0, handX: 24, handY: -50,
}

export const pose = (p: Partial<Pose>): Pose => ({ ...base, ...p })

export function mix(a: Pose, b: Pose, t: number): Pose {
  const out = {} as Pose
  for (const k of Object.keys(a) as (keyof Pose)[]) out[k] = lerp(a[k], b[k], t)
  return out
}

export const idlePose = (t: number) => {
  const breath = Math.sin(t * 0.06)
  return pose({ hipY: -32 + breath * 0.9, staffY: -46 + breath * 1.4, lean: 0.16 + breath * 0.015 })
}

export function stridePose(phase: number, running: boolean): Pose {
  const stride = running ? 26 : 15
  const lift = running ? 16 : 8
  const bob = Math.abs(Math.sin(phase)) * (running ? 4 : 2)
  return pose({
    hipX: running ? 3 : 0,
    hipY: -31 - bob,
    lean: running ? 0.52 : 0.24,
    footFx: Math.cos(phase) * stride,
    footFy: -Math.max(0, -Math.sin(phase)) * lift,
    footBx: -Math.cos(phase) * stride,
    footBy: -Math.max(0, Math.sin(phase)) * lift,
    // 奔跑时把棍子拖在身后
    ...(running ? { staffX: -8, staffY: -40 - bob, staffA: -3.0 } : { staffY: -46 - bob }),
  })
}

export const risePose = pose({
  hipY: -38, lean: 0.24, staffX: 10, staffY: -54, staffA: -2.4,
  footFx: 14, footFy: -16, footBx: -8, footBy: -4,
})
export const fallPose = pose({
  hipY: -36, lean: 0.1, staffX: 10, staffY: -64, staffA: -2.9,
  footFx: 10, footFy: -6, footBx: -14, footBy: -12,
})
/** 受击后仰，t 为硬直进度 0 到 1 */
export const hurtPose = (t: number, air: boolean) =>
  mix(
    pose({ hipX: -8, hipY: -30, lean: -0.62, staffX: -8, staffY: -40, staffA: -2.7, free: 1, handX: 26, handY: -62, footFx: 20, footFy: air ? -14 : 0, footBx: -14, footBy: air ? -20 : 0 }),
    pose({ hipY: -28, lean: 0.3 }),
    air ? 0 : easeInOut(clamp01((t - 0.45) / 0.55)),
  )

/** 向前闪是贴地翻滚，向后闪是后撤滑步 */
export function dodgePose(t: number, forward: boolean): Pose {
  if (forward) return pose({ hipY: -30, lean: 0.9, staffX: 2, staffY: -42, staffA: -0.6, footFx: 8, footFy: -22, footBx: -6, footBy: -20, spin: Math.PI * 2 * easeInOut(clamp01(t * 1.1)) })
  return pose({ hipX: 6, hipY: -23, lean: 0.34, staffX: 22, staffY: -40, staffA: -0.5, footFx: 28, footBx: -20, footBy: t < 0.5 ? -5 : 0 })
}

/** 倒地：先仰面摔下，最后撑着棍子站起 */
export const downPose = (t: number) =>
  pose({ hipY: -36, lean: -0.1, staffX: 4, staffY: -50, staffA: -2.2, footFx: 10, footFy: -8, footBx: -8, footBy: -2, spin: -1.5 * easeOut(clamp01(t * 1.6)) })

export const crouchPose = pose({ hipY: -21, lean: 0.4, staffY: -36, footFx: 17, footBx: -17 })

type Ease = (t: number) => number
/** 关键帧时间：0 到 1 是前摇，1 到 2 是判定，2 到 3 是后摇 */
type Key = [time: number, pose: Pose, ease?: Ease]

const snap: Ease = (t) => t * t * (3 - 2 * t)
const linear: Ease = (t) => t
const tucked = { footFx: 12, footFy: -18, footBx: -12, footBy: -14 }

const stab = (reach: number, angle: number, lean: number) =>
  pose({ hipX: 4 + reach * 9, hipY: -28, lean, staffX: 18 + reach * 62, staffY: -50, staffA: angle, staffLen: 104, footFx: 20 + reach * 12, footBx: -22 })

const keys: Record<HeroMove, Key[]> = {
  light1: [
    [0.7, pose({ hipX: -8, hipY: -35, lean: -0.2, staffX: -4, staffY: -78, staffA: -2.8, footFx: 16, footFy: -7 })],
    [1.8, pose({ hipX: 10, hipY: -26, lean: 0.62, staffX: 44, staffY: -38, staffA: 0.32, footFx: 32, footBx: -20 })],
    [2.3, pose({ hipX: 10, hipY: -25, lean: 0.66, staffX: 43, staffY: -34, staffA: 0.42, footFx: 32, footBx: -20 })],
    [3, base, easeInOut],
  ],
  light2: [
    [0.7, pose({ hipX: 0, hipY: -23, lean: 0.55, staffX: 2, staffY: -26, staffA: 2.5, footFx: 24, footBx: -18 })],
    [1.8, pose({ hipX: 8, hipY: -38, lean: -0.1, staffX: 36, staffY: -70, staffA: -0.86, footFx: 26, footBx: -14, footBy: -6 })],
    [2.3, pose({ hipX: 7, hipY: -37, lean: -0.14, staffX: 32, staffY: -74, staffA: -1.05, footFx: 26, footBx: -14, footBy: -4 })],
    [3, base, easeInOut],
  ],
  light3: [
    [0.7, pose({ hipX: -4, hipY: -26, lean: 0.1, staffX: 24, staffY: -48, staffA: 0.02, staffLen: 108, turn: -0.5, footFx: 16, footBx: -16 })],
    [2, pose({ hipX: 2, hipY: -28, lean: 0.2, staffX: 46, staffY: -46, staffA: 0, staffLen: 108, turn: TAU, footFx: 24, footBx: -20 }), snap],
    [2.35, pose({ hipX: 6, hipY: -27, lean: 0.34, staffX: 46, staffY: -46, staffA: 0.05, staffLen: 108, turn: TAU, footFx: 28, footBx: -20 })],
    [3, pose({ turn: TAU }), easeInOut],
  ],
  light4: [
    [0.8, stab(-0.5, 0, -0.05)],
    [1.16, stab(1, -0.12, 0.5)],
    [1.33, stab(-0.1, 0.02, 0.2)],
    [1.5, stab(1, 0.1, 0.55)],
    [1.67, stab(-0.1, 0, 0.2)],
    [1.86, stab(1.15, -0.02, 0.62)],
    [2.35, stab(1.05, -0.02, 0.58)],
    [3, base, easeInOut],
  ],
  light5: [
    [0.35, pose({ hipY: -19, lean: 0.5, staffX: 4, staffY: -34, staffA: -2.6, footFx: 16, footBx: -18 })],
    [0.82, pose({ hipY: -82, lean: -0.35, staffX: -8, staffY: -132, staffA: -2.35, staffLen: 132, footFx: 18, footFy: -58, footBx: -10, footBy: -44 })],
    [1.5, pose({ hipX: 12, hipY: -21, lean: 0.85, staffX: 82, staffY: -16, staffA: 0.13, staffLen: 178, footFx: 34, footBx: -24 }), linear],
    [2.45, pose({ hipX: 11, hipY: -21, lean: 0.8, staffX: 80, staffY: -16, staffA: 0.13, staffLen: 176, footFx: 34, footBx: -24 })],
    [3, base, easeInOut],
  ],
  thrust: [
    // 沉腰收棍，随即整个人拉成一条线刺出去
    [0.85, pose({ hipX: -8, hipY: -22, lean: 0.55, staffX: -22, staffY: -44, staffA: 0.02, staffLen: 112, footFx: 20, footBx: -24 })],
    [1.18, pose({ hipX: 20, hipY: -23, lean: 0.98, staffX: 106, staffY: -47, staffA: 0, staffLen: 150, footFx: 46, footBx: -36, footBy: -3 })],
    [2, pose({ hipX: 20, hipY: -22, lean: 0.94, staffX: 108, staffY: -46, staffA: 0, staffLen: 150, footFx: 46, footBx: -36, footBy: -2 })],
    [2.4, pose({ hipX: 16, hipY: -24, lean: 0.8, staffX: 92, staffY: -45, staffA: 0.03, staffLen: 136, footFx: 40, footBx: -30 })],
    [3, base, easeInOut],
  ],
  air1: [
    [0.7, pose({ hipY: -36, lean: -0.1, staffX: -8, staffY: -58, staffA: -3.1, ...tucked })],
    [1.8, pose({ hipX: 4, hipY: -36, lean: 0.45, staffX: 40, staffY: -48, staffA: 0.18, footFx: 8, footFy: -14, footBx: -20, footBy: -12 })],
    [3, pose({ ...tucked }), easeInOut],
  ],
  air2: [
    [0.7, pose({ hipY: -36, lean: 0.1, staffX: 0, staffY: -78, staffA: -2.4, spin: 1.6, ...tucked })],
    [1.9, pose({ hipX: 4, hipY: -36, lean: 0.62, staffX: 40, staffY: -38, staffA: 0.62, spin: TAU, footFx: 4, footFy: -14, footBx: -20, footBy: -18 })],
    [3, pose({ spin: TAU, ...tucked }), easeInOut],
  ],
  air3: [
    [0.9, pose({ hipY: -38, lean: 0.1, staffX: 12, staffY: -50, staffA: -2.2, staffLen: 116, ...tucked })],
    [2, pose({ hipY: -38, lean: 0.35, staffX: 14, staffY: -50, staffA: -2.2 + TAU * 2.4, staffLen: 122, footFx: 10, footFy: -20, footBx: -18, footBy: -16 }), linear],
    [3, pose({ staffA: -1.95 + TAU * 2, ...tucked }), easeInOut],
  ],
  slam: [
    [0.9, pose({ hipY: -40, lean: -0.1, staffX: 6, staffY: -86, staffA: 0.5, ...tucked })],
    [1.05, pose({ hipY: -40, lean: 0.3, staffX: 12, staffY: -26, staffA: 1.57, footFx: 12, footFy: -24, footBx: -10, footBy: -20 })],
    [2, pose({ hipX: -4, hipY: -20, lean: 0.5, staffX: 14, staffY: -48, staffA: 1.57, footFx: 20, footBx: -20 })],
    [2.4, pose({ hipX: -4, hipY: -21, lean: 0.45, staffX: 14, staffY: -48, staffA: 1.57, footFx: 20, footBx: -20 })],
    [3, pose({ staffA: 1.19 }), easeInOut],
  ],
  launcher: [
    [0.7, pose({ hipX: -4, hipY: -18, lean: 0.68, staffX: 4, staffY: -20, staffA: 2.4, footFx: 22, footBx: -20 })],
    [1.8, pose({ hipX: 6, hipY: -48, lean: -0.22, staffX: 20, staffY: -92, staffA: -1.35, staffLen: 108, footFx: 14, footFy: -12, footBx: -8, footBy: -2 })],
    [2.3, pose({ hipX: 5, hipY: -42, lean: -0.2, staffX: 18, staffY: -88, staffA: -1.5, footFx: 14, footFy: -4, footBx: -10 })],
    [3, base, easeInOut],
  ],
  chase: [
    // 五棍左右开弓，最后抡圆了往下砸。命中会定格在前一帧，所以每一棍都比判定早一帧到位
    [0.86, pose({ hipY: -38, lean: 0.2, staffX: -6, staffY: -62, staffA: -2.9, ...tucked })],
    [1, pose({ hipX: 4, hipY: -36, lean: 0.5, staffX: 42, staffY: -46, staffA: 0.24, footFx: 8, footFy: -14, footBx: -22, footBy: -12 })],
    [1.08, pose({ hipY: -36, lean: 0.36, staffX: 8, staffY: -28, staffA: 2.2, ...tucked })],
    [1.15, pose({ hipX: 2, hipY: -40, lean: 0.02, staffX: 38, staffY: -68, staffA: -0.72, footFx: 14, footFy: -20, footBx: -18, footBy: -10 })],
    [1.23, pose({ hipY: -36, lean: 0.24, staffX: 4, staffY: -58, staffA: -3, ...tucked })],
    [1.3, pose({ hipX: 6, hipY: -34, lean: 0.6, staffX: 52, staffY: -50, staffA: 0.02, staffLen: 108, footFx: 10, footFy: -12, footBx: -26, footBy: -10 })],
    [1.38, pose({ hipY: -36, lean: 0.36, staffX: 8, staffY: -28, staffA: 2.4, ...tucked })],
    [1.45, pose({ hipX: 2, hipY: -40, lean: 0, staffX: 36, staffY: -70, staffA: -0.8, footFx: 14, footFy: -20, footBx: -18, footBy: -10 })],
    [1.53, pose({ hipY: -36, lean: 0.24, staffX: 2, staffY: -62, staffA: -2.9, ...tucked })],
    [1.6, pose({ hipX: 6, hipY: -34, lean: 0.6, staffX: 46, staffY: -44, staffA: 0.3, footFx: 10, footFy: -12, footBx: -26, footBy: -10 })],
    [1.79, pose({ hipX: -4, hipY: -44, lean: -0.42, staffX: -8, staffY: -116, staffA: -2.4, staffLen: 132, footFx: 16, footFy: -30, footBx: -12, footBy: -20 })],
    [1.875, pose({ hipX: 8, hipY: -34, lean: 0.95, staffX: 46, staffY: -14, staffA: 1.05, staffLen: 146, footFx: 4, footFy: -10, footBx: -26, footBy: -22 }), linear],
    [2.45, pose({ hipX: 8, hipY: -34, lean: 0.9, staffX: 44, staffY: -14, staffA: 1.12, staffLen: 140, footFx: 4, footFy: -10, footBx: -26, footBy: -22 })],
    [3, pose({ ...tucked }), easeInOut],
  ],
  cleave: [
    // 沉腰把棍子抡到身后，再一寸寸举过头顶绷住；棍子越举越长
    [0.2, pose({ hipX: -4, hipY: -20, lean: 0.42, staffX: -10, staffY: -32, staffA: 2.7, footFx: 20, footBx: -20 })],
    [0.45, pose({ hipX: -4, hipY: -34, lean: -0.24, staffX: -4, staffY: -106, staffA: -1.9, staffLen: 116, footFx: 20, footBx: -20 })],
    [0.86, pose({ hipX: -8, hipY: -30, lean: -0.42, staffX: -12, staffY: -108, staffA: -2.3, staffLen: 156, footFx: 24, footBx: -22 })],
    // 命中会定格在前一帧，所以蓄力的最后一帧棍子就得砸到地上
    [0.94, pose({ hipX: 4, hipY: -36, lean: 0.2, staffX: 34, staffY: -104, staffA: -1, staffLen: 190, footFx: 34, footFy: -8, footBx: -24 }), linear],
    [1, pose({ hipX: 16, hipY: -17, lean: 0.96, staffX: 92, staffY: -14, staffA: 0.12, staffLen: 212, footFx: 42, footBx: -28 }), linear],
    [2.6, pose({ hipX: 15, hipY: -17, lean: 0.9, staffX: 90, staffY: -13, staffA: 0.12, staffLen: 204, footFx: 42, footBx: -28 })],
    [3, base, easeInOut],
  ],
  whirl: [
    [0.9, pose({ hipY: -24, lean: 0.1, staffX: 30, staffY: -44, staffA: 0, staffLen: 118, turn: -0.6 })],
    [2, pose({ hipY: -30, lean: 0.12, staffX: 42, staffY: -46, staffA: 0, staffLen: 122, turn: TAU * 6, footFx: 12, footBx: -12 }), linear],
    [2.3, pose({ hipY: -25, lean: 0.4, staffX: 44, staffY: -44, staffA: 0, turn: TAU * 6, footFx: 26, footBx: -22 })],
    [3, pose({ turn: TAU * 6 }), easeInOut],
  ],
  clones: [
    [0.5, pose({ hipY: -28, lean: 0.05, staffX: -14, staffY: -46, staffA: -1.7, free: 1, handX: 2, handY: -78 })],
    [0.9, pose({ hipY: -28, lean: 0.2, staffX: -14, staffY: -46, staffA: -1.7, free: 1, handX: 22, handY: -66 })],
    [1.6, pose({ hipY: -27, lean: 0.36, staffX: -16, staffY: -46, staffA: -1.7, free: 1, handX: 40, handY: -60, footFx: 22, footBx: -18 })],
    [3, base, easeInOut],
  ],
  cloud: [
    [0.9, pose({ hipY: -24, lean: 0.75, staffX: -14, staffY: -44, staffA: -3.05, footFx: 18, footFy: -4, footBx: -14, footBy: -4 })],
    [2, pose({ hipX: 2, hipY: -26, lean: 0.86, staffX: -14, staffY: -46, staffA: -3.05, footFx: 20, footFy: -5, footBx: -16, footBy: -5 })],
    [3, base, easeInOut],
  ],
  bind: [
    [0.6, pose({ hipY: -30, lean: -0.16, staffX: -18, staffY: -46, staffA: -1.6, free: 1, handX: 6, handY: -66 })],
    [1.3, pose({ hipX: 4, hipY: -26, lean: 0.34, staffX: -18, staffY: -46, staffA: -1.6, free: 1, handX: 44, handY: -64, footFx: 26, footBx: -20 })],
    [2.4, pose({ hipX: 4, hipY: -26, lean: 0.32, staffX: -18, staffY: -46, staffA: -1.6, free: 1, handX: 43, handY: -64, footFx: 26, footBx: -20 })],
    [3, base, easeInOut],
  ],
  pillar: [
    [0.5, pose({ hipY: -40, lean: -0.24, staffX: 8, staffY: -104, staffA: -1.57, footFx: 12, footBx: -12 })],
    [0.9, pose({ hipY: -42, lean: -0.3, staffX: 8, staffY: -112, staffA: -1.57, footFx: 12, footBx: -12 })],
    [1.8, pose({ hipX: 6, hipY: -20, lean: 0.66, staffX: 26, staffY: -48, staffA: -1.57, footFx: 28, footBx: -24 })],
    [2.5, pose({ hipX: 6, hipY: -20, lean: 0.62, staffX: 26, staffY: -48, staffA: -1.57, footFx: 28, footBx: -24 })],
    [3, base, easeInOut],
  ],
}

/** 把招式帧换算成关键帧时间。改帧数据时动画会自动跟着变 */
function phase(id: HeroMove, def: MoveDef, frame: number, grounded: boolean) {
  if (frame <= def.startup) return clamp01(frame / Math.max(1, def.startup))
  const t = frame - def.startup
  if (t <= def.active) {
    // 下砸的判定时长取决于落地，空中一直保持下刺姿势
    if (id === 'slam' && !grounded) return 1 + Math.min(0.05, t * 0.02)
    return 1 + t / Math.max(1, def.active)
  }
  return 2 + clamp01((t - def.active) / Math.max(1, def.recovery))
}

export function movePose(id: HeroMove, def: MoveDef, frame: number, grounded: boolean): Pose {
  const t = phase(id, def, frame, grounded)
  let from: Key = [0, base]
  for (const key of keys[id]) {
    if (t <= key[0]) return mix(from[1], key[1], (key[2] ?? easeOut)(clamp01((t - from[0]) / (key[0] - from[0]))))
    from = key
  }
  return from[1]
}

const noTrail: ReadonlySet<MoveId> = new Set(['cloud', 'bind', 'clones', 'pillar'])

/** 棍子的轨迹只在挥击阶段显示 */
export const isSwinging = (id: MoveId, def: MoveDef, frame: number) =>
  !noTrail.has(id) && frame > def.startup * 0.7 && frame <= def.startup + Math.min(def.active, 50) + 1
