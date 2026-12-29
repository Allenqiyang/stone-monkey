import type { Note, VoiceId } from './score'

/** 要发出的一个音，时间已经换成秒 */
export interface Tone extends Pick<Note, 'force' | 'bend' | 'sway'> {
  at: number
  seconds: number
  /** MIDI 编号 */
  keys: number[]
}

const pitch = (key: number) => 440 * 2 ** ((key - 69) / 12)

/** 每隔几个半音才真算一根弦，中间的靠变速补齐，省内存 */
const STRING_GAP = 3

/**
 * 拨一根弦（Karplus-Strong）：一段波形在延迟线里来回跑，每过一圈磨掉一点高频，
 * 听起来就和真弦一样，先亮后暗。比直接用振荡器像得多。
 */
export function pluckString(rate: number, freq: number): Float32Array<ArrayBuffer> {
  const seconds = Math.max(2.6, Math.min(5.2, 4.9 * (196 / freq) ** 0.35))
  const out = new Float32Array(Math.ceil(rate * seconds))
  // 弦有上下和左右两个方向的振动，衰减快慢不同，叠起来尾音才不死板
  for (const [cents, weight, life] of [[0, 0.7, 1.6], [0.8, 0.3, 2.4]]) {
    const period = rate / (freq * 2 ** (cents / 1200))
    // 低音弦磨得更狠，不然发金属声
    const damp = Math.max(0.08, Math.min(0.5, 0.5 * (110 / freq) ** 0.62))
    const w = (2 * Math.PI) / period
    // 滤波本身也占一点延迟，要从弦长里扣掉，音才准
    const lag = Math.atan2(damp * Math.sin(w), 1 - damp + damp * Math.cos(w)) / w
    const size = Math.floor(period - lag - 0.2)
    const rest = period - lag - size
    const tune = (1 - rest) / (1 + rest)
    const keep = 10 ** ((-3 * period) / rate / (seconds * life))

    // 起始波形：离岳山八分之一处下指，相应的泛音就弱
    const line = new Float32Array(size)
    const top = Math.min(48, Math.floor(size / 2.4))
    for (let k = 1; k <= top; k++) {
      const loud = Math.sin(k * Math.PI * 0.125) / k ** 0.8
      const phase = Math.sin(k * 12.9898) * 2.2
      for (let i = 0; i < size; i++) line[i] += loud * Math.sin((2 * Math.PI * k * i) / size + phase)
    }

    let [at, before, wet, dry] = [0, 0, 0, 0]
    for (let i = 0; i < out.length; i++) {
      const now = line[at]
      out[i] += now * weight
      const soft = keep * ((1 - damp) * now + damp * before)
      before = now
      wet = tune * (soft - wet) + dry
      dry = soft
      line[at] = wet
      if (++at === size) at = 0
    }
  }

  // 义甲刮弦的一点杂音，和琴箱的一声闷响
  let [seed, old] = [1, 0]
  const nail = rate * 0.012
  for (let i = 0; i < nail; i++) {
    seed = (seed * 16807) % 2147483647
    const raw = seed / 1073741823.5 - 1
    out[i] += (raw - old) * 0.22 * Math.exp((-i / rate) * 420)
    old = raw
  }
  for (let i = 0; i < rate * 0.16; i++) out[i] += Math.sin((i / rate) * 2 * Math.PI * 128) * 0.2 * Math.exp((-i / rate) * 34)

  let peak = 0
  for (const v of out) peak = Math.max(peak, Math.abs(v))
  const fade = out.length * 0.3
  for (let i = 0; i < out.length; i++) {
    const tail = Math.min(1, (out.length - 1 - i) / fade)
    out[i] *= (0.9 / peak) * Math.min(1, i / 24) * tail * tail
  }
  return out
}

/** 一间开阔的石室：噪声一路衰减，越往后越闷 */
function hall(ctx: BaseAudioContext) {
  const seconds = 2.8
  const buffer = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate)
  const delay = ctx.sampleRate * 0.022
  for (const side of [0, 1]) {
    const data = buffer.getChannelData(side)
    let low = 0
    for (let i = Math.floor(delay); i < data.length; i++) {
      const t = i / data.length
      low += (Math.random() * 2 - 1 - low) * (0.62 - 0.5 * t)
      data[i] = low * Math.exp(-6.2 * t) * Math.min(1, (i - delay) / 900)
    }
  }
  return buffer
}

