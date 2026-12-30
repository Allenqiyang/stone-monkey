import type { Part } from './pen'
import { aura, box, DETAIL, EDGE, flow, gradient, hueDown, ink, q, r1, roll, slab, span, wash, type Hue, type Pt } from './scenic'
import { beam, lattice, pillar, tiled } from './timber'

/**
 * 蜃气楼台：老蜃吐出来的幻景。楼阁越往下越淡，底下化在雾里。
 * 老蜃是紫壳、粉珊瑚、绿苔、灰瓦的小塔，所以这里只用淡金、青白和冰蓝
 */
const goldTile: Hue = ['#fff0c4', '#e0ae78', '#8c5c74']
const ice: Hue = ['#f4ffff', '#a4d8ec', '#5078b8']
const jade: Hue = ['#ffffff', '#d4def0', '#7c8cc4']
const pearlRed: Hue = ['#ffd4c0', '#e08c98', '#8c5088']
const GOLD = '#ffdc94'

/** 从上往下渐渐化开。solid 以上是实的，gone 以下就没了 */
const melt = (id: string, [x, y, w, h]: Part['box'], solid: number, gone: number, body: string) =>
  `<defs><linearGradient id="${id}G" gradientUnits="userSpaceOnUse" x1="0" y1="${solid}" x2="0" y2="${gone}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="${id}" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${id}G)"/></mask></defs><g mask="url(#${id})">${body}</g>`

