import { describe, expect, it, vi } from 'vitest'
import { dwellers, quarries } from '../src/core/feats'
import { skillIds } from '../src/core/skills'
import { journey } from '../src/core/stage'
import { artSources, shelves } from '../src/render/art'
import { mountainText } from '../src/render/mountain'
import { pitText, portrait, portraitText, sceneText } from '../src/render/pictures'
import { plateText } from '../src/render/plates-of-moves'
import { summitText } from '../src/render/summit'

// 立绘的站姿取自妖怪的骨架，那个文件要用 Phaser；这里只查拼出来的画，不开画布
vi.mock('phaser', () => ({ default: {} }))

/** 卷轴界面里整张的画 */
const pictures: [string, string][] = [
  ['内景图', mountainText()], ['无底洞', pitText()], ['水帘洞顶', summitText()],
  ...skillIds.map((id): [string, string] => [`招式图 ${id}`, plateText(id)]),
  ...journey.map((id): [string, string] => [`长卷 ${id}`, sceneText(id)]),
  ...quarries.map((kind): [string, string] => [`立绘 ${kind}`, portraitText(kind)]),
]

describe('角色贴图', () => {
  it.each([...artSources(), ...pictures])('%s 的 SVG 格式合法', (_key, svg) => {
    for (const [tag] of svg.matchAll(/<[a-zA-Z][^>]*>/g)) {
      // 重复属性会让浏览器拒绝解码整张图
      const names = [...tag.matchAll(/\s([\w:-]+)="/g)].map((m) => m[1])
      expect(new Set(names).size, tag).toBe(names.length)
    }
    const ids = new Set([...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))
    for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids.has(ref), `未定义的渐变 ${ref}`).toBe(true)
    expect(svg).not.toMatch(/NaN|undefined/)
  })

  it('分文件放的零件没有重名', () => {
    const names = shelves.flatMap((shelf) => Object.keys(shelf))
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([])
  })

  it('图谱上每种妖怪恰好住在一关里，立绘大小合适', () => {
    // 老家纸鸢岭还没建好，先在无底洞和练武场里露面
    const homeless = ['swallow', 'weasel', 'flyer', 'bamboo', 'kite']
    expect([...Object.values(dwellers).flat(), ...homeless].sort()).toEqual([...quarries].sort())
    for (const kind of quarries) {
      const { width, sink } = portrait(kind)
      expect(width, kind).toBeGreaterThan(40)
      expect(width, kind).toBeLessThanOrEqual(142)
      expect(sink, kind).toBeGreaterThanOrEqual(0)
      expect(sink, kind).toBeLessThan(0.3)
    }
  })
})