/** 一套乐器：各声部共用的音源和混响，只算一次 */
export class Kit {
  readonly room: ConvolverNode
  readonly wind: PeriodicWave
  readonly reed: PeriodicWave
  readonly air: AudioBuffer
  /** 算好的弦有几根。算一根要一两毫秒，播放器靠它把活儿分到几帧里 */
  baked = 0
  private strings = new Map<number, AudioBuffer>()

  constructor(readonly ctx: BaseAudioContext) {
    this.room = ctx.createConvolver()
    this.room.buffer = hall(ctx)
    const wave = (parts: number[]) => ctx.createPeriodicWave(new Float32Array(parts.length), Float32Array.from(parts))
    this.wind = wave([0, 1, 0.3, 0.16, 0.05, 0.035, 0.012])
    this.reed = wave([0, 1, 0.42, 0.3, 0.16, 0.1, 0.05, 0.04, 0.02])
    this.air = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.air.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }

  string(key: number) {
    const root = Math.round(key / STRING_GAP) * STRING_GAP
    let buffer = this.strings.get(root)
    if (!buffer) {
      const data = pluckString(this.ctx.sampleRate, pitch(root))
      buffer = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate)
      buffer.copyToChannel(data, 0)
      this.strings.set(root, buffer)
      this.baked++
    }
    return { buffer, speed: 2 ** ((key - root) / 12) }
  }
}

type Player = (kit: Kit, out: AudioNode, tones: Tone[]) => void

/** 筝：每个音单独一根弦。滑音和揉弦靠改播放速度，和按弦一个道理 */
const zheng: Player = (kit, out, [{ at, seconds, keys, force, bend, sway }]) => {
  const { ctx } = kit
  keys.forEach((key, i) => {
    const { buffer, speed } = kit.string(key)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    // 两个音一起弹时，手指总有先后
    const t = at + i * 0.014
    if (bend || sway) {
      const span = Math.min(2.2, seconds + 0.6)
      const curve = Float32Array.from({ length: 160 }, (_, n) => {
        const s = (n / 159) * span
        const from = bend === 'slide' ? -2 : bend === 'grace' ? 2 : 0
        const lean = from * (1 - Math.min(1, Math.max(0, (s - 0.07) / 0.13)))
        // 按弦只能把音往上抬，所以揉弦是在本音之上晃
        const shake = sway ? 0.32 * Math.min(1, Math.max(0, (s - 0.22) / 0.3)) * Math.exp(-s * 0.7) * (0.5 - 0.5 * Math.cos((s - 0.22) * 2 * Math.PI * 5.1)) : 0
        return speed * 2 ** ((lean + shake) / 12)
      })
      src.playbackRate.setValueCurveAtTime(curve, t, span)
    } else src.playbackRate.value = speed * 2 ** ((Math.random() - 0.5) / 400)
    const touch = ctx.createBiquadFilter()
    touch.type = 'lowpass'
    // 弹得轻，声音就闷
    touch.frequency.value = Math.min(ctx.sampleRate * 0.45, pitch(key) * (3 + force * 11) + 500)
    touch.Q.value = 0.3
    const g = ctx.createGain()
    g.gain.setValueAtTime(force ** 1.4 * (i ? 0.7 : 1), t)
    const end = t + seconds + 0.35
    g.gain.setTargetAtTime(0, end, 0.28)
    src.connect(touch).connect(g).connect(out)
    src.start(t)
    src.stop(end + 1.8)
  })
}

