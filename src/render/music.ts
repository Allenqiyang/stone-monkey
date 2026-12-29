import { Kit, legato, loose, players, type Tone } from './instruments'
import type { Note, Part, Tune } from './score'

/** 提前这么久（秒）把音符排进去。画面偶尔卡一下也不会断 */
const AHEAD = 1.2
const FADE_OUT = 1.4
const FADE_IN = 1.8
/** 压低时剩多少音量，以及高音收到哪里：像隔着一层纸听 */
const DUCK = 0.42
const DUCK_TONE = 1500
const OPEN_TONE = 18000
/** 总音量的系数，让音乐和音效拉到同一格时，音乐在下面衬着 */
const LEVEL = 0.9

interface Phrase {
  at: number
  part: number
  notes: Note[]
}

/** 把一个声部切成一次发出的几段：吹奏的按气口，其余一个音一段 */
export function phrases({ voice, line }: Part, part = 0): Phrase[] {
  const out: Phrase[] = []
  let end = -1
  for (const note of line.notes) {
    const flows = legato[voice] && !note.breath && Math.abs(note.at - end) < 1e-6
    if (flows) out[out.length - 1].notes.push(note)
    else out.push({ at: note.at, part, notes: [note] })
    end = note.at + note.beats
  }
  return out
}

/** 正在放的一首。谱子一遍接一遍往后排，余音自然叠进下一遍，所以没有接缝 */
export class Deck {
  /** 直接出的声音和送去混响的，淡入淡出时一起动 */
  private dry: GainNode
  private wet: GainNode
  private inputs: AudioNode[]
  private queue: Phrase[]
  private next = 0
  private lap = 0

  constructor(private kit: Kit, readonly tune: Tune, private start: number, out: AudioNode) {
    const { ctx } = kit
    this.dry = ctx.createGain()
    this.wet = ctx.createGain()
    this.dry.gain.value = this.wet.gain.value = 0
    this.dry.connect(out)
    this.wet.connect(kit.room)
    this.inputs = tune.parts.map(({ gain, pan, space }) => {
      const input = ctx.createGain()
      input.gain.value = gain
      const side = ctx.createStereoPanner()
      side.pan.value = pan
      const send = ctx.createGain()
      send.gain.value = space
      input.connect(side)
      side.connect(this.dry)
      side.connect(send).connect(this.wet)
      return input
    })
    this.queue = tune.parts.flatMap(phrases).sort((a, b) => a.at - b.at)
  }

  /** 把 until（秒）之前该响的都排进去。patient 时，还不急的新弦留到下一次再算 */
  schedule(until: number, patient = false) {
    const { kit, tune, queue } = this
    const beat = 60 / tune.bpm
    const { baked } = kit
    while (queue.length > 0) {
      const phrase = queue[this.next]
      const now = kit.ctx.currentTime
      let at = this.start + (this.lap * tune.beats + phrase.at) * beat
      if (at >= until) return
      if (patient && kit.baked > baked && at - now > AHEAD / 2) return
      // 卡得太久，已经错过了：整首往后挪，不要一股脑补出来
      if (at < now) {
        this.start += now + 0.05 - at
        at = now + 0.05
      }
      this.play(phrase, at, beat)
      if (++this.next === queue.length) {
        this.next = 0
        this.lap++
      }
    }
  }

  private play({ at: head, part, notes }: Phrase, at: number, beat: number) {
    const { voice } = this.tune.parts[part]
    // 弹拨的每个音都略有先后轻重，循环多少遍都不会一模一样
    const late = loose[voice] ? Math.random() * 0.016 : 0
    const tones = notes.map((n): Tone => ({
      at: at + (n.at - head) * beat + late,
      seconds: n.beats * beat,
      keys: n.pitches.map((p) => this.tune.tonic + p),
      force: n.force * (loose[voice] ? 0.9 + Math.random() * 0.15 : 1),
      bend: n.bend,
      sway: n.sway,
    }))
    players[voice](this.kit, this.inputs[part], tones)
  }

  fade(from: number, to: number, seconds: number, at: number) {
    for (const { gain } of [this.dry, this.wet]) {
      gain.cancelScheduledValues(at)
      gain.setValueAtTime(from, at)
      gain.linearRampToValueAtTime(to, at + seconds)
    }
  }

  /** 此刻的音量，淡入到一半就要淡出时从这里接着走 */
  get level() {
    return this.dry.gain.value
  }

  close() {
    this.dry.disconnect()
    this.wet.disconnect()
  }
}

/** 背景音乐：按谱子实时合成，换曲子时一首淡出、一首淡入 */
export class Music {
  volume = 0.5
  private kit: Kit | null = null
  private master: GainNode | null = null
  private veil: BiquadFilterNode | null = null
  private deck: Deck | null = null
  private leaving: { deck: Deck; until: number }[] = []
  private wanted: Tune | null = null
  private set = { volume: -1, quiet: false }

  /** 声音解锁后接上。之前就点好的曲子这时开始放 */
  join(ctx: AudioContext) {
    if (this.kit) return
    this.kit = new Kit(ctx)
    this.master = ctx.createGain()
    this.master.gain.value = 0
    this.veil = ctx.createBiquadFilter()
    this.veil.type = 'lowpass'
    this.veil.frequency.value = OPEN_TONE
    this.veil.Q.value = 0.2
    this.kit.room.connect(this.veil)
    this.veil.connect(this.master).connect(ctx.destination)
    const tune = this.wanted
    this.wanted = null
    this.play(tune)
  }

  /** 换一首，null 是不放。已经在放的同一首不会从头来 */
  play(tune: Tune | null) {
    if (this.wanted === tune) return
    this.wanted = tune
    const { kit, veil } = this
    if (!kit || !veil) return
    const now = kit.ctx.currentTime
    if (this.deck) {
      this.deck.fade(this.deck.level, 0, FADE_OUT, now)
      this.leaving.push({ deck: this.deck, until: now + FADE_OUT })
    }
    // 上一首退到一半，下一首才进来
    const start = now + (this.deck ? FADE_OUT * 0.6 : 0.2)
    this.deck = tune && new Deck(kit, tune, start, veil)
    this.deck?.fade(0, 1, FADE_IN, start)
  }

  /** 每帧调用。quiet 是打开了界面或暂停，把音乐压低 */
  tick(quiet: boolean) {
    const { kit, master, veil, set } = this
    if (!kit || !master || !veil) return
    const now = kit.ctx.currentTime
    if (set.volume !== this.volume || set.quiet !== quiet) {
      // 拖动音量要跟手，压低和恢复则缓一点
      const pace = set.quiet !== quiet ? 0.22 : 0.03
      Object.assign(set, { volume: this.volume, quiet })
      master.gain.setTargetAtTime(this.volume * LEVEL * (quiet ? DUCK : 1), now, pace)
      veil.frequency.setTargetAtTime(quiet ? DUCK_TONE : OPEN_TONE, now, 0.18)
    }
    this.deck?.schedule(now + AHEAD, true)
    this.leaving = this.leaving.filter(({ deck, until }) => {
      if (now < until) return true
      deck.close()
      return false
    })
  }
}
