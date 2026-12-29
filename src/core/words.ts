// 把数值写成界面上的中文。说明文字都从数值生成，调数值时不用再去改文案
const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

/** 写成汉字，九十九以内 */
export function numeral(n: number) {
  if (n <= 10) return digits[n]
  if (n > 99) return String(n)
  const [tens, ones] = [Math.floor(n / 10), n % 10]
  return `${tens > 1 ? digits[tens] : ''}十${ones ? digits[ones] : ''}`
}

/** 用在量词前面：两个、三个 */
export const count = (n: number) => (n === 2 ? '两' : numeral(n))

/** 0.6 写成六成，0.25 写成两成五，1.2 写成一倍二 */
export function tenths(value: number) {
  const n = Math.round(value * 100)
  if (n >= 100) {
    const rest = Math.round((n % 100) / 10)
    return `${count(Math.floor(n / 100))}倍${rest ? digits[rest] : ''}`
  }
  const [whole, rest] = [Math.floor(n / 10), n % 10]
  return `${count(whole)}成${rest ? digits[rest] : ''}`
}

/** 正好五成时说一半，更顺口 */
export const share = (value: number) => (value === 0.5 ? '一半' : tenths(value))

export const percent = (value: number) => `百分之${numeral(Math.round(value * 100))}`

const parts: Record<number, string> = { 15: '四分之一秒', 20: '三分之一秒', 30: '半秒' }
/** 逻辑帧数写成秒 */
export const seconds = (frames: number) => parts[frames] ?? (frames % 60 ? `${(frames / 60).toFixed(1)} 秒` : `${count(frames / 60)}秒`)
