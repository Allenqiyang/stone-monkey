import { box, EDGE, hueDown, ink, MOON, poly, q, r1, roll, slab, wash, type Hue, type Pt } from './scenic'

/**
 * 沉灯古渡的房子、楼船和水榭共用的画法：瓦顶、花窗、板壁和灯。
 * 天光从右上来，是冷的；灯火从里往外透，是暖的
 */
export const TILE: Hue = ['#9fb4d2', '#50648c', '#232c4c']
export const WOOD: Hue = ['#c79a7c', '#7a5450', '#33223a']
export const PLASTER: Hue = ['#eef2f8', '#b4c0d6', '#66739a']
export const RED: Hue = ['#f08a6c', '#b8413c', '#561c34']
export const WARM = '#ffc470'

export interface Eaves {
  /** 屋檐的中点，以及屋脊、屋檐的半宽和坡高 */
  x: number
  y: number
  top: number
  foot: number
  high: number
  /** 檐角翘起多高 */
  lift?: number
  hue?: Hue
  seed?: number
  /** 不画屋脊，上面还要接一层 */
  bare?: boolean
}

/** 一面瓦顶：坡面往里凹，瓦垄一道道往下，檐口一排滴水，两头翘起 */
export function tiled(id: string, { x, y, top, foot, high, lift = 12, hue = TILE, seed = 1, bare }: Eaves) {
  const [lit, , dark] = hue
  // u 是左右，t 是从屋脊往下
  const at = (u: number, t: number): Pt => {
    const [ax, bx, cx] = [top, top + (foot - top) * 0.36, foot]
    const s = 1 - t
    const reach = s * s * ax + 2 * s * t * bx + t * t * cx
    const fall = 2 * s * t * 0.62 + t * t
    return [x + u * reach, y - high + high * fall - lift * Math.abs(u) ** 4 * t ** 3]
  }
  const steps = Array.from({ length: 9 }, (_, i) => i / 8)
  const across = Array.from({ length: 17 }, (_, i) => i / 8 - 1)
  const shape = [...steps.map((t) => at(-1, t)), ...across.slice(1).map((u) => at(u, 1)), ...steps.slice(0, -1).reverse().map((t) => at(1, t))]
  const curve = (points: Pt[]) => `M${points.map((p) => q(...p)).join('L')}`
  const ribs = Math.max(6, Math.round(foot / 8.5))
  let out = `<defs>${hueDown(id, hue)}</defs>${slab(poly(shape), id, 1.8)}`
  // 一片片深浅不一的瓦
  for (let i = 0; i < ribs; i++) {
    const [a, b] = [(i / ribs) * 2 - 1, ((i + 1) / ribs) * 2 - 1]
    for (let k = 0; k < 4; k++) {
      const tone = roll(seed + i * 7 + k * 31)
      if (tone > 0.34 && tone < 0.74) continue
      out += wash(poly([at(a, k / 4), at(b, k / 4), at(b, (k + 1) / 4), at(a, (k + 1) / 4)]), tone < 0.34 ? dark : lit, tone < 0.34 ? 0.34 : 0.2)
    }
  }
  for (const t of [0.26, 0.48, 0.68, 0.86]) out += ink(curve(across.map((u) => at(u, t))), dark, 1.1, 0.5)
  // 背光的左边压暗，右边的瓦垄沾着天光
  out += wash(poly([...steps.map((t) => at(-1, t)), ...steps.slice().reverse().map((t) => at(-0.34 - t * 0.12, t))]), dark, 0.36)
  for (let i = 0; i <= ribs; i++) {
    const u = (i / ribs) * 2 - 1
    out += ink(curve(steps.map((t) => at(u, t))), dark, 2.2, 0.72)
    out += ink(curve(steps.map((t) => { const [px, py] = at(u, t); return [px + 1.5, py] as Pt })), lit, 1, u > -0.2 ? 0.7 : 0.3)
  }
  // 檐口：一片瓦当，一片滴水
  for (let i = 0; i < ribs; i++) {
    const [px, py] = at(((i + 0.5) / ribs) * 2 - 1, 1)
    out += `<path d="M${q(px - 3.6, py - 1)}Q${q(px, py + 7.4)} ${q(px + 3.6, py - 1)}Z" fill="${hue[1]}" stroke="${EDGE}" stroke-width="1"/>`
  }
  for (let i = 0; i <= ribs; i++) {
    const [px, py] = at((i / ribs) * 2 - 1, 1)
    out += `<circle cx="${r1(px)}" cy="${r1(py)}" r="2.7" fill="${i > ribs * 0.4 ? lit : hue[1]}" stroke="${EDGE}" stroke-width="1"/>`
  }
  if (bare) return out
  const ridge = y - high
  return out + slab(`M${q(x - top - 9, ridge - 13)}C${q(x - top - 3, ridge - 6)} ${q(x - top, ridge - 5)} ${q(x - top + 8, ridge - 6)}L${q(x + top - 8, ridge - 6)}C${q(x + top, ridge - 5)} ${q(x + top + 3, ridge - 6)} ${q(x + top + 9, ridge - 13)}L${q(x + top + 5, ridge + 3)}L${q(x - top - 5, ridge + 3)}Z`, id, 1.7)
    + ink(`M${q(x - top + 6, ridge - 4.4)}L${q(x + top - 6, ridge - 4.4)}`, lit, 1.4, 0.8)
}