/** 一绺卷起来的雾，像年画里的云头 */
const curl = (x: number, y: number, s: number, dir: number, color = '#ffffff', opacity = 0.7) => {
  const d = `M${q(x - dir * s * 2.6, y + s * 0.5)}C${q(x - dir * s * 1.6, y + s * 0.4)} ${q(x - dir * s * 1.2, y - s * 0.1)} ${q(x - dir * s * 0.8, y - s * 0.4)}C${q(x - dir * s * 0.2, y - s * 1.2)} ${q(x + dir * s * 1.1, y - s)} ${q(x + dir * s, y)}C${q(x + dir * s * 0.9, y + s * 0.7)} ${q(x, y + s * 0.6)} ${q(x + dir * s * 0.1, y + s * 0.1)}`
  return ink(d, color, s * 0.24, opacity)
}
const bank = (list: [number, number, number][], opacity: number) => `<defs>${aura('mrBank', '#fff4fa', 0.95)}</defs><g fill="url(#mrBank)" opacity="${opacity}">${list.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r1(r * 1.25)}" ry="${r1(r * 0.5)}"/>`).join('')}</g>`

const storey = (i: number, y: number, half: number, high: number) => `
  ${slab(box(-half, y - high, half * 2, high), '#a8688c', 1.6)}${wash(box(-half, y - high, half * 2, high * 0.3), '#5c3470', 0.5)}
  ${Array.from({ length: 3 }, (_, k) => lattice(-half + 7 + (k * (half * 2 - 14)) / 3 + 3, y - high + 10, (half * 2 - 14) / 3 - 6, high - 20, k === 1 ? 'step' : 'grid', 1, '#8c5078')).join('')}
  ${[-1, -0.36, 0.36, 1].map((u) => pillar(u * half, y - high, 3.8, high, pearlRed)).join('')}
  ${beam(-half - 13, y - 15, half * 2 + 26, 4, jade, 1.2)}${Array.from({ length: Math.round(half / 6) }, (_, k) => ink(`M${q(-half - 9 + (k * (half * 2 + 18)) / (Math.round(half / 6) - 1), y - 11)}v11`, '#c8d4ec', 2.4)).join('')}${beam(-half - 15, y - 2, half * 2 + 30, 6, jade, 1.3)}
  ${tiled(`mt${i}`, { x: 0, y: y - high + 2, top: half - 6, foot: half + 34, high: 30, lift: 19, hue: goldTile, seed: i * 9, bare: true })}
  ${[-1, 1].map((d) => `${ink(`M${d * (half + 32)},${y - high - 14} v8`, EDGE, 1.3)}${slab(`M${d * (half + 32) - 3},${y - high - 6} h6 l2,7 h-10Z`, GOLD, 1)}`).join('')}`

const parts: Record<string, Omit<Part, 'detail'>> = {
  /** 雾里浮着的金顶楼阁 */
  mirageTower: {
    box: [-156, -420, 312, 428],
    body: melt('mtFade', [-156, -420, 312, 428], -150, 0, `
      ${storey(0, 0, 92, 82)}${storey(1, -98, 78, 74)}${storey(2, -188, 63, 66)}
      ${slab(box(-46, -302, 92, 28), '#a8688c', 1.5)}${lattice(-38, -298, 76, 19, 'bars', 1, '#8c5078')}
      ${tiled('mtTop', { x: 0, y: -294, top: 9, foot: 84, high: 74, lift: 21, hue: goldTile, seed: 40, bare: true })}
      ${slab('M-11,-364 L-7,-373 H7 L11,-364Z', '#e0ae78', 1.4)}<circle cx="0" cy="-380" r="7.6" fill="#fff0c4" stroke="${EDGE}" stroke-width="1.5"/>${ink('M0,-388 V-414 M-5,-397 h10 M-3.4,-404 h6.8', GOLD, 2.4)}`)
      + bank([[-92, -34, 54], [84, -48, 62], [-20, -14, 88], [40, -84, 40]], 0.62) + curl(-96, -58, 13, 1) + curl(104, -76, 15, -1) + curl(30, -30, 11, 1, '#ffffff', 0.55),
  },
  /** 龙宫大殿：一溜金瓦，两头翘着鱼龙吻 */
  mirageHall: {
    box: [-246, -286, 492, 294],
    body: melt('mhFade', [-246, -286, 492, 294], -110, 2, `
      ${slab(box(-178, -146, 356, 152), '#a8688c', 1.8)}${wash(box(-178, -146, 356, 30), '#5c3470', 0.5)}
      ${[-162, -106, 58, 114].map((x, i) => lattice(x, -122, 48, 88, i % 2 ? 'step' : 'grid', 1, '#8c5078')).join('')}
      <defs><radialGradient id="mhDoor" cx=".5" cy=".6" r=".7"><stop offset="0" stop-color="#fffbe0"/><stop offset=".6" stop-color="#ffd48c"/><stop offset="1" stop-color="#d0807c"/></radialGradient></defs><path d="M-38,6 V-100 C-38,-124 38,-124 38,-100 V6Z" fill="url(#mhDoor)" stroke="${EDGE}" stroke-width="2"/>${ink('M0,-116 V6 M-19,-114 V6 M19,-114 V6', '#c87c84', 1.8, 0.6)}
      ${[-176, -110, -48, 48, 110, 176].map((x) => pillar(x, -150, 6.6, 156, pearlRed) + ink(`M${x - 5},-128 q10,7 0,16 q10,7 0,16 q10,7 0,16`, GOLD, 1.8, 0.8)).join('')}
      ${beam(-192, -158, 384, 13, jade)}${Array.from({ length: 15 }, (_, i) => ink(`M${-176 + i * 25},-151 q5,-6 10,0 t10,0`, '#7c9cd4', 1.6, 0.8)).join('')}
      ${tiled('mhLow', { x: 0, y: -154, top: 166, foot: 228, high: 40, lift: 22, hue: goldTile, seed: 3, bare: true })}
      ${slab(box(-150, -212, 300, 20), '#a8688c', 1.5)}${Array.from({ length: 11 }, (_, i) => ink(`M${-136 + i * 27},-202 l5,-5 l5,5 l-5,5Z`, GOLD, 1.5, 0.9)).join('')}
      ${tiled('mhTop', { x: 0, y: -206, top: 106, foot: 190, high: 52, lift: 20, hue: goldTile, seed: 13 })}
      ${[-1, 1].map((d) => `<g transform="translate(${d * 106} -262) scale(${d} 1)">${slab('M-8,8 C-6,-8 4,-18 18,-20 C10,-14 10,-8 14,-4 C6,-4 4,2 6,8Z', GOLD, 1.5)}<circle cx="4" cy="-4" r="1.6" fill="${EDGE}"/></g>`).join('')}`)
      + bank([[-170, -30, 76], [160, -36, 84], [0, -12, 120], [-70, -60, 44], [90, -72, 40]], 0.62) + curl(-176, -60, 16, 1) + curl(178, -66, 17, -1) + curl(-52, -30, 12, -1, '#ffffff', 0.55) + curl(70, -34, 13, 1, '#ffffff', 0.55),
  },
  /** 冰一样的珊瑚，枝梢发亮 */
  iceCoral: {
    box: [-120, -196, 252, 204],
    body: (() => {
      let out = ''
      const tips: Pt[] = []
      const grow = (x: number, y: number, a: number, len: number, w: number, depth: number, seed: number) => {
        const [mx, my] = [x + Math.cos(a) * len * 0.5 + Math.cos(a + 1.57) * len * 0.12 * (roll(seed) - 0.5) * 2, y - Math.sin(a) * len * 0.5]
        const [ex, ey] = [x + Math.cos(a) * len, y - Math.sin(a) * len]
        const d = flow([[x, y], [mx, my], [ex, ey]])
        out += ink(d, EDGE, w + 3) + ink(d, depth > 2 ? ice[0] : ice[1], w) + ink(flow([[x + w * 0.2, y], [mx + w * 0.22, my], [ex + w * 0.1, ey]]), '#ffffff', w * 0.24, 0.8)
        if (depth >= 4 || len < 11) { tips.push([ex, ey]); return }
        const forks = depth === 0 ? 3 : 2
        for (let i = 0; i < forks; i++) grow(ex, ey, a + (i - (forks - 1) / 2) * span(seed + i * 3, 0.55, 0.86) + (Math.PI / 2 - a) * 0.16, len * span(seed + i * 7, 0.66, 0.86), w * 0.7, depth + 1, seed * 3 + i + 1)
      }
      grow(-34, 4, 1.92, 46, 9, 0, 2)
      grow(26, 4, 1.3, 52, 10, 0, 7)
      return `<defs>${aura('icTip', '#c4fcff', 0.8)}${hueDown('icBase', jade)}</defs><ellipse cx="0" cy="-96" rx="96" ry="88" fill="url(#icTip)" opacity=".3"/>${out}${tips.map(([x, y]) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="9" fill="url(#icTip)"/><circle cx="${r1(x)}" cy="${r1(y)}" r="2.6" fill="#ffffff"/>`).join('')}
        ${slab('M-78,6 C-70,-14 -44,-20 -24,-14 C-8,-22 22,-22 40,-14 C58,-18 74,-8 78,6Z', 'icBase', 1.7)}${ink('M-62,-4 C-46,-12 -32,-10 -22,-8 M4,-12 C18,-14 28,-10 38,-8', '#ffffff', 1.8, 0.8)}`
    })(),
  },
  /** 青玉的灯柱，顶上托着一团青白的火 */
  mirageLamp: {
    box: [-44, -196, 88, 204],
    body: `<defs>${hueDown('mlJade', jade)}${gradient('mlFire', [[0, '#ffffff'], [0.5, '#c4f8ff'], [1, '#78b4f0']])}${aura('mlGlow', '#c4f4ff', 0.75)}</defs>
      <circle cx="0" cy="-160" r="42" fill="url(#mlGlow)"/>${slab('M-20,6 L-16,-12 H16 L20,6Z', 'mlJade', 1.6)}${slab('M-12,-12 L-9,-22 H9 L12,-12Z', 'mlJade', 1.4)}${pillar(0, -118, 6.4, 96, jade)}
      ${ink('M-6,-104 q12,7 12,17 q0,9 -12,15 q12,7 12,17 q0,9 -12,14', '#8ca4dc', 2.4, 0.9)}${ink('M-5,-103 q12,7 12,17 q0,9 -12,15 q12,7 12,17 q0,9 -12,14', '#ffffff', 1, 0.8)}
      ${slab('M-9,-118 C-28,-120 -32,-134 -26,-142 C-20,-134 -12,-132 0,-132 C12,-132 20,-134 26,-142 C32,-134 28,-120 9,-118Z', 'mlJade', 1.6)}${ink('M-24,-137 C-16,-128 16,-128 24,-137', '#ffffff', 1.5, 0.9)}
      ${slab('M0,-190 C4,-176 17,-170 15,-154 C14,-142 7,-134 0,-134 C-7,-134 -14,-142 -15,-154 C-16,-166 -6,-170 0,-190Z', 'mlFire', 1.5)}${wash('M1,-172 C4,-162 9,-158 7,-149 C5,-142 -5,-142 -7,-149 C-8,-157 0,-160 1,-172Z', '#ffffff', 0.95)}`,
  },
  /** 青玉栏杆，望柱上雕着浪花 */
  jadeRail: {
    box: [-112, -74, 224, 82],
    body: `<defs>${hueDown('jrJade', jade)}</defs>
      ${[-108, -36, 36].map((x) => `${slab(box(x + 6, -48, 60, 30), 'jrJade', 1.4)}${ink(`M${x + 14},-26 c3,-16 18,-16 18,-6 c0,7 -9,6 -8,0 M${x + 32},-26 c3,-13 17,-15 18,-6 c1,7 -9,7 -8,1 M${x + 11},-24 h48`, '#7c9cd4', 1.8, 0.9)}`).join('')}
      ${beam(-110, -56, 220, 7, jade, 1.4)}${beam(-110, -18, 220, 6, jade, 1.4)}${slab('M-112,6 L-110,-10 H110 L112,6Z', 'jrJade', 1.4)}
      ${[-108, -36, 36, 108].map((x) => `${pillar(x, -60, 5, 66, jade)}${slab(`M${x - 6.4},-60 h12.8 C${x + 9},-68 ${x + 3},-70 ${x + 2},-73 C${x - 2},-70 ${x - 9},-68 ${x - 6.4},-60Z`, 'jrJade', 1.3)}`).join('')}`,
  },
  /** 石头上卷起的一朵浪，凝住不动 */
  waveStone: {
    box: [-92, -128, 184, 136],
    body: `<defs>${hueDown('wvIce', ice)}</defs>
      ${slab('M-84,6 C-86,-30 -64,-66 -30,-86 C-4,-102 30,-104 48,-84 C62,-68 54,-46 36,-46 C22,-46 18,-60 28,-64 C10,-68 -2,-52 6,-34 C12,-20 34,-18 46,-28 C62,-40 82,-26 80,6Z', 'wvIce', 2)}
      ${wash('M-84,6 C-86,-30 -64,-66 -30,-86 C-44,-60 -46,-30 -30,6Z', ice[2], 0.5)}
      ${ink('M-70,0 C-70,-34 -48,-64 -18,-80 M-52,2 C-54,-30 -34,-56 -8,-70 M-32,4 C-36,-22 -22,-40 -8,-50 M-10,4 C-12,-10 -8,-18 0,-24 M20,4 C28,-8 44,-14 58,-18 M42,4 C50,-4 60,-8 70,-8', '#ffffff', 2.2, 0.75)}
      ${[[44, -96, 5], [58, -88, 3.6], [30, -106, 4], [64, -72, 3], [-34, -98, 3.4], [12, -112, 3], [74, -40, 3.4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff" stroke="${EDGE}" stroke-width="1.1"/>`).join('')}`,
  },
  /** 飘着的绸带幡，底下坠着玉 */
  mirageBanner: {
    box: [-34, -284, 120, 292],
    body: `<defs>${hueDown('mrSilk', ['#fff4dc', '#f0c4a8', '#b0789c'])}${hueDown('mrJade', jade)}</defs>${pillar(-14, -262, 4, 268, jade)}<circle cx="-14" cy="-268" r="6.4" fill="${GOLD}" stroke="${EDGE}" stroke-width="1.5"/>${beam(-18, -250, 78, 6, jade, 1.4)}
      ${slab('M-4,-244 C10,-240 34,-248 54,-244 C48,-200 62,-160 52,-112 L38,-92 L26,-108 L12,-90 L-2,-110 C8,-160 -8,-200 -4,-244Z', 'mrSilk', 1.7)}${ink('M8,-238 C16,-196 4,-156 12,-112 M40,-240 C36,-196 48,-156 40,-112', '#b0789c', 1.5, 0.55)}
      <circle cx="25" cy="-190" r="16" fill="none" stroke="#d08c7c" stroke-width="2.4"/>${ink('M14,-188 q6,-7 11,0 t11,0 M16,-180 q5,-5 9,0 t9,0 M20,-196 q5,-5 10,0', '#d08c7c', 2)}
      ${ink('M12,-90 v14 M38,-92 v16', GOLD, 1.8)}${[12, 38].map((x) => slab(`M${x},-78 l5,8 l-5,10 l-5,-10Z`, 'mrJade', 1.2)).join('')}${slab('M-28,6 L-24,-10 H-4 L0,6Z', 'mrJade', 1.5)}`,
  },
}

/** 蜃楼的布景都用同一个精度 */
export const mirage: Record<string, Part> = Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, { ...part, detail: DETAIL }]))
