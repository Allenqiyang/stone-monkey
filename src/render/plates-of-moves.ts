import { defaultMoves, type HeroMove } from '../core/moves'
import type { SkillId } from '../core/skills'
import { collage, pictureText, svgUrl, type Bit } from './art'
import { joint, lerp, type V } from './draw'
import { BODY_PIVOT, tailCurve } from './monkey'
import { LINE } from './parts/pen'
import { portraitPart } from './pictures'
import { movePose, type Pose } from './poses'

/** 本事那一页的招式图：像武功秘籍那样，一门本事一幅，石猴的架势就是游戏里出招的那一帧 */

const DEG = 180 / Math.PI
const n = (v: number) => Number(v.toFixed(1))

interface Stand {
  x?: number
  y?: number
  scale?: number
  shout?: boolean
  flip?: 1 | -1
  /** 淡淡的残影，用来画上一个动作 */
  ghost?: boolean
  /** 围巾往后飘多平，0 是垂着，1 是拉直 */
  wind?: number
}

/** 把一个姿势画成静止的石猴。各处关节怎么摆，和 MonkeyPuppet.apply 一致 */
export function monkeyIn(s: Pose, { x = 0, y = 0, scale = 1, shout = false, flip = 1, ghost = false, wind = 0.6 }: Stand = {}): string {
  const hip = { x: s.hipX, y: s.hipY }
  const neck = { x: s.hipX + Math.sin(s.lean) * 27, y: s.hipY - Math.cos(s.lean) * 27 }
  const shoulder = { x: lerp(hip.x, neck.x, 0.8), y: lerp(hip.y, neck.y, 0.8) }
  const staff = (d: number): V => ({ x: s.staffX + Math.cos(s.staffA) * d, y: s.staffY + Math.sin(s.staffA) * d })
  const bone = (key: string, at: V, to: V, dark = false): Bit => ({ key, ...at, rot: Math.atan2(to.y - at.y, to.x - at.x) * DEG, dark })

  const arm = (from: V, target: V, dark = false): Bit[] => {
    const reach = Math.min(1, 37 / Math.max(1, Math.hypot(target.x - from.x, target.y - from.y)))
    const hand = { x: lerp(from.x, target.x, reach), y: lerp(from.y, target.y, reach) }
    const elbow = joint(from, hand, 18.5, 19, 1)
    return [bone('upperArm', from, elbow, dark), bone('forearm', elbow, hand, dark)]
  }
  const leg = (from: V, foot: V, dark = false): Bit[] => {
    const ankle = { x: foot.x, y: foot.y - 6 }
    const knee = joint(from, ankle, 18, 18, -1)
    return [bone('thigh', from, knee, dark), bone('shin', knee, ankle, dark), { key: 'foot', ...ankle, rot: foot.y < -3 ? 26 : 0, dark }]
  }

  const half = s.staffLen / 2
  const grip = staff(9)
  const bits: Bit[] = [
    ...arm({ x: shoulder.x - 3, y: shoulder.y }, staff(-13), true),
    { key: 'flap', x: hip.x - 5, y: hip.y + 1, rot: 16 + wind * 22, dark: true },
    ...leg({ x: hip.x - 4, y: hip.y + 1 }, { x: s.footBx, y: s.footBy }, true),
    ...leg({ x: hip.x + 3, y: hip.y + 1 }, { x: s.footFx, y: s.footFy }),
    { key: 'torso', ...hip, rot: s.lean * DEG },
    { key: 'flap', x: hip.x + 3, y: hip.y + 1, rot: (s.lean * 0.2 + wind * 0.2) * DEG },
    { key: shout ? 'headShout' : 'head', x: neck.x, y: neck.y - 1, rot: s.lean * 0.45 * DEG },
    { key: 'shaft', ...staff(-half + 8), rot: s.staffA * DEG, sx: (s.staffLen - 16) / 20 },
    { key: 'hoop', ...staff(half - 6), rot: s.staffA * DEG },
    { key: 'hoop', ...staff(-half + 6), rot: s.staffA * DEG + 180 },
    ...arm({ x: shoulder.x + 1, y: shoulder.y }, { x: lerp(grip.x, s.handX, s.free), y: lerp(grip.y, s.handY, s.free) }),
  ]

  const tail = tailCurve(hip, wind * 5, 0, 20)
  const run = (points: V[]) => `M${points.map((q) => `${n(q.x)},${n(q.y)}`).join(' L')}`
  const stroke = (d: string, color: string, width: number) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`
  // 围巾：从颈后往后飘的两条
  const scarf = [[0, 1], [7, 0.74]].map(([drop, k]) => {
    const [a, b] = [neck.x - 5, neck.y + 1]
    return `M${n(a)},${n(b)} C${n(a - 20 * k)},${n(b - 6 + drop)} ${n(a - 34 * k)},${n(b + 16 - wind * 20 + drop)} ${n(a - 62 * k)},${n(b + 26 - wind * 30 + drop * 1.6)}`
  })
  const turn = Math.cos(s.turn)
  const width = Math.sign(turn || 1) * Math.max(0.22, Math.abs(turn))
  return `<g transform="translate(${n(x)} ${n(y)}) scale(${n(scale * flip * 100) / 100} ${scale}) translate(0 ${BODY_PIVOT}) rotate(${n(s.spin * DEG)}) scale(${n(width * 100) / 100} 1) translate(0 ${-BODY_PIVOT})"${ghost ? ' filter="url(#ghost)"' : ''}>
    ${stroke(run(tail), LINE, 9.6)}${stroke(run(tail), '#7c8a98', 6)}${stroke(run(tail.slice(7)), '#ffc04d', 5.4)}
    ${scarf.map((d) => stroke(d, LINE, 9.4) + stroke(d, '#d8402e', 6.2)).join('')}${stroke(scarf[0], '#ff8462', 1.8)}
    ${collage(bits).body}</g>`
}

/** 某一招第几帧的架势 */
const still = (id: HeroMove, frame: number, at: Stand = {}, grounded = true) => monkeyIn(movePose(id, defaultMoves[id], frame, grounded), at)

/** 挨打的妖怪，歪着身子飞出去。y 是脚底 */
const foe = (kind: 'shroom' | 'jar' | 'brute', x: number, y: number, rot = 0, scale = 0.8, ghost = false) =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${scale})"${ghost ? ' filter="url(#ghost)"' : ''}>${portraitPart(kind).body}</g>`

/** 一笔带飞白的棍影：外缘朱红，里头一道金 */
const arc = (d: string, color = '#c8402c', alpha = 0.85) => `<path d="${d}" fill="${color}" fill-opacity="${alpha}"/>`
const dash = (d: string, color = '#2b2018', width = 2.6, alpha = 0.6) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-opacity="${alpha}"/>`
/** 打中的那一下：八角的星 */
const spark = (x: number, y: number, r: number) =>
  `<path transform="translate(${x} ${y})" d="M${Array.from({ length: 16 }, (_, i) => `${n(Math.cos((i * Math.PI) / 8) * (i % 2 ? r * 0.42 : r))},${n(Math.sin((i * Math.PI) / 8) * (i % 2 ? r * 0.42 : r))}`).join(' L')}Z" fill="#ffd968" stroke="#c8402c" stroke-width="2"/>`
/** 地上的裂纹 */
const cracks = (x: number, k = 1) =>
  dash(`M${x},0 l${-30 * k},7 l${-16 * k},-3 l${-20 * k},8 M${x},0 l${26 * k},8 l${20 * k},-4 l${22 * k},7 M${x - 6},2 l${-8 * k},12 M${x + 8},2 l${12 * k},13`, '#2b2018', 3, 0.85) +
  [-1, 1].map((side) => `<path d="M${x + side * 26 * k},-4 l${side * 7},-12 l${side * 8},9Z M${x + side * 48 * k},-8 l${side * 5},-9 l${side * 7},8Z" fill="#b3a288" stroke="${LINE}" stroke-width="1.6"/>`).join('')

const W = 420
const H = 178
/** 脚下的地离画的底边多高 */
const FLOOR = 30

const scenes: Record<SkillId, () => string> = {
  launcher: () => `${still('launcher', 5, { x: -64, ghost: true })}${arc('M-6,2 C96,-6 112,-104 18,-152 C78,-104 66,-30 -6,2Z')}${arc('M10,-8 C78,-28 84,-96 26,-140 C62,-98 58,-40 10,-8Z', '#ffd968', 0.9)}
    ${foe('shroom', 92, 0, 0, 0.74, true)}${dash('M84,-60 C88,-80 92,-88 98,-98 M108,-56 C110,-72 112,-82 114,-92')}${foe('shroom', 122, -92, 38, 0.78)}${spark(88, -70, 15)}${still('launcher', 9, { shout: true, x: -34 })}`,
  chase: () => `<circle cx="-112" cy="-104" r="34" fill="#fbe9b8" stroke="#c79a4b" stroke-width="2"/>
    ${still('chase', 17, { x: -70, y: -44, ghost: true }, false)}${foe('shroom', 14, -94, -34, 0.6, true)}
    ${arc('M-34,-144 C60,-146 92,-86 66,-34 C62,-88 30,-122 -34,-144Z', '#3f77a8')}${arc('M-14,-136 C52,-126 74,-86 62,-44 C52,-86 26,-114 -14,-136Z', '#cfeaf6', 0.95)}
    ${dash('M72,-96 L78,-46 M92,-100 L96,-52 M112,-92 L114,-56')}${foe('shroom', 104, -46, 168, 0.72)}${cracks(104, 1.05)}${still('chase', 36, { x: -18, y: -62, scale: 0.88, shout: true }, false)}`,
  whirl: () => `<g fill="none" stroke-linecap="round">${[[132, 26, '#c8402c', 9], [112, 20, '#f08a2c', 6], [92, 15, '#ffd968', 5]].map(([rx, ry, color, w], i) => `<ellipse cx="0" cy="-46" rx="${rx}" ry="${ry}" stroke="${color}" stroke-width="${w}" stroke-opacity=".88" stroke-dasharray="${150 - i * 20} ${44 + i * 12}" transform="rotate(${i * 4 - 5} 0 -46)"/>`).join('')}</g>
    ${foe('shroom', -132, -8, -24, 0.62)}${foe('jar', 138, -10, 22, 0.58)}${dash('M-172,-60 C-150,-74 -128,-76 -108,-72 M176,-64 C156,-78 132,-80 112,-74')}${still('whirl', 48, { shout: true })}
    ${[[-66, -84], [70, -20], [-30, -12], [44, -92]].map(([x, y]) => `<path transform="translate(${x} ${y})" d="M0,8 C-8,2 -4,-6 0,-14 C4,-8 9,0 0,8Z" fill="#ffb347" stroke="#c8402c" stroke-width="2"/>`).join('')}`,
  cleave: () => `${still('cleave', 38, { x: -86, ghost: true })}
    ${arc('M-124,-150 C10,-196 116,-110 122,-10 C92,-100 0,-154 -124,-150Z')}${arc('M-84,-148 C10,-172 98,-102 112,-24 C80,-100 0,-140 -84,-148Z', '#ffd968', 0.9)}
    ${cracks(118, 1.15)}${foe('brute', 158, -30, 24, 0.62)}${spark(140, -16, 22)}${still('cleave', 47, { x: -50, shout: true })}`,
  cloud: () => `${dash('M-190,-70 L-104,-70 M-178,-44 L-112,-44 M-196,-20 L-92,-20 M-150,-96 L-90,-96', '#3f77a8', 3.4, 0.7)}${still('cloud', 5, { x: -92, y: -28, ghost: true, wind: 1 })}
    ${foe('shroom', 134, 0, 16, 0.7)}${spark(96, -44, 14)}${collage([{ key: 'cloud', x: 4, y: -14, sx: 1.5, sy: 1.3 }]).body}${still('cloud', 11, { x: 0, y: -22, shout: true, wind: 1 })}`,
  clones: () => `${[[-104, 0.8], [-22, 0.88], [66, 0.96]].map(([x, s]) => `<g opacity="${s - 0.2}">${still('thrust', 9, { x: x + 14, scale: s * 0.82, wind: 1 })}</g>`).join('')}
    ${[[-128, -84], [-136, -104], [-112, -112], [-96, -92], [-118, -70]].map(([x, y]) => `<path d="M${x},${y} q6,-8 14,-7" fill="none" stroke="#c98a1b" stroke-width="2.6"/>`).join('')}${still('clones', 11, { x: -164, shout: true })}${dash('M92,-20 L156,-20 M100,-64 L164,-64', '#c98a1b', 3, 0.7)}`,
  bind: () => `<g fill="none" stroke="#c98a1b"><circle cx="100" cy="-52" r="66" stroke-width="4"/><circle cx="100" cy="-52" r="55" stroke-width="1.8" stroke-dasharray="9 6"/><circle cx="100" cy="-52" r="76" stroke-width="1.4" stroke-opacity=".6"/></g>
    ${foe('jar', 100, 0, 0, 0.9)}<path d="M80,-112 h40 M100,-112 v34 M82,-92 q18,18 36,0" fill="none" stroke="#c8402c" stroke-width="6"/>${dash('M-34,-64 L10,-60 M-30,-52 L16,-52 M-34,-40 L10,-44', '#c98a1b', 3.4, 0.85)}${still('bind', 13, { x: -92, shout: true })}`,
  pillar: () => `${[-46, -30, 30, 46].map((dx) => dash(`M${100 + dx},-172 V-${96 + Math.abs(dx)}`, '#c98a1b', 3, 0.75)).join('')}${collage([{ key: 'pillar', x: 100, y: 4, sx: 0.86, sy: 0.44 }]).body}${cracks(100, 1.3)}
    <ellipse cx="100" cy="0" rx="104" ry="13" fill="none" stroke="#ffd968" stroke-width="5"/>${foe('shroom', 24, -40, -34, 0.56)}${foe('jar', 170, -44, 40, 0.5)}${still('pillar', 26, { x: -82, shout: true })}`,
}

const plate = (id: SkillId) => `<defs>
    <filter id="ghost" color-interpolation-filters="sRGB"><feColorMatrix values=".26 .26 .26 0 .12 .24 .24 .24 0 .1 .22 .22 .22 0 .08 0 0 0 .34 0"/></filter>
    <linearGradient id="silk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8ecc9"/><stop offset=".7" stop-color="#f1dfb0"/><stop offset="1" stop-color="#e2c98f"/></linearGradient>
  </defs>
  <rect x="${-W / 2}" y="${FLOOR - H}" width="${W}" height="${H}" fill="url(#silk)"/>
  <path d="M-210,-22 C-176,-70 -150,-84 -128,-52 C-100,-96 -74,-104 -50,-58 C-24,-84 -4,-76 18,-44 C44,-92 76,-110 104,-60 C130,-92 160,-84 210,-30 L210,2 L-210,2Z" fill="#6b8f8c" fill-opacity=".17"/>
  <path d="M-210,2 C-140,-5 -60,5 10,0 C80,-4 150,5 210,0 L210,${FLOOR} L-210,${FLOOR}Z" fill="#a98a5c" fill-opacity=".42"/>
  <path d="M-210,2 C-140,-5 -60,5 10,0 C80,-4 150,5 210,0" fill="none" stroke="#2b2018" stroke-width="2.6" stroke-opacity=".7"/>
  ${scenes[id]()}`

export const plateText = (id: SkillId) => pictureText({ box: [-W / 2, FLOOR - H, W, H], body: plate(id) }, 2)

const cache = new Map<SkillId, string>()
export function plateUrl(id: SkillId) {
  if (!cache.has(id)) cache.set(id, svgUrl(plateText(id)))
  return cache.get(id)!
}
