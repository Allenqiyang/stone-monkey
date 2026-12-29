/** 一个音。位置和长短以拍计 */
export interface Note {
  at: number
  beats: number
  /** 比「1」高多少个半音，同时出几个音就有几个 */
  pitches: number[]
  /** 力度，0 到 1 */
  force: number
  /** 从下面滑上来，或者先蹭一下上面的音 */
  bend?: 'slide' | 'grace'
  /** 揉弦、气颤 */
  sway?: boolean
  /** 轮指：一个长音用密密的弹拨连起来 */
  roll?: boolean
  /** 吹奏的在这个音之前换一口气 */
  breath?: boolean
}

/** 一段谱子和它的总拍数 */
export interface Strip {
  notes: Note[]
  beats: number
}

export type VoiceId = 'zheng' | 'pipa' | 'xiao' | 'dizi' | 'erhu' | 'sheng' | 'chime' | 'drum' | 'wood' | 'cymbal' | 'gong'

export interface Part {
  voice: VoiceId
  line: Strip
  gain: number
  /** 左右位置，-1 到 1 */
  pan: number
  /** 送多少去混响 */
  space: number
  /** 走到第几段才响起来，从 1 数。不写就一直响 */
  since?: number
}

export interface Tune {
  /** 「1」是哪个音，MIDI 编号 */
  tonic: number
  bpm: number
  /** 从头到尾的拍数，每个声部都要正好这么长 */
  beats: number
  /** 第二遍起从第几拍开始，前面的引子只放一次 */
  from?: number
  /** 只放一遍，用在通关和倒下 */
  once?: boolean
  /** 淡入几秒。不写就慢慢进来，Boss 战要来得快 */
  enter?: number
  parts: Part[]
}

const steps = [0, 0, 2, 4, 5, 7, 9, 11]
const usualForce = 0.6

/** 简谱里的一个音换成半音数：1 是 0，高音点 ' 加八度，低音点 , 减八度，前面的 # 升半音 */
export function semitones(degree: string) {
  const sharp = degree[0] === '#' ? 1 : 0
  const shift = degree.split("'").length - degree.split(',').length
  return steps[Number(degree[sharp])] + sharp + shift * 12
}

/** 几段首尾相接 */
export function chain(...strips: Strip[]): Strip {
  let beats = 0
  const notes = strips.flatMap((strip) => {
    const moved = strip.notes.map((n) => ({ ...n, at: n.at + beats }))
    beats += strip.beats
    return moved
  })
  return { notes, beats }
}

export const repeat = (strip: Strip, times: number) => chain(...Array<Strip>(times).fill(strip))

const chordTable = (table: Record<string, string>): Record<string, number[]> =>
  Object.fromEntries(Object.entries(table).map(([name, tones]) => [name, tones.split(' ').map(semitones)]))

/** 每个和弦从低到高的几个音，用来分解。3m 是角调的主和弦，3# 是急着要回到 6 的属和弦 */
const spreads = chordTable({
  1: '1,, 5,, 1, 3, 5, 1',
  2: '2,, 6,, 2, 4, 6, 2',
  3: '3,, 5,, 1, 3, 5, 1',
  '3m': '3,, 7,, 3, 5, 7, 3',
  '3#': '3,, 7,, 3, #5, 7, 3',
  4: '4,, 1, 4, 5, 6, 1',
  5: '5,,, 2,, 5,, 1, 2, 5,',
  6: '6,,, 3,, 6,, 1, 3, 5,',
})

/** 铺底的长和弦，各和弦挑离得近的几个音，换和弦时不会跳来跳去 */
const beds = chordTable({ 1: '1, 3, 5,', 2: '2, 4, 6,', 3: '1, 3, 5,', '3m': '7,, 3, 5,', '3#': '7,, 3, #5,', 4: '1, 4, 6,', 5: '5,, 2, 5,', 6: '1, 3, 6,' })

/** 鼓点的轻重 */
const strokes: Record<string, number> = { X: 0.95, x: 0.65, o: 0.38 }

