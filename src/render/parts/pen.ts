/** 一个零件：以关节为原点，便于骨骼旋转 */
export interface Part {
  /** 视野范围：左、上、宽、高 */
  box: [number, number, number, number]
  body: string
  /** 每个世界像素对应几个贴图像素。不写就和角色一样细，布景可以低一些省显存 */
  detail?: number
}

export const LINE = '#1c1728'

export const grad = (id: string, a: string, b: string, c?: string) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/>${
    c ? `<stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/>` : `<stop offset="1" stop-color="${b}"/>`
  }</linearGradient>`

export const defs = `<defs>${[
  grad('fur', '#c3d0da', '#8d9dab', '#5d6b7a'),
  grad('furD', '#7f8e9c', '#4b5866'),
  grad('skin', '#ffeed4', '#f6cfa3', '#d99f72'),
  grad('coat', '#6f8df2', '#3f57c4', '#263385'),
  grad('coatD', '#3f51ab', '#222c6c'),
  grad('gold', '#fff0ad', '#f7bd3e', '#b86c14'),
  grad('leather', '#a9653f', '#5c2f22'),
  grad('pants', '#6d6a9a', '#3a385c'),
  grad('wrap', '#fff6e2', '#cdb68f'),
  grad('red', '#ff8462', '#e0402e', '#9c1f24'),
  grad('iron', '#7f879e', '#373b4d', '#1d1f2b'),
  grad('cap', '#58d0b4', '#1f8f8a', '#15565f'),
  grad('stem', '#fff3dc', '#e3c39a', '#b38a66'),
  grad('leaf', '#a6d85c', '#4b8a34'),
  grad('clay', '#f0b473', '#c1703c', '#74381f'),
  grad('glaze', '#7be0d6', '#2a8c93'),
  grad('ghost', '#d6fff4', '#55d6c8'),
  grad('stone', '#aaa6bd', '#77718f', '#46405c'),
  grad('stoneD', '#7d7794', '#3b3550'),
  grad('moss', '#b9d65a', '#5f8f35', '#365a2a'),
  grad('horn', '#fbe6b8', '#b57f45', '#65402a'),
  grad('petal', '#e58bff', '#8d3fc4', '#4a1f7a'),
  grad('petalD', '#9a55d6', '#3f1d6b'),
  grad('bark', '#a98a5c', '#6b5236', '#3b2c22'),
  grad('bronze', '#a9e0c0', '#4f8f7c', '#22453f'),
  grad('bronzeD', '#5f9a86', '#1f3f3a'),
  grad('peach', '#ffd9a8', '#ff8f7a', '#e0506a'),
  grad('ember', '#ffe08a', '#ff7a2c', '#a8301a'),
  grad('mirror', '#f0d59a', '#a8752f', '#4d2f12'),
  grad('straw', '#ffe9a3', '#e6b857', '#a87530'),
  grad('wood', '#c98d55', '#6f4426'),
  grad('plume', '#f6faff', '#c2cfe4', '#7585a6'),
  grad('plumeD', '#8795b8', '#3f4a6e', '#232b48'),
  grad('reed', '#e0bd74', '#9b7034', '#553818'),
  grad('lamp', '#fff3b4', '#ff9d48', '#d23a2a'),
  grad('slick', '#7fa3a8', '#3f616c', '#1c313c'),
  grad('slickD', '#56757c', '#1f343e'),
  grad('belly', '#fbeecd', '#d9b98a', '#a07a54'),
  grad('rust', '#c98a5a', '#80492e', '#432319'),
  grad('lotusP', '#fff0f6', '#ff9fc0', '#c04a80'),
  grad('lotusD', '#e06a9c', '#7a2658'),
  grad('pad', '#a6e48c', '#3f9a62', '#1b5742'),
  grad('shell', '#c7b8ee', '#6f5fa8', '#322858'),
  grad('shellD', '#8375b8', '#2a2150'),
  grad('mantle', '#ffc7dc', '#b0588f', '#4a1f55'),
  grad('pearl', '#ffffff', '#e4dcff', '#9f92d0'),
  grad('tide', '#d6fbff', '#4fb4d6', '#1c4f86'),
  grad('plank', '#a98566', '#6a4c3a', '#3a2822'),
  grad('tile', '#7c89a6', '#444e6c', '#262c42'),
  grad('blossom', '#fff2f6', '#ffb3cb', '#e0688f'),
  grad('cliff', '#b9b3a4', '#7d776f', '#45424a'),
  grad('indigo', '#8fb0e6', '#3f62a8', '#1d2f5c'),
  grad('sand', '#fff6c4', '#e8b8ff', '#9a5fd0'),
  grad('crystal', '#ffffff', '#dcecff', '#8fa6dc'),
  // 墨妖的身子用淡墨，不能太黑，不然出手前的泛红看不见
  grad('ink', '#a49ec8', '#6a6494', '#3d3860'),
  grad('inkD', '#6d6796', '#38335a'),
  grad('inkBelly', '#fbf7ff', '#cfc6de', '#978dae'),
  grad('mouse', '#e6cdb8', '#b08c78', '#6a4d42'),
  grad('mouseD', '#a5826f', '#543c34'),
  // 门神的袍子和飘带，红的一扇和绿的一扇正好对调
  grad('door', '#ff9472', '#d8432f', '#8c2024'),
  grad('sash', '#a6e6c0', '#3a9a74', '#195745'),
  // 秃笔翁：砚台、笔毫、漆笔杆、竹笔斗和袖子
  grad('slab', '#aab1cc', '#6c7596', '#383f5c'),
  grad('tuft', '#fffaf0', '#e8dccb', '#a5968a'),
  grad('lacquer', '#f08263', '#b23a32', '#5e1a22'),
  grad('bamboo', '#ffe3ac', '#dba057', '#8d5328'),
  grad('plum', '#c39ad0', '#7a5296', '#3d2852'),
  // 沙燕的黑羽。同样不能太黑，出手前要看得出泛红
  grad('swift', '#8d91b8', '#51547e', '#2d2e4e'),
  // 风囊鼬的皮毛和皮囊，牵线童的肚兜，纸鹰
  grad('ochre', '#ffd98f', '#dc9a40', '#935922'),
  grad('ochreD', '#b97a34', '#5f3517'),
  grad('hide', '#e6b088', '#b06a48', '#683629'),
  grad('madder', '#ff8f8c', '#d8405a', '#8a1f3c'),
  grad('hawk', '#f0c988', '#b8733a', '#6d3c20'),
  '<radialGradient id="glow"><stop offset="0" stop-color="#fff7c9"/><stop offset=".45" stop-color="#ffb52e"/><stop offset="1" stop-color="#ffb52e" stop-opacity="0"/></radialGradient>',
  '<radialGradient id="eyeG"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#8dfff0"/><stop offset="1" stop-color="#2ad1c4" stop-opacity="0"/></radialGradient>',
].join('')}</defs>`

export const p = (d: string, fill: string, extra = '') =>
  `<path d="${d}" fill="${fill.startsWith('#') || fill === 'none' ? fill : `url(#${fill})`}" stroke="${LINE}" ${extra.includes('stroke-width') ? '' : 'stroke-width="1.7" '}${extra}/>`
/** 不带描边的色块，用来画明暗 */
export const shade = (d: string, color: string, opacity = 1) => `<path d="${d}" fill="${color}" fill-opacity="${opacity}"/>`
export const line = (d: string, color: string, width: number, opacity = 1) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-opacity="${opacity}"/>`
/** 剪纸的白边：先描一圈纸，再往上画。外面收一道细线，浅色墙上也看得清 */
export const cut = (d: string) => `<path d="${d}" fill="#fbf0d6" stroke="${LINE}" stroke-width="7.4"/><path d="${d}" fill="#fbf0d6" stroke="#fbf0d6" stroke-width="5"/>`
export const eye = (cx: number, cy: number, r: number, color: string) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`
