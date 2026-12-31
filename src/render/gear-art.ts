import type { Slot, Theme } from '../core/gear'

const LINE = '#1c1728'

/** 每套装备的三段主色和点缀色 */
export const tones: Record<Theme, { main: [string, string, string]; accent: [string, string, string]; tint: number }> = {
  shroom: { main: ['#8fe6cf', '#2f9c90', '#16545a'], accent: ['#fff0b0', '#ffc94f', '#b9741c'], tint: 0x58d0b4 },
  jar: { main: ['#ffc58a', '#c8683a', '#6b2d1a'], accent: ['#c9fff6', '#5fd0c6', '#23757c'], tint: 0xff9a5a },
  vine: { main: ['#d7a2ff', '#7d3fb8', '#3c1a63'], accent: ['#e6ff9c', '#a6d85c', '#4b8a34'], tint: 0xc58bff },
  brute: { main: ['#c6c2d8', '#7f7898', '#443d5a'], accent: ['#d3ee7e', '#86b043', '#3f6428'], tint: 0xc6c2d8 },
  bell: { main: ['#bfeccf', '#54957f', '#234840'], accent: ['#fff0ad', '#f7bd3e', '#b86c14'], tint: 0x9fe8d0 },
  heron: { main: ['#f6faff', '#a9b9d6', '#56668c'], accent: ['#ffd98a', '#e08a2c', '#8f4a14'], tint: 0xdfe9ff },
  puffer: { main: ['#ffd58a', '#f0562c', '#96201a'], accent: ['#fff6c8', '#ffd04a', '#c07a14'], tint: 0xff8a4a },
  catfish: { main: ['#8fb4b8', '#3f616c', '#1c313c'], accent: ['#f0b482', '#a5613a', '#54301e'], tint: 0x7fb0ba },
  lotus: { main: ['#ffe6f0', '#ff94b8', '#b8407a'], accent: ['#c8f0a0', '#58b06a', '#1f6a4a'], tint: 0xffa8c8 },
  clam: { main: ['#d8ccff', '#7a69bd', '#372b66'], accent: ['#ffffff', '#e0d4ff', '#9a88d4'], tint: 0xbfaaff },
  tadpole: { main: ['#b9b3dc', '#6f68a0', '#38335c'], accent: ['#b8f0cc', '#4fae86', '#1f5f4c'], tint: 0x9a92cc },
  rat: { main: ['#ffdc8a', '#e2952e', '#8a4a12'], accent: ['#f2c4a0', '#b46c3e', '#5c2f1a'], tint: 0xffb84a },
  guard: { main: ['#ff9a7c', '#cc3a2c', '#74161c'], accent: ['#fff0ad', '#f7bd3e', '#b86c14'], tint: 0xf0583c },
  copycat: { main: ['#fffaf0', '#e8dbc2', '#a5947a'], accent: ['#8d86b8', '#4a4270', '#1f1a36'], tint: 0xf3e8d2 },
  brush: { main: ['#ffeeb0', '#dcae4a', '#8a5e1c'], accent: ['#7a71a8', '#3a3260', '#17132a'], tint: 0xe3bd62 },
  swallow: { main: ['#8d91b8', '#51547e', '#2d2e4e'], accent: ['#ff8462', '#e0402e', '#9c1f24'], tint: 0xff6a4a },
  weasel: { main: ['#ffd98f', '#dc9a40', '#935922'], accent: ['#8fb0e6', '#3f62a8', '#1d2f5c'], tint: 0xf2b85a },
  flyer: { main: ['#ff8f8c', '#d8405a', '#8a1f3c'], accent: ['#fffaf0', '#f0dfc0', '#b99e76'], tint: 0xff7a8c },
  bamboo: { main: ['#f3dc8e', '#c9a24a', '#7a5a20'], accent: ['#ffffff', '#f4ead2', '#bfae8c'], tint: 0xe8cc7a },
  kite: { main: ['#ff9a6e', '#d63a28', '#7e1820'], accent: ['#9fe6f0', '#2f8fb4', '#164a72'], tint: 0xff8a50 },
}