/** 亮着灯的花窗。kind 是窗格的花样 */
export function lattice(x: number, y: number, w: number, h: number, kind: 'grid' | 'step' | 'bars' = 'grid', light = 1, frame = '#4a2c3a') {
  const id = `lt${Math.round(x * 3 + y * 7 + w * 11 + h * 13)}`
  let bars = ''
  if (kind === 'bars') for (let i = 1; i < w / 7; i++) bars += `M${q(x + (i * w) / Math.round(w / 7), y)}v${r1(h)}`
  else if (kind === 'step') {
    // 步步锦：一圈套一圈的方格，中间用短棂连着
    for (const k of [0.2, 0.36]) bars += box(x + w * k, y + h * k * 0.8, w * (1 - k * 2), h * (1 - k * 1.6))
    bars += `M${q(x + w / 2, y)}v${r1(h * 0.16)}M${q(x + w / 2, y + h)}v${r1(-h * 0.16)}M${q(x, y + h / 2)}h${r1(w * 0.2)}M${q(x + w, y + h / 2)}h${r1(-w * 0.2)}M${q(x + w * 0.5, y + h * 0.29)}v${r1(h * 0.42)}`
  } else {
    const [cols, rows] = [Math.max(2, Math.round(w / 9)), Math.max(2, Math.round(h / 10))]
    for (let i = 1; i < cols; i++) bars += `M${q(x + (i * w) / cols, y)}v${r1(h)}`
    for (let i = 1; i < rows; i++) bars += `M${q(x, y + (i * h) / rows)}h${r1(w)}`
  }
  return `<defs><radialGradient id="${id}" cx=".5" cy=".62" r=".8"><stop offset="0" stop-color="#fff6cc"/><stop offset=".5" stop-color="#ffc766"/><stop offset="1" stop-color="#c8663e"/></radialGradient></defs>
    <path d="${box(x, y, w, h)}" fill="url(#${id})" opacity="${light}"/>${ink(bars, frame, 1.7)}<path d="${box(x, y, w, h)}" fill="none" stroke="${EDGE}" stroke-width="5"/><path d="${box(x, y, w, h)}" fill="none" stroke="${frame}" stroke-width="2.6"/>${ink(`M${q(x + w + 1.4, y)}v${r1(h)}`, MOON, 0.9, 0.5)}`
}

/** 一面竖木板拼的墙。板缝一道暗一道亮，偶尔一块颜色深些 */
export function boards(x: number, y: number, w: number, h: number, [lit, mid, dark]: Hue, seed: number, step = 13) {
  const count = Math.max(1, Math.round(w / step))
  let out = slab(box(x, y, w, h), mid, 1.6)
  for (let i = 0; i < count; i++) {
    const px = x + (w * i) / count
    const tone = roll(seed + i * 5)
    out += wash(box(px, y, w / count, h), tone > 0.5 ? lit : dark, Math.abs(tone - 0.5) * 0.5)
    if (i) out += ink(`M${q(px, y)}v${r1(h)}`, dark, 1.4, 0.85) + ink(`M${q(px + 1.2, y)}v${r1(h)}`, lit, 0.7, 0.4)
    if (tone > 0.6) out += ink(`M${q(px + w / count / 2, y + h * tone * 0.5)}q2,5 0,10t0,9`, dark, 0.9, 0.5)
  }
  return out
}

