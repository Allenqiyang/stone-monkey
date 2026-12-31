/**
 * 布景共用的画法。布景自己带光影，右上迎光，左下背阴。
 * 描边用深紫，比角色的黑边软，站在前面的角色才跳得出来
 */
export const EDGE = '#2a1f45'
/** 迎光的亮边：落日、朝阳或火光，和月光 */
export const SUN = '#ffd3a1'
export const MOON = '#d5dcff'
/** 布景离镜头有固定距离，贴图不用像角色那么细 */
export const DETAIL = 3

export const r1 = (v: number) => Math.round(v * 10) / 10
export const q = (x: number, y: number) => `${r1(x)},${r1(y)}`
/** 固定的随机数，每次打开都长一个样 */
export const roll = (seed: number) => {
  const v = Math.sin(seed * 91.7 + 13.1) * 43758.5
  return v - Math.floor(v)
}
export const span = (seed: number, low: number, high: number) => low + roll(seed) * (high - low)

export type Hue = [lit: string, mid: string, dark: string]
export type Pt = [x: number, y: number]
/** 枝干中线上的一点，带着那里的半宽 */
export type Joint = [x: number, y: number, half: number]

export const gradient = (id: string, stops: [number, string][], attrs = 'x1="0" y1="0" x2="0" y2="1"') =>
  `<linearGradient id="${id}" ${attrs}>${stops.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('')}</linearGradient>`
export const across = 'x1="0" y1="0" x2="1" y2="0"'
export const hueDown = (id: string, [lit, mid, dark]: Hue) => gradient(id, [[0, lit], [0.5, mid], [1, dark]])
export const hueAcross = (id: string, [lit, mid, dark]: Hue) => gradient(id, [[0, dark], [0.5, mid], [1, lit]], across)
/** 往外淡开的光晕 */
export const aura = (id: string, color: string, strength = 0.6) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${strength}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`

export const mossDef = gradient('sceneMoss', [[0, '#a2d68e'], [0.5, '#458c70'], [1, '#22505a']])
export const rockDef = gradient('sceneRock', [[0, '#a99bb0'], [0.5, '#6f6586'], [1, '#3a3354']])

/** 带描边的一块 */
export const slab = (d: string, fill: string, width = 1.6, edge = EDGE) => `<path d="${d}" fill="${fill.startsWith('#') ? fill : `url(#${fill})`}" stroke="${edge}" stroke-width="${width}"/>`
export const wash = (d: string, color: string, opacity: number) => `<path d="${d}" fill="${color}" opacity="${opacity}"/>`
export const ink = (d: string, color: string, width: number, opacity = 1) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`
export const poly = (points: Pt[]) => `M${points.map(([x, y]) => q(x, y)).join('L')}Z`
export const box = (x: number, y: number, w: number, h: number) => `M${q(x, y)}h${r1(w)}v${r1(h)}h${r1(-w)}Z`

/** 顺着一串点画平滑的曲线 */
export function flow(points: Pt[], open = true) {
  let d = open ? `M${q(...points[0])}` : ''
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, e] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]]
    d += `C${q(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6)} ${q(c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6)} ${q(c[0], c[1])}`
  }
  return d
}

/** 中线往迎光一侧挪 k 个半宽。哪边迎光按整根枝的走向定一次，中途不翻面 */
function lean(joints: Joint[], k: number): Pt[] {
  const [first, last] = [joints[0], joints[joints.length - 1]]
  const to = -(last[1] - first[1]) * 0.8 - (last[0] - first[0]) * 0.6 < 0 ? -1 : 1
  return joints.map(([x, y, half], i) => {
    const [a, b] = [joints[Math.max(0, i - 1)], joints[Math.min(joints.length - 1, i + 1)]]
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const n = Math.hypot(dx, dy) || 1
    const [nx, ny] = [-dy / n, dx / n]
    return [x + nx * to * half * k, y + ny * to * half * k]
  })
}

const ribbon = (joints: Joint[], from: number, to: number) => {
  const [a, b] = [lean(joints, from), lean(joints, to).reverse()]
  return `${flow(a)}L${q(...b[0])}${flow(b, false)}Z`
}

/** 一段有粗细的枝干或树根：圆滚滚的，带木纹 */
export function limb(joints: Joint[], [lit, mid, dark]: Hue, width = 1.7, edge = EDGE) {
  const grain = [-0.55, -0.1, 0.35].map((k) => ink(flow(lean(joints.slice(0, -1).map(([x, y, h], i): Joint => [x, y, h * (0.86 + roll(i + k * 9) * 0.24)]), k)), dark, 1.2, 0.55)).join('')
  return slab(ribbon(joints, -1, 1), mid, width, edge) + wash(ribbon(joints, -0.98, -0.3), dark, 0.62) + wash(ribbon(joints, 0.42, 0.94), lit, 0.62) + (joints.length > 2 ? grain : '')
}

