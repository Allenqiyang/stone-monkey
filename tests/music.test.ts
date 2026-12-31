import { beforeEach, describe, expect, it, vi } from 'vitest'
import { floorAt } from '../src/core/abyss'
import { pathOf, stages } from '../src/core/stage'
import { World } from '../src/core/world'
import { pluckString } from '../src/render/instruments'
import { phrases, reachedPart, tuneFor } from '../src/render/music'
import { chain, notation, repeat, semitones } from '../src/render/score'
import { finales, tunes } from '../src/render/tunes'
import { calmAt } from '../src/render/scenery/ridge'
import { draught } from '../src/render/wind'
import { loadVolumes, onSaveFail, saveVolumes } from '../src/ui/storage'

const { read, rest, weave, bed, beat, mark } = notation(4)

describe('简谱', () => {
  it('高低八度、减时线、附点和延长都读得对', () => {
    expect(['1', "1'", '6,', "3''", '5,,'].map(semitones)).toEqual([0, 12, -3, 28, -17])
    const { notes, beats } = read("6,_ 1_ 2. 3_ 5 | ~3 - v 0_ /5_ 1&1' ")
    expect(beats).toBe(8)
    expect(notes.map((n) => n.at)).toEqual([0, 0.5, 1, 2.5, 3, 4, 6.5, 7])
    expect(notes.slice(0, 5).map((n) => n.beats)).toEqual([0.5, 0.5, 1.5, 0.5, 1])
    expect(notes[5]).toMatchObject({ sway: true, pitches: [4] })
    // 换气的地方前一个音稍稍收短，后一个音重新起头
    expect(notes[5].beats).toBeLessThan(2)
    expect(notes[6]).toMatchObject({ bend: 'slide', breath: true })
    expect(notes[7].pitches).toEqual([0, 12])
  })

  it('拍数不对或写错了会指出是哪一小节', () => {
    expect(() => read('1 2 3 5 | 1 2 3')).toThrow('第 2 小节的拍数')
    expect(() => read('1 2 3 9')).toThrow('第 1 小节看不懂：9')
  })

  it('几段接起来，后面的整体往后挪', () => {
    const line = chain(read('1 - - -'), rest(2), read('5 - - -'))
    expect(line.beats).toBe(16)
    expect(line.notes.map((n) => n.at)).toEqual([0, 12])
  })

  it('分解和弦的余音不会拖到下一小节', () => {
    const { notes, beats } = weave('1 5', ['0.2.4.3.'])
    expect(beats).toBe(8)
    for (const n of notes) expect(Math.floor(n.at / 4) * 4 + 4).toBeCloseTo(n.at + n.beats)
    expect(bed('1 4').notes.map((n) => n.at)).toEqual([0, 4])
  })

  it('三拍子、升号、轮指都认得', () => {
    const three = notation(3)
    expect(three.read('*#5 - 1 | 2 3 5').beats).toBe(6)
    expect(three.read('*#5 - 1').notes[0]).toMatchObject({ roll: true, pitches: [8], beats: 2 })
    expect(() => three.read('1 2 3 5')).toThrow('第 1 小节的拍数')
  })

  it('鼓点按字符等分小节，重、中、轻各不相同', () => {
    const { notes, beats } = repeat(beat('X.x.|..o.', '1,,'), 2)
    expect(beats).toBe(16)
    expect(notes.map((n) => n.at)).toEqual([0, 2, 6, 8, 10, 14])
    expect(notes[0].force).toBeGreaterThan(notes[1].force)
    expect(notes[1].force).toBeGreaterThan(notes[2].force)
    // 负数的段落不敲，但照样占着位置
    expect(mark('1', 0.5, -4, 8, 2)).toMatchObject({ beats: 56, notes: [{ at: 16 }, { at: 48 }] })
  })
})

describe('曲子', () => {
  for (const [id, tune] of Object.entries({ ...tunes, ...finales })) {
    it(`${id}：每个声部一样长，循环才对得上`, () => {
      for (const { line } of tune.parts) {
        expect(line.beats).toBe(tune.beats)
        for (const n of line.notes) expect(n.at + n.beats).toBeLessThanOrEqual(tune.beats + 1e-6)
      }
    })

    it(`${id}：音都在乐器够得着的地方，力度不越界`, () => {
      for (const { line, gain } of tune.parts) {
        expect(gain).toBeLessThanOrEqual(1)
        for (const n of line.notes) {
          expect(n.force).toBeGreaterThan(0)
          expect(n.force).toBeLessThanOrEqual(1)
          for (const p of n.pitches) {
            expect(tune.tonic + p).toBeGreaterThanOrEqual(33)
            expect(tune.tonic + p).toBeLessThanOrEqual(100)
          }
        }
      }
    })
  }

  it('吹奏的一口气连着吹，遇到休止和换气才断开；弹拨的每个音单独出', () => {
    const line = read('1_ 2_ 3 0 5 | 6 - v 5 3')
    const part = { line, gain: 1, pan: 0, space: 0 }
    expect(phrases({ ...part, voice: 'xiao' }).map((p) => p.notes.length)).toEqual([3, 2, 2])
    expect(phrases({ ...part, voice: 'zheng' })).toHaveLength(line.notes.length)
  })
})

