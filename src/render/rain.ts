import { VIEW_H, VIEW_W } from './scenery/kit'
import type { G } from './draw'

const DROPS = 120

/** 雨幕：远近两层斜雨。时间用逻辑帧，慢动作和暂停时雨也跟着停 */
export function drawRain(g: G, time: number, cameraX: number, scale: number) {
  const h = VIEW_H + 80
  for (let i = 0; i < DROPS; i++) {
    const near = i % 3 === 0
    const speed = near ? 21 : 14
    const span = VIEW_W + 260
    const y = (i * 97.3 + time * speed) % h
    // 每次落到底都换一个横向位置，避免看出循环
    const lap = Math.floor((i * 97.3 + time * speed) / h)
    const x = ((((i * 211.7 + lap * 83.1 - cameraX * (near ? 1 : 0.6) - y * 0.22) % span) + span) % span) - 60
    const length = near ? 30 : 17
    g.lineStyle((near ? 1.7 : 1) * scale, near ? 0xd4e8f4 : 0x9fc0d4, near ? 0.34 : 0.26)
    g.lineBetween(x * scale, (y - 40) * scale, (x - length * 0.22) * scale, (y - 40 + length) * scale)
  }
}

/** 雨点打在桥面上的水花，画在世界坐标里 */
export function drawSplashes(g: G, time: number, cameraX: number, span: number) {
  for (let i = 0; i < 16; i++) {
    const phase = (time + i * 5) % 14
    const lap = Math.floor((time + i * 5) / 14)
    const x = cameraX + ((i * 131.7 + lap * 267.3) % span)
    const t = phase / 14
    g.lineStyle(1.3, 0xd4ecf6, 0.55 * (1 - t)).strokeEllipse(x, 4, 4 + t * 17, 1.4 + t * 4)
  }
}
