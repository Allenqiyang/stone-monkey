import type { AttackId } from '../core/attacks'
import type { MoveId } from '../core/moves'
import type { SkillId } from '../core/skills'

export type Ambience = 'rain' | 'falls' | 'cave' | 'wind' | null
/** 环境噪声的音色：雨声偏高，瀑布偏低，洞里只剩一点风声 */
const airTone = { rain: 1500, falls: 420, cave: 170 }
/**
 * 山风分两层：宽的一层是风身，窄的一层是风里那点哨音，风越大哨音越显。
 * low 和 high 是风最小、最大时的音高，pace 是噪声放得多快：两层快慢不同，听不出在循环
 */
const breezes = [{ low: 240, high: 620, q: 0.5, pace: 0.83, loud: 0.15, rise: 1.2 }, { low: 620, high: 1260, q: 7, pace: 0.61, loud: 0.09, rise: 2.4 }]

/** 所有音效都用 WebAudio 实时合成，不依赖任何素材文件 */
export class Sfx {
  volume = 0.5
  private ctx: AudioContext | null = null
  private out: GainNode | null = null
  private noise: AudioBuffer | null = null
  private rainGain: GainNode | null = null
  private rainFilter: BiquadFilterNode | null = null
  private breeze: { filter: BiquadFilterNode; gain: GainNode }[] = []
  private around: Ambience = null