describe('什么时候放哪一首', () => {
  it('每个场景都有自己的曲子', () => {
    const w = new World()
    for (const id of ['home', 'dojo', 'cloud', 'ferry', 'mural', 'ridge'] as const) {
      w.enterStage(stages[id])
      expect(tuneFor(w)).toBe(id)
    }
    w.startDive(1, 7)
    expect(tuneFor(w)).toBe('abyss')
  })

  it('Boss 段开打才换曲，打完收住，结算时不放', () => {
    const w = new World()
    w.enterStage(stages.cloud)
    w.run!.phase = 'fight'
    expect(tuneFor(w)).toBe('cloud')
    w.run!.section = stages.cloud.sections.findIndex((s) => s.boss)
    w.run!.phase = 'travel'
    expect(tuneFor(w)).toBe('cloud')
    w.run!.phase = 'fight'
    expect(tuneFor(w)).toBe('boss')
    for (const phase of ['ending', 'won'] as const) {
      w.run!.phase = phase
      expect(tuneFor(w)).toBeNull()
    }
  })

  it('无底洞的守洞层也换曲，清完换回来，结束时不放', () => {
    const w = new World()
    w.startDive(5, 7)
    expect(floorAt(7, 5).omen).toBe('boss')
    expect(tuneFor(w)).toBe('abyss')
    w.dive!.phase = 'fight'
    expect(tuneFor(w)).toBe('boss')
    for (const phase of ['clear', 'pick', 'rest', 'sink'] as const) {
      w.dive!.phase = phase
      expect(tuneFor(w)).toBe('abyss')
    }
    w.dive!.phase = 'done'
    expect(tuneFor(w)).toBeNull()
  })

  const layered = (id: 'mural' | 'ridge') => (part: number) => tunes[id].parts.filter((p) => (p.since ?? 1) <= part).map((p) => p.voice)

  it('千灯画壁走一段添一件乐器，头一段只有箫、木鱼和磬', () => {
    const heard = layered('mural')
    expect(heard(1).sort()).toEqual(['chime', 'wood', 'xiao'])
    expect([2, 3, 4, 5].map((n) => heard(n).filter((v) => !heard(n - 1).includes(v)))).toEqual([['zheng'], ['drum', 'gong'], ['pipa', 'dizi'], ['sheng']])
    expect(heard(stages.mural.sections.length)).toHaveLength(tunes.mural.parts.length)
    // 别的曲子一直是全的
    for (const [id, tune] of Object.entries(tunes)) if (id !== 'mural' && id !== 'ridge') expect(tune.parts.every((p) => p.since === undefined)).toBe(true)
  })

  it('纸鸢岭也是走一段添一件，头一段只有笛和梆子，两条路听到的一样', () => {
    const heard = layered('ridge')
    const added = [1, 2, 3, 4, 5].map((n) => [...new Set(tunes.ridge.parts.filter((p) => (p.since ?? 1) === n).map((p) => p.voice))].sort())
    expect(added).toEqual([['dizi', 'wood'], ['zheng'], ['pipa'], ['cymbal', 'drum', 'zheng'], ['erhu', 'sheng']])
    for (const route of ['low', 'high'] as const) {
      expect(pathOf(stages.ridge, route)).toHaveLength(5)
      const w = new World(undefined, undefined, [])
      w.enterStage(stages.ridge)
      w.run!.route = route
      w.run!.section = stages.ridge.sections.findIndex((s) => s.route === route)
      w.player.x = stages.ridge.sections[w.run!.section].left
      expect(reachedPart(w)).toBe(2)
      // 晒鸢场、追风脊、摘星台两条路共用，接着往下数
      for (const [i, title] of ['晒鸢场', '追风脊', '摘星台'].entries()) {
        w.run!.section = stages.ridge.sections.findIndex((s) => s.title === title)
        w.player.x = stages.ridge.sections[w.run!.section].left
        expect(reachedPart(w)).toBe(3 + i)
      }
    }
    expect(heard(5)).toHaveLength(tunes.ridge.parts.length)
  })

  it('纸鸢岭落在徵音上，头一段的笛不会一歇好几小节', () => {
    const [dizi] = tunes.ridge.parts
    const { notes } = dizi.line
    expect((notes[notes.length - 1].pitches[0] + 120) % 12).toBe(semitones('5'))
    for (let i = 1; i < notes.length; i++) expect(notes[i].at - notes[i - 1].at - notes[i - 1].beats).toBeLessThanOrEqual(4)
  })

  it('走进新的一段才算到；清完上一段还在路上不算，倒下重来也不倒退', () => {
    const w = new World(undefined, undefined, [])
    expect(reachedPart(w)).toBe(1)
    w.enterStage(stages.mural)
    expect(reachedPart(w)).toBe(1)
    w.player.x = stages.mural.sections[0].left + 300
    expect(reachedPart(w)).toBe(1)
    w.run!.section = 2
    expect(reachedPart(w)).toBe(2)
    w.player.x = stages.mural.sections[2].left + 10
    expect(reachedPart(w)).toBe(3)
    w.restart()
    expect(reachedPart(w)).toBe(3)
    w.run!.section = 4
    w.player.x = stages.mural.sections[4].left
    expect(reachedPart(w)).toBe(5)
  })

  it('引子只放一次的曲子，循环的起点落在小节头上', () => {
    for (const tune of Object.values(tunes)) if (tune.from) expect(tune.parts.some((p) => p.line.notes.some((n) => n.at === tune.from))).toBe(true)
    for (const tune of Object.values(finales)) expect(tune.once).toBe(true)
  })
})

