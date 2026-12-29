import { attacks } from '../core/attacks'
import { setPower } from '../core/gear'
import { LEAK_FRAMES, PUDDLE_FADE, PUDDLE_HALF } from '../core/puddles'
import { isBrewing, isSunk, type World } from '../core/world'
import { clamp01, easeOut, type G } from './draw'

const DEEP = 0x17132a
const EDGE = 0x4b4570
const SHEEN = 0xa9a2d6

/** 地上的墨洼：一圈毛边，中间一点反光。快干时从边缘往里缩 */
function drawPuddles(g: G, world: World, time: number) {
  for (const n of world.puddles) {
    const k = easeOut(clamp01(n.age / 12)) * clamp01(n.left / PUDDLE_FADE) ** 0.6
    if (k <= 0.02) continue
    const [w, h] = [PUDDLE_HALF * 2 * k, 17 * k]
    // 淡墨的毛边垫在底下，深色地面上也看得清轮廓
    g.fillStyle(EDGE, 0.75).fillEllipse(n.x, 5, w + 10, h + 5)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + n.id
      const r = 5 + ((n.id * 7 + i * 13) % 6)
      g.fillStyle(EDGE, 0.75).fillEllipse(n.x + Math.cos(a) * w * 0.53, 5 + Math.sin(a) * h * 0.56, r * 2.6 * k, r * 0.9 * k)
    }
    g.fillStyle(DEEP, 0.96).fillEllipse(n.x, 5, w, h)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + n.id * 1.7
      g.fillStyle(DEEP, 0.96).fillEllipse(n.x + Math.cos(a) * w * 0.48, 5 + Math.sin(a) * h * 0.5, 22 * k, 7 * k)
    }
    const drift = Math.sin(time * 0.03 + n.id) * 4
    g.fillStyle(SHEEN, 0.5).fillEllipse(n.x - w * 0.2 + drift, 2.6, w * 0.3, 2.6 * k)
    g.fillStyle(SHEEN, 0.3).fillEllipse(n.x + w * 0.2 + drift, 6.6, w * 0.14, 1.8 * k)
  }
}

/** 砚池套装的金墨：泥金的一洼，亮晶晶的，一眼能和妖怪的墨分开 */
function drawGilt(g: G, world: World, time: number) {
  for (const n of world.gilt) {
    const k = easeOut(clamp01(n.age / 10)) * clamp01(n.left / 40) ** 0.6
    if (k <= 0.02) continue
    const [w, h] = [PUDDLE_HALF * 2 * k, 18 * k]
    g.fillStyle(0x6b4310, 0.85).fillEllipse(n.x, 5, w + 9, h + 5)
    g.fillStyle(0xd99a2e, 1).fillEllipse(n.x, 5, w, h)
    g.fillStyle(0xffd25e, 1).fillEllipse(n.x, 4, w * 0.78, h * 0.62)
    g.fillStyle(0xfff3b8, 0.9).fillEllipse(n.x - w * 0.16 + Math.sin(time * 0.04 + n.id) * 5, 2.4, w * 0.3, 2.8 * k)
    for (let i = 0; i < 4; i++) {
      const t = (time * 0.02 + i * 0.27) % 1
      g.fillStyle(0xffe9a0, (1 - t) * 0.9 * k).fillCircle(n.x + Math.sin(i * 2.4 + n.id) * w * 0.4, 2 - t * 26, 2.2 * (1 - t) + 0.6)
    }
    // 快干时边上一圈金线往里收
    g.lineStyle(2, 0xffe08a, 0.8).strokeEllipse(n.x, 5, (w + 14) * (n.left / setPower.tadpole.pool), (h + 7) * (n.left / setPower.tadpole.pool))
  }
}

/** 潜在地下的墨蝌蚪：一个拱着走的墨包，露出两只眼睛。停住冒泡时画出会蹿到的范围 */
function drawBulges(g: G, world: World, time: number, at: (id: number, x: number) => number) {
  for (const e of world.enemies) {
    if (!isSunk(e) || e.state === 'dead') continue
    const x = at(e.id, e.x)
    const brewing = isBrewing(e)
    if (brewing) {
      const { w } = attacks.lurk.box
      g.fillStyle(0xff4a36, 0.4).fillEllipse(x, 5, w + 26, 24)
      g.lineStyle(3.4, 0xffe14d, 0.95).strokeEllipse(x, 5, w + 26, 26)
    }
    const swell = brewing ? 1.18 + Math.sin(time * 1.1) * 0.1 : 1 + Math.sin(time * 0.4 + e.id) * 0.06
    const [w, h] = [60 * swell, 25 * swell]
    g.fillStyle(EDGE, 0.8).fillEllipse(x, 5, w + 22, 16)
    g.fillStyle(DEEP, 1).fillEllipse(x, 5, w + 10, 13)
    // 上半截拱起来的包
    g.fillStyle(0x1c1728, 1).slice(x, 5, w * 0.5 + 2, Math.PI, 0).fillPath()
    g.fillStyle(0x3d3860, 1).slice(x, 5, w * 0.5 - 1, Math.PI, 0).fillPath()
    g.fillStyle(SHEEN, 0.55).fillEllipse(x - w * 0.17, 5 - h * 0.8, w * 0.3, 5)
    for (const side of [-1, 1]) {
      g.fillStyle(0xffffff, 1).fillCircle(x + e.facing * 6 + side * 8, 5 - h * 0.45, 5)
      g.fillStyle(0xc23a2c, 1).fillCircle(x + e.facing * 8 + side * 8, 5 - h * 0.45, 2.6)
    }
    // 身后翻开的墨浪
    if (!brewing) for (let i = 1; i < 4; i++) g.fillStyle(DEEP, 0.7 - i * 0.18).fillEllipse(x - e.facing * (22 + i * 17), 6, 26 - i * 5, 7 - i)
  }
}

/** 墙上淌下来的墨痕，下端挂着一滴 */
function drawLeaks(g: G, world: World) {
  for (const { x, age } of world.leaks) {
    const t = clamp01(age / LEAK_FRAMES)
    const y = -330 + t ** 1.8 * 326
    g.lineStyle(7, EDGE, 0.5).lineBetween(x, -430, x, y).lineStyle(4, DEEP, 0.9).lineBetween(x, -430, x, y)
    g.fillStyle(DEEP, 1).fillEllipse(x, y, 13, 19)
    g.fillStyle(EDGE, 0.25 + 0.3 * t).fillEllipse(x, 5, PUDDLE_HALF * t, 9 * t)
  }
}

export function drawInk(g: G, world: World, time: number, at: (id: number, x: number) => number) {
  drawPuddles(g, world, time)
  drawGilt(g, world, time)
  drawLeaks(g, world)
  drawBulges(g, world, time, at)
}
