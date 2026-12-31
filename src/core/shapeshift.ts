import { sweep } from './casting'
import { actBrute, moveBrute } from './form-brute'
import { actSwallow, moveSwallow } from './form-swallow'
import { FORM_FURY, FORM_INTRO, FORM_VEIL, formDefs, knowsForm, type Form, type FormEnd, type FormKind } from './forms'
import type { Facing } from './geometry'
import type { InputFrame } from './input'
import type { MoveId } from './moves'
import { endMove, startMove, unroot } from './player'
import { skillIds, type SkillId } from './skills'
import type { HurtResult, PlayerHit } from './state'
import type { World } from './world'

/** 几种变身共用的规矩：变和变回、计时、伪装、皮囊挨打。各自的打法见 form-*.ts */

/** 按下变身键：没变就变，变了就变回来。直接按是苔石魈，按住下再按是沙燕 */
export function tryShift(w: World, input: InputFrame): boolean {
  const p = w.player
  w.buffer.consume('shift')
  if (w.form) {
    if (w.form.age < FORM_INTRO + 10) return false
    leaveForm(w, 'key')
    return true
  }
  const kind: FormKind = input.held.has('down') ? 'swallow' : 'brute'
  // 练武场里没学会也能变来试试
  if (w.stage.id !== 'dojo' && !knowsForm(w, kind)) {
    w.emit({ type: 'formLocked', kind })
    return false
  }
  if (!w.freeForm && w.hero.fury < FORM_FURY) {
    w.emit({ type: 'formDeny', reason: 'fury' })
    return false
  }
  // 擎天柱已经出手就让它放完
  if (p.move === 'pillar') return false
  if (!w.freeForm) w.hero.fury -= FORM_FURY
  enterForm(w, kind)
  return true
}

function enterForm(w: World, kind: FormKind) {
  const p = w.player
  const def = formDefs[kind]
  endMove(w)
  unroot(w)
  const maxHp = Math.round(w.maxHp * def.skin)
  w.form = { kind, hp: maxHp, maxHp, left: def.frames, age: 0, veil: FORM_VEIL, ambush: false, art: 0, flaps: def.flaps, arc: null }
  Object.assign(p, { dodge: 0, hurt: 0, running: false, jumpRising: false, vx: p.vx * 0.3, invuln: Math.max(p.invuln, FORM_INTRO + 12), airJumpsLeft: 0 })
  w.slow = Math.max(w.slow, FORM_INTRO)
  w.emit({ type: 'transform', kind, x: p.x, y: p.y })
}

/** 变回石猴。石头皮囊是被打破的，碎石会崩开四周 */
function leaveForm(w: World, reason: FormEnd) {
  const { form, player: p } = w
  if (!form) return
  w.form = null
  endMove(w)
  p.hurt = 0
  p.airJumpsLeft = w.airJumps
  p.invuln = Math.max(p.invuln, reason === 'broken' ? 70 : 36)
  w.emit({ type: 'formEnd', kind: form.kind, reason, x: p.x, y: p.y })
  if (reason === 'broken' && formDefs[form.kind].solid) sweep(w, { x: p.x - 170, y: p.y - 170, w: 340, h: 200 }, p.x, { damage: 40, knockX: 7, knockY: -9 }, 'stone3')
}

export function stepForm(w: World) {
  const { form, dive, player: p } = w
  if (!form) return
  form.age++
  if (form.veil > 0) form.veil--
  if (form.art > 0) form.art--
  // 无底洞里只在打架时计时，挑机缘和跳洞不算
  if (!dive || dive.phase === 'fight') form.left--
  // 时间到了也把手里这一招打完
  if (form.left <= 0 && (!p.move || form.left < -90)) leaveForm(w, 'time')
}

/** 每种变身自己的操作和移动，各写在自己的文件里 */
interface Way {
  act: (w: World, form: Form, input: InputFrame, dir: number) => void
  move: (w: World, form: Form, input: InputFrame, dir: number) => void
}
const ways: Record<FormKind, Way> = {
  brute: { act: actBrute, move: moveBrute },
  swallow: { act: actSwallow, move: moveSwallow },
}

/** 变身后的操作：主攻、看家本事、跳 */
export function tryForm(w: World, form: Form, input: InputFrame, dir: number) {
  const refuse = (action: 'dodge' | SkillId, reason: 'dodge' | 'skill') => {
    if (!w.buffer.has(action, 0)) return
    w.buffer.consume(action)
    w.emit({ type: 'formDeny', reason })
  }
  refuse('dodge', 'dodge')
  for (const id of skillIds) if (id !== 'launcher') refuse(id, 'skill')
  ways[form.kind].act(w, form, input, dir)
}

export const moveForm = (w: World, form: Form, input: InputFrame, dir: number) => ways[form.kind].move(w, form, input, dir)

/** 按下看家本事。还在冷却就提示一声，返回能不能放 */
export function tryArt(w: World, form: Form): boolean {
  w.buffer.consume('launcher')
  if (form.art > 0 && !w.freeCast) {
    w.emit({ type: 'formDeny', reason: 'cooldown' })
    return false
  }
  form.art = formDefs[form.kind].artCooldown
  return true
}

export function startFormMove(w: World, form: Form, id: MoveId, dir: number) {
  startMove(w, id, dir)
  // 先动手就露馅，这一下算偷袭
  form.ambush = form.veil > 0
  if (form.veil > 0) reveal(w, form, true)
}

/** 露馅。ambush 表示是自己先动的手 */
function reveal(w: World, form: Form, ambush = false) {
  form.veil = 0
  w.emit({ type: 'reveal', x: w.player.x, y: w.player.y, ambush })
}

/** 伤害先由皮囊扛着，不伤本体。小招打不断动作，重招也只是顿一下 */
export function hurtForm(w: World, form: Form, hit: PlayerHit, dir: Facing): HurtResult {
  const p = w.player
  const kind = formDefs[form.kind]
  const damage = Math.max(1, Math.round(hit.damage * w.tuning.foe.damageScale * (w.stage.power?.damage ?? 1) * (1 - w.stats.guard) * kind.guard))
  if (!w.immortal) form.hp = Math.max(0, form.hp - damage)
  if (form.veil > 0) reveal(w, form)
  const swinging = !!p.move && kind.dogged.includes(p.move)
  const heavy = hit.damage >= kind.sturdy && !swinging
  w.emit({ type: 'skinHit', x: p.x, y: p.y - 60, damage, dir, heavy })
  if (form.hp <= 0) {
    leaveForm(w, 'broken')
    return 'hit'
  }
  p.hitstop = Math.max(p.hitstop, heavy ? 5 : 2)
  p.invuln = heavy ? 34 : 12
  if (heavy) {
    endMove(w)
    p.vx = dir * 3.4
    p.hurt = 12
  }
  return 'hit'
}
