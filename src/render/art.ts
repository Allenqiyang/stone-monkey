import type Phaser from 'phaser'
import { slots, themes, type Slot, type Theme } from '../core/gear'
import type { InnerId } from '../core/inner'
import type { SkillId } from '../core/skills'
import { gearBody, gearBox, tones } from './gear-art'
import { abyss } from './parts/abyss'
import { alley } from './parts/alley'
import { bamboo } from './parts/bamboo'
import { bamboos } from './parts/bamboos'
import { bay } from './parts/bay'
import { bell } from './parts/bell'
import { brush } from './parts/brush'
import { brute } from './parts/brute'
import { catfish } from './parts/catfish'
import { clam } from './parts/clam'
import { cliffside } from './parts/cliffside'
import { cloud } from './parts/cloud'
import { common } from './parts/common'
import { copycat } from './parts/copycat'
import { dojo } from './parts/dojo'
import { dyeworks } from './parts/dyeworks'
import { flyer } from './parts/flyer'
import { grove } from './parts/grove'
import { guard } from './parts/guard'
import { haven } from './parts/haven'
import { heron } from './parts/heron'
import { hillside } from './parts/hillside'
import { home } from './parts/home'
import { icons, innerIcons } from './parts/icons'
import { jar } from './parts/jar'
import { kilns } from './parts/kilns'
import { kite } from './parts/kite'
import { lotus } from './parts/lotus'
import { mirage } from './parts/mirage'
import { monkey } from './parts/monkey'
import { mural } from './parts/mural'
import { observatory } from './parts/observatory'
import { defs, grad, type Part } from './parts/pen'
import { puffer } from './parts/puffer'
import { rat } from './parts/rat'
import { shots } from './parts/shots'
import { shroom } from './parts/shroom'
import { swallow } from './parts/swallow'
import { tablets } from './parts/tablets'
import { tadpole } from './parts/tadpole'
import { vine } from './parts/vine'
import { vinewood } from './parts/vinewood'
import { waterside } from './parts/waterside'
import { weasel } from './parts/weasel'
import { wreck } from './parts/wreck'
import { wyrm } from './parts/wyrm'

/** 每个世界像素对应的贴图像素。画面放大后仍有富余 */
const ART_SCALE = 5

/**
 * 角色部件全部是原创 SVG，启动时栅格化成贴图。每个部件以关节为原点，便于骨骼旋转。
 * 零件分文件放在 parts 里：每种敌人、每一关的布景各一个，在这里汇总。零件名不能重复
 */
export const shelves: Record<string, Part>[] = [
  monkey,
  shroom, jar, brute, vine, bell, heron, puffer, tadpole, rat, guard, copycat, brush, wyrm, catfish, lotus, clam, swallow, weasel, flyer, bamboo, kite, shots,
  cloud, grove, kilns, vinewood, tablets, observatory, alley, bay, wreck, waterside, mirage, mural, hillside, bamboos, cliffside, dyeworks, home, haven, abyss, common, dojo,
]
const parts: Record<string, Part> = Object.assign({}, ...shelves)

/** 换一套配色：替换同名渐变 */
const recolor = (text: string, colors: Record<string, [string, string, string]>) =>
  Object.entries(colors).reduce((s, [id, c]) => s.replace(new RegExp(`<linearGradient id="${id}".*?</linearGradient>`), grad(id, ...c)), text)

/** 穿上装备后需要换色的部位 */
const outfit = { armor: ['torso', 'flap', 'upperArm'], weapon: ['hoop'] }
export const dyed = (key: string, theme: Theme | undefined) => (theme ? `${key}@${theme}` : key)

