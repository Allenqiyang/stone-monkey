import type { Note, VoiceId } from './score'

/** 要发出的一个音，时间已经换成秒 */
export interface Tone extends Pick<Note, 'force' | 'bend' | 'sway' | 'roll'> {
  at: number
  seconds: number
  /** MIDI 编号 */
  keys: number[]
}

const pitch = (key: number) => 440 * 2 ** ((key - 69) / 12)

/** 每隔几个半音才真算一根弦，中间的靠变速补齐，省内存 */
const STRING_GAP = 3

/** 琴的脾气：余音多长、离琴码多近下指（越近越尖）、高频磨得多快 */
interface Wood {
  life: number
  pick: number
  damp: number
}
const woods = {
  zheng: { life: 1, pick: 0.125, damp: 1 },
  pipa: { life: 0.42, pick: 0.075, damp: 0.72 },
}

/**
 * 拨一根弦（Karplus-Strong）：一段波形在延迟线里来回跑，每过一圈磨掉一点高频，
 * 听起来就和真弦一样，先亮后暗。比直接用振荡器像得多。
 */
export function pluckString(rate: number, freq: number, wood: Wood = woods.zheng): Float32Array<ArrayBuffer> {
  const seconds = Math.max(2.6, Math.min(5.2, 4.9 * (196 / freq) ** 0.35)) * wood.life
  const out = new Float32Array(Math.ceil(rate * seconds))
  // 弦有上下和左右两个方向的振动，衰减快慢不同，叠起来尾音才不死板
  for (const [cents, weight, life] of [[0, 0.7, 1.6], [0.8, 0.3, 2.4]]) {
    const period = rate / (freq * 2 ** (cents / 1200))
    // 低音弦磨得更狠，不然发金属声
    const damp = Math.max(0.08, Math.min(0.5, 0.5 * (110 / freq) ** 0.62)) * wood.damp
    const w = (2 * Math.PI) / period
    // 滤波本身也占一点延迟，要从弦长里扣掉，音才准
    const lag = Math.atan2(damp * Math.sin(w), 1 - damp + damp * Math.cos(w)) / w
    const size = Math.floor(period - lag - 0.2)
    const rest = period - lag - size
    const tune = (1 - rest) / (1 + rest)
    const keep = 10 ** ((-3 * period) / rate / (seconds * life))

    // 起始波形：在哪里下指，那里的泛音就弱
    const line = new Float32Array(size)
    const top = Math.min(48, Math.floor(size / 2.4))
    for (let k = 1; k <= top; k++) {
      const loud = Math.sin(k * Math.PI * wood.pick) / k ** 0.8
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
  readonly pipe: PeriodicWave
  readonly bow: PeriodicWave
  readonly air: AudioBuffer
  /** 算好的弦有几根。算一根要一两毫秒，播放器靠它把活儿分到几帧里 */
  baked = 0
  private strings = new Map<string, AudioBuffer>()

  constructor(readonly ctx: BaseAudioContext) {
    this.room = ctx.createConvolver()
    this.room.buffer = hall(ctx)
    const wave = (parts: number[]) => ctx.createPeriodicWave(new Float32Array(parts.length), Float32Array.from(parts))
    this.wind = wave([0, 1, 0.3, 0.16, 0.05, 0.035, 0.012])
    this.reed = wave([0, 1, 0.42, 0.3, 0.16, 0.1, 0.05, 0.04, 0.02])
    this.pipe = wave([0, 1, 0.6, 0.42, 0.3, 0.16, 0.12, 0.07, 0.05, 0.03])
    this.bow = wave([0, ...Array.from({ length: 22 }, (_, i) => 1 / (i + 1) ** 1.12)])
    this.air = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.air.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }

  string(key: number, wood: keyof typeof woods) {
    const root = Math.round(key / STRING_GAP) * STRING_GAP
    const name = `${wood}${root}`
    let buffer = this.strings.get(name)
    if (!buffer) {
      const data = pluckString(this.ctx.sampleRate, pitch(root), woods[wood])
      buffer = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate)
      buffer.copyToChannel(data, 0)
      this.strings.set(name, buffer)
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
    const { buffer, speed } = kit.string(key, 'zheng')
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

/** 琵琶：比筝短促、尖脆。轮指是一串密密的弹拨，由轻到重 */
const pipa: Player = (kit, out, [{ at, seconds, keys, force, bend, roll }]) => {
  const { ctx } = kit
  const gap = 0.078
  const count = roll ? Math.max(1, Math.round((seconds * 0.94) / gap)) : 1
  for (const key of keys) {
    const { buffer, speed } = kit.string(key, 'pipa')
    for (let i = 0; i < count; i++) {
      const t = at + i * gap * (0.97 + Math.random() * 0.06)
      const loud = roll ? force * (0.55 + 0.4 * Math.min(1, (i + 1) / Math.min(count, 9))) * (i % 5 ? 0.92 : 1.05) : force
      const src = ctx.createBufferSource()
      src.buffer = buffer
      src.playbackRate.setValueAtTime(bend === 'slide' ? speed * 2 ** (-2 / 12) : speed, t)
      if (bend === 'slide') src.playbackRate.setTargetAtTime(speed, t + 0.05, 0.03)
      const touch = ctx.createBiquadFilter()
      touch.type = 'lowpass'
      touch.frequency.value = Math.min(ctx.sampleRate * 0.45, pitch(key) * (4 + loud * 13) + 900)
      touch.Q.value = 0.3
      const g = ctx.createGain()
      g.gain.setValueAtTime(loud ** 1.4, t)
      // 轮指时下一指碰到弦，前一声就断了
      const end = i < count - 1 ? t + gap : t + Math.max(0.12, seconds - (count - 1) * gap)
      g.gain.setTargetAtTime(0, end, i < count - 1 ? 0.012 : 0.09)
      src.connect(touch).connect(g).connect(out)
      src.start(t)
      src.stop(end + (i < count - 1 ? 0.08 : 0.6))
    }
  }
}

/** 吹的和拉的都是一句话连到底，差别只在这几样 */
interface Singer {
  wave: 'wind' | 'pipe' | 'bow'
  loud: number
  /** 起音低多少音分 */
  scoop: number
  /** 起音快慢，头一个音和后面的音 */
  onset: [first: number, rest: number]
  /** 换音滑过去要多久 */
  glide: number
  /** 颤音：多快、长音晃多少、特意颤的晃多少（音分）、过多久开始 */
  sway: { rate: number; slight: number; full: number; wait: number }
  /** 气声或弓毛声的比例 */
  hiss: number
  /** 音色上限，随力度打开 */
  tone: { base: number; open: number }
  /** 琴筒或笛膜的共鸣：频率、增益、宽窄 */
  body?: [freq: number, gain: number, q: number][]
}

const sing = (kind: Singer): Player => (kit, out, tones) => {
  const { ctx, air } = kit
  const start = tones[0].at
  const last = tones[tones.length - 1]
  const end = last.at + last.seconds
  const osc = ctx.createOscillator()
  osc.setPeriodicWave(kit[kind.wave])
  const lfo = ctx.createOscillator()
  lfo.frequency.value = kind.sway.rate + Math.random() * 0.5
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
  osc.detune.setValueAtTime(-kind.scoop, start)
  osc.detune.linearRampToValueAtTime(0, start + 0.12)

  tones.forEach(({ at, seconds, keys, force, bend, sway }, i) => {
    const f = pitch(keys[0])
    const loud = force * kind.loud
    if (i > 0) {
      // 换音时气息稍稍一松
      g.gain.setTargetAtTime(loud * (keys[0] === tones[i - 1].keys[0] ? 0.45 : 0.78), at - 0.035, 0.018)
    }
    if (bend) {
      osc.frequency.setValueAtTime(f * 2 ** ((bend === 'grace' ? 2 : -2) / 12), at)
      osc.frequency.setTargetAtTime(f, at + (bend === 'grace' ? 0.075 : 0.05), bend === 'grace' ? 0.014 : 0.045)
    } else if (i === 0) osc.frequency.setValueAtTime(f, at)
    else osc.frequency.setTargetAtTime(f, at - 0.01, kind.glide)
    hiss.frequency.setTargetAtTime(f * 2.1, at, 0.03)
    mellow.frequency.setTargetAtTime(kind.tone.base + f * (1 + force * kind.tone.open), at, 0.08)
    g.gain.setTargetAtTime(loud, at + 0.02, kind.onset[i === 0 ? 0 : 1])
    // 起头带一口气声，随后收下去
    puff.gain.setTargetAtTime((i === 0 ? 0.2 : 0.13) * force * kind.hiss, at, 0.03)
    puff.gain.setTargetAtTime(0.055 * force * kind.hiss, at + 0.09, 0.08)
    // 长音过一会儿才开始颤，快收尾时停下
    wobble.gain.setTargetAtTime(0, at, 0.05)
    if (seconds > kind.sway.wait + 0.42) {
      wobble.gain.setTargetAtTime(sway ? kind.sway.full : kind.sway.slight, at + kind.sway.wait, 0.28)
      g.gain.setTargetAtTime(loud * 0.8, at + seconds * 0.55, seconds * 0.25)
    }
  })
  g.gain.setTargetAtTime(0, end - 0.1, 0.07)
  puff.gain.setTargetAtTime(0, end - 0.12, 0.05)
  let voice: AudioNode = osc
  for (const [freq, gain, q] of kind.body ?? []) {
    const box = ctx.createBiquadFilter()
    box.type = 'peaking'
    box.frequency.value = freq
    box.gain.value = gain
    box.Q.value = q
    voice = voice.connect(box)
  }
  voice.connect(mellow).connect(g).connect(out)
  breath.connect(hiss).connect(puff).connect(out)
  for (const src of [osc, lfo]) {
    src.start(start)
    src.stop(end + 0.7)
  }
  breath.start(start, Math.random())
  breath.stop(end + 0.7)
}

/** 箫：暗、软、气声重 */
const xiao = sing({
  wave: 'wind', loud: 0.5, scoop: 55, onset: [0.07, 0.045], glide: 0.016,
  sway: { rate: 4.6, slight: 8, full: 17, wait: 0.38 }, hiss: 1, tone: { base: 700, open: 3 },
})

/** 笛：亮、脆，笛膜带一点沙沙的光 */
const dizi = sing({
  wave: 'pipe', loud: 0.42, scoop: 35, onset: [0.028, 0.02], glide: 0.009,
  sway: { rate: 5.3, slight: 7, full: 15, wait: 0.26 }, hiss: 0.7, tone: { base: 1600, open: 5 },
  body: [[3200, 5, 1.1]],
})

/** 二胡：弓子慢慢吃住弦，滑音多，揉得深 */
const erhu = sing({
  wave: 'bow', loud: 0.34, scoop: 70, onset: [0.085, 0.05], glide: 0.032,
  sway: { rate: 5.5, slight: 14, full: 30, wait: 0.16 }, hiss: 0.5, tone: { base: 1600, open: 3.2 },
  body: [[330, -5, 0.8], [1150, 6, 1.6], [2600, 4, 2]],
})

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

/** 从噪声里截一小段，滤出想要的颜色 */
function dust({ ctx, air }: Kit, out: AudioNode, type: BiquadFilterType, freq: number, at: number, loud: number, life: number, q = 0.7) {
  const src = ctx.createBufferSource()
  src.buffer = air
  src.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = type
  filter.frequency.value = freq
  filter.Q.value = q
  const g = ctx.createGain()
  g.gain.setValueAtTime(loud, at)
  g.gain.exponentialRampToValueAtTime(0.0002, at + life)
  src.connect(filter).connect(g).connect(out)
  src.start(at, Math.random() * 1.5)
  src.stop(at + life)
}

/** 一个往下掉一点的纯音，鼓、梆子和锣都由它拼出来 */
function ring({ ctx }: Kit, out: AudioNode, from: number, to: number, at: number, loud: number, life: number, bloom = 0.002) {
  const osc = ctx.createOscillator()
  osc.frequency.setValueAtTime(from, at)
  osc.frequency.exponentialRampToValueAtTime(to, at + Math.min(life, 0.09))
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(loud, at + bloom)
  g.gain.exponentialRampToValueAtTime(0.0002, at + life)
  osc.connect(g).connect(out)
  osc.start(at)
  osc.stop(at + life)
}

/** 堂鼓：鼓皮一绷一松，音往下掉；敲得重，皮声才脆 */
const drum: Player = (kit, out, [{ at, keys, force }]) => {
  const f = pitch(keys[0])
  const loud = force ** 1.5
  ring(kit, out, f * 1.75, f, at, loud, 0.62)
  ring(kit, out, f * 2.6, f * 1.6, at, loud * 0.42, 0.24)
  ring(kit, out, f * 3.4, f * 2.3, at, loud * 0.2, 0.12)
  dust(kit, out, 'lowpass', 500 + force * 1700, at, loud * 0.5, 0.05)
}

/** 梆子：又干又短的一声 */
const wood: Player = (kit, out, [{ at, keys, force }]) => {
  const f = pitch(keys[0])
  ring(kit, out, f * 1.08, f, at, force ** 1.4 * 0.5, 0.075)
  ring(kit, out, f * 1.6, f * 1.52, at, force ** 1.4 * 0.24, 0.045)
  dust(kit, out, 'bandpass', f * 1.3, at, force * 0.3, 0.02, 2)
}

/** 钹：音符短就是闷击，长就放开来响 */
const cymbal: Player = (kit, out, [{ at, seconds, force }]) => {
  const life = seconds < 0.5 ? 0.05 + force * 0.05 : 1.7
  dust(kit, out, 'highpass', 6200, at, force ** 1.3 * 0.4, life)
  dust(kit, out, 'bandpass', 3900, at, force ** 1.3 * 0.22, life * 0.7, 1.4)
}

/** 锣：泛音不成整数倍，高的慢半拍才亮起来，余音很长 */
const gong: Player = (kit, out, [{ at, keys, force }]) => {
  const f = pitch(keys[0])
  for (const [i, ratio] of [1, 1.21, 1.52, 1.97, 2.44, 3.05, 3.9, 5.1].entries()) {
    ring(kit, out, f * ratio * 1.015, f * ratio, at, (force * 0.34) / (1 + i * 0.45), 4.2 - i * 0.36, 0.004 + i * 0.022)
  }
  dust(kit, out, 'bandpass', f * 7, at, force * 0.1, 1.2, 0.6)
}

export const players: Record<VoiceId, Player> = { zheng, pipa, xiao, dizi, erhu, sheng, chime, drum, wood, cymbal, gong }
/** 吹奏和拉弦的乐器一句话连到底，其余每个音单独出 */
export const legato: Partial<Record<VoiceId, true>> = { xiao: true, dizi: true, erhu: true }
/** 弹拨和敲打的，手上总有一点先后轻重 */
export const loose: Partial<Record<VoiceId, true>> = { zheng: true, pipa: true, drum: true, wood: true, cymbal: true }
