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

export const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
