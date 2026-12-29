import { cloud, flagstones } from './cloud'
import { stonePlatform, type Scenery } from './kit'

/** 练武场：借第一关的远景，天色固定在黄昏。地上每 100 像素一格刻度，方便量击退和位移 */
export const dojo: Scenery = {
  backdrop(easel) {
    const { draw } = cloud.backdrop(easel)
    return { draw: (frame) => draw({ ...frame, progress: 0 }) }
  },
  ground(g, { width }) {
    flagstones(g, width)
    g.fillStyle(0x2f2b36, 1)
    for (let x = 0; x <= width; x += 100) g.fillRect(x - 1, 9, 2, x % 500 === 0 ? 34 : 18)
  },
  platform: stonePlatform,
}
