import { boulder, cane, leaf, marble, NOON, plaster, pole, RIM, skirt, sl, slate, stick, toyKite, wood } from './daylight'
import type { Part } from './pen'
import { box, DETAIL, hueAcross, hueDown, ink, q, r1, wash, type Hue } from './scenic'

/** 晒鸢场和摘星台的布景：染坊、染缸、石碾、晒架；石牌坊、断掉的旧线桩、褪色的祭幡竿、云纹石栏 */

/** 一口大染缸，缸口汪着染料 */
function vat(x: number, w: number, h: number, dye: Hue, id: string): string {
  return `<defs>${hueAcross(id, ['#f0b48c', '#c08466', '#80564e'])}</defs>${sl(`M${x - w * 0.78},5 C${x - w * 1.08},${-h * 0.4} ${x - w * 1.02},${-h * 0.8} ${x - w * 0.9},${-h} L${x + w * 0.9},${-h} C${x + w * 1.02},${-h * 0.8} ${x + w * 1.08},${-h * 0.4} ${x + w * 0.78},5Z`, id)}
    ${ink(`M${x - w * 0.98},${-h * 0.62} q${w * 0.98},8 ${w * 1.96},0 M${x - w * 0.98},${-h * 0.52} q${w * 0.98},8 ${w * 1.96},0`, '#80564e', 1.3, 0.7)}<ellipse cx="${x}" cy="${-h}" rx="${w}" ry="${r1(w * 0.24)}" fill="#e8b494" stroke="${RIM}" stroke-width="1.4"/><ellipse cx="${x}" cy="${-h + 0.6}" rx="${r1(w * 0.84)}" ry="${r1(w * 0.17)}" fill="${dye[1]}"/><path d="M${x - w * 0.5},${-h - 1} q${w * 0.4},-4 ${w * 0.9},0" stroke="${dye[0]}" stroke-width="2.4" fill="none"/>
    ${ink(`M${x + w * 0.62},${-h * 0.9} C${x + w * 0.8},${-h * 0.6} ${x + w * 0.76},${-h * 0.3} ${x + w * 0.62},0`, '#ffe6cc', 2.4, 0.8)}<path d="M${x - w * 0.3},${-h + 5} c-2,10 3,14 2,22 c4,-6 2,-14 6,-20Z" fill="${dye[1]}" fill-opacity=".9"/>`
}
const dyes: Record<string, Hue> = { red: ['#ffc0a8', '#ec6a58', '#b03e44'], blue: ['#c8ecff', '#4f9ed8', '#2f6aa8'], yellow: ['#fff4b0', '#f4bf3c', '#b8842c'], green: ['#dcf8c0', '#66bc78', '#3c8464'] }

const cloudScroll = (x: number, y: number, k: number, color: string, width = 2) =>
  ink(`M${x - 22 * k},${y + 8 * k} C${x - 32 * k},${y - 2 * k} ${x - 18 * k},${y - 12 * k} ${x - 11 * k},${y - 3 * k} C${x - 9 * k},${y - 17 * k} ${x + 11 * k},${y - 17 * k} ${x + 10 * k},${y - 2 * k} C${x + 20 * k},${y - 10 * k} ${x + 31 * k},${y} ${x + 21 * k},${y + 8 * k} H${x - 22 * k}`, color, width)

