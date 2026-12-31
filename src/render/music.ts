import { Kit, legato, loose, players, type Tone } from './instruments'
import { stepOf } from '../core/stage'
import type { World } from '../core/world'
import type { Note, Part, Tune } from './score'
import type { TuneId } from './tunes'

/** 提前这么久（秒）把音符排进去。画面偶尔卡一下也不会断 */
const AHEAD = 1.2
const FADE_OUT = 1.4
const FADE_IN = 1.8
/** 压低时剩多少音量，以及高音收到哪里：像隔着一层纸听 */
const DUCK = 0.42
const DUCK_TONE = 1500
const OPEN_TONE = 18000
/** 走到新的一段，新添的乐器用几秒淡进来 */
const UNFOLD = 2
/** 离这一段的入口还有多远，就算走到了。倒下重来站的地方也在里面 */
const DOORSTEP = 120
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

/** 此刻该放哪一首。Boss 段开打就换成 Boss 战，Boss 倒下和结算时没有背景曲，留给收尾 */
export function tuneFor({ stage, run, dive, section }: Pick<World, 'stage' | 'run' | 'dive' | 'section'>): TuneId | null {
  if (stage.id === 'home' || stage.id === 'dojo') return stage.id
  if (dive ? dive.phase === 'done' : run?.phase === 'ending' || run?.phase === 'won') return null
  const fighting = (dive ?? run)?.phase === 'fight'
  if (fighting && section?.boss) return 'boss'
  // 纸鸢岭自己的曲子还没写，先借第一关的
  return stage.id === 'ridge' ? 'cloud' : stage.id
}

/** 走到第几段了，从 1 数。乐器一段添一件，靠它决定哪些声部该响 */
export function reachedPart({ stage, run, section, player, fork }: Pick<World, 'stage' | 'run' | 'section' | 'player' | 'fork'>): number {
  if (!run) return 1
  const inside = !fork && (!section || player.x >= section.left - DOORSTEP)
  return Math.max(1, stepOf(stage, run) + (inside ? 1 : 0))
}

/** 正在放的一首。谱子一遍接一遍往后排，余音自然叠进下一遍，所以没有接缝 */
export class Deck {
  /** 直接出的声音和送去混响的，淡入淡出时一起动 */
  private dry: GainNode
  private wet: GainNode
  private inputs: GainNode[]
  private queue: Phrase[]
  /** 引子之后的第一段，第二遍起从这里开始 */
  private head: number
  private next = 0
  private lap = 0

