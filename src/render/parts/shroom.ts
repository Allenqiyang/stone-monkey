import { eye, line, LINE, p, shade, type Part } from './pen'

/** 菇伞童 */
export const shroom: Record<string, Part> = {
  shroomCap: {
    box: [-38, -46, 76, 58],
    body: `
      ${p('M-30,2 C-20,11 20,11 30,2 L22,-4 L-22,-4Z', '#ffe2b8')}
      ${line('M-18,5 L-13,-3 M-7,7.4 L-5,-3 M6,7.4 L4,-3 M18,5 L13,-3', '#c18f63', 1.3)}
      ${p('M-33,3 C-38,-14 -21,-34 2,-34 C23,-34 38,-14 33,3 C20,-4 -20,-4 -33,3Z', 'cap')}
      ${shade('M-33,3 C-37,-10 -28,-24 -14,-31 C-24,-20 -26,-8 -23,-1Z', '#0c3a47', 0.4)}
      ${line('M10,-29 C19,-25 25,-18 27,-10', '#d6fff0', 2.6, 0.85)}
      <ellipse cx="-8" cy="-19" rx="6.6" ry="5" fill="#ffd36a" stroke="${LINE}" stroke-width="1.3"/><ellipse cx="-8" cy="-19" rx="3" ry="2.2" fill="#e08a2c"/>
      <ellipse cx="12" cy="-13" rx="5" ry="3.8" fill="#ffd36a" stroke="${LINE}" stroke-width="1.3"/><ellipse cx="12" cy="-13" rx="2.2" ry="1.6" fill="#e08a2c"/>
      <ellipse cx="-22" cy="-7" rx="3.6" ry="2.8" fill="#ffd36a" stroke="${LINE}" stroke-width="1.2"/>
      ${line('M2,-34 C1,-39 4,-42 8,-43', LINE, 3)}${p('M7,-43 C12,-48 19,-44 18,-38 C13,-36 8,-38 7,-43Z', 'leaf', 'stroke-width="1.3"')}`,
  },
  shroomBody: {
    box: [-24, -42, 48, 48],
    body: `
      ${p('M-13,-38 C-17,-24 -20,-10 -16,0 C-8,5 8,5 16,0 C20,-10 17,-24 13,-38Z', 'stem')}
      ${shade('M-13,-38 C-17,-24 -20,-10 -16,0 C-13,2 -10,3 -7,3.4 C-12,-10 -11,-26 -8,-38Z', '#80502f', 0.35)}
      ${p('M-18,-8 L-9,-12 L-2,-6 L5,-12 L12,-7 L18,-10 C20,-4 19,0 16,2 C7,6 -8,6 -16,2 C-19,-1 -19,-5 -18,-8Z', 'leaf')}
      <ellipse cx="-3" cy="-24" rx="4.6" ry="5.8" fill="#fff" stroke="${LINE}" stroke-width="1.4"/><ellipse cx="9" cy="-24" rx="4" ry="5.4" fill="#fff" stroke="${LINE}" stroke-width="1.4"/>
      ${eye(-1.4, -23, 2.5, '#2b1b2e')}${eye(10.2, -23, 2.3, '#2b1b2e')}${eye(-0.6, -24.2, 0.9, '#fff')}${eye(11, -24.2, 0.8, '#fff')}
      ${line('M-9,-32 L1,-28.6 M14,-31.6 L6.4,-28.6', '#6a3f2b', 2.4)}
      ${line('M-1,-15.4 Q4,-18.6 9,-15.4', LINE, 1.6)}${shade('M1,-16.6 L2.2,-13.6 L3.6,-17Z', '#fff')}
      <ellipse cx="-8.6" cy="-17.6" rx="2.8" ry="1.7" fill="#ff8f70" opacity=".7"/>`,
  },
  shroomFoot: { box: [-10, -6, 26, 16], body: p('M-6,-3 C0,-6 10,-4 13,2 C14,6 10,7 4,7 L-6,7 C-9,4 -9,0 -6,-3Z', 'wood') },
  shroomArm: { box: [-8, -5, 16, 26], body: p('M-4,-2 C-6,6 -6,12 -3,17 C1,20 5,17 5,12 C5,6 4,1 3,-2Z', 'stem') },
}