const f = (d: string, fill: string, extra = 'stroke-width="1.6"') => `<path d="${d}" fill="${fill}" stroke="${LINE}" ${extra}/>`
const MAIN = 'url(#gearMain)'
const ACC = 'url(#gearAccent)'
const shine = (d: string, width = 1.5, opacity = 0.7) => `<path d="${d}" fill="none" stroke="#ffffff" stroke-width="${width}" stroke-opacity="${opacity}"/>`
const dark = (d: string, width = 1.4) => `<path d="${d}" fill="none" stroke="${LINE}" stroke-width="${width}" stroke-opacity=".75"/>`

/** 套装纹饰：伞菇、陶瓮、藤叶、苔石、古钟；翎羽、河灯、铁锚、莲花、蚌珠；墨滴、油灯、门环、毛笔、龙睛；剪刀尾、皮囊、线拐、竹节、龙头 */
const motif: Record<Theme, string> = {
  shroom: f('M-2.6,1 L-2,7 L2.4,7 L2.6,1Z', '#ffe9c6') + f('M-8,2 C-8,-8 8,-8 8,2 C4,0 -4,0 -8,2Z', ACC),
  jar: f('M-4,-6 L4,-6 L3.4,-3.6 C9,0 8,7 3,8 L-3,8 C-8,7 -9,0 -3.4,-3.6Z', ACC) + dark('M-6,1 C-2,3 2,3 6,1'),
  vine: f('M0,8 C-9,4 -8,-6 0,-9 C8,-6 9,4 0,8Z', ACC) + dark('M0,7 L0,-6 M0,1 L-4,-2 M0,1 L4,-2'),
  brute: f('M-7,6 L-8,-2 L-2,-8 L6,-6 L8,2 L4,7Z', ACC) + dark('M-2,-8 L0,-1 L-7,2 M0,-1 L6,3'),
  bell: f('M-7,6 C-5,3 -6,-7 0,-8 C6,-7 5,3 7,6Z', ACC) + `<circle cx="0" cy="7.6" r="1.9" fill="#ff8a3c" stroke="${LINE}" stroke-width="1.1"/>`,
  heron: f('M-6,8 C-9,-2 -2,-9 8,-9 C9,1 4,8 -3,8Z', ACC) + dark('M-7,9 L5,-6 M-3,4 L-4,-1 M0,0 L0,-5 M-1,2 L4,2'),
  puffer: f('M-8,0 C-8,-9 8,-9 8,0 C8,8 -8,8 -8,0Z', ACC) + dark('M-3,-6 C-5,-2 -5,2 -3,6 M3,-6 C5,-2 5,2 3,6') + f('M-3,-7 L3,-7 L2,-9.6 L-2,-9.6Z', '#fff0cf', 'stroke-width="1.1"'),
  catfish: f('M-1.8,-6 L1.8,-6 L1.8,4 C5,3 6,0 6,-2 L9,1 C8,6 4,9 0,9 C-4,9 -8,6 -9,1 L-6,-2 C-6,0 -5,3 -1.8,4Z', ACC, 'stroke-width="1.3"') + `<circle cx="0" cy="-8" r="2.4" fill="none" stroke="${LINE}" stroke-width="1.8"/>`,
  lotus: f('M0,7 C-9,7 -10,0 -9,-4 C-6,-4 -4,-2 -3,0 C-4,-5 -2,-8 0,-10 C2,-8 4,-5 3,0 C4,-2 6,-4 9,-4 C10,0 9,7 0,7Z', ACC),
  clam: f('M-9,3 C-10,-6 -4,-9 0,-9 C4,-9 10,-6 9,3 C4,8 -4,8 -9,3Z', ACC) + dark('M0,6 L0,-8 M-2,6 L-6,-6 M2,6 L6,-6') + `<circle cx="0" cy="5" r="2.4" fill="#fff" stroke="${LINE}" stroke-width="1.1"/>`,
  tadpole: f('M0,-10 C4,-4 7.6,0 7.6,4 C7.6,8 3.6,9.6 0,9.6 C-3.6,9.6 -7.6,8 -7.6,4 C-7.6,0 -4,-4 0,-10Z', ACC) + shine('M-4.4,3 C-4.4,5.4 -3,7 -1,7.2', 1.6, 0.9),
  rat: f('M0,-1 C-5,-4 -2,-7 0,-11 C2,-7 5,-4 0,-1Z', '#ff7a2c', 'stroke-width="1.3"') + f('M-9,0 L9,0 C8,6 5,8.6 0,8.6 C-5,8.6 -8,6 -9,0Z', ACC) + shine('M-6,2 C-5,4.6 -4,5.6 -2,6.2'),
  guard: `<circle cx="0" cy="3" r="6" fill="none" stroke="${LINE}" stroke-width="4.6"/><circle cx="0" cy="3" r="6" fill="none" stroke="#ffe08a" stroke-width="2.2"/>` + f('M-5.4,-3 C-7,-9 7,-9 5.4,-3 C4,0 -4,0 -5.4,-3Z', ACC, 'stroke-width="1.4"') + dark('M-2.4,-5 L-1,-4 M2.4,-5 L1,-4', 1.3),
  copycat: f('M6,-10 L10,-6 L0.6,3.4 L-3.4,-0.6Z', '#c98d55', 'stroke-width="1.4"') + f('M0.6,3.4 L-3.4,-0.6 C-8,1.4 -8.4,6 -10,10 C-6,8.4 -1.4,8 0.6,3.4Z', ACC, 'stroke-width="1.4"'),
  brush: f('M-10,0 C-5,-8 5,-8 10,0 C5,8 -5,8 -10,0Z', '#fff6d8', 'stroke-width="1.5"') + `<circle cx="0" cy="0" r="4.8" fill="url(#gearAccent)" stroke="${LINE}" stroke-width="1.2"/><ellipse cx="0" cy="0" rx="1.3" ry="3.6" fill="#ffd23c"/>`,
  swallow: f('M0,-9 C3,-6 3.6,-2 2.6,1 C5,4 7,7 9.6,10 C5.6,9.6 2.4,7.6 0,4.6 C-2.4,7.6 -5.6,9.6 -9.6,10 C-7,7 -5,4 -2.6,1 C-3.6,-2 -3,-6 0,-9Z', ACC, 'stroke-width="1.4"') + shine('M0,-6 L0,1', 1.6, 0.9),
  weasel: f('M-2.6,-5.4 C-9,-4 -10.4,3 -7,7 C-3.6,10.4 3.6,10.4 7,7 C10.4,3 9,-4 2.6,-5.4Z', ACC, 'stroke-width="1.4"') + f('M-3.4,-9.6 L3.4,-9.6 L2.4,-5 L-2.4,-5Z', '#fff0cf', 'stroke-width="1.2"') + f('M-0.6,0 L5,-0.4 L5,4.8 L-0.4,4.4Z', '#ffd98f', 'stroke-width="1"') + dark('M0.8,-1.2 L0.8,1 M3.6,-1.4 L3.6,0.8', 1),
  flyer: f('M-7,-8.6 L-4,-8.6 L-4,8.6 L-7,8.6Z M4,-8.6 L7,-8.6 L7,8.6 L4,8.6Z', '#c98d55', 'stroke-width="1.2"') + f('M-8,-5 L8,-5 L8,5 L-8,5Z', ACC, 'stroke-width="1.4"') + dark('M-8,-2 L8,-3 M-8,1 L8,0 M-8,4 L8,3', 1.1),
  bamboo: f('M-3.6,-10 L3.6,-10 L3.6,-3.4 L-3.6,-3.4Z M-3.6,-2.4 L3.6,-2.4 L3.6,3.6 L-3.6,3.6Z M-3.6,4.6 L3.6,4.6 L3.6,10 L-3.6,10Z', ACC, 'stroke-width="1.3"') + f('M3.6,-3 C7,-7 10,-6.6 11,-5 C9,-2.6 6,-2 3.6,-3Z M-3.6,4 C-7,0 -10,0.4 -11,2 C-9,4.4 -6,5 -3.6,4Z', '#8fc45a', 'stroke-width="1.1"'),
  kite: f('M-2,-8.4 L-7,-10.6 L-6.4,-6.4 L-11,-6 L-8.6,-2 L-11.6,1.6 L-7.6,3 L-8.4,8 L-2,6Z', ACC, 'stroke-width="1.3"') + dark('M0,-8 L-2.4,-12 M3,-8 L3.4,-12', 2.6) + f('M-5,-5.6 C-2,-9 3.4,-8.6 5,-5 C8.4,-6.6 11.6,-4.4 11.2,-1 C11,1.6 8,2 5,1.8 L0,2.2 L-4,6 C-7,2.6 -7,-2.6 -5,-5.6Z', '#fff3d6', 'stroke-width="1.4"') + f('M-3.4,5.4 C1,9.6 7.4,9 10.6,4.6 C7,4.8 3,4.4 0,2.6Z', '#e0402e', 'stroke-width="1.2"') + `<circle cx="0.6" cy="-3.2" r="2.5" fill="#fff" stroke="${LINE}" stroke-width="1.1"/><circle cx="1.4" cy="-2.8" r="1.2" fill="${LINE}"/><circle cx="8.6" cy="-2.6" r="0.9" fill="${LINE}"/>`,
}
const mark = (theme: Theme, x: number, y: number, scale = 1) => `<g transform="translate(${x} ${y}) scale(${scale})">${motif[theme]}</g>`