  /** reached 是开始放的时候已经走到第几段 */
  constructor(private kit: Kit, readonly tune: Tune, private start: number, out: AudioNode, send: AudioNode, private reached = 1) {
    const { ctx } = kit
    this.dry = ctx.createGain()
    this.wet = ctx.createGain()
    this.dry.gain.value = this.wet.gain.value = 0
    this.dry.connect(out)
    this.wet.connect(send)
    this.inputs = tune.parts.map(({ gain, pan, space, since = 1 }) => {
      const input = ctx.createGain()
      input.gain.value = since <= reached ? gain : 0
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
    this.head = this.queue.findIndex((p) => p.at >= (tune.from ?? 0))
  }

  /** 只放一遍的，全部排完就算完 */
  get done() {
    return !!this.tune.once && this.lap > 0
  }

  /** 从头到尾要多久，加上最后的余音 */
  get ends() {
    return this.start + (this.tune.beats * 60) / this.tune.bpm + 4
  }

  /** 把 until（秒）之前该响的都排进去。patient 时，还不急的新弦留到下一次再算 */
  schedule(until: number, patient = false) {
    const { kit, tune, queue } = this
    const beat = 60 / tune.bpm
    const { baked } = kit
    const round = tune.beats - (tune.from ?? 0)
    while (!this.done) {
      const phrase = queue[this.next]
      const now = kit.ctx.currentTime
      let at = this.start + (this.lap * round + phrase.at) * beat
      if (at >= until) return
      if (patient && kit.baked > baked && at - now > AHEAD / 2) return
      // 卡得太久，已经错过了：整首往后挪，不要一股脑补出来
      if (at < now) {
        this.start += now + 0.05 - at
        at = now + 0.05
      }
      this.play(phrase, at, beat)
      if (++this.next === queue.length) {
        this.next = this.head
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
      roll: n.roll,
    }))
    players[voice](this.kit, this.inputs[part], tones)
  }

  /** 走到了第 reached 段：新轮到的乐器淡进来。谱子一直在走，所以进来就合得上拍；走回头或重来都不会退掉 */
  unfold(reached: number) {
    if (reached <= this.reached) return
    const { now } = this
    this.tune.parts.forEach(({ gain, since = 1 }, i) => {
      if (since <= this.reached || since > reached) return
      const { gain: volume } = this.inputs[i]
      volume.setValueAtTime(0, now)
      volume.linearRampToValueAtTime(gain, now + UNFOLD)
    })
    this.reached = reached
  }

  fade(from: number, to: number, seconds: number, at: number) {
    for (const { gain } of [this.dry, this.wet]) {
      gain.cancelScheduledValues(at)
      gain.setValueAtTime(from, at)
      gain.linearRampToValueAtTime(to, at + seconds)
    }
  }

  get now() {
    return this.kit.ctx.currentTime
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
  /** 走到第几段了，每帧由画面告诉它 */
  reached = 1
  private kit: Kit | null = null
  private master: GainNode | null = null
  /** 背景曲经过的纸窗，压低时又轻又闷；收尾的小段不从这里走 */
  private veil: BiquadFilterNode | null = null
  private hush: GainNode | null = null
  private hushWet: GainNode | null = null
  private deck: Deck | null = null
  private coda: Deck | null = null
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
    this.hush = ctx.createGain()
    this.hushWet = ctx.createGain()
    this.veil.connect(this.hush).connect(this.master).connect(ctx.destination)
    this.hushWet.connect(this.kit.room).connect(this.master)
    const tune = this.wanted
    this.wanted = null
    this.play(tune)
  }

  /** 换一首，null 是不放。已经在放的同一首不会从头来 */
  play(tune: Tune | null) {
    if (this.wanted === tune) return
    this.wanted = tune
    const { kit, veil, hushWet } = this
    if (!kit || !veil || !hushWet) return
    const now = kit.ctx.currentTime
    const enter = tune?.enter ?? FADE_IN
    // 要来得快的曲子，前一首也退得快
    const leave = Math.min(FADE_OUT, enter * 2.5)
    if (this.deck) this.retire(this.deck, leave)
    // 换了地方，上一场的收尾没放完也该让开
    if (tune && this.coda) {
      this.retire(this.coda, leave)
      this.coda = null
    }
    // 上一首退到一半，下一首才进来
    const start = now + (this.deck ? leave * 0.6 : 0.2)
    this.deck = tune && new Deck(kit, tune, start, veil, hushWet, this.reached)
    this.deck?.fade(0, 1, enter, start)
  }

  /** 放一段收尾，叠在背景曲上面，不受压低影响 */
  finish(tune: Tune) {
    const { kit, master } = this
    if (!kit || !master) return
    if (this.coda) this.retire(this.coda, 0.3)
    const start = kit.ctx.currentTime + 0.1
    this.coda = new Deck(kit, tune, start, master, kit.room)
    this.coda.fade(0, 1, tune.enter ?? 0.05, start)
  }

  private retire(deck: Deck, seconds: number) {
    const now = deck.now
    deck.fade(deck.level, 0, seconds, now)
    this.leaving.push({ deck, until: now + seconds })
  }

  /** 每帧调用。quiet 是打开了界面或暂停，把音乐压低 */
  tick(quiet: boolean) {
    const { kit, master, veil, hush, hushWet, set } = this
    if (!kit || !master || !veil || !hush || !hushWet) return
    const now = kit.ctx.currentTime
    // 拖动音量要跟手，压低和恢复则缓一点
    if (set.volume !== this.volume) {
      set.volume = this.volume
      master.gain.setTargetAtTime(this.volume * LEVEL, now, 0.03)
    }
    if (set.quiet !== quiet) {
      set.quiet = quiet
      for (const { gain } of [hush, hushWet]) gain.setTargetAtTime(quiet ? DUCK : 1, now, 0.22)
      veil.frequency.setTargetAtTime(quiet ? DUCK_TONE : OPEN_TONE, now, 0.18)
    }
    this.deck?.unfold(this.reached)
    this.deck?.schedule(now + AHEAD, true)
    this.coda?.schedule(now + AHEAD, true)
    if (this.coda?.done && now > this.coda.ends) {
      this.coda.close()
      this.coda = null
    }
    this.leaving = this.leaving.filter(({ deck, until }) => {
      if (now < until) return true
      deck.close()
      return false
    })
  }
}
