import type Phaser from 'phaser'
import { slots, themes, type Slot, type Theme } from '../core/gear'
import type { SkillId } from '../core/skills'
import { gearBody, gearBox, tones } from './gear-art'
import { abyss } from './parts/abyss'
import { bell } from './parts/bell'
import { brush } from './parts/brush'
import { brute } from './parts/brute'
import { catfish } from './parts/catfish'
import { clam } from './parts/clam'
import { cloud } from './parts/cloud'
import { common } from './parts/common'
import { copycat } from './parts/copycat'
import { dojo } from './parts/dojo'
import { ferry } from './parts/ferry'
import { guard } from './parts/guard'
import { heron } from './parts/heron'
import { home } from './parts/home'
import { icons } from './parts/icons'
import { jar } from './parts/jar'
import { lotus } from './parts/lotus'
import { monkey } from './parts/monkey'
import { mural } from './parts/mural'
import { defs, grad, type Part } from './parts/pen'
import { puffer } from './parts/puffer'
import { rat } from './parts/rat'
import { shots } from './parts/shots'
import { shroom } from './parts/shroom'
import { tadpole } from './parts/tadpole'
import { vine } from './parts/vine'
import { wyrm } from './parts/wyrm'

/** 每个世界像素对应的贴图像素。画面放大后仍有富余 */
const ART_SCALE = 5

/**
 * 角色部件全部是原创 SVG，启动时栅格化成贴图。每个部件以关节为原点，便于骨骼旋转。
 * 零件分文件放在 parts 里：每种敌人、每一关的布景各一个，在这里汇总。零件名不能重复
 */
export const shelves: Record<string, Part>[] = [
  monkey,
  shroom, jar, brute, vine, bell, heron, puffer, tadpole, rat, guard, copycat, brush, wyrm, catfish, lotus, clam, shots,
  cloud, ferry, mural, home, abyss, common, dojo,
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

const svgText = ({ box: [x, y, w, h], body }: Part, scale: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="${x} ${y} ${w} ${h}" stroke-linejoin="round" stroke-linecap="round">${defs}${body}</svg>`

const dataUrl = (part: Part, scale: number) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText(part, scale))}`

/** 技能面板用的图标地址 */
export const iconUrl = (id: SkillId) => dataUrl(icons[id], 3)

export const gearUrl = (slot: Slot, theme: Theme) => dataUrl(gearPart(slot, theme), 2)

/** 界面里直接用到的部件图，比如铁砧和灵砂 */
export const partUrl = (key: string, scale = 2) => dataUrl(parts[key], scale)

/** 把若干部件按位置拼成一张静态立绘，用在行囊里 */
export function figureUrl(armor?: Theme, weapon?: Theme) {
  const at = (key: string, x: number, y: number, angle = 0, sx = 1) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${sx} 1)">${parts[key].body}</g>`
  const body = [
    at('upperArm', -6, -54, 118), at('forearm', -14.6, -38, 62),
    at('flap', -5, -30, 12), at('thigh', -4, -30, 104), at('shin', -8.4, -12.6, 88), at('foot', -8, 5),
    at('thigh', 5, -30, 72), at('shin', 10.6, -12.8, 92), at('foot', 10, 5),
    at('torso', 0, -30, 3), at('flap', 3, -29, -3), at('head', 1.6, -58, 2),
    at('shaft', 34, 2, -90, 3.6), at('hoop', 34, -76, -90), at('hoop', 34, 6, 90),
    at('upperArm', 5, -53, 52), at('forearm', 16.4, -38.4, -8),
  ].join('')
  const colors: Record<string, [string, string, string]> = {}
  if (armor) colors.coat = tones[armor].main
  if (weapon) colors.gold = tones[weapon].main
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(recolor(svgText({ box: [-46, -108, 100, 124], body }, 4), colors))}`
}

/** 全部部件的 SVG 源码，供测试检查格式 */
export const artSources = () => Object.entries(sources())

const sheet = (): Record<string, Part> => ({
  ...parts,
  ...Object.fromEntries(Object.entries(icons).map(([id, part]) => [`icon-${id}`, part])),
})

/** 每张贴图的 SVG 源码，含换装后的配色版本和装备图标 */
function sources(scale = 1): Record<string, string> {
  const out = Object.fromEntries(Object.entries(sheet()).map(([key, part]) => [key, svgText(part, scale)]))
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
  return scene.add.image(0, 0, key).setOrigin(-x / w, -y / h).setScale(1 / ART_SCALE)
}
export const PART_SCALE = 1 / ART_SCALE

const sheetBox = (key: string) => (key.startsWith('gear-') ? gearBox : key.startsWith('icon-') ? icons[key.slice(5) as SkillId].box : parts[key].box)