/** 箫：一口气吹完一句，音和音之间是连着滑过去的 */
const xiao: Player = ({ ctx, wind, air }, out, tones) => {
  const start = tones[0].at
  const last = tones[tones.length - 1]
  const end = last.at + last.seconds
  const osc = ctx.createOscillator()
  osc.setPeriodicWave(wind)
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 4.6 + Math.random() * 0.5
  const wobble = ctx.createGain()
  wobble.gain.value = 0
  lfo.connect(wobble).connect(osc.detune)
  const breath = ctx.createBufferSource()
  breath.buffer = air
  breath.loop = true
  const hiss = ctx.createBiquadFilter()
  hiss.type = 'bandpass'
  hiss.Q.value = 1.6
  const puff = ctx.createGain()
  const mellow = ctx.createBiquadFilter()
  mellow.type = 'lowpass'
  mellow.Q.value = 0.4
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, start)
  puff.gain.setValueAtTime(0, start)
  // 起音略低，气到了才顶上去
  osc.detune.setValueAtTime(-55, start)
  osc.detune.linearRampToValueAtTime(0, start + 0.12)

  tones.forEach(({ at, seconds, keys, force, bend, sway }, i) => {
    const f = pitch(keys[0])
    const loud = force * 0.5
    if (i === 0) osc.frequency.setValueAtTime(f, at)
    else {
      // 换音时气息稍稍一松
      g.gain.setTargetAtTime(loud * (keys[0] === tones[i - 1].keys[0] ? 0.45 : 0.78), at - 0.035, 0.018)
      if (bend !== 'grace') osc.frequency.setTargetAtTime(f, at - 0.01, 0.016)
    }
    if (bend === 'grace') {
      osc.frequency.setValueAtTime(f * 2 ** (2 / 12), at)
      osc.frequency.setTargetAtTime(f, at + 0.075, 0.014)
    }
    hiss.frequency.setTargetAtTime(f * 2.1, at, 0.03)
    mellow.frequency.setTargetAtTime(700 + f * (1 + force * 3), at, 0.08)
    g.gain.setTargetAtTime(loud, at + 0.02, i === 0 ? 0.07 : 0.045)
    // 起头带一口气声，随后收下去
    puff.gain.setTargetAtTime(i === 0 ? 0.2 * force : 0.13 * force, at, 0.03)
    puff.gain.setTargetAtTime(0.055 * force, at + 0.09, 0.08)
    // 长音过一会儿才开始颤，快收尾时停下
    wobble.gain.setTargetAtTime(0, at, 0.05)
    if (seconds > 0.8) {
      wobble.gain.setTargetAtTime(sway ? 17 : 8, at + 0.38, 0.28)
      g.gain.setTargetAtTime(loud * 0.8, at + seconds * 0.55, seconds * 0.25)
    }
  })
  g.gain.setTargetAtTime(0, end - 0.1, 0.07)
  puff.gain.setTargetAtTime(0, end - 0.12, 0.05)
  osc.connect(mellow).connect(g).connect(out)
  breath.connect(hiss).connect(puff).connect(out)
  for (const src of [osc, lfo]) {
    src.start(start)
    src.stop(end + 0.7)
  }
  breath.start(start, Math.random())
  breath.stop(end + 0.7)
}

/** 笙：铺在底下的长和弦，慢慢进、慢慢退，前后两个和弦有一段叠在一起 */
const sheng: Player = ({ ctx, reed }, out, [{ at, seconds, keys, force }]) => {
  const swell = Math.min(1.3, seconds * 0.4)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(force * 0.4, at + swell)
  g.gain.setValueAtTime(force * 0.4, at + seconds)
  g.gain.linearRampToValueAtTime(0, at + seconds + swell)
  const mellow = ctx.createBiquadFilter()
  mellow.type = 'lowpass'
  mellow.frequency.value = 620 + force * 500
  mellow.Q.value = 0.3
  mellow.connect(g).connect(out)
  for (const key of keys) {
    // 两支簧略有高低，一强一弱，声音才厚而不抖
    for (const [cents, loud] of [[-2, 1], [4, 0.4]]) {
      const osc = ctx.createOscillator()
      osc.setPeriodicWave(reed)
      osc.frequency.value = pitch(key)
      osc.detune.value = cents + Math.random() * 2
      const share = ctx.createGain()
      share.gain.value = loud
      osc.connect(share).connect(mellow)
      osc.start(at)
      osc.stop(at + seconds + swell + 0.05)
    }
  }
}

/** 碰铃：一声清亮的叮，泛音不成整数倍 */
const chime: Player = ({ ctx }, out, [{ at, keys, force }]) => {
  for (const key of keys) {
    for (const [ratio, loud, life] of [[1, 1, 2.6], [1.004, 0.6, 2.2], [2.71, 0.35, 1.1], [5.18, 0.14, 0.4]]) {
      const osc = ctx.createOscillator()
      osc.frequency.value = Math.min(ctx.sampleRate * 0.45, pitch(key) * ratio)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(force * loud * 0.4, at + 0.003)
      g.gain.exponentialRampToValueAtTime(0.0002, at + life)
      osc.connect(g).connect(out)
      osc.start(at)
      osc.stop(at + life)
    }
  }
}

export const players: Record<VoiceId, Player> = { zheng, xiao, sheng, chime }
/** 吹奏的乐器一句话连着吹，其余每个音单独出 */
export const legato: Partial<Record<VoiceId, true>> = { xiao: true }
/** 弹拨的乐器手上总有一点先后轻重 */
export const loose: Partial<Record<VoiceId, true>> = { zheng: true }
