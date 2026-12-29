import { eye, line, LINE, p, shade, type Part } from './pen'

/** 临摹生：身子借石猴的，另贴一张画歪了的纸面具 */
export const copycat: Record<string, Part> = {
  paperMask: {
    box: [-32, -44, 62, 56],
    body: `
      ${line('M-3,-13 L-17,-11 M-3,-10 L-16,-6', '#8f86a8', 1.6)}
      ${p('M-4,-30 L25,-33 L27,3 L10,5.4 L-3,3.4 L-5,-14Z', '#fbf3e0', 'stroke-width="1.8"')}
      ${shade('M-4,-30 L3,-30.8 L2,4 L-3,3.4 L-5,-14Z', '#a89878', 0.35)}${shade('M25,-33 L27,3 L21,3.6 L23.4,-14Z', '#ffffff', 0.8)}
      ${line('M-2.6,-25 C6,-29 16,-22 25,-27', '#d8503c', 4)}
      ${line('M1.6,-20.4 L9,-17.4 M25,-21.6 L16,-19.4', LINE, 2.6)}
      <circle cx="6" cy="-11.6" r="4.6" fill="#fff" stroke="${LINE}" stroke-width="1.7"/><circle cx="19.6" cy="-13.6" r="3.2" fill="#fff" stroke="${LINE}" stroke-width="1.7"/>
      ${eye(7.4, -10.4, 1.9, LINE)}${eye(18.6, -13.4, 1.5, LINE)}
      <circle cx="3" cy="-4" r="2.7" fill="#f08a78" fill-opacity=".8"/><circle cx="23" cy="-6" r="2.4" fill="#f08a78" fill-opacity=".8"/>
      ${line('M8,-1.6 Q11,2 14,-1.4 Q17.4,-4.4 21,-0.4', LINE, 2)}`,
  },
  /** 举起来的画稿，字另外写上去 */
  draft: {
    box: [-30, -34, 60, 68],
    body: `
      ${p('M-22,-24 L22,-24 L21,24 L-21,24Z', '#fbf3e0', 'stroke-width="1.8"')}${shade('M-22,-24 L22,-24 L21.8,-18 L-21.8,-18Z', '#a89878', 0.35)}
      ${p('M-26,-29 L26,-29 L26,-23 L-26,-23Z', 'wood', 'stroke-width="1.6"')}${p('M-26,23 L26,23 L26,29 L-26,29Z', 'wood', 'stroke-width="1.6"')}`,
  },
}