  /** 浏览器要求首次用户操作后才能发声。返回的上下文给音乐共用 */
  unlock(): AudioContext {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return this.ctx
    }
    const ctx = new AudioContext({ latencyHint: 'interactive' })
    this.ctx = ctx
    this.out = ctx.createGain()
    const limiter = ctx.createDynamicsCompressor()
    this.out.connect(limiter).connect(ctx.destination)
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    // 声音解锁之前就进了有环境声的场景，这时补上
    this.ambience(this.around)
    // 切到别的标签页时画面会停，声音也跟着停，回来再接上
    document.addEventListener('visibilitychange', () => void (document.hidden ? ctx.suspend() : ctx.resume()))
    return ctx
  }

  private burst(from: number, to: number, seconds: number, gain: number, type: BiquadFilterType = 'bandpass', q = 1.2, delay = 0) {
    const { ctx, out, noise } = this
    if (!ctx || !out || !noise) return
    out.gain.value = this.volume
    const t = ctx.currentTime + delay
    const src = ctx.createBufferSource()
    src.buffer = noise
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.Q.value = q
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + seconds)
    const g = ctx.createGain()
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds)
    src.connect(filter).connect(g).connect(out)
    src.start(t, Math.random() * 0.5, seconds)
  }

  private tone(from: number, to: number, seconds: number, gain: number, type: OscillatorType = 'sine', delay = 0) {
    const { ctx, out } = this
    if (!ctx || !out) return
    out.gain.value = this.volume
    const t = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds)
    const g = ctx.createGain()
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds)
    osc.connect(g).connect(out)
    osc.start(t)
    osc.stop(t + seconds)
  }

  swing(move: MoveId) {
    if (move === 'stoneRush') {
      this.tone(70, 130, 0.5, 0.6, 'sawtooth')
      this.burst(160, 700, 0.6, 0.6, 'lowpass')
      return
    }
    if (move.startsWith('stone')) {
      this.burst(240, 900, move === 'stone3' || move === 'stoneDrop' ? 0.32 : 0.2, 0.7, 'lowpass')
      return
    }
    if (move === 'wingSkim') {
      this.glide(0)
      return
    }
    if (move === 'wingGale') {
      this.burst(700, 2600, 0.36, 0.7, 'bandpass', 0.9)
      this.tone(620, 1500, 0.26, 0.1, 'triangle')
      return
    }
    if (move === 'wing2' || move === 'wingSnip') {
      this.graze()
      return
    }
    if (move === 'thrust') {
      // 突刺：一声由低到高的破风，尾音是棍尖的铮鸣
      this.burst(420, 3600, 0.24, 0.7)
      this.tone(210, 90, 0.2, 0.35, 'sawtooth')
      this.tone(1760, 2100, 0.2, 0.08, 'triangle', 0.07)
      return
    }
    // 撼岳起手只是举棍，风声等砸下来再响
    if (move === 'cleave') return
    const heavy = move === 'light5' || move === 'launcher' || move === 'slam' || move === 'pillar'
    this.burst(heavy ? 500 : 800, heavy ? 1900 : 2600, heavy ? 0.2 : 0.13, heavy ? 0.5 : 0.35)
  }

  hit(power: number) {
    const heavy = power >= 5
    this.tone(heavy ? 170 : 230, 48, heavy ? 0.24 : 0.13, heavy ? 1 : 0.75)
    this.burst(3200, 700, heavy ? 0.12 : 0.07, heavy ? 0.9 : 0.65, 'lowpass')
    // 铁棍的金属余音
    this.tone(1240 + Math.random() * 160, 980, heavy ? 0.22 : 0.09, 0.09, 'triangle')
  }

  cast(skill: SkillId) {
    if (skill === 'cloud') this.burst(400, 3200, 0.32, 0.6)
    // 赶月：一声往上窜的风，跟着一声清亮的磬
    else if (skill === 'chase') {
      this.burst(300, 3400, 0.34, 0.65)
      this.tone(196, 784, 0.3, 0.16, 'triangle')
      this.tone(1568, 1560, 0.9, 0.09, 'triangle', 0.1)
    }
    // 蓄力：低低的嗡声一路往上爬
    else if (skill === 'cleave') {
      this.tone(58, 210, 0.74, 0.4, 'sawtooth')
      this.tone(116, 428, 0.74, 0.12, 'triangle')
    }
    else if (skill === 'clones') [520, 660, 880].forEach((f, i) => this.tone(f, f * 1.5, 0.12, 0.2, 'triangle', i * 0.05))
    else if (skill === 'bind') [392, 587, 784].forEach((f) => this.tone(f, f * 0.995, 0.9, 0.18))
    else if (skill === 'pillar') this.tone(70, 260, 0.35, 0.6, 'sawtooth')
  }

  /** 赶月的五棍，正好走一遍宫商角徵羽 */
  moonHit(step: number) {
    const note = [523, 587, 659, 784, 880][step % 5]
    this.burst(1100, 4200, 0.13, 0.5)
    this.tone(note, note * 0.995, 0.42, 0.24, 'triangle')
    this.tone(note * 2, note * 1.99, 0.22, 0.08)
  }

  /** 赶月最后一棍：劈开月亮的一声长鸣 */
  moonCut() {
    this.burst(380, 4600, 0.34, 0.95)
    this.tone(240, 60, 0.34, 0.6, 'sawtooth')
    ;[1047, 1568, 2093].forEach((f, i) => this.tone(f, f * 0.98, 0.7, 0.14, 'triangle', i * 0.02))
  }

  /** 砸进地里：先一声闷雷似的塌，碎石再哗啦啦落下 */
  crater() {
    this.slam()
    this.tone(96, 26, 0.6, 1)
    this.burst(1300, 80, 0.55, 0.95, 'lowpass')
    ;[0.12, 0.2, 0.27, 0.36].forEach((t) => this.burst(1900, 700, 0.07, 0.2, 'bandpass', 1.2, t))
    ;[1568, 2093].forEach((f, i) => this.tone(f, f * 0.99, 0.8, 0.07, 'triangle', 0.05 + i * 0.05))
  }

  // ---- 第二关 ----

  /** 环境声：一段循环的噪声 */
  ambience(kind: Ambience) {
    this.around = kind
    const { ctx, out, noise } = this
    if (!ctx || !out || !noise) return
    if (kind === 'wind') {
      if (this.breeze.length === 0) this.breeze = breezes.map((b) => this.blow(ctx, out, noise, b))
      return
    }
    if (this.rainFilter && kind) this.rainFilter.frequency.setTargetAtTime(airTone[kind], ctx.currentTime, 0.2)
    if (!kind || this.rainGain) return
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.loop = true
    const filter = ctx.createBiquadFilter()
    this.rainFilter = filter
    filter.type = 'bandpass'
    filter.frequency.value = airTone[kind]
    filter.Q.value = 0.35
    this.rainGain = ctx.createGain()
    this.rainGain.gain.value = 0
    src.connect(filter).connect(this.rainGain).connect(out)
    src.start()
  }

  private blow(ctx: AudioContext, out: AudioNode, noise: AudioBuffer, { low, q, pace }: (typeof breezes)[number]) {
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.loop = true
    src.playbackRate.value = pace
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = low
    filter.Q.value = q
    const gain = ctx.createGain()
    gain.gain.value = 0
    src.connect(filter).connect(gain).connect(out)
    src.start()
    return { filter, gain }
  }

  /** 每帧调用：打开界面或暂停时把环境声压低。air 是山风此刻多大，0 到 1，别的环境声用不着 */
  hush(quiet: boolean, air = 0) {
    const { ctx, out, rainGain, breeze, around } = this
    if (!ctx || !out) return
    out.gain.value = this.volume
    rainGain?.gain.setTargetAtTime(around && around !== 'wind' ? (quiet ? 0.02 : 0.085) : 0, ctx.currentTime, 0.25)
    breeze.forEach(({ filter, gain }, i) => {
      const { low, high, loud, rise } = breezes[i]
      gain.gain.setTargetAtTime(around === 'wind' ? loud * air ** rise * (quiet ? 0.24 : 1) : 0, ctx.currentTime, 0.4)
      filter.frequency.setTargetAtTime(low + (high - low) * air, ctx.currentTime, 0.4)
    })
  }

  // ---- 主页与锻造 ----

  /** 远远传来的打铁声 */
  clink(gain: number) {
    this.tone(1680, 1420, 0.26, 0.14 * gain, 'triangle')
    this.tone(2520, 2400, 0.14, 0.05 * gain)
  }

  sand() {
    ;[1568, 2093, 2637].forEach((f, i) => this.tone(f, f * 1.02, 0.09, 0.05, 'triangle', i * 0.035))
  }

  /** 淬炼：烧红的铁件入水 */
  quench() {
    this.burst(6200, 1400, 0.75, 0.5, 'highpass', 0.6)
    ;[660, 880].forEach((f, i) => this.tone(f, f * 1.01, 0.4, 0.1, 'triangle', 0.2 + i * 0.09))
  }

  /** 升品：三锤定音，随后琴音上行 */
  ascend() {
    ;[0, 0.2, 0.4].forEach((t) => this.tone(1240, 860, 0.24, 0.26, 'triangle', t))
    ;[392, 523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.6, 0.16, 'triangle', 0.55 + i * 0.075))
    this.bell(1.8, 0.2)
  }

  lock() {
    this.tone(900, 620, 0.07, 0.16, 'square')
  }

  // ---- 七十二变 ----

  /** 噗地一声变了样，跟着是石头落地的闷响；沙燕轻，只扑棱两下 */
  transform(light = false) {
    ;[330, 494, 740].forEach((f, i) => this.tone(f, f * 2, 0.16, 0.2, 'triangle', i * 0.045))
    this.burst(500, 3400, 0.3, 0.6)
    if (light) {
      this.flap()
      this.flap(0.14)
    } else this.tone(96, 30, 0.7, 0.9)
    this.bell(1.3, 0.24)
  }

  revert() {
    ;[880, 660, 494].forEach((f, i) => this.tone(f, f * 0.7, 0.14, 0.16, 'triangle', i * 0.04))
    this.burst(2600, 500, 0.24, 0.45)
  }

  /** 纸翅膀扑棱一下 */
  flap(delay = 0) {
    this.burst(480, 1500, 0.13, 0.5, 'bandpass', 1.1, delay)
    this.burst(2600, 1100, 0.06, 0.2, 'bandpass', 1.6, delay + 0.03)
  }

  /** 打在纸皮囊上 */
  paperHit(heavy: boolean) {
    this.burst(heavy ? 2200 : 3200, 700, 0.14, 0.6, 'bandpass', 0.9)
    this.tone(320, 180, 0.08, 0.2, 'triangle')
  }

  /** 沉重的脚步 */
  tread(gain: number) {
    this.tone(82, 38, 0.13, 0.34 * gain)
    this.burst(340, 110, 0.08, 0.3 * gain, 'lowpass')
  }

  /** 打在石头皮囊上 */
  stoneHit(heavy: boolean) {
    this.tone(heavy ? 150 : 230, 70, 0.14, 0.5, 'square')
    this.burst(heavy ? 1100 : 1900, 260, 0.12, 0.6)
  }

  // ---- 无底洞 ----

  /** 洞里的滴水声，带一点回响 */
  drip() {
    const f = 900 + Math.random() * 500
    ;[1, 0.4, 0.16].forEach((g, i) => this.tone(f, f * 1.7, 0.07, 0.07 * g, 'sine', i * 0.17))
  }

  descend() {
    this.burst(2400, 160, 0.75, 0.6, 'bandpass', 0.8)
    this.tone(520, 70, 0.7, 0.32, 'triangle')
  }

  climb() {
    ;[392, 494, 587, 740, 880].forEach((f, i) => this.tone(f, f, 0.3, 0.15, 'triangle', i * 0.09))
    this.burst(400, 1800, 0.6, 0.25)
  }

  /** 洞口塌开 */
  collapse() {
    this.burst(900, 70, 0.7, 0.9, 'lowpass')
    this.tone(110, 34, 0.5, 0.7)
  }

  /** 摆出三道符，和揭下其中一道 */
  offer() {
    ;[523, 659, 880].forEach((f, i) => this.tone(f, f * 0.998, 0.5, 0.13, 'triangle', i * 0.13))
    this.burst(3200, 1200, 0.16, 0.2)
  }

  boon(rare: boolean) {
    this.burst(700, 4200, 0.4, 0.5)
    ;(rare ? [294, 440, 587, 880, 1175, 1480] : [440, 659, 880]).forEach((f, i) => this.tone(f, f, 0.55, 0.16, 'triangle', 0.12 + i * 0.07))
    if (rare) this.bell(1.7, 0.25)
  }

  gust(power: number) {
    this.burst(300, 2200, 0.34, 0.5 * power)
    this.tone(150, 60, 0.2, 0.5 * power)
  }

  sizzle() {
    this.burst(4200, 2200, 0.08, 0.12, 'highpass')
  }

  reap() {
    this.tone(1300, 240, 0.28, 0.2, 'triangle')
    this.burst(2600, 400, 0.24, 0.35)
  }

  thunder() {
    this.burst(5200, 500, 0.12, 1, 'lowpass')
    this.burst(700, 50, 1.3, 1, 'lowpass')
    this.tone(74, 28, 1.1, 0.8)
  }

  /** 雷要落下前的静电声 */
  charge() {
    this.tone(1900, 3100, 0.75, 0.05, 'sawtooth')
    this.burst(6200, 7800, 0.7, 0.14)
  }

  /** 架住：竹笠和长喙的脆响，没有闷击声 */
  block() {
    this.tone(1900, 1500, 0.1, 0.2, 'triangle')
    this.burst(4200, 2600, 0.06, 0.45)
  }

  shatter() {
    ;[2600, 3300, 2100].forEach((f, i) => this.tone(f, f * 0.7, 0.16, 0.1, 'triangle', i * 0.03))
    this.burst(5200, 1400, 0.2, 0.5)
  }

  blast() {
    this.tone(150, 30, 0.45, 1)
    this.burst(2600, 110, 0.42, 1, 'lowpass')
  }

  /** 铁链哗啦一声 */
  hook() {
    ;[0, 0.05, 0.1, 0.15].forEach((t, i) => this.tone(1500 - i * 130, 900, 0.07, 0.13, 'square', t))
    this.burst(2600, 900, 0.22, 0.4)
  }

  tide() {
    this.burst(300, 1500, 0.9, 0.7, 'lowpass')
  }

  /** 蜃景：一组飘忽上行的泛音 */
  mirage() {
    ;[330, 415, 554, 622, 830].forEach((f, i) => this.tone(f, f * 1.03, 1.1, 0.1, 'sine', i * 0.09))
    this.burst(400, 1800, 1, 0.16)
  }

  /** 古钟声：几个不成整数倍的泛音叠在一起，衰减很长 */
  bell(pitch = 1, gain = 0.5) {
    ;[[110, 1], [223, 0.6], [331, 0.4], [467, 0.28], [652, 0.16]].forEach(([f, g]) => this.tone(f * pitch, f * pitch * 0.995, 1.9 - f / 700, gain * g))
  }

  // ---- 第三关 ----

  /** 一滴墨落地：一声湿响 */
  inkDrop() {
    this.tone(420, 150, 0.09, 0.24)
    this.burst(1100, 320, 0.12, 0.3, 'lowpass')
  }

  inkStep() {
    this.tone(260, 120, 0.08, 0.16)
    this.burst(800, 260, 0.11, 0.28, 'lowpass')
  }

  /** 整洼墨被砸得溅起来 */
  inkSplash() {
    this.tone(190, 46, 0.26, 0.7)
    this.burst(2400, 300, 0.36, 0.8, 'lowpass')
    this.burst(3600, 1600, 0.3, 0.2, 'bandpass', 0.8)
  }

  /** 墨包在地下拱，越近越响 */
  gurgle(near: number) {
    const f = 95 + Math.random() * 50
    this.tone(f, f * 2.1, 0.12, 0.05 + 0.24 * near)
  }

  surface() {
    this.tone(140, 520, 0.16, 0.5, 'triangle')
    this.burst(500, 2600, 0.22, 0.7)
  }

  /** 偷油得手：吱的一声 */
  pinch() {
    this.tone(1900, 2900, 0.09, 0.16, 'square')
    this.tone(2500, 1500, 0.13, 0.13, 'square', 0.08)
  }

  /** 连本带利：一串上行的铜钱声 */
  refund() {
    ;[988, 1175, 1480, 1760, 2349].forEach((f, i) => this.tone(f, f * 1.01, 0.22, 0.13, 'triangle', i * 0.06))
  }

  /** 两扇门撞在一起：木门合上的闷响，尾音带着铜环 */
  gate() {
    this.tone(118, 38, 0.4, 1)
    this.burst(900, 130, 0.24, 0.9, 'lowpass')
    this.tone(210, 120, 0.12, 0.4, 'square')
    ;[0.05, 0.17, 0.28].forEach((t, i) => this.tone(1130 - i * 70, 1080 - i * 70, 0.36 - i * 0.07, 0.13 - i * 0.035, 'triangle', t))
  }

  /** 抖开一张纸 */
  paper() {
    ;[0, 0.06, 0.13].forEach((t, i) => this.burst(3200 + i * 900, 1500, 0.09, 0.32, 'highpass', 0.7, t))
    this.tone(700, 940, 0.12, 0.07, 'triangle', 0.14)
  }

  /** 一笔刷下去 */
  brush(seconds: number, delay = 0) {
    this.burst(1500, 620, seconds, 0.22, 'bandpass', 0.9, delay)
  }

  /** 画完最后一笔，纸人站了起来 */
  mended() {
    ;[440, 587, 740].forEach((f, i) => this.tone(f, f * 1.02, 0.24, 0.14, 'triangle', i * 0.07))
    this.paper()
  }

  /** 这怎么画：往下滑的一声 */
  baffled() {
    this.tone(780, 170, 0.62, 0.24, 'triangle')
    this.tone(1170, 260, 0.62, 0.08, 'sine', 0.02)
  }

  /** 写字：横是长长一刷，竖是短促的一顿 */
  stroke(long: boolean) {
    this.burst(long ? 2600 : 3400, long ? 420 : 700, long ? 0.42 : 0.2, 0.8, 'bandpass', 0.7)
    this.tone(long ? 150 : 200, 44, long ? 0.26 : 0.18, 0.7)
  }

  /** 笔头扎进墨里，咕咚一声 */
  dip() {
    this.tone(210, 90, 0.16, 0.4)
    this.tone(120, 340, 0.12, 0.24, 'sine', 0.13)
    this.burst(900, 300, 0.2, 0.35, 'lowpass')
  }

  /** 断墨：干笔头刮在纸上，笔毛噼啪炸开 */
  parched() {
    ;[0, 0.07, 0.13, 0.18].forEach((t, i) => this.burst(3600 + i * 700, 1900, 0.06, 0.5, 'highpass', 0.8, t))
    this.tone(620, 150, 0.5, 0.26, 'triangle', 0.12)
  }

  spit() {
    this.burst(1800, 5200, 0.07, 0.5, 'highpass')
    this.tone(480, 240, 0.08, 0.2, 'triangle', 0.05)
  }

  /** 金墨泼开：水声里带一串碎金 */
  gild() {
    this.inkDrop()
    ;[1760, 2217, 2637].forEach((f, i) => this.tone(f, f * 1.01, 0.18, 0.07, 'triangle', 0.03 + i * 0.045))
  }

  /** 秃笔翁腾空而起 */
  whoosh() {
    this.burst(380, 2400, 0.4, 0.5)
    this.tone(150, 420, 0.34, 0.2, 'triangle')
  }

  /** 画龙：一笔接一笔地刷 */
  sketch() {
    ;[0.2, 0.44, 0.66, 0.9, 1.1].forEach((t, i) => this.brush(0.24 + (i % 2) * 0.08, t))
  }

  /** 金环亮起：清亮的一声磬 */
  chime(pitch = 1) {
    ;[[1046, 0.3], [1571, 0.14], [2637, 0.08]].forEach(([f, g]) => this.tone(f * pitch, f * pitch * 0.998, 1.5, g, 'sine'))
  }

  /** 点歪了：磬声走了调，接一声龙吟 */
  askew() {
    this.tone(1046, 610, 0.5, 0.3)
    this.tone(1571, 830, 0.5, 0.14)
    this.roar(0.32)
  }

  /** 墨龙低吼 */
  roar(delay = 0) {
    this.tone(118, 210, 0.3, 0.42, 'sawtooth', delay)
    this.tone(212, 74, 0.8, 0.4, 'sawtooth', delay + 0.26)
    this.burst(320, 900, 0.9, 0.5, 'lowpass', 1, delay)
  }

  /** 墨龙飞过 */
  swoop(delay = 0) {
    this.tone(150, 230, 0.4, 0.2, 'sawtooth')
    this.burst(260, 1900, 0.5, 0.8, 'bandpass', 0.7, delay)
    this.tone(96, 60, 0.6, 0.4, 'sawtooth', delay)
  }

  // ---- 界面 ----

  /** 展卷 */
  page() {
    this.burst(2600, 900, 0.22, 0.22, 'bandpass', 0.8)
  }

  /** 参悟：落印一声，随后琴音上行；破境时更长 */
  insight(great: boolean) {
    this.tone(150, 60, 0.16, 0.8)
    this.burst(900, 200, 0.1, 0.5, 'lowpass')
    const notes = great ? [294, 392, 440, 587, 659, 784, 1175] : [392, 587, 784]
    notes.forEach((f, i) => this.tone(f, f * 0.998, 0.7, 0.18, 'triangle', 0.1 + i * 0.075))
    if (great) this.bell(1.6, 0.25)
  }

  /** 散功：琴音下行 */
  scatter() {
    ;[784, 659, 587, 440, 392, 294].forEach((f, i) => this.tone(f, f * 0.97, 0.5, 0.15, 'triangle', i * 0.08))
    this.burst(2200, 300, 0.7, 0.2)
  }

  drop(rarity: number) {
    this.tone(1046, 1318, 0.2, 0.12, 'triangle')
    if (rarity >= 2) [1318, 1568, 2093].forEach((f, i) => this.tone(f, f, 0.5, 0.12, 'triangle', 0.08 + i * 0.09))
  }

  loot() {
    this.tone(660, 990, 0.1, 0.16, 'triangle')
  }

  equip() {
    this.tone(1500, 1100, 0.12, 0.18, 'triangle')
    this.burst(3000, 1200, 0.08, 0.35)
  }

  /** 锻打：两声铁锤 */
  enhance() {
    ;[0, 0.14].forEach((t) => this.tone(1240, 900, 0.22, 0.24, 'triangle', t))
    this.burst(4000, 1500, 0.06, 0.6)
  }

  smelt() {
    this.burst(500, 1600, 0.4, 0.4)
    this.tone(200, 90, 0.35, 0.3)
  }

  heal() {
    ;[587, 784, 988].forEach((f, i) => this.tone(f, f * 1.01, 0.2, 0.16, 'triangle', i * 0.06))
  }

  /** 玉露：两滴水落进瓷碗 */
  dew() {
    this.tone(1180, 1760, 0.09, 0.18, 'sine')
    this.tone(1570, 2350, 0.16, 0.14, 'sine', 0.08)
    this.tone(784, 790, 0.3, 0.07, 'triangle', 0.1)
  }

  // ---- 第四关：风 ----

  /** 由远到近的一声，越来越响 */
  private swell(from: number, to: number, seconds: number, gain: number, q = 1.2) {
    const { ctx, out, noise } = this
    if (!ctx || !out || !noise) return
    out.gain.value = this.volume
    const t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = q
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + seconds)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + seconds * 0.85)
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds)
    src.connect(filter).connect(g).connect(out)
    src.start(t, Math.random() * 0.5)
    src.stop(t + seconds)
  }

  /** 阵风快来了：远处一声呼啸，越来越近 */
  gustComing() {
    this.swell(260, 1100, 1.1, 0.5, 2.4)
    this.swell(700, 1500, 1.1, 0.14, 9)
  }

  /** 吹起来：扑面一阵，布幡猎猎地响，再慢慢歇下去 */
  gustBlow() {
    this.burst(1300, 320, 2.3, 0.5, 'bandpass', 0.8)
    this.burst(500, 180, 2.4, 0.5, 'lowpass')
    for (let i = 0; i < 11; i++) this.burst(900 + (i % 3) * 260, 420, 0.07, 0.24 * (1 - i / 14), 'bandpass', 1.6, 0.08 + i * 0.13 + (i % 2) * 0.03)
  }

  /** 乘上气流：一声往上扬的风哨 */
  ride() {
    this.swell(500, 2600, 0.5, 0.4, 3)
    this.tone(523, 1175, 0.42, 0.1, 'triangle')
  }

  /** 借风撞上：闷响，尾音带一声哨 */
  lend() {
    this.tone(150, 40, 0.3, 0.9)
    this.burst(1700, 160, 0.24, 0.8, 'lowpass')
    this.tone(880, 1760, 0.34, 0.13, 'triangle', 0.05)
  }

  /** 沙燕掠过：短促的破空声，一只比一只高一点 */
  glide(step: number) {
    const k = 1.18 ** step
    this.burst(900 * k, 3600 * k, 0.24, 0.5)
    this.tone(700 * k, 1300 * k, 0.16, 0.09, 'triangle')
  }

  /** 皮囊破了：长长一声漏气，越窜越高 */
  bagBurst() {
    this.burst(2600, 500, 0.12, 0.8, 'lowpass')
    this.tone(150, 560, 1.35, 0.26, 'sawtooth')
    this.burst(420, 1700, 1.35, 0.45, 'bandpass', 3.4)
  }

  /** 鼓风：呼的一大口 */
  bellow() {
    this.burst(620, 380, 0.95, 0.6, 'bandpass', 0.9)
    this.burst(1700, 900, 0.8, 0.18, 'bandpass', 2)
  }

  /** 割断了线：绷的一声，接着小孩哇哇地哭 */
  cut() {
    this.tone(2100, 420, 0.16, 0.24, 'square')
    this.burst(4200, 1300, 0.07, 0.5)
    ;[0.24, 0.62, 1].forEach((t, i) => this.tone(690 - i * 40, 430, 0.32, 0.13, 'triangle', t))
  }

  /** 竹刺破土：一根接一根 */
  stake() {
    this.burst(900, 2600, 0.12, 0.6)
    this.tone(260, 520, 0.1, 0.3, 'triangle')
    this.tone(110, 50, 0.16, 0.5)
  }

  /** 沙燕套装：闪身划过，剪刀似的咔嚓一下 */
  graze() {
    this.burst(5200, 2200, 0.07, 0.5)
    this.tone(1900, 2600, 0.08, 0.13, 'triangle')
  }

  /** 合骨：一声脆的竹板 */
  clack() {
    this.burst(2600, 1500, 0.06, 0.9)
    this.tone(980, 760, 0.09, 0.34, 'square')
    this.tone(150, 60, 0.18, 0.6)
  }

  /** 散架：竹片哗啦啦 */
  splay() {
    ;[0, 0.04, 0.09, 0.13, 0.2, 0.28].forEach((t, i) => {
      this.burst(2900 - i * 240, 1600, 0.05, 0.42, 'bandpass', 3, t)
      this.tone(1240 - (i % 3) * 210, 900, 0.05, 0.13, 'square', t)
    })
  }

  /** 断线鸢冲下来：呼地一声由高到低，纸片哗哗地响 */
  plummet(k = 1) {
    this.burst(2800 * k, 420 * k, 0.5, 0.7, 'bandpass', 1.2)
    this.tone(620 * k, 170 * k, 0.45, 0.2, 'triangle')
    for (let i = 0; i < 5; i++) this.burst(1700 - i * 180, 900, 0.05, 0.22, 'bandpass', 2.4, 0.05 + i * 0.07)
  }

  /** 抖下一片圆纸鸢 */
  flutter() {
    ;[0, 0.05, 0.1].forEach((t, i) => this.burst(2300 - i * 300, 1200, 0.045, 0.3, 'bandpass', 2.6, t))
    this.tone(740, 520, 0.12, 0.08, 'triangle')
  }

  /** 龙头擦着地皮过去 */
  scrape() {
    this.burst(700, 260, 0.2, 0.6, 'lowpass')
    this.burst(2100, 1100, 0.14, 0.26)
  }

  /** 线轴贴地甩出去：木头咕噜噜地滚 */
  lash() {
    this.burst(500, 1900, 0.3, 0.55, 'bandpass', 1.6)
    for (let i = 0; i < 6; i++) this.tone(170 + (i % 2) * 50, 120, 0.05, 0.26, 'square', i * 0.055)
  }

  /** 线轴卡住：木头磕在石头上，线跟着嗡地绷紧 */
  spoolStuck() {
    this.tone(240, 90, 0.12, 0.7, 'square')
    this.burst(1500, 500, 0.09, 0.8)
    this.tone(196, 206, 0.8, 0.16, 'sawtooth', 0.06)
  }

  /** 把线抽回去：越抽越高 */
  spoolBack() {
    this.swell(400, 2200, 0.35, 0.4, 3)
    this.tone(260, 780, 0.3, 0.13, 'triangle')
  }

  /** 拽住了：线绷得嗡的一声，紧跟着往下坠 */
  caught() {
    this.tone(330, 330, 0.55, 0.32, 'sawtooth')
    this.tone(660, 655, 0.5, 0.16, 'triangle')
    this.burst(3200, 1400, 0.1, 0.7)
    this.tone(900, 140, 0.42, 0.24, 'triangle', 0.1)
  }

  /** 拔河：线越绷越紧，拽得越低音越高 */
  heave(k: number) {
    const f = 210 * 2 ** (k * 1.6)
    this.tone(f, f * 1.05, 0.22, 0.24, 'sawtooth')
    this.tone(f * 2, f * 2.04, 0.18, 0.12, 'triangle')
    this.burst(1900, 900, 0.07, 0.5)
  }

  /** 线崩断了 */
  snap() {
    this.tone(2100, 420, 0.18, 0.26, 'square')
    this.burst(4200, 1300, 0.08, 0.6)
    this.tone(330, 110, 0.5, 0.16, 'triangle', 0.05)
  }

  /** 纸鹰扎在地上 */
  hawkLand() {
    this.burst(2400, 500, 0.12, 0.5)
    this.tone(190, 70, 0.12, 0.4)
  }

  /** 过关小调，自己写的五声音阶短句 */
  fanfare() {
    ;[392, 440, 587, 659, 587, 784, 880].forEach((f, i) => this.tone(f, f, 0.34, 0.2, 'triangle', i * 0.13))
  }

  /** 出手预警：不同小怪音高不同，不看屏幕也能分辨 */
  windup(attack: AttackId) {
    Sfx.windups[attack](this)
  }

  private static readonly tick = (s: Sfx) => s.tone(420, 560, 0.12, 0.14, 'square')
  private static readonly heavy = (s: Sfx) => s.tone(90, 150, 0.4, 0.45, 'sawtooth')
  private static readonly cast = (s: Sfx) => s.tone(620, 980, 0.3, 0.1, 'triangle')
  private static readonly shell = (s: Sfx) => s.tone(240, 380, 0.4, 0.22, 'triangle')
  private static readonly windups: Record<AttackId, (s: Sfx) => void> = {
    butt: Sfx.tick, whip: Sfx.tick, clap: Sfx.tick, peck: Sfx.tick, riposte: Sfx.tick,
    slam: Sfx.heavy, charge: Sfx.heavy,
    orb: Sfx.cast, volley: Sfx.cast, petal: Sfx.cast, drip: Sfx.cast,
    pearls: Sfx.shell, snap: Sfx.shell,
    toll: (s) => s.bell(0.8, 0.3),
    drop: (s) => s.tone(180, 520, 0.6, 0.25, 'triangle'),
    summon: (s) => s.bell(1.5, 0.22),
    snare: (s) => s.tone(220, 330, 0.45, 0.16, 'triangle'),
    hook: (s) => s.tone(130, 210, 0.5, 0.35, 'sawtooth'),
    burst: (s) => [0, 0.32, 0.6, 0.84, 1.04, 1.2, 1.32].forEach((t) => s.tone(760, 900, 0.08, 0.13, 'square', t)),
    bless: (s) => [494, 587, 740].forEach((f, i) => s.tone(f, f * 1.01, 0.3, 0.09, 'sine', i * 0.12)),
    dive: (s) => s.tone(520, 1040, 0.4, 0.13, 'triangle'),
    gulp: (s) => s.burst(200, 900, 0.8, 0.6),
    surge: (s) => s.tone(110, 60, 0.7, 0.4),
    mirage: (s) => s.mirage(),
    lurk: (s) => s.tone(300, 120, 0.4, 0.22, 'triangle'),
    pilfer: (s) => [0, 0.09, 0.18].forEach((t) => s.tone(1150, 1500, 0.07, 0.17, 'triangle', t)),
    burrow: (s) => s.burst(500, 260, 0.4, 0.5, 'lowpass'),
    // 两扇一起响，各出一半力：门轴吱呀一声
    shut: (s) => {
      s.tone(190, 330, 0.5, 0.13, 'sawtooth')
      s.burst(700, 1500, 0.45, 0.14, 'bandpass', 5)
    },
    swat: Sfx.heavy,
    repaint: (s) => [0, 0.34, 0.62, 0.98, 1.26].forEach((t, i) => s.brush(0.2 + (i % 2) * 0.12, t)),
    copy: (s) => s.paper(),
    swab: (s) => s.brush(0.34),
    splash: (s) => [0, 0.13, 0.26].forEach((t) => s.tone(300, 170, 0.1, 0.24, 'triangle', t)),
    glyph: (s) => {
      s.paper()
      s.tone(294, 440, 0.5, 0.13, 'triangle', 0.1)
    },
    dip: (s) => s.gurgle(0.8),
    dragon: (s) => s.whoosh(),
    dot: (s) => s.whoosh(),
    bellow: (s) => {
      // 皮囊吱吱嘎嘎地鼓起来
      s.tone(130, 330, 0.66, 0.2, 'triangle')
      s.burst(300, 900, 0.62, 0.22, 'bandpass', 4)
    },
    nip: Sfx.tick,
    stake: Sfx.heavy,
    // 竹骨绷得咯吱响
    fold: (s) => [0, 0.16, 0.3, 0.42].forEach((t, i) => s.tone(300 + i * 70, 380 + i * 90, 0.09, 0.16, 'square', t)),
    stoop: (s) => {
      s.tone(1500, 1050, 0.3, 0.12, 'triangle')
      s.tone(1120, 860, 0.22, 0.08, 'triangle', 0.2)
    },
    // 断线鸢：俯冲前竹骨绷一下，抖节哗啦啦，穿拱一长声，甩线先把线轴抡起来
    glide: (s) => {
      s.tone(330, 700, 0.5, 0.17, 'triangle')
      s.burst(700, 1900, 0.5, 0.2, 'bandpass', 2)
    },
    rattle: (s) => [0, 0.1, 0.2, 0.3, 0.4].forEach((t, i) => s.burst(1500 + i * 220, 900, 0.06, 0.32, 'bandpass', 2.4, t)),
    weave: (s) => {
      s.roar()
      s.tone(220, 440, 0.7, 0.14, 'triangle')
    },
    lash: (s) => [0, 0.17, 0.32, 0.45].forEach((t, i) => s.burst(420 + i * 160, 900 + i * 240, 0.13, 0.36, 'bandpass', 2, t)),
    // 一头往天上扎：越拔越高
    soar: (s) => {
      s.swell(300, 2600, 0.7, 0.55, 2)
      s.tone(220, 880, 0.65, 0.2, 'triangle')
    },
    skim: (s) => [0, 0.08].forEach((t) => s.tone(1180, 1720, 0.09, 0.12, 'triangle', t)),
  }

  shoot() {
    this.burst(900, 300, 0.2, 0.35)
    this.tone(700, 260, 0.2, 0.14, 'triangle')
  }

  reflect() {
    this.tone(1500, 2100, 0.16, 0.26, 'triangle')
    this.burst(3400, 1400, 0.1, 0.5)
  }

  roots() {
    this.burst(700, 160, 0.26, 0.7, 'lowpass')
    this.tone(160, 70, 0.22, 0.4, 'sawtooth')
  }

  hurt(damage: number) {
    this.tone(damage > 14 ? 210 : 290, 90, 0.18, 0.6, 'square')
    this.burst(1500, 260, 0.13, 0.7, 'lowpass')
  }

  dodge() {
    this.burst(1300, 3000, 0.12, 0.3)
  }

  perfect() {
    this.tone(1320, 1320, 0.5, 0.16, 'triangle')
    this.tone(1980, 1960, 0.6, 0.1, 'sine', 0.05)
    this.burst(4200, 500, 0.4, 0.3)
  }

  dizzy() {
    ;[880, 740, 620].forEach((f, i) => this.tone(f, f * 1.12, 0.14, 0.12, 'triangle', i * 0.1))
  }

  down() {
    this.tone(330, 60, 0.9, 0.5, 'triangle')
  }

  whirl() {
    this.burst(600, 1700, 0.14, 0.32)
  }

  pillar() {
    this.tone(95, 26, 0.8, 1)
    this.burst(2400, 90, 0.7, 1, 'lowpass')
    this.tone(620, 300, 0.7, 0.16, 'triangle')
  }

  pop() {
    this.tone(300, 900, 0.08, 0.2, 'triangle')
  }

  kill() {
    this.burst(1800, 300, 0.22, 0.6)
    this.tone(660, 1320, 0.16, 0.14, 'triangle', 0.06)
  }

  levelUp() {
    ;[523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.32, 0.2, 'triangle', i * 0.08))
  }

  deny() {
    this.tone(180, 130, 0.09, 0.2, 'square')
  }

  jump(air: boolean) {
    this.tone(air ? 360 : 240, air ? 720 : 460, 0.11, 0.2, 'triangle')
    if (air) this.burst(900, 2400, 0.16, 0.2)
  }

  land(speed: number) {
    this.tone(120, 50, 0.09, Math.min(0.5, speed * 0.035))
    this.burst(700, 200, 0.07, 0.18, 'lowpass')
  }

  slam() {
    this.tone(130, 32, 0.4, 1)
    this.burst(1500, 120, 0.32, 0.9, 'lowpass')
  }
}
