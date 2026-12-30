import { underlay } from './cloud'
import { plant, type Prop, type Scenery } from './kit'
import { layPath, type Turf } from './stonework'
import { vista } from './vista'

const turf: Turf = { moss: [0x93c98c, 0x438a70, 0x214e5a], blade: [0x9fe0b4, 0x2f7a72], tint: 0xffffff }

/** 沿着场边摆的器械和树，隔一段空出来看远山 */
const yard: Prop[] = [
  ['crookPine', 240, 1], ['armsRack', 560, 1.02], ['starBanner', 700, 0.92], ['warDrum', 1190, 1.02], ['maple', 1640, 0.96], ['plumPosts', 1960, 0.94],
  ['starBanner', 2300, 0.94], ['armsRack', 2740, 1.02, true], ['crookPine', 3050, 1.06, true], ['warDrum', 3440, 1.02], ['maple', 3880, 1, true], ['plumPosts', 4320, 1, true],
  ['starBanner', 4560, 0.94], ['armsRack', 4860, 1.02], ['crookPine', 5290, 1], ['warDrum', 5590, 1], ['starBanner', 5830, 0.94], ['maple', 6070, 0.98],
  ...[60, 940, 2480, 3270, 4110, 5120, 6250].map((x): Prop => ['balustrade', x, 0.96]),
]
const lamps: Prop[] = [400, 1420, 2140, 2900, 3700, 4680, 5440].map((x) => ['groveLamp', x, 0.96])

/** 练武场：借第一关的远景，天色固定在黄昏。地上每 100 像素一格刻度，方便量击退和位移 */
export const dojo: Scenery = {
  backdrop(easel) {
    const draw = vista(easel)
    return { draw: (frame) => draw({ ...frame, progress: 0 }) }
  },
  ground(g, stage) {
    underlay(g, stage)
    for (let x = 0; x <= stage.width; x += 100) {
      const major = x % 500 === 0
      g.fillStyle(0x2f2746, 0.8).fillRect(x - 1.6, 0, major ? 4.6 : 3.2, major ? 26 : 13)
      g.fillStyle(major ? 0xffd98a : 0xfff4e4, 0.95).fillRect(x - 0.8, 1, major ? 3 : 1.6, major ? 24 : 11)
    }
  },
  props(scene, layer, stage) {
    plant(scene, layer, yard, 0xd8cce4)
    plant(scene, layer, lamps, 0xf4e8f0)
    layPath(scene, layer, stage, () => turf)
  },
}