/** 一团团的树冠：先描出整片的边，再往上叠明暗和碎叶 */
export function canopy(id: string, puffs: [x: number, y: number, r: number][], [lit, mid, dark]: Hue, seed: number, rim: string, edge = EDGE) {
  const top = Math.min(...puffs.map(([, y, r]) => y - r))
  const bottom = Math.max(...puffs.map(([, y, r]) => y + r))
  const balls = (dx: number, dy: number, k: number) => puffs.map(([x, y, r]) => `<circle cx="${r1(x + dx)}" cy="${r1(y + dy)}" r="${r1(r * k)}"/>`).join('')
  const dabs = puffs.flatMap(([x, y, r], i) => Array.from({ length: Math.round(r * 0.72) }, (_, k) => {
    // 按黄金角一圈圈往外撒，才不会扎堆
    const [a, d] = [k * 2.4 + i * 1.3 + roll(seed + k) * 0.7, Math.sqrt((k + 0.5) / (r * 0.72)) * r * 0.94]
    const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d]
    const bright = (Math.cos(a) * 0.6 - Math.sin(a) * 0.8) * (d / r)
    const size = span(seed + k * 7 + i, 2.6, 5.4)
    const turn = Math.round(roll(seed + k * 5) * 180)
    return `<ellipse cx="${r1(px)}" cy="${r1(py)}" rx="${r1(size)}" ry="${r1(size * 0.52)}" transform="rotate(${turn} ${r1(px)} ${r1(py)})" fill="${bright > 0.12 ? lit : dark}" opacity="${bright > 0.12 ? 0.62 : 0.34}"/>`
  })).join('')
  // 每一团右上角的亮弧和左下角的暗弧，把体积分出来
  const arcs = puffs.map(([x, y, r]) =>
    ink(`M${q(x - r * 0.1, y - r * 0.93)}A${r1(r * 0.94)},${r1(r * 0.94)} 0 0 1 ${q(x + r * 0.93, y + r * 0.1)}`, rim, 2, 0.42)
    + ink(`M${q(x - r * 0.9, y + r * 0.1)}A${r1(r * 0.9)},${r1(r * 0.9)} 0 0 0 ${q(x + r * 0.3, y + r * 0.86)}`, dark, 3.2, 0.42)).join('')
  return `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${r1(top)}" x2="0" y2="${r1(bottom)}"><stop offset="0" stop-color="${lit}"/><stop offset=".42" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>
    <g stroke="${edge}" stroke-width="3.4" fill="${edge}">${balls(0, 0, 1)}</g><g fill="url(#${id})">${balls(0, 0, 1)}</g>${arcs}${dabs}`
}

/** 一蓬蕨：几条弯下去的长叶，两边排着小羽片 */
export function fern(x: number, y: number, size: number, seed: number, light: string, dark: string): string {
  let out = ''
  for (let i = 0; i < 6; i++) {
    const u = i / 2.5 - 1
    const reach = u * size * 1.05
    const tall = size * (1.05 - Math.abs(u) * 0.5) * (0.85 + roll(seed + i) * 0.3)
    const at = (t: number): Pt => [x + reach * t * (0.5 + t * 0.5), y - tall * Math.sin(t * 2.05)]
    let leaf = ''
    for (let k = 2; k <= 11; k++) {
      const t = k / 12
      const [ax, ay] = at(t)
      const [bx, by] = at(t + 0.05)
      const len = size * 0.24 * Math.sin(Math.min(1, t * 1.25) * Math.PI) + 1.6
      const [nx, ny] = [(by - ay), -(bx - ax)]
      const n = Math.hypot(nx, ny) || 1
      for (const dir of [-1, 1]) {
        const [tx, ty] = [ax + (nx / n) * len * dir + (bx - ax) * 1.6, ay + (ny / n) * len * dir + (by - ay) * 1.6]
        leaf += `M${q(ax, ay)} Q${q((ax + tx) / 2 + (bx - ax), (ay + ty) / 2 + (by - ay))} ${q(tx, ty)} Q${q((ax + tx) / 2 - (bx - ax) * 0.6, (ay + ty) / 2 - (by - ay) * 0.6)} ${q(ax, ay)}Z`
      }
    }
    const [mx, my] = at(0.55)
    out += ink(`M${x},${y} Q${q(mx, my - tall * 0.1)} ${q(...at(1))}`, dark, 1.6) + `<path d="${leaf}" fill="${u > 0.1 ? light : dark}"/>`
  }
  return out
}

/** 脚下的一堆苔或落叶 */
export const mound = (x: number, w: number, h: number, fill = 'sceneMoss') =>
  slab(`M${x - w},6 C${q(x - w * 0.9, -h * 0.7)} ${q(x - w * 0.5, -h * 0.7)} ${q(x - w * 0.35, -h * 0.8)} C${q(x - w * 0.1, -h * 1.25)} ${q(x + w * 0.3, -h * 1.1)} ${q(x + w * 0.42, -h * 0.7)} C${q(x + w * 0.7, -h * 0.75)} ${q(x + w * 0.92, -h * 0.4)} ${x + w},6Z`, fill, 1.4)
