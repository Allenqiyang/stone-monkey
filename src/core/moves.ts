import type { SkillId } from './skills'

/** 变身之后用的招式，姿势由妖怪的骨骼来摆 */
export type StoneMove = 'stone1' | 'stone2' | 'stone3' | 'stoneDrop' | 'stoneRush'
export type WingMove = 'wing1' | 'wing2' | 'wingSnip' | 'wingSkim' | 'wingGale'
export type FormMove = StoneMove | WingMove
/** 苔石魈的招，每一下都重 */
export const isStoneMove = (id: MoveId): id is StoneMove => id.startsWith('stone')
export const isFormMove = (id: MoveId): id is FormMove => isStoneMove(id) || id.startsWith('wing')
/** 石猴自己的招式 */
export type HeroMove = 'light1' | 'light2' | 'light3' | 'light4' | 'light5' | 'thrust' | 'air1' | 'air2' | 'air3' | 'slam' | SkillId
export type MoveId = HeroMove | FormMove

export interface Hitbox {
  /** 相对脚底、面朝右时的左上角。y 向下为正，所以身体在负值区 */
  x: number
  y: number
  w: number
  h: number
}

/** 一次命中的效果 */
export interface HitSpec {
  damage: number
  hitstop: number
  hitstun: number
  /** 对地面目标的击退。y 为负表示挑飞 */
  knockX: number
  knockY: number
  /** 对浮空目标的击退 */
  airKnockX: number
  airKnockY: number
  shake: number
}

export interface MoveDef extends HitSpec {
  name: string
  startup: number
  active: number
  recovery: number
  /** 从第几帧起可以取消到下一招 */
  cancelFrom: number
  /** 对同一目标最多命中几次，0 表示本体不造成伤害 */
  hits: number
  /** 多段命中的间隔帧 */
  hitGap: number
  /** 收尾的那一下从第几帧起才打得出来，之前都是中间几下。0 表示打满次数就收尾 */
  finishAt: number
  /** 非最后一段的伤害与停顿 */
  tickDamage: number
  tickStop: number
  /** 出招位移：第 lungeAt 帧获得的前冲速度 */
  lungeAt: number
  lunge: number
  /** 空中命中时自己获得的上升速度，用来滞空追击 */
  selfLift: number
  hitbox: Hitbox
}

const move = (name: string, d: Partial<MoveDef> & Pick<MoveDef, 'startup' | 'active' | 'recovery' | 'cancelFrom' | 'hitbox'>): MoveDef => ({
  name,
  damage: 0, hitstop: 5, hitstun: 22, hits: 1, hitGap: 4, finishAt: 0, tickDamage: 0, tickStop: 0,
  knockX: 2.4, knockY: 0, airKnockX: 2, airKnockY: -5,
  lungeAt: 0, lunge: 0, selfLift: 0, shake: 2,
  ...d,
})