export const dyeworks: Record<string, Part> = {
  /** 染坊：白墙青瓦，门口垂着三色布帘 */
  dyeHouse: {
    box: [-156, -224, 312, 232], detail: DETAIL,
    body: `<defs>${hueAcross('dyeWall', plaster)}${hueDown('dyeRoof', slate)}${hueDown('dyeDoor', ['#a48a78', '#7f6c66', '#665c60'])}</defs>
      ${sl(box(-128, -126, 256, 131), 'dyeWall', 1.4)}${sl(box(-128, -12, 256, 17), '#c4c8c4', 1.2)}${ink('M-128,-4 H128 M-96,-12 V-4 M-40,-12 V-4 M70,-12 V-4 M104,-12 V-4', '#8f999e', 1)}
      ${sl(box(-46, -100, 92, 105), 'dyeDoor')}${wash('M-46,5 L-46,-40 L26,-100 L46,-100 L46,-56 L-20,5Z', '#fff2c0', 0.22)}
      ${[[-46, dyes.red], [-15, dyes.yellow], [16, dyes.blue]].map(([x, h]) => sl(`M${x},-100 h30 q-3,26 1,48 q-8,-4 -15,1 t-16,-1 q3,-24 0,-48Z`, (h as Hue)[1], 1.2) + ink(`M${Number(x) + 9},-97 q-2,22 0,42 M${Number(x) + 22},-97 q2,22 0,42`, (h as Hue)[0], 2, 0.8)).join('')}
      ${[-94, 88].map((x) => `${sl(box(x - 18, -92, 36, 34), '#8b7a74', 1.4)}${ink(`M${x - 18},-75 h36 M${x - 6},-92 v34 M${x + 6},-92 v34`, '#efc79a', 2.4)}${sl(box(x - 21, -58, 42, 5), '#efc79a', 1.1)}`).join('')}
      ${sl('M-154,-126 C-128,-132 -110,-150 -96,-184 L96,-184 C110,-150 128,-132 154,-126 L148,-118 L-148,-118Z', 'dyeRoof', 1.6)}
      ${ink(Array.from({ length: 19 }, (_, i) => { const u = i / 18 - 0.5; return `M${q(u * 288, -119)}Q${q(u * 220, -146)} ${q(u * 186, -183)}` }).join(''), '#4b6a84', 2, 0.62)}${ink(Array.from({ length: 18 }, (_, i) => { const u = (i + 0.5) / 18 - 0.5; return `M${q(u * 284 - 5, -119)}q5,6 10,0` }).join(''), '#dbe8ee', 2.4)}
      ${sl('M-108,-184 C-60,-196 60,-196 108,-184 L102,-176 L-102,-176Z', '#dbe8ee')}${sl('M-108,-184 C-118,-196 -110,-204 -100,-202 C-104,-196 -100,-190 -94,-187Z M108,-184 C118,-196 110,-204 100,-202 C104,-196 100,-190 94,-187Z', '#7698b0', 1.3)}${ink('M98,-182 C112,-150 130,-132 150,-126', NOON, 2.6, 0.95)}
      ${skirt(-134, -56, 7, leaf, 9)}${skirt(58, 134, 13, leaf, 9)}`,
  },
  dyeVats: {
    box: [-98, -92, 196, 98], detail: DETAIL,
    body: `${vat(-10, 28, 58, dyes.yellow, 'vatC')}${vat(-58, 34, 50, dyes.blue, 'vatA')}${vat(44, 38, 54, dyes.red, 'vatB')}${ink('M52,-54 L74,-88 M-66,-50 L-88,-82', '#a5764e', 4)}${ink('M53,-55 L75,-88 M-65,-51 L-87,-82', '#efc79a', 1.8)}${skirt(-92, 90, 17, leaf, 8)}`,
  },
  /** 石碾 */
  stoneRoller: {
    box: [-78, -86, 156, 92], detail: DETAIL,
    body: `<defs>${hueDown('rollBase', marble)}${hueAcross('rollStone', marble)}</defs>${sl('M-66,5 L-62,-20 L62,-20 L66,5Z', 'rollBase')}<ellipse cy="-21" rx="70" ry="14" fill="#eeeade" stroke="${RIM}" stroke-width="1.5"/><ellipse cy="-22" rx="56" ry="9" fill="none" stroke="#979fa6" stroke-width="1.6"/><ellipse cx="6" cy="-22" rx="46" ry="6" fill="#f4bf3c" fill-opacity=".5"/>
      ${pole(0, -80, -22, 4, wood)}${stick([[-6, -46, 3.4], [76, -50, 2.8]], wood)}${sl('M14,-64 C6,-56 6,-34 14,-26 L44,-28 C52,-36 52,-56 44,-64Z', 'rollStone')}<ellipse cx="44" cy="-46" rx="7.4" ry="18" fill="#f8f4e8" stroke="${RIM}" stroke-width="1.4"/><circle cx="44" cy="-46" r="4" fill="#a5764e"/>${ink('M18,-61 C12,-54 12,-38 18,-30 M27,-63 C22,-54 22,-38 27,-29', '#979fa6', 1.3)}${skirt(-74, 74, 23, leaf, 8)}`,
  },
  /** 晒架：两根高竹竿。绳和素绸另外画，才能跟着风飘 */
  dryPole: {
    box: [-24, -232, 48, 240], detail: DETAIL,
    body: `${pole(0, -224, 5, 4.6, cane, 7)}${stick([[-14, -210, 2.6], [14, -212, 2.6]], cane)}${ink('M-4,-206 l8,-8 M-4,-214 l8,8', '#e9674a', 2.6)}${boulder('dryStone', 0, 17, 14)}${skirt(-20, 20, 29, leaf, 9)}`,
  },
  /** 一摞摞晾好的素纸鸢 */
  kiteStack: {
    box: [-64, -76, 128, 82], detail: DETAIL,
    body: `<defs>${hueDown('stackCrate', wood)}</defs>${sl(box(-52, -28, 104, 33), 'stackCrate')}${ink('M-52,-17 H52 M-52,-6 H52 M-18,-28 V5 M18,-28 V5', '#8a5c40', 1.2, 0.7)}
      ${[0, 1, 2, 3].map((i) => sl(`M${-40 + i * 3},${-31 - i * 9} L${-4 + i * 2},${-42 - i * 9} L${38 + i * 2},${-32 - i * 9} L${2 + i * 2},${-23 - i * 9}Z`, ['#fffdf4', '#eef6fa', '#fff4dc', '#ffffff'][i], 1.2) + ink(`M${-40 + i * 3},${-31 - i * 9} L${38 + i * 2},${-32 - i * 9} M${-4 + i * 2},${-42 - i * 9} L${2 + i * 2},${-23 - i * 9}`, '#d3a960', 1.2, 0.8)).join('')}${skirt(-60, 60, 31, leaf, 8)}`,
  },
  /** 晾在绳上、还没上色的素鸢 */
  plainKiteSquare: { box: [-32, -36, 64, 72], detail: DETAIL, body: toyKite(0, 0, 28, 4, ['#ffffff', '#f6f1e2', '#c8c4b4'], '#ffffff') },
  plainKiteOct: { box: [-32, -32, 64, 64], detail: DETAIL, body: toyKite(0, 0, 28, 8, ['#ffffff', '#f2f4f0', '#bcc8cc'], '#ffffff') },
  // ---- 摘星台 ----
  /** 石牌坊，横额上刻着云纹和一颗星 */
  summitGate: {
    box: [-150, -262, 300, 270], detail: DETAIL,
    body: `<defs>${hueAcross('gateStone', ['#fffaf0', '#e2dccc', '#a8a8b0'])}${hueDown('gateBeam', ['#fffaf0', '#e6dcc6', '#b8b0ac'])}${hueDown('gateTile', ['#ffe6a4', '#eab458', '#b47c3c'])}</defs>
      ${[-104, -44, 44, 104].map((x) => { const tall = Math.abs(x) > 60 ? 168 : 206; return `${sl(box(x - 9, -tall, 18, tall + 5), 'gateStone')}${sl(`M${x - 20},6 L${x - 17},-24 C${x - 15},-34 ${x + 15},-34 ${x + 17},-24 L${x + 20},6Z`, 'gateStone')}${cloudScroll(x, -12, 0.5, '#a8a8b0', 1.5)}` }).join('')}
      ${sl(box(-124, -160, 72, 18), 'gateBeam')}${sl(box(52, -160, 72, 18), 'gateBeam')}${cloudScroll(-88, -150, 0.6, '#b0a49c', 1.6)}${cloudScroll(88, -150, 0.6, '#b0a49c', 1.6)}${sl(box(-60, -204, 120, 18), 'gateBeam')}${sl(box(-44, -186, 88, 32), 'gateBeam')}${sl(box(-60, -154, 120, 13), 'gateBeam')}
      ${sl(`M${Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 5.4 : 13; return q(Math.cos(a) * r, -170 + Math.sin(a) * r) }).join('L')}Z`, '#ffd76a', 1.4)}${cloudScroll(-29, -170, 0.42, '#b0a49c', 1.5)}${cloudScroll(29, -170, 0.42, '#b0a49c', 1.5)}
      ${sl('M-138,-160 C-122,-164 -114,-174 -108,-184 L-68,-184 C-62,-174 -54,-164 -44,-160Z M138,-160 C122,-164 114,-174 108,-184 L68,-184 C62,-174 54,-164 44,-160Z', 'gateTile')}${sl('M-78,-204 C-60,-210 -48,-224 -40,-240 L40,-240 C48,-224 60,-210 78,-204Z', 'gateTile')}${ink('M-46,-206 L-28,-238 M-24,-206 L-14,-239 M0,-206 V-240 M24,-206 L14,-239 M46,-206 L28,-238 M-116,-162 L-100,-183 M-92,-162 V-183 M-70,-162 L-78,-183 M116,-162 L100,-183 M92,-162 V-183 M70,-162 L78,-183', '#b47c3c', 1.5, 0.75)}
      ${sl('M-46,-240 C-20,-250 20,-250 46,-240 L40,-233 L-40,-233Z', '#fff2c4', 1.3)}${ink('M42,-238 C50,-224 62,-210 76,-205 M110,-182 C116,-173 124,-164 136,-161', NOON, 2.4)}`,
  },
  /** 断掉的旧线桩：一根比人还粗的木轴，线绕了几圈，头上断了 */
  oldSpoolPost: {
    box: [-72, -178, 144, 186], detail: DETAIL,
    body: `<defs>${hueAcross('oldWood', ['#e4c4a0', '#a98468', '#6c5a5c'])}${hueAcross('oldString', ['#fff0d8', '#d8a890', '#98687a'])}</defs>
      ${sl('M-50,6 L-44,-18 L44,-18 L50,6Z', '#d8d2c4')}${sl('M-38,-18 L-38,-30 L38,-30 L38,-18Z', 'oldWood')}${sl('M-18,-30 L-18,-118 L18,-118 L18,-30Z', 'oldWood')}
      ${sl('M-25,-44 C-30,-60 -30,-86 -25,-102 L25,-102 C30,-86 30,-60 25,-44Z', 'oldString')}${ink(Array.from({ length: 10 }, (_, i) => `M${-26 - Math.sin((i / 9) * Math.PI) * 2.4},${-48 - i * 5.6} q26,6 ${52 + Math.sin((i / 9) * Math.PI) * 4.8},0`).join(''), '#98687a', 1.5, 0.7)}
      ${sl('M-38,-118 L-38,-130 L38,-130 L38,-118Z', 'oldWood')}${sl('M-14,-130 L-15,-154 L-8,-148 L-4,-168 L3,-152 L9,-160 L14,-130Z', 'oldWood')}${ink('M-8,-132 L-9,-146 M2,-132 V-148 M9,-132 L9,-150', '#6c5a5c', 1.2, 0.8)}
      ${ink('M24,-60 C40,-54 46,-40 42,-24 S52,-4 64,2', '#c4566c', 3)}${ink('M24,-61 C40,-55 46,-41 42,-25', '#ffc8c0', 1.1)}${ink('M12,-116 V-32', NOON, 1.8, 0.7)}`,
  },
  /** 祭幡竿：褪了色的长幡另外画 */
  altarPole: {
    box: [-28, -252, 84, 260], detail: DETAIL,
    body: `<defs>${hueAcross('altarStone', marble)}</defs>${pole(0, -240, -20, 5, ['#fff0d0', '#d8a86c', '#8c6450'])}${stick([[-2, -196, 3.4], [16, -222, 3], [40, -228, 2.2]], ['#fff0d0', '#d8a86c', '#8c6450'])}${ink('M40,-228 q9,-1 8,8', '#8c6450', 2.6)}${sl('M-7,-240 C-11,-250 11,-250 7,-240Z', '#ffd76a', 1.3)}${sl('M-22,6 L-18,-20 L18,-20 L22,6Z', 'altarStone')}${cloudScroll(0, -7, 0.44, '#979fa6', 1.5)}`,
  },
  /** 云纹石栏，铺满摘星台的后沿 */
  cloudRail: {
    box: [-114, -64, 228, 70], detail: DETAIL,
    body: `<defs>${hueAcross('crPost', ['#fffaf0', '#e2dccc', '#a8a8b0'])}${hueDown('crSlab', ['#fffaf0', '#e6dfce', '#bcb8b4'])}</defs>
      ${[-55, 55].map((x) => `${sl(box(x - 48, -38, 96, 42), 'crSlab')}${cloudScroll(x - 20, -16, 0.72, '#a8a2a4', 1.8)}${cloudScroll(x + 22, -16, 0.72, '#a8a2a4', 1.8)}${sl(box(x - 50, -46, 100, 8), '#fffaf0', 1.2)}`).join('')}
      ${[-108, 0, 108].map((x) => `${sl(box(x - 7, -50, 14, 55), 'crPost')}${sl(`M${x - 8},-50 C${x - 12},-60 ${x - 3},-60 ${x},-64 C${x + 3},-60 ${x + 12},-60 ${x + 8},-50Z`, '#ffe6a4', 1.2)}`).join('')}`,
  },
  /** 石香炉 */
  stoneCenser: {
    box: [-44, -92, 88, 98], detail: DETAIL,
    body: `<defs>${hueAcross('censerBody', ['#d8f0dc', '#8cc4ac', '#4c8c88'])}</defs>${ink('M-22,-22 L-28,3 M22,-22 L28,3 M0,-20 V4', '#4c8c88', 8)}${ink('M-21,-22 L-27,3 M23,-22 L29,3 M1,-20 V4', '#b4e0cc', 2.6)}${sl('M-34,-52 C-38,-30 -24,-16 0,-16 C24,-16 38,-30 34,-52Z', 'censerBody')}${sl('M-40,-60 L40,-60 L36,-50 L-36,-50Z', '#d8f0dc')}${cloudScroll(0, -34, 0.6, '#f0fff4', 1.8)}${sl('M-36,-60 C-44,-72 -38,-80 -30,-78 L-28,-60Z M36,-60 C44,-72 38,-80 30,-78 L28,-60Z', 'censerBody', 1.3)}
      ${ink('M-8,-60 V-84 M0,-60 V-90 M8,-60 V-82', '#e9674a', 2.2)}<circle cx="-8" cy="-85" r="2" fill="#ffd76a"/><circle cy="-91" r="2" fill="#ffd76a"/><circle cx="8" cy="-83" r="2" fill="#ffd76a"/>`,
  },
}
