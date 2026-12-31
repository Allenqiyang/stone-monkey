import { attackPhase } from '../core/ai'
import { attacks, BLAST_RADIUS, BOLT_HALF, BOLT_LOCK, BOLT_WARN, DIVE_LOCK, DROP_LOCK, DROP_REACH, GULP_REACH, HOOK_HEIGHT, HOOK_RANGE, QUAKE_REACH, SKIM_LOCK, SNARE_LOCK, SNARE_RADIUS, STOOP_HALF, STOOP_LOCK, type AttackId } from '../core/attacks'
import { STAKE_HALF, STAKES } from '../core/bamboo'
import { copies, LEAP_FRAMES } from '../core/copying'
import { enemyDefs, type Enemy } from '../core/enemies'
import { placeBox } from '../core/geometry'
import { ARCH_GAP, DISC_GAP, DISCS, GLIDE_LOCK, glideAt, lashSpan, WEAVE_LOCK } from '../core/kite'
import { CLOUD_SPEED } from '../core/moves'
import { skimAt } from '../core/swallow'
import type { World } from '../core/world'
import { lerp, type G } from './draw'

type Painter = (g: G, e: Enemy, k: number, time: number, world: World) => void

/** 身前一片打得到的地方 */
const reachMark: Painter = (g, e, k) => {
  const box = placeBox(attacks[e.act!].box, e.x, e.y, e.facing)
  g.fillStyle(0xff4a36, 0.25 + 0.4 * k).fillEllipse(box.x + box.w / 2, 4, box.w * k, 20 * k)
}

