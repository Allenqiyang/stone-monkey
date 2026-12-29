import { eye, line, LINE, p, shade, type Part } from './pen'

/** 龙头，近侧那只眼睛是原点。白描的和活过来的只差颜色 */
const wyrmHead = (skin: string, mane: string, horn: string): Part => ({
  box: [-104, -72, 216, 134],
  body: `
    ${line('M64,-2 C82,-16 88,2 106,-10 M60,8 C78,6 84,22 100,18', LINE, 5)}${line('M64,-2 C82,-16 88,2 106,-10 M60,8 C78,6 84,22 100,18', horn.startsWith('#') ? horn : '#f7d98a', 2.4)}
    ${p('M-28,-18 C-46,-24 -62,-14 -80,-22 C-72,-8 -62,-4 -54,-1 C-68,0 -78,8 -92,6 C-80,20 -64,21 -52,20 C-62,26 -68,34 -80,37 C-60,45 -34,42 -20,34Z', mane)}
    ${p('M-12,-24 C-28,-38 -46,-44 -68,-62 C-66,-50 -60,-42 -52,-36 C-64,-38 -74,-36 -84,-40 C-74,-26 -52,-20 -20,-12Z', horn)}
    ${p('M-32,22 C-44,2 -34,-24 -12,-28 C4,-33 20,-28 31,-18 C44,-15 60,-19 71,-9 C78,0 72,10 60,11 L38,13 C46,17 56,17 64,22 C56,35 34,38 18,31 C2,38 -20,37 -32,22Z', skin)}
    ${shade('M-32,22 C-44,2 -34,-24 -12,-28 C-24,-12 -24,12 -8,33 C-18,34 -27,30 -32,22Z', '#17132a', 0.22)}
    ${line('M70,2 C56,8 44,11 24,16', LINE, 2.6)}${shade('M58,8 L61,16 L65,6Z M46,10.4 L49,18 L53,9Z', '#fffdf4')}
    ${line('M60,-10 C62,-13 66,-12 66,-9', LINE, 2)}
    ${p('M20,32 C14,45 2,51 -10,53 C-6,45 -4,40 -4,33Z', mane, 'stroke-width="1.6"')}
    ${p('M-16,-9 C-10,-22 10,-24 18,-13 C24,-18 34,-16 37,-9 C30,-10 24,-8 18,-5 C8,-13 -6,-13 -12,-2Z', horn, 'stroke-width="1.6"')}
    <ellipse cx="0" cy="0" rx="10.5" ry="8.6" fill="#fffaf0" stroke="${LINE}" stroke-width="2"/><ellipse cx="25" cy="-2" rx="8" ry="7.4" fill="#fffaf0" stroke="${LINE}" stroke-width="2"/>`,
})

/** 墙上的龙：没点睛时眼眶是空的 */
export const wyrm: Record<string, Part> = {
  wyrmHead: wyrmHead('#eee3cf', '#cfc3d6', '#d9cdb8'),
  wyrmHeadInk: wyrmHead('#6a6196', '#3a3460', '#e3bd62'),
  wyrmHeadGold: wyrmHead('#eab54a', '#3a3260', '#fff0b4'),
  /** 点歪了的斗鸡眼 */
  wyrmCross: {
    box: [-16, -14, 54, 26],
    body: `${eye(6.4, 1.6, 4.4, '#17132a')}${eye(19.6, 0, 3.8, '#17132a')}${eye(7.8, 0, 1.4, '#ffffff')}${eye(20.8, -1.4, 1.2, '#ffffff')}`,
  },
  /** 活过来的一双金睛 */
  wyrmLive: {
    box: [-30, -28, 82, 56],
    body: `
      <circle r="27" fill="url(#glow)" opacity=".8"/><circle cx="25" cy="-2" r="22" fill="url(#glow)" opacity=".8"/>
      <ellipse rx="10" ry="8" fill="#ffd23c" stroke="${LINE}" stroke-width="1.8"/><ellipse cx="25" cy="-2" rx="7.6" ry="7" fill="#ffd23c" stroke="${LINE}" stroke-width="1.8"/>
      <ellipse cx="2" cy="0" rx="2" ry="6.6" fill="#7a1a10"/><ellipse cx="26.4" cy="-2" rx="1.7" ry="5.8" fill="#7a1a10"/>`,
  },
  /** 甩出来的一团墨 */
  inkShot: {
    box: [-24, -22, 48, 44],
    body: `
      <circle r="20" fill="#a9a2d6" fill-opacity=".35"/>
      ${p('M-14,2 C-18,-8 -8,-15 1,-14 C5,-20 11,-15 9,-10 C17,-9 18,2 12,7 C14,13 6,16 2,12 C-5,16 -14,11 -14,2Z', '#3a3358', 'stroke-width="1.7"')}
      ${line('M-8,-3 C-7,-8 -3,-10 1,-10', '#d8d2ee', 2.4, 0.9)}`,
  },
}
