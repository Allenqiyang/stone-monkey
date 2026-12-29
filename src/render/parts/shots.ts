import { line, LINE, p, shade, type Part } from './pen'

/** 第二关的飞行物 */
export const shots: Record<string, Part> = {
  petalShot: {
    box: [-20, -16, 40, 32],
    body: `${p('M-15,0 C-8,-13 8,-13 17,0 C8,13 -8,13 -15,0Z', 'lotusP', 'stroke-width="1.6"')}${line('M-9,0 L11,0', '#ffffff', 2, 0.8)}${shade('M-15,0 C-8,13 8,13 17,0 C8,6 -8,6 -15,0Z', '#a03468', 0.45)}`,
  },
  oilDrop: {
    box: [-18, -26, 36, 44],
    body: `<circle cy="2" r="16" fill="url(#glow)" opacity=".8"/>${p('M0,-22 C5,-12 12,-4 11,4 C10,12 5,15 0,15 C-5,15 -10,12 -11,4 C-12,-4 -5,-12 0,-22Z', 'ember', 'stroke-width="1.5"')}${line('M-5,3 C-5,7 -3,10 0,10', '#fff4c0', 2.2, 0.9)}`,
  },
  pearlShot: {
    box: [-20, -20, 40, 40],
    body: `<circle r="19" fill="#b9a5ff" fill-opacity=".4"/><circle r="12" fill="url(#pearl)" stroke="${LINE}" stroke-width="1.7"/>${line('M-7,-5 C-5,-8 -2,-9 1,-9', '#ffffff', 2.6)}`,
  },
  featherShot: {
    box: [-34, -12, 66, 24],
    body: `${p('M29,0 C16,-9 -6,-10 -22,-5 L-16,-1 L-30,0 L-16,2 L-22,6 C-6,10 16,8 29,0Z', 'plume', 'stroke-width="1.5"')}${line('M-26,0 L25,0', '#ffcf4a', 2)}`,
  },
  tideCrest: {
    box: [-34, -66, 72, 74],
    body: `
      ${p('M-28,5 C-26,-22 -12,-46 16,-58 C30,-62 34,-50 25,-46 C17,-46 13,-40 16,-32 C24,-36 30,-30 27,-24 C18,-22 18,-8 26,5Z', 'tide', 'opacity=".95"')}
      ${line('M-16,1 C-15,-18 -6,-34 8,-44 M-3,2 C-3,-10 1,-22 9,-29 M9,3 C9,-5 11,-11 15,-15', '#ffffff', 2.8, 0.8)}
      ${[[19, -56, 4], [30, -44, 3], [26, -30, 2.6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f2feff" stroke="${LINE}" stroke-width="1"/>`).join('')}`,
  },
}