/** 各招前摇时画在地上的预警，k 是前摇进度。范围与真实判定一致，颜色越实表示越快出手 */
const painters: Record<AttackId, Painter | null> = {
  snare(g, e, k) {
    const locked = e.actFrame >= e.windup - SNARE_LOCK
    const color = locked ? 0xff4a6a : 0xc74ee8
    g.fillStyle(color, locked ? 0.55 : 0.28).fillEllipse(e.aimX, 4, SNARE_RADIUS * 2 * (0.5 + k * 0.5), 20)
    g.lineStyle(3, color, 0.95).strokeEllipse(e.aimX, 4, SNARE_RADIUS * 2, 24)
  },
  slam(g, e, k) {
    g.fillStyle(0xff4a36, 0.12 + 0.12 * k).fillEllipse(e.x, 4, QUAKE_REACH * 2, 26)
    const box = placeBox(attacks.slam.box, e.x, e.y, e.facing)
    g.fillStyle(0xff4a36, 0.25 + 0.4 * k).fillEllipse(box.x + box.w / 2, 4, box.w * k, 20 * k)
  },
  charge(g, e, _k, time) {
    for (let i = 0; i < 6; i++) {
      const x = e.x + e.facing * (70 + i * 52)
      const lit = (time * 0.12 - i) % 6
      g.fillStyle(0xff4a36, lit >= 0 && lit < 2 ? 0.75 : 0.25)
      g.fillTriangle(x, -5, x, 13, x + e.facing * 30, 4)
    }
  },
  drop(g, e, k) {
    const locked = e.actFrame >= e.windup - DROP_LOCK
    g.fillStyle(0xff4a36, 0.14).fillEllipse(e.aimX, 4, DROP_REACH * 2, 30)
    g.fillStyle(0xff4a36, locked ? 0.7 : 0.35).fillEllipse(e.aimX, 4, 130 * (0.4 + k * 0.6), 22)
    if (locked) g.lineStyle(4, 0xffe14d, 0.95).strokeEllipse(e.aimX, 4, 136, 26)
  },
  toll(g, e, k) {
    // 声纹从钟底向两侧推开，提示要跳
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) g.fillStyle(0x6ff0d0, 0.2 + 0.5 * k).fillEllipse(e.x + side * (80 + i * 46 * k), 4, 26, 10)
    }
  },
  clap: reachMark,
  peck(g, e, k) {
    // 一道细长的剑路，指明会刺多远
    g.fillStyle(0xff4a36, 0.2 + 0.45 * k).fillTriangle(e.x + e.facing * 20, -3, e.x + e.facing * 20, 11, e.x + e.facing * (20 + 176 * k), 4)
  },
  dive(g, e, k) {
    const locked = e.actFrame >= e.windup - DIVE_LOCK
    g.fillStyle(0xff4a36, locked ? 0.6 : 0.28).fillEllipse(e.aimX, 4, 84 * (0.4 + k * 0.6), 18)
    if (locked) g.lineStyle(3, 0xffe14d, 0.95).strokeEllipse(e.aimX, 4, 88, 21)
  },
  riposte: reachMark,
  drip(g, e, k) {
    g.fillStyle(0xff6a2c, 0.2 + 0.4 * k).fillEllipse(e.x, 4, 40 * k, 12)
  },
  burst(g, e, k, time) {
    g.fillStyle(0xff6a2c, 0.1 + 0.2 * k).fillEllipse(e.x, 4, BLAST_RADIUS * 2, 28)
    g.lineStyle(2 + k * 2, 0xff5a2c, 0.35 + 0.6 * k * (Math.sin(time * (0.3 + k)) * 0.5 + 0.5)).strokeEllipse(e.x, 4, BLAST_RADIUS * 2, 28)
  },
  hook(g, e, k, time) {
    // 锚要飞过的路线，画在它真正的高度上
    for (let i = 0; i < 9; i++) {
      const x = e.x + e.facing * (64 + (i * HOOK_RANGE) / 9)
      const lit = (time * 0.16 - i) % 9
      g.fillStyle(0xff4a36, lit >= 0 && lit < 3 ? 0.7 : 0.16 + 0.16 * k).fillRect(x - 13, e.y - HOOK_HEIGHT - 2, 26, 4)
    }
  },
  snap: reachMark,
  gulp(g, e, k, time) {
    const mouth = e.x + e.facing * 52
    g.fillStyle(0xa88cff, 0.1 + 0.16 * k).fillTriangle(mouth, 4, mouth + e.facing * GULP_REACH * k, -9, mouth + e.facing * GULP_REACH * k, 17)
    for (let i = 0; i < 6; i++) {
      const x = mouth + e.facing * (60 + ((i * 76 - time * 3) % 456 + 456) % 456)
      g.fillStyle(0xd8ccff, 0.6 * k).fillTriangle(x + e.facing * 18, -4, x + e.facing * 18, 12, x, 4)
    }
  },
  surge(g, _e, k, _time, world) {
    // 潮头会从两边来，在场地两端先泛起水光
    for (const [x, dir] of [[world.minX, 1], [world.maxX, -1]]) {
      for (let i = 0; i < 5; i++) g.fillStyle(0x7fe0ff, 0.2 + 0.5 * k).fillEllipse(x + dir * i * 40 * k, 4, 30, 11)
    }
  },
  // 这些招式看妖怪的动作和头顶的惊叹号就够了，地上不画
  butt: null,
  orb: null,
  volley: null,
  whip: null,
  summon: null,
  bless: null,
  petal: null,
  pearls: null,
  mirage: null,
  // 墨包停住时才画圈，那时已经不在前摇里，画在 ink.ts
  lurk: null,
  pilfer(g, e, k) {
    // 会一口气窜出去多远
    g.fillStyle(0xff4a36, 0.18 + 0.4 * k).fillTriangle(e.x + e.facing * 18, -2, e.x + e.facing * 18, 10, e.x + e.facing * (18 + 250 * k), 4)
  },
  burrow: null,
  shut(g, e, k, time) {
    // 从两边指向正中间的箭头，合上的地方画一道门缝
    const dir = e.facing
    const from = e.x + dir * 40
    const long = Math.abs(e.aimX - from)
    g.fillStyle(0xff4a36, 0.12 + 0.2 * k).fillRect(Math.min(from, e.aimX), -2, long, 12)
    for (let i = 0; i * 34 < long - 8; i++) {
      const x = from + dir * i * 34
      const lit = (time * 0.2 - i) % 5
      g.fillStyle(0xff4a36, lit >= 0 && lit < 2 ? 0.9 : 0.3).fillTriangle(x, -6, x, 14, x + dir * 24, 4)
    }
    g.fillStyle(0xffe14d, 0.35 + 0.6 * k).fillRect(e.aimX - 1.6, -10, 3.2, 20)
  },
  swat: reachMark,
  swab: reachMark,
  repaint: null,
  splash: null,
  dip: null,
  // 画龙和点睛都画在墙上，见 dragon.ts
  dragon: null,
  dot: null,
  stake(g, e, k) {
    // 三处要冒竹刺的地方，由近到远挨个亮起来。站在两圈中间就没事
    STAKES.forEach((far, i) => {
      const lit = Math.max(0, Math.min(1, k * 1.7 - i * 0.3))
      const x = e.x + e.facing * far
      g.fillStyle(0xff4a36, 0.16 + 0.5 * lit).fillEllipse(x, 4, STAKE_HALF * 2 + 14, 18)
      g.lineStyle(2.6, lit === 1 ? 0xffe14d : 0xff4a36, 0.35 + 0.6 * lit).strokeEllipse(x, 4, STAKE_HALF * 2 + 18, 21)
    })
  },
  fold: reachMark,
  bellow(g, e, k, time) {
    // 要吹过去的那一片：一排箭头往前跑
    for (let i = 0; i < 8; i++) {
      const x = e.x + e.facing * (54 + i * 36)
      const lit = (time * 0.2 - i) % 5
      g.fillStyle(0xffc45e, (lit >= 0 && lit < 2 ? 0.9 : 0.28) * (0.4 + 0.6 * k)).fillTriangle(x, -4, x, 12, x + e.facing * 22, 4)
    }
  },
  nip: reachMark,
  stoop(g, e, k) {
    // 纸鹰的影子。变红就是锁死了，赶紧走开
    if (!e.hawk) return
    const locked = e.windup - e.actFrame <= STOOP_LOCK
    const y = e.hawk.floor + 4
    const wide = STOOP_HALF * 2 + 20
    g.fillStyle(locked ? 0xff4a36 : 0x17132a, locked ? 0.6 : 0.45 + 0.2 * k).fillEllipse(e.aimX, y, wide * (locked ? 1 : 0.6 + 0.4 * k), 20)
    if (!locked) g.lineStyle(2.4, 0xfff3d8, 0.8).strokeEllipse(e.aimX, y, wide + 6, 24)
    else g.lineStyle(3, 0xffe14d, 0.95).strokeEllipse(e.aimX, y, wide + 6, 24)
  },
  skim(g, e, k) {
    // 它要飞的那道弯弧，和最低处会扫到的地方
    if (!e.arc) return
    const locked = e.actFrame > e.windup - SKIM_LOCK
    for (let i = 1; i < 24; i++) {
      const v = (i / 24) * 2 - 1
      if ((v + 1) / 2 > 0.25 + k) break
      const { x, y } = skimAt(e, v)
      g.fillStyle(0xff4a36, (locked ? 0.95 : 0.35 + 0.4 * k) * (0.5 + 0.5 * (1 - v * v))).fillCircle(x, y - 14, 3 + 2.4 * (1 - v * v))
    }
    const floor = e.arc.low + 12
    g.fillStyle(0xff4a36, locked ? 0.55 : 0.2 + 0.2 * k).fillEllipse(e.aimX, floor, 190 * (0.4 + k * 0.6), 19)
    if (locked) g.lineStyle(3, 0xffe14d, 0.95).strokeEllipse(e.aimX, floor, 194, 22)
  },
  glide(g, e, k) {
    // 它要飞的那道弯弧，和最低处会扫到的地方
    if (!e.arc) return
    const locked = e.windup - e.actFrame < GLIDE_LOCK
    for (let i = 1; i < 34; i++) {
      if (i / 34 > 0.25 + k) break
      const { x, y } = glideAt(e, i / 34)
      const near = 1 - Math.min(1, Math.abs(x - e.aimX) / 230)
      g.fillStyle(0x1c1728, 0.5 * k).fillCircle(x, y - 46, 5.4 + 2.4 * near)
      g.fillStyle(locked ? 0xff4a36 : 0xffa07a, 0.5 + 0.5 * k).fillCircle(x, y - 46, 3.4 + 2.4 * near)
    }
    const floor = e.arc.low + 24
    g.fillStyle(0xff4a36, locked ? 0.55 : 0.2 + 0.2 * k).fillEllipse(e.aimX, floor, 250 * (0.4 + k * 0.6), 21)
    if (locked) g.lineStyle(3, 0xffe14d, 0.95).strokeEllipse(e.aimX, floor, 254, 24)
  },
  rattle(g, e, k, _time, world) {
    // 五片各落在哪，两片当中站得住
    for (let i = 0; i < DISCS; i++) {
      const x = e.aimX + (i - (DISCS - 1) / 2) * DISC_GAP
      if (x < world.minX || x > world.maxX) continue
      g.fillStyle(0xff4a36, 0.12 + 0.3 * k).fillEllipse(x, 4, 58 * (0.4 + 0.6 * k), 16)
      g.lineStyle(2.4, 0xff4a36, 0.3 + 0.6 * k).strokeEllipse(x, 4, 60, 17)
    }
  },
  weave(g, e, k, time, world) {
    // 三个低谷是红的，拱洞里站得住
    const path = e.kite?.path
    if (!path) return
    const locked = e.windup - e.actFrame < WEAVE_LOCK
    const dir = Math.sign(path[1].x - path[0].x) || 1
    for (let i = 0; i + 3 < path.length; i += 3) {
      // 只画那几道拱，掉头飞回来的那一段不画
      if (i / path.length > k * 1.3 || (path[i + 3].x - path[i].x) * dir <= 0.5 || path[i].y < -220) break
      const lit = (time * 0.6 - i / 3) % 14
      g.fillStyle(0x1c1728, 0.45).fillCircle(path[i].x, path[i].y, 5)
      g.fillStyle(locked ? 0xff4a36 : 0xffa07a, lit >= 0 && lit < 4 ? 1 : 0.62).fillCircle(path[i].x, path[i].y, 3.2)
    }
    for (const n of [-1, 0, 1]) {
      const x = e.aimX + n * ARCH_GAP
      if (x < world.minX || x > world.maxX) continue
      g.fillStyle(0xff4a36, locked ? 0.55 : 0.18 + 0.24 * k).fillEllipse(x, 4, 116 * (0.5 + 0.5 * k), 20)
      if (locked) g.lineStyle(3, 0xffe14d, 0.95).strokeEllipse(x, 4, 120, 23)
    }
  },
  lash(g, e, k, time, world) {
    // 线轴贴着地皮扫过去的一整条，尽头是它会卡住的地方
    const { from, to } = lashSpan(world, e)
    const dir = e.facing
    const long = Math.abs(to - from) * Math.min(1, k * 1.5)
    g.fillStyle(0xff4a36, 0.14 + 0.22 * k).fillRect(Math.min(from, from + dir * long), -3, long, 13)
    for (let i = 0; i * 44 < long - 20; i++) {
      const x = from + dir * i * 44
      const lit = (time * 0.32 - i) % 6
      g.fillStyle(0xff4a36, lit >= 0 && lit < 2 ? 0.95 : 0.35).fillTriangle(x, -7, x, 14, x + dir * 26, 4)
    }
    g.lineStyle(3, 0xffe14d, 0.3 + 0.65 * k).strokeEllipse(to, 4, 56, 18)
  },
  // 拔河和纸鸢雨的样子画在 kite.ts
  soar: null,
  // 写字的预警从前摇一直画到最后一笔，画在 calligraphy.ts
  glyph: null,
  copy(g, e, k, _time, world) {
    const id = e.copy ?? 'chain'
    const tone = 0.22 + 0.42 * k
    if (id === 'plunge') {
      // 起跳时落点就定死了
      const locked = e.windup - e.actFrame < LEAP_FRAMES
      g.fillStyle(0xff4a36, locked ? 0.6 : 0.24).fillEllipse(e.aimX, 4, 96 * (0.4 + k * 0.6), 19)
      if (locked) g.lineStyle(3, 0xffe14d, 0.95).strokeEllipse(e.aimX, 4, 100, 22)
    } else if (id === 'stab' || id === 'cloud') {
      // 一口气冲多远
      const far = id === 'stab' ? copies.stab.reach + 20 : CLOUD_SPEED * world.moves.cloud.active + 46
      g.fillStyle(0xff4a36, tone).fillTriangle(e.x + e.facing * 18, -4, e.x + e.facing * 18, 12, e.x + e.facing * (18 + far * k), 4)
    } else if (id === 'spin') g.fillStyle(0xff4a36, tone).fillEllipse(e.x, 4, 260 * (0.4 + 0.6 * k), 22)
    else {
      const far = id === 'chain' ? 150 : id === 'smash' ? 205 : 105
      g.fillStyle(0xff4a36, tone).fillEllipse(e.x + e.facing * (far / 2 - 6), 4, far * k, 20 * k)
    }
  },
}