/** 按每小节几拍记谱 */
export function notation(meter: number) {
  /**
   * 读简谱，竖线分小节。
   *
   * - `1`～`7` 是音，`0` 是休止；`'` 高八度，`,` 低八度，`#5` 升半音；`1&5` 两个音一起出
   * - 写在后面的 `_` 减半，`.` 附点；单独的 `-` 把前一个音延长一拍
   * - 写在前面的 `~` 揉弦或气颤，`/` 从下面滑上来，`+` 先蹭一下上面的音，`*` 轮指
   * - `v` 换气；`@4` 从这里起力度改成 0.4
   */
  function read(score: string): Strip {
    const notes: Note[] = []
    let at = 0
    let force = usualForce
    let breath = false
    let last: Note | null = null
    const bars = score.split('|').map((bar) => bar.trim()).filter(Boolean)
    bars.forEach((bar, i) => {
      for (const token of bar.split(/\s+/)) {
        if (token === '-') {
          if (last) last.beats++
          at++
          continue
        }
        if (token === 'v') {
          breath = true
          if (last) last.beats -= 0.12
          last = null
          continue
        }
        if (token[0] === '@') {
          force = Number(token.slice(1)) / 10
          continue
        }
        const [, marks, degrees, halves, dot] = /^([~/+*]*)(0|#?[1-7][',]*(?:&#?[1-7][',]*)*)(_*)(\.?)$/.exec(token) ?? []
        if (!degrees) throw new Error(`第 ${i + 1} 小节看不懂：${token}`)
        const beats = 0.5 ** halves.length * (dot ? 1.5 : 1)
        last = null
        if (degrees !== '0') {
          last = { at, beats, pitches: degrees.split('&').map(semitones), force }
          if (marks.includes('/')) last.bend = 'slide'
          else if (marks.includes('+')) last.bend = 'grace'
          if (marks.includes('~')) last.sway = true
          if (marks.includes('*')) last.roll = true
          if (breath) last.breath = true
          notes.push(last)
          breath = false
        }
        at += beats
      }
      if (Math.abs(at - (i + 1) * meter) > 1e-6) throw new Error(`第 ${i + 1} 小节的拍数不对，到这里共 ${at} 拍：${bar}`)
      at = (i + 1) * meter
    })
    return { notes, beats: at }
  }

  const rest = (bars: number): Strip => ({ notes: [], beats: bars * meter })

  /**
   * 分解和弦。chords 每小节一个和弦，figures 是各小节轮着用的音型：
   * 一小节等分成几个字符，数字是和弦里从低到高的第几个音（从 0 数），点是空着。
   */
  function weave(chords: string, figures: string[], force = usualForce): Strip {
    const names = chords.split(/\s+/)
    const notes = names.flatMap((name, bar) => {
      const figure = figures[bar % figures.length]
      const step = meter / figure.length
      return [...figure].flatMap((tone, i): Note[] => {
        if (tone === '.') return []
        // 头拍重，小节中间次之；余音留到这一小节结束
        const accent = i === 0 ? 1.15 : i * step === meter / 2 ? 1 : 0.8
        return [{ at: bar * meter + i * step, beats: meter - i * step, pitches: [spreads[name][Number(tone)]], force: Math.min(1, force * accent) }]
      })
    })
    return { notes, beats: names.length * meter }
  }

  /** 每小节一个长和弦 */
  function bed(chords: string, force = usualForce): Strip {
    const names = chords.split(/\s+/)
    return { notes: names.map((name, bar) => ({ at: bar * meter, beats: meter, pitches: beds[name], force })), beats: names.length * meter }
  }

  /** 鼓点：竖线分小节，每小节等分成几个字符，X 重、x 中、o 轻、点是空着 */
  function beat(pattern: string, degree: string): Strip {
    const bars = pattern.split('|')
    const pitches = [semitones(degree)]
    const notes = bars.flatMap((bar, b) => {
      const step = meter / bar.length
      return [...bar].flatMap((c, i): Note[] => (c === '.' ? [] : [{ at: b * meter + i * step, beats: step, pitches, force: strokes[c] }]))
    })
    return { notes, beats: bars.length * meter }
  }

  /** 每段开头敲一下，声音自己慢慢散。sections 是各段的小节数，负数表示这一段不敲 */
  function mark(degree: string, force: number, ...sections: number[]): Strip {
    let at = 0
    const notes: Note[] = []
    for (const bars of sections) {
      if (bars > 0) notes.push({ at, beats: meter, pitches: [semitones(degree)], force })
      at += Math.abs(bars) * meter
    }
    return { notes, beats: at }
  }

  return { read, rest, weave, bed, beat, mark }
}