/** 整张图洗成淡墨：不管原来什么颜色，都按明暗换成墨色的深浅 */
const washed = (svg: string) => svg.replace(/#[0-9a-f]{6}\b/gi, (c) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
  const k = Math.min(1, ((r * 0.3 + g * 0.59 + b * 0.11) / 255) ** 0.9)
  // 描边仍是浓墨，身子一律提亮，不然出手前的泛红看不见
  const tone = (dark: number, mid: number, light: number) => Math.round(k < 0.14 ? dark : k < 0.55 ? mid - (0.55 - k) * 90 : mid + ((k - 0.55) / 0.45) * (light - mid))
  return `#${[tone(30, 122, 240), tone(25, 114, 235), tone(45, 158, 248)].map((v) => v.toString(16).padStart(2, '0')).join('')}`
})
/** 临摹生用到的石猴零件 */
const inked = ['head', 'headShout', 'torso', 'flap', 'upperArm', 'forearm', 'thigh', 'shin', 'foot', 'shaft', 'hoop']
/** 绿的那扇门神 */
const jade = { door: ['#a6e6c0', '#3a9a74', '#195745'], sash: ['#ff9472', '#d8432f', '#8c2024'] } satisfies Record<string, [string, string, string]>
const guardParts = ['guardFlag', 'guardBody', 'guardHead', 'guardArm']
/** 同一个零件的另一种颜色 */
export const inkKey = (key: string) => `${key}@ink`
export const jadeKey = (key: string) => (guardParts.includes(key) ? `${key}@jade` : key)

const gearDefs = (theme: Theme) => `<defs>${grad('gearMain', ...tones[theme].main)}${grad('gearAccent', ...tones[theme].accent)}</defs>`
const gearPart = (slot: Slot, theme: Theme): Part => ({ box: gearBox, body: gearDefs(theme) + gearBody(slot, theme) })
export const gearKey = (slot: Slot, theme: Theme) => `gear-${slot}-${theme}`

/** 一个零件实际用多细的贴图 */
const fineness = (part: Part | undefined, scale: number) => Math.min(scale, part?.detail ?? scale)

