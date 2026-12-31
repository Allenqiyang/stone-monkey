import type { Hitbox } from './moves'

export type Facing = 1 | -1

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export const approach = (v: number, target: number, step: number) =>
  v < target ? Math.min(v + step, target) : Math.max(v - step, target)

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export function placeBox(box: Hitbox, x: number, y: number, facing: Facing): Rect {
  return { x: facing === 1 ? x + box.x : x - box.x - box.w, y: y + box.y, w: box.w, h: box.h }
}

/** 线段从 a 到 b 穿过这个框的正中那一点在几成处，没碰到是 null */
export function crossing(box: Rect, a: { x: number; y: number }, b: { x: number; y: number }): number | null {
  let [lo, hi] = [0, 1]
  for (const [from, to, near, far] of [[a.x, b.x, box.x, box.x + box.w], [a.y, b.y, box.y, box.y + box.h]]) {
    const run = to - from
    if (Math.abs(run) < 1e-6) {
      if (from < near || from > far) return null
      continue
    }
    const [k1, k2] = [(near - from) / run, (far - from) / run]
    lo = Math.max(lo, Math.min(k1, k2))
    hi = Math.min(hi, Math.max(k1, k2))
  }
  return lo <= hi ? (lo + hi) / 2 : null
}

export const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