const shapes: Record<Slot, (theme: Theme) => string> = {
  weapon: (t) => `
    ${f('M-19.4,15.6 L15.6,-19.4 L19.4,-15.6 L-15.6,19.4Z', '#3b3f52')}${shine('M-15,13 L13,-15', 1.2, 0.5)}
    ${f('M-21,14 L-13,6 L-6,13 L-14,21Z', MAIN)}${f('M6,-13 L14,-21 L21,-14 L13,-6Z', MAIN)}
    ${dark('M-17,10 L-10,17 M10,-17 L17,-10')}${mark(t, 0, 0, 0.95)}`,
  crown: (t) => `
    ${f('M-20,8 C-21,-2 -17,-6 -14,-14 L-7,-5 L0,-19 L7,-5 L14,-14 C17,-6 21,-2 20,8 C8,14 -8,14 -20,8Z', MAIN)}
    ${f('M-20,6 C-8,12 8,12 20,6 L20,13 C8,19 -8,19 -20,13Z', ACC)}${shine('M-15,-6 C-16,-2 -17,1 -17,4')}${mark(t, 0, 2, 0.85)}`,
  armor: (t) => `
    ${f('M-9,-19 C-4,-14 4,-14 9,-19 L20,-12 L15,-1 L12,-3 L14,18 C6,22 -6,22 -14,18 L-12,-3 L-15,-1 L-20,-12Z', MAIN)}
    ${f('M-13,8 C-4,11 4,11 13,8 L13.6,13 C4,16 -4,16 -13.6,13Z', ACC)}${dark('M0,-15 L0,7 M-9,-6 C-6,-3 -3,-2 0,-2 M9,-6 C6,-3 3,-2 0,-2')}
    ${shine('M-15,-12 L-10,-15')}${mark(t, 0, -3, 0.85)}`,
  wrist: (t) => `
    ${f('M-15,-15 C-6,-19 6,-19 15,-15 L11,16 C4,19 -4,19 -11,16Z', MAIN)}
    ${f('M-15.6,-15 C-6,-20 6,-20 15.6,-15 L15,-9 C6,-13 -6,-13 -15,-9Z', ACC)}${f('M-12,10 C-4,13 4,13 12,10 L11.4,16 C4,19 -4,19 -11.4,16Z', ACC)}
    ${shine('M-10,-6 L-8.6,7')}${mark(t, 0, 0, 1)}`,
  boots: (t) => `
    ${f('M-12,-19 L4,-19 C4,-8 5,-2 9,3 C16,5 22,8 22,14 L22,17 L-14,17 C-15,6 -11,-4 -12,-19Z', MAIN)}
    ${f('M-15,14 L22.6,14 L22,20 L-15,20Z', '#fff0cf')}${f('M-13,-20 L5,-20 L5,-13 L-13,-13Z', ACC)}
    ${dark('M4,2 L-1,6 M8,5 L4,10')}${shine('M-8,-10 L-9,4')}${mark(t, -3, 2, 0.8)}`,
  charm: (t) => `
    <path d="M-10,-21 C-4,-12 4,-12 10,-21" fill="none" stroke="#c4301f" stroke-width="3"/><path d="M0,-14 L0,-8" stroke="#c4301f" stroke-width="3"/>
    ${f('M0,-11 L12,0 L0,13 L-12,0Z', MAIN)}${mark(t, 0, 1, 0.82)}
    <path d="M-3,13 L-4,22 M0,13 L0,23 M3,13 L4,22" stroke="#c4301f" stroke-width="2"/>${shine('M-7,-1 L-1,-7')}`,
}

export const gearBox: [number, number, number, number] = [-25, -25, 50, 50]
export const gearBody = (slot: Slot, theme: Theme) => shapes[slot](theme)
