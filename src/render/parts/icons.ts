import type { SkillId } from '../../core/skills'
import { eye, line, LINE, shade, type Part } from './pen'

const icon = (bg: string, glyph: string): Part => ({
  box: [-20, -20, 40, 40],
  // 青铜圆镜：外圈一周乳钉，镜心染色
  body: `<circle r="19" fill="url(#mirror)" stroke="${LINE}" stroke-width="1.4"/><circle r="15.2" fill="${bg}" stroke="#3a2410" stroke-width="1.5"/>
    ${Array.from({ length: 12 }, (_, i) => `<circle cx="${(Math.cos((i * Math.PI) / 6) * 17.1).toFixed(2)}" cy="${(Math.sin((i * Math.PI) / 6) * 17.1).toFixed(2)}" r="0.95" fill="#ffe9b0"/>`).join('')}
    <path d="M-12.5,-5 A13.4,13.4 0 0 1 2,-13.2" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-opacity=".45"/><g transform="scale(.82)">${glyph}</g>`,
})
const W = '#fff4d8'
/** 技能图标 */
export const icons: Record<SkillId | 'shift' | 'rush', Part> = {
  launcher: icon('#2f6f8f', shade('M-11,11 C8,9 13,-3 8,-14 C16,-2 13,14 -11,11Z', W) + line('M-9,3 L-2,-11 M-2,-11 L-8,-8 M-2,-11 L0,-4', '#ffd36a', 2.6)),
  whirl: icon('#b5472b', line('M0,0 C5,-5 -4,-10 -9,-3 C-13,7 2,14 10,6 C16,-4 6,-15 -5,-13', W, 3.4) + line('M-12,12 L12,-12', '#ffd36a', 2.6)),
  cloud: icon('#4667b8', shade('M-12,7 C-17,3 -13,-4 -8,-3 C-7,-11 4,-12 6,-5 C13,-7 16,2 11,7Z', W) + line('M-14,12 L4,12 M-9,-12 L-15,-12', '#ffd36a', 2.4)),
  clones: icon('#7a4aa3', eye(0, -4, 6, W) + eye(-9, 4, 4.6, '#d9c3f2') + eye(9, 4, 4.6, '#d9c3f2') + line('M-6,14 C-3,9 3,9 6,14', W, 3) + line('M0,-14 L0,-10', '#ffd36a', 2.4)),
  bind: icon('#8a6a1c', line('M0,-13 A13,13 0 1 1 -0.1,-13', W, 2.6) + shade('M-2.6,9 L-2.6,-7 C-2.6,-10 2.6,-10 2.6,-7 L2.6,9Z', '#ffd36a') + line('M-8,1 L8,1', W, 2.4)),
  // 变：一分为二的影子；蛮冲：低头顶角
  shift: icon('#4f6a2c', shade('M0,-13 C8,-13 11,-6 9,0 C7,7 -7,-7 -9,0 C-11,6 -8,13 0,13 C-11,14 -15,5 -14,-1 C-13,-9 -7,-13 0,-13Z', W) + shade('M0,13 C-8,13 -11,6 -9,0 C-7,-7 7,7 9,0 C11,-6 8,-13 0,-13 C11,-14 15,-5 14,1 C13,9 7,13 0,13Z', '#ffd36a') + eye(-5.4, -6.4, 2.1, '#ffd36a') + eye(5.4, 6.4, 2.1, W)),
  rush: icon('#6a5a7c', shade('M-3,10 C-8,4 -7,-6 1,-8 C9,-9 14,-3 13,4 C12,11 2,14 -3,10Z', W) + shade('M4,-8 C5,-13 9,-15 13,-15 C12,-10 11,-7 8,-6Z M12,-3 C16,-5 17,-8 17,-11 C19,-6 18,-1 14,1Z', '#ffd36a') + line('M-15,-6 L-9,-6 M-17,1 L-10,1 M-15,8 L-8,8', '#ffd36a', 2.4)),
  pillar: icon('#9c2436', shade('M-4,-15 L4,-15 L4,8 L-4,8Z', W) + shade('M-5.4,-15 L5.4,-15 L5.4,-10.6 L-5.4,-10.6Z M-5.4,3.6 L5.4,3.6 L5.4,8 L-5.4,8Z', '#ffd36a') + line('M-14,12 L-7,9 M14,12 L7,9 M-9,15 L9,15', W, 2.4)),
}