/** 一根方料：横梁、立柱都用它，朝上和朝右的边亮 */
export function beam(x: number, y: number, w: number, h: number, [lit, mid, dark]: Hue, width = 1.6) {
  const flat = w > h
  return slab(box(x, y, w, h), mid, width)
    + (flat ? wash(box(x, y + h * 0.6, w, h * 0.4), dark, 0.55) + ink(`M${q(x + 1, y + 1.4)}h${r1(w - 2)}`, lit, 1.6, 0.85)
      : wash(box(x, y, w * 0.42, h), dark, 0.5) + ink(`M${q(x + w - 1.6, y + 1)}v${r1(h - 2)}`, lit, 1.5, 0.8))
}

/** 圆柱，竖着的高光偏右 */
export function pillar(x: number, y: number, half: number, h: number, [lit, mid, dark]: Hue) {
  return slab(box(x - half, y, half * 2, h), mid, 1.6) + wash(box(x - half, y, half * 0.8, h), dark, 0.6) + wash(box(x + half * 0.2, y, half * 0.42, h), lit, 0.75)
}

/** 米白的方灯：灯鲀是橙色圆灯笼，这里一律不画圆的 */
export function paperLamp(x: number, y: number, w: number, h: number, mark = '') {
  const [a, b] = [w / 2, w * 0.42]
  return `${ink(`M${q(x, y - 9)}v9`, EDGE, 1.8)}
    <path d="M${q(x - b, y)}L${q(x + b, y)}L${q(x + a, y + h)}L${q(x - a, y + h)}Z" fill="#ffe9b4" stroke="${EDGE}" stroke-width="1.6"/>
    <ellipse cx="${r1(x)}" cy="${r1(y + h * 0.58)}" rx="${r1(w * 0.3)}" ry="${r1(h * 0.34)}" fill="#fffbe6"/>${wash(`M${q(x - b, y)}L${q(x - b + w * 0.2, y)}L${q(x - a + w * 0.18, y + h)}L${q(x - a, y + h)}Z`, '#d98a4a', 0.5)}
    ${mark}${ink(`M${q(x - w * 0.14, y)}L${q(x - w * 0.17, y + h)}M${q(x + w * 0.14, y)}L${q(x + w * 0.17, y + h)}`, '#a86a44', 1, 0.6)}
    ${slab(box(x - b - 2, y - 3, b * 2 + 4, 4), '#5c3a40', 1.2)}${slab(box(x - a - 2, y + h - 1, a * 2 + 4, 4), '#5c3a40', 1.2)}`
}

/** 墙根和柱脚的一片湿苔 */
export const damp = (x: number, w: number, h: number, seed: number, color = '#4f8f7e') => {
  let d = `M${q(x, 6)}`
  const count = Math.max(3, Math.round(w / 9))
  for (let i = 0; i <= count; i++) d += `L${q(x + (w * i) / count, -h * (0.3 + roll(seed + i) * 0.9) * Math.sin(((i + 0.6) / (count + 1.2)) * Math.PI))}`
  return wash(`${d}L${q(x + w, 6)}Z`, color, 0.55)
}

/** 从屋檐或布角往下淌的水痕 */
export const streaks = (x: number, y: number, w: number, h: number, seed: number, color = '#3c4a72') =>
  Array.from({ length: Math.round(w / 9) }, (_, i) => {
    const px = x + roll(seed + i * 3) * w
    const len = h * (0.3 + roll(seed + i * 5) * 0.7)
    return wash(`M${q(px - 2.4, y)}L${q(px + 2.4, y)}L${q(px + 0.4, y + len)}Z`, color, 0.26)
  }).join('')