describe('山风', () => {
  it('竹骨谷背风，几乎听不见；悬索栈道和追风脊最大', () => {
    const [low, high] = ['竹骨谷', '悬索栈道'].map((title) => stages.ridge.sections.find((s) => s.title === title)!)
    const at = (s: { left: number; right: number }) => calmAt((s.left + s.right) / 2)
    const [chase] = stages.ridge.sections.filter((s) => s.chase)
    expect(at(low)).toBeLessThan(0.15)
    for (const windy of [high, chase]) expect(at(windy)).toBeGreaterThan(at(low) * 4)
  })

  it('平常慢慢起伏，阵风来了涨满，两边吹都一样响', () => {
    const idle = Array.from({ length: 600 }, (_, t) => draught(0.3, 0, t))
    expect(Math.max(...idle)).toBeLessThanOrEqual(0.3)
    expect(Math.min(...idle)).toBeGreaterThan(0.15)
    expect(draught(0.3, 1, 0)).toBe(1)
    expect(draught(0.3, -1, 0)).toBe(1)
    // 预告刚起头的时候，不会比平常还小
    expect(draught(0.3, 0.01, 0)).toBeGreaterThan(0.2)
  })
})

describe('拨弦', () => {
  const rate = 44100
  /** 自相关测周期，跨八个周期量，精度才够 */
  const tuned = (data: Float32Array, freq: number) => {
    const match = (lag: number) => {
      let sum = 0
      for (let i = 6000; i < 20000; i++) sum += data[i] * data[i + lag]
      return sum
    }
    const guess = Math.round((rate / freq) * 8)
    let best = guess
    for (let lag = guess - 12; lag <= guess + 12; lag++) if (match(lag) > match(best)) best = lag
    const [a, b, c] = [match(best - 1), match(best), match(best + 1)]
    return (rate * 8) / (best + (a - c) / (2 * (a - 2 * b + c)))
  }

  for (const freq of [98, 196, 392, 784, 1175]) {
    it(`${freq} 赫兹的弦音准，不爆音，尾巴收得干净`, () => {
      const data = pluckString(rate, freq)
      expect(Math.abs(1200 * Math.log2(tuned(data, freq) / freq))).toBeLessThan(3)
      const loud = (from: number, to: number) => Math.sqrt(data.subarray(from, to).reduce((s, v) => s + v * v, 0) / (to - from))
      expect(data.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeLessThanOrEqual(0.9001)
      expect(Math.abs(data[0])).toBeLessThan(1e-6)
      expect(Math.abs(data[data.length - 1])).toBeLessThan(1e-6)
      expect(loud(rate, rate * 1.1)).toBeLessThan(loud(0, rate * 0.1))
    })
  }
})

describe('音量', () => {
  beforeEach(() => {
    const data = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k),
    })
    return () => vi.unstubAllGlobals()
  })
  const key = 'stone-monkey:volume:v1'

  it('音乐和音效分开存，再打开还是原来的', () => {
    expect(loadVolumes()).toEqual({ music: 0.5, sound: 0.5 })
    saveVolumes({ music: 0, sound: 0.85 })
    expect(loadVolumes()).toEqual({ music: 0, sound: 0.85 })
  })

  it('存档坏了、缺一条或超出范围都不会出错', () => {
    localStorage.setItem(key, '{坏的')
    expect(loadVolumes()).toEqual({ music: 0.5, sound: 0.5 })
    localStorage.setItem(key, '{"music":"响","sound":9}')
    expect(loadVolumes()).toEqual({ music: 0.5, sound: 1 })
    localStorage.setItem(key, '{"music":-3}')
    expect(loadVolumes()).toEqual({ music: 0, sound: 0.5 })
  })

  it('浏览器存不进去时照常能调，这次玩的时候还记得', () => {
    const full = () => {
      throw new Error('存储已满')
    }
    vi.stubGlobal('localStorage', { getItem: full, setItem: full, removeItem: full })
    let told = 0
    onSaveFail(() => told++)
    saveVolumes({ music: 0.3, sound: 0.7 })
    expect(told).toBe(1)
    expect(loadVolumes()).toEqual({ music: 0.3, sound: 0.7 })
  })
})