export function drawWarnings(g: G, world: World, time: number) {
  for (const e of world.enemies) {
    const now = attackPhase(e)
    if (e.act && now?.phase === 'windup') painters[e.act]?.(g, e, now.k, time, world)
  }
}

/** 落雷：预警时一道细光从天而降，锁定后变黄，随后劈下 */
export function drawBolts(g: G, sky: G, world: World, time: number) {
  for (const b of world.bolts) {
    if (b.rock) continue
    const left = BOLT_WARN - b.age
    if (left > 0) {
      const k = b.age / BOLT_WARN
      const locked = left <= BOLT_LOCK
      const color = locked ? 0xffe14d : 0x9fd0ff
      g.fillStyle(color, 0.2 + 0.3 * k).fillEllipse(b.x, 4, BOLT_HALF * 2 * (0.5 + k * 0.5), 20)
      g.lineStyle(3, color, 0.95).strokeEllipse(b.x, 4, BOLT_HALF * 2, 24)
      g.fillStyle(color, (locked ? 0.2 : 0.09) * (0.6 + Math.sin(time * 0.9) * 0.4)).fillRect(b.x - BOLT_HALF * (1 - k * 0.7), -640, BOLT_HALF * 2 * (1 - k * 0.7), 644)
      continue
    }
    // 每帧重新抖出一条折线，主干之外带两根分叉
    const fade = 1 + left / 14
    for (const [width, color, alpha] of [[17, 0x6fa8ff, 0.35], [8, 0xbfdcff, 0.8], [3.4, 0xffffff, 1]] as const) {
      sky.lineStyle(width * fade, color, alpha * fade)
      let x = b.x + Math.sin(b.id + time) * 46
      let y = -640
      for (let i = 0; i < 11; i++) {
        const nx = i === 10 ? b.x : b.x + Math.sin(b.id * 3.7 + i * 2.3 + Math.floor(time / 3)) * 30
        const ny = y + 58.6
        sky.lineBetween(x, y, nx, ny)
        if (i === 4 || i === 7) sky.lineBetween(nx, ny, nx + (i === 4 ? 62 : -54), ny + 70)
        x = nx
        y = ny
      }
    }
  }
}

/** 撑灯时从莲灯引向同伙的一缕光，看得出她在照应谁 */
export function drawBlessing(g: G, world: World, time: number) {
  for (const e of world.enemies) {
    if (e.act !== 'bless' || e.state !== 'idle') continue
    const phase = attackPhase(e)
    const ally = world.enemies.find((o) => o.id === e.ally && o.state !== 'dead')
    if (!ally || phase?.phase !== 'windup') continue
    const [x0, y0, x1, y1] = [e.x + e.facing * 34, e.y - 78, ally.x, ally.y - enemyDefs[ally.kind].body.h / 2]
    for (let i = 0; i < 14; i++) {
      const t = (i / 14 + time * 0.02) % 1
      if (t > phase.k) continue
      g.fillStyle(0xffb0d0, 0.85 * (1 - t * 0.4)).fillCircle(lerp(x0, x1, t), lerp(y0, y1, t) - Math.sin(t * Math.PI) * 46, 4.6 - t * 1.8)
    }
  }
}