export const defaultMoves: Record<MoveId, MoveDef> = {
  light1: move('普攻一 · 劈山', {
    startup: 5, active: 3, recovery: 13, cancelFrom: 13, damage: 12,
    lungeAt: 3, lunge: 3.4, knockX: 2.9, airKnockY: -4.6,
    hitbox: { x: 4, y: -92, w: 92, h: 88 },
  }),
  light2: move('普攻二 · 撩月', {
    startup: 4, active: 3, recovery: 14, cancelFrom: 13, damage: 15,
    lungeAt: 2, lunge: 3.8, knockX: 3.1, shake: 2.5,
    hitbox: { x: 2, y: -104, w: 94, h: 98 },
  }),
  light3: move('普攻三 · 回身扫', {
    startup: 6, active: 6, recovery: 14, cancelFrom: 18, damage: 14, hits: 2, hitGap: 3, tickDamage: 8, tickStop: 3,
    lungeAt: 4, lunge: 4.6, hitstop: 5, hitstun: 24, knockX: 3.6, shake: 3,
    hitbox: { x: -58, y: -78, w: 158, h: 64 },
  }),
  light4: move('普攻四 · 连环戳', {
    // 最后一戳推得远些，给如意砸的大步前冲留出地方；硬直也要撑到砸下来
    startup: 5, active: 12, recovery: 13, cancelFrom: 23, damage: 14, hits: 3, hitGap: 4, tickDamage: 7, tickStop: 2,
    lungeAt: 4, lunge: 3.2, hitstop: 5, hitstun: 30, knockX: 4.5, shake: 2.5,
    hitbox: { x: 8, y: -74, w: 126, h: 46 },
  }),
  light5: move('普攻五 · 如意砸', {
    startup: 13, active: 4, recovery: 23, cancelFrom: 32, damage: 34,
    lungeAt: 5, lunge: 6.4, hitstop: 11, hitstun: 40, shake: 8,
    knockX: 7, knockY: -9, airKnockX: 7, airKnockY: 10,
    hitbox: { x: -6, y: -150, w: 176, h: 154 },
  }),
  thrust: move('奔跑 · 突刺', {
    // 前冲速度在 lungeAt 那一帧给足，之后按 THRUST_DRAG 逐渐停下
    startup: 5, active: 12, recovery: 15, cancelFrom: 23, damage: 30,
    lungeAt: 5, lunge: 15, hitstop: 8, hitstun: 38, shake: 6,
    knockX: 9.5, knockY: -4.5, airKnockX: 9, airKnockY: -4,
    hitbox: { x: -6, y: -80, w: 184, h: 58 },
  }),
  air1: move('空中一 · 横扫', {
    startup: 4, active: 3, recovery: 12, cancelFrom: 9, damage: 11, hitstun: 28,
    airKnockX: 1.6, selfLift: 3.6,
    hitbox: { x: -4, y: -92, w: 100, h: 88 },
  }),
  air2: move('空中二 · 翻身劈', {
    startup: 5, active: 4, recovery: 13, cancelFrom: 11, damage: 14, hitstop: 6, hitstun: 30,
    knockX: 3.2, airKnockX: 1.8, airKnockY: -5.6, selfLift: 4, shake: 3,
    hitbox: { x: -8, y: -108, w: 106, h: 112 },
  }),
  air3: move('空中三 · 风轮', {
    startup: 5, active: 12, recovery: 13, cancelFrom: 20, damage: 16, hits: 3, hitGap: 4, tickDamage: 7, tickStop: 2,
    hitstop: 8, hitstun: 36, knockX: 8, knockY: -4, airKnockX: 9.5, airKnockY: -3, selfLift: 3, shake: 5,
    hitbox: { x: -60, y: -108, w: 142, h: 128 },
  }),
  slam: move('空中下砸 · 坠石', {
    // active 只是上限：落地会立刻结束判定，进入后摇
    startup: 7, active: 60, recovery: 16, cancelFrom: 999, damage: 26,
    hitstop: 9, hitstun: 38, knockX: 3, knockY: -7, airKnockX: 2, airKnockY: 13, shake: 7,
    hitbox: { x: -28, y: -50, w: 66, h: 82 },
  }),
  launcher: move('技能 · 挑山', {
    startup: 7, active: 4, recovery: 19, cancelFrom: 16, damage: 20,
    // 挑到两百多高，够跳上去接一套，也够赶月追着打
    lungeAt: 5, lunge: 3, hitstop: 8, hitstun: 56, shake: 5,
    knockX: 1.2, knockY: -15, airKnockX: 1.2, airKnockY: -11.5,
    hitbox: { x: -4, y: -140, w: 92, h: 138 },
  }),
  chase: move('技能 · 赶月', {
    // 五下连打之后顿一顿，抡圆了再砸。往下的速度要够大，落地才弹得起来
    startup: 6, active: 33, recovery: 13, cancelFrom: 42, damage: 36, hits: 6, hitGap: 5, finishAt: 36, tickDamage: 8, tickStop: 2,
    hitstop: 11, hitstun: 46, shake: 7,
    knockX: 4, airKnockX: 2.5, airKnockY: 17,
    hitbox: { x: -16, y: -122, w: 142, h: 150 },
  }),
  whirl: move('技能 · 风火棍', {
    startup: 6, active: 42, recovery: 14, cancelFrom: 52, damage: 24, hits: 8, hitGap: 5, tickDamage: 8, tickStop: 1,
    hitstop: 9, hitstun: 40, shake: 6,
    knockX: 9, knockY: -7, airKnockX: 9, airKnockY: -6,
    hitbox: { x: -96, y: -92, w: 192, h: 90 },
  }),
  clones: move('技能 · 身外身', {
    startup: 12, active: 6, recovery: 14, cancelFrom: 20, damage: 16, hits: 0,
    hitstop: 4, hitstun: 30, knockX: 4.5, knockY: -3, airKnockX: 4, airKnockY: -4.5, shake: 3,
    hitbox: { x: -10, y: -84, w: 86, h: 80 },
  }),
  cloud: move('技能 · 筋斗云', {
    startup: 3, active: 13, recovery: 7, cancelFrom: 15, damage: 18,
    hitstop: 3, hitstun: 30, knockX: 2, knockY: -5, airKnockX: 2, airKnockY: -5, shake: 3,
    hitbox: { x: -40, y: -84, w: 86, h: 88 },
  }),
  cleave: move('技能 · 撼岳', {
    startup: 46, active: 5, recovery: 26, cancelFrom: 66, damage: 100,
    lungeAt: 47, lunge: 6, hitstop: 15, hitstun: 56, shake: 13,
    knockX: 7, knockY: -11, airKnockX: 6, airKnockY: 14,
    hitbox: { x: -20, y: -170, w: 226, h: 174 },
  }),
  bind: move('技能 · 定身法', {
    startup: 10, active: 3, recovery: 14, cancelFrom: 16, hits: 0, shake: 3,
    hitbox: { x: -240, y: -210, w: 480, h: 230 },
  }),
  pillar: move('绝技 · 擎天柱', {
    startup: 16, active: 6, recovery: 26, cancelFrom: 34, damage: 120, hits: 0,
    hitstop: 15, hitstun: 60, knockX: 6, knockY: -15, airKnockX: 6, airKnockY: -13, shake: 15,
    hitbox: { x: -95, y: -420, w: 190, h: 424 },
  }),
  // ---- 变身苔石魈。比它自己出手快得多，但仍然是一下是一下的重 ----
  // 前两拳把人拢在身前，震地把人原地掀起来，都不往远处推，不然石头腿追不上
  stone1: move('石魈一 · 抡拳', {
    startup: 9, active: 4, recovery: 17, cancelFrom: 18, damage: 44,
    lungeAt: 7, lunge: 6, hitstop: 8, hitstun: 34, shake: 5,
    knockX: 2.2, airKnockX: 2, airKnockY: -6,
    hitbox: { x: -10, y: -112, w: 138, h: 104 },
  }),
  stone2: move('石魈二 · 劈拳', {
    startup: 10, active: 4, recovery: 19, cancelFrom: 20, damage: 54,
    lungeAt: 8, lunge: 6.5, hitstop: 9, hitstun: 40, shake: 6,
    knockX: 1.8, knockY: -5, airKnockX: 1.8, airKnockY: -6,
    hitbox: { x: -10, y: -134, w: 144, h: 132 },
  }),
  stone3: move('石魈三 · 震地', {
    startup: 17, active: 5, recovery: 25, cancelFrom: 37, damage: 84,
    lungeAt: 12, lunge: 6.5, hitstop: 14, hitstun: 54, shake: 13,
    knockX: 4, knockY: -13, airKnockX: 3.5, airKnockY: -9,
    hitbox: { x: -30, y: -132, w: 182, h: 136 },
  }),
  stoneDrop: move('石魈 · 坠山', {
    // 和坠石一样，active 只是上限，落地就进后摇
    startup: 8, active: 60, recovery: 22, cancelFrom: 999, damage: 64,
    hitstop: 11, hitstun: 44, shake: 9, knockX: 3, knockY: -10, airKnockX: 2.5, airKnockY: 13,
    hitbox: { x: -52, y: -74, w: 104, h: 88 },
  }),
  stoneRush: move('石魈 · 蛮冲', {
    startup: 11, active: 44, recovery: 17, cancelFrom: 64, damage: 52,
    hitstop: 7, hitstun: 46, shake: 7, knockX: 11, knockY: -9, airKnockX: 11, airKnockY: -7,
    hitbox: { x: -16, y: -108, w: 88, h: 106 },
  }),
  // ---- 变身沙燕。单下都轻，靠掠地一扫一片 ----
  wing1: move('沙燕一 · 啄', {
    startup: 5, active: 3, recovery: 11, cancelFrom: 11, damage: 18,
    lungeAt: 4, lunge: 5, hitstun: 24,
    hitbox: { x: -6, y: -52, w: 84, h: 56 },
  }),
  wing2: move('沙燕二 · 剪', {
    startup: 6, active: 4, recovery: 14, cancelFrom: 16, damage: 26,
    lungeAt: 5, lunge: 4, hitstop: 6, hitstun: 32, knockX: 2, knockY: -9, airKnockY: -7,
    hitbox: { x: -40, y: -70, w: 120, h: 74 },
  }),
  wingSnip: move('沙燕 · 剪尾', {
    // 停在半空原地剪，够得着悬着的妖怪和拔河的线轴
    startup: 4, active: 4, recovery: 9, cancelFrom: 11, damage: 15, selfLift: 3.4,
    hitstop: 4, hitstun: 26, knockX: 1.5, airKnockX: 1, airKnockY: -5,
    hitbox: { x: -30, y: -72, w: 104, h: 84 },
  }),
  wingSkim: move('沙燕 · 掠地', {
    startup: 5, active: 28, recovery: 5, cancelFrom: 33, damage: 42,
    hitstop: 3, hitstun: 34, shake: 4, knockX: 1.5, knockY: -8, airKnockX: 1.5, airKnockY: -7,
    hitbox: { x: -34, y: -58, w: 78, h: 62 },
  }),
  wingGale: move('沙燕 · 剪风', {
    startup: 7, active: 14, recovery: 10, cancelFrom: 24, damage: 46,
    hitstop: 4, hitstun: 50, shake: 7, knockX: 3, knockY: -12, airKnockX: 3, airKnockY: -9,
    hitbox: { x: -40, y: -80, w: 110, h: 84 },
  }),
}

export const cloneMoves = (): Record<MoveId, MoveDef> => structuredClone(defaultMoves)

/** 如意砸前冲时，离敌人的身子多近就停下 */
export const SMASH_GAP = 26
/** 突刺每帧保留多少速度，越大滑得越远 */
export const THRUST_DRAG = 0.88
/** 筋斗云每帧冲多远 */
export const CLOUD_SPEED = 19

/** 地面与空中的普攻链 */
export const lightChain: Partial<Record<MoveId, MoveId>> = {
  light1: 'light2',
  light2: 'light3',
  light3: 'light4',
  light4: 'light5',
  // 突刺收势时顺手接上撩月
  thrust: 'light2',
  air1: 'air2',
  air2: 'air3',
}

export const totalFrames = (m: MoveDef) => m.startup + m.active + m.recovery
export const isActive = (m: MoveDef, frame: number) =>
  frame > m.startup && frame <= m.startup + m.active
