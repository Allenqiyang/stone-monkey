import { describe, expect, it } from 'vitest'
import { artSources, shelves } from '../src/render/art'

describe('角色贴图', () => {
  it.each(artSources())('%s 的 SVG 格式合法', (_key, svg) => {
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
})
