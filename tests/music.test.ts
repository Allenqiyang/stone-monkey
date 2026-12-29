import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pluckString } from '../src/render/instruments'
import { phrases } from '../src/render/music'
import { bed, chain, METER, read, rest, semitones, weave } from '../src/render/score'
import { tunes } from '../src/render/tunes'
import { loadVolumes, onSaveFail, saveVolumes } from '../src/ui/storage'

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
    for (const n of notes) expect(Math.floor(n.at / METER) * METER + METER).toBeCloseTo(n.at + n.beats)
    expect(bed('1 4').notes.map((n) => n.at)).toEqual([0, 4])
  })
})

describe('曲子', () => {
  for (const [id, tune] of Object.entries(tunes)) {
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
            expect(tune.tonic + p).toBeGreaterThanOrEqual(36)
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