const svgText = ({ box: [x, y, w, h], body }: Part, scale: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="${x} ${y} ${w} ${h}" stroke-linejoin="round" stroke-linecap="round">${defs}${body}</svg>`

const dataUrl = (part: Part, scale: number) => svgUrl(svgText(part, scale))

/** 技能面板用的图标地址 */
export const iconUrl = (id: SkillId) => dataUrl(icons[id], 3)
export const innerUrl = (id: InnerId) => dataUrl(innerIcons[id], 3)

export const gearUrl = (slot: Slot, theme: Theme) => dataUrl(gearPart(slot, theme), 2)

/** 界面里直接用到的部件图，比如铁砧和灵砂 */
export const partUrl = (key: string, scale = 2) => dataUrl(parts[key], scale)

/** 拼画用的一件：哪个零件、关节放在哪、转几度、缩几成 */
export interface Bit {
  key: string
  x: number
  y: number
  rot?: number
  sx?: number
  sy?: number
  /** 远侧的手脚压暗一层，和画面里乘上去的颜色一样 */
  dark?: boolean
}

const dusk = '<defs><filter id="dusk" color-interpolation-filters="sRGB"><feColorMatrix values=".64 0 0 0 0 0 .61 0 0 0 0 0 .75 0 0 0 0 0 1 0"/></filter></defs>'
const round = (v: number) => Math.round(v * 100) / 100

/** 把若干零件拼成一张画，视野正好框住它们 */
export function collage(bits: Bit[]): Part {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
  const body = bits.map(({ key, x, y, rot = 0, sx = 1, sy = 1, dark }) => {
    const { box: [bx, by, bw, bh], body } = parts[key]
    const [cos, sin] = [Math.cos((rot * Math.PI) / 180), Math.sin((rot * Math.PI) / 180)]
    for (const px of [bx * sx, (bx + bw) * sx]) {
      for (const py of [by * sy, (by + bh) * sy]) {
        left = Math.min(left, x + px * cos - py * sin)
        right = Math.max(right, x + px * cos - py * sin)
        top = Math.min(top, y + px * sin + py * cos)
        bottom = Math.max(bottom, y + px * sin + py * cos)
      }
    }
    return `<g transform="translate(${round(x)} ${round(y)}) rotate(${round(rot)}) scale(${round(sx)} ${round(sy)})"${dark ? ' filter="url(#dusk)"' : ''}>${body}</g>`
  }).join('')
  return { box: [round(left), round(top), round(right - left), round(bottom - top)], body: dusk + body }
}

/** 一整张画的 SVG 源码。inked 是洗成淡墨 */
export const pictureText = (part: Part, scale = 2, inked = false) => (inked ? washed(svgText(part, scale)) : svgText(part, scale))
export const svgUrl = (text: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`

/** 石猴提棍站着的样子 */
export const figure: Bit[] = [
  { key: 'upperArm', x: -6, y: -54, rot: 118 }, { key: 'forearm', x: -14.6, y: -38, rot: 62 },
  { key: 'flap', x: -5, y: -30, rot: 12 }, { key: 'thigh', x: -4, y: -30, rot: 104 }, { key: 'shin', x: -8.4, y: -12.6, rot: 88 }, { key: 'foot', x: -8, y: 5 },
  { key: 'thigh', x: 5, y: -30, rot: 72 }, { key: 'shin', x: 10.6, y: -12.8, rot: 92 }, { key: 'foot', x: 10, y: 5 },
  { key: 'torso', x: 0, y: -30, rot: 3 }, { key: 'flap', x: 3, y: -29, rot: -3 }, { key: 'head', x: 1.6, y: -58, rot: 2 },
  { key: 'shaft', x: 34, y: 2, rot: -90, sx: 3.6 }, { key: 'hoop', x: 34, y: -76, rot: -90 }, { key: 'hoop', x: 34, y: 6, rot: 90 },
  { key: 'upperArm', x: 5, y: -53, rot: 52 }, { key: 'forearm', x: 16.4, y: -38.4, rot: -8 },
]

/** 把若干部件按位置拼成一张静态立绘，用在行囊里 */
export function figureUrl(armor?: Theme, weapon?: Theme) {
  const colors: Record<string, [string, string, string]> = {}
  if (armor) colors.coat = tones[armor].main
  if (weapon) colors.gold = tones[weapon].main
  return svgUrl(recolor(svgText({ box: [-46, -108, 100, 124], body: collage(figure).body }, 4), colors))
}

/** 全部部件的 SVG 源码，供测试检查格式 */
export const artSources = () => [...Object.entries(sources()), ...Object.entries(innerIcons).map(([id, part]) => [`inner-${id}`, svgText(part, 1)])]

const sheet = (): Record<string, Part> => ({
  ...parts,
  ...Object.fromEntries(Object.entries(icons).map(([id, part]) => [`icon-${id}`, part])),
})

/** 每张贴图的 SVG 源码，含换装后的配色版本和装备图标 */
function sources(scale = 1): Record<string, string> {
  const out = Object.fromEntries(Object.entries(sheet()).map(([key, part]) => [key, svgText(part, fineness(part, scale))]))
  for (const key of inked) out[inkKey(key)] = washed(out[key])
  for (const key of guardParts) out[jadeKey(key)] = recolor(out[key], jade)
  for (const theme of themes) {
    for (const key of outfit.armor) out[dyed(key, theme)] = recolor(out[key], { coat: tones[theme].main })
    for (const key of outfit.weapon) out[dyed(key, theme)] = recolor(out[key], { gold: tones[theme].main })
    for (const slot of slots) out[gearKey(slot, theme)] = svgText(gearPart(slot, theme), scale)
  }
  return out
}

/** 启动前把 SVG 部件画到画布上 */
export async function rasterizeArt(): Promise<Map<string, HTMLCanvasElement>> {
  const out = new Map<string, HTMLCanvasElement>()
  await Promise.all(
    Object.entries(sources(ART_SCALE)).map(async ([key, svg]) => {
      const img = new Image()
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
      await img.decode().catch(() => {
        throw new Error(`部件 ${key} 的 SVG 无法解码`)
      })
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      out.set(key, canvas)
    }),
  )
  return out
}

export function registerArt(scene: Phaser.Scene, art: Map<string, HTMLCanvasElement>) {
  for (const [key, canvas] of art) if (!scene.textures.exists(key)) scene.textures.addCanvas(key, canvas)
}

/** 创建一个部件，原点对准关节 */
export function makePart(scene: Phaser.Scene, key: string): Phaser.GameObjects.Image {
  const [x, y, w, h] = sheetBox(key)
  return scene.add.image(0, 0, key).setOrigin(-x / w, -y / h).setScale(1 / fineness(parts[key], ART_SCALE))
}
export const PART_SCALE = 1 / ART_SCALE

const sheetBox = (key: string) => (key.startsWith('gear-') ? gearBox : key.startsWith('icon-') ? icons[key.slice(5) as SkillId].box : parts[key].box)
