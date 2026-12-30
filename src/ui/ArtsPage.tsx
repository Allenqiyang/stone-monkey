import type { CSSProperties } from 'react'
import { MAX_RANK, rankPower, skillIds, skills, upgradeBlock, type SkillId } from '../core/skills'
import type { World } from '../core/world'
import { iconUrl } from '../render/art'
import { mountainFrame } from '../render/mountain'
import { plateUrl } from '../render/plates-of-moves'
import { RIM, SUN, summitUrl } from '../render/summit'
import './arts-page.css'

const digits = ['未悟', '一重', '二重', '三重', '四重', '五重']
const numerals = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九']

/** 八门本事按八卦的八个方位排：先学得到的在山脚，越往上越厉害。坐标对应 520 × 470 的画布 */
export const artPoints: Record<SkillId, [number, number]> = {
  bind: [160, 40], pillar: [360, 40],
  cloud: [62, 138], clones: [458, 138],
  whirl: [62, 282], cleave: [458, 282],
  launcher: [150, 386], chase: [370, 386],
}

/** 真气从日头边上出去，稍稍带一点弯 */
const rays = skillIds.map((id): [SkillId, string] => {
  const [x, y] = artPoints[id]
  const [dx, dy] = [x - SUN[0], y - SUN[1]]
  const far = Math.hypot(dx, dy)
  const at = (r: number, off = 0) => `${(SUN[0] + (dx * r - dy * off) / far).toFixed(1)},${(SUN[1] + (dy * r + dx * off) / far).toFixed(1)}`
  const bend = x < SUN[0] ? 14 : -14
  return [id, `M${at(RIM)} Q${at((RIM + far) / 2, bend)} ${at(far)}`]
})

const place = ([x, y]: [number, number]): CSSProperties => ({ left: `${(x / 520) * 100}%`, top: `${(y / 470) * 100}%` })

interface ChartProps {
  world: World
  selected: SkillId
  fresh: SkillId | null
  onSelect: (id: SkillId) => void
}

/** 石猴站在水帘洞顶上，八门本事绕着他身后的八卦日轮。图标和题签的样子沿用内功那一页（inner-page.css） */
export function ArtsChart({ world, selected, fresh, onSelect }: ChartProps) {
  const { hero } = world
  return (
    <>
      <img className="mountain" src={summitUrl()} style={mountainFrame} alt="" />
      <svg className="channels" viewBox="0 0 520 470" aria-hidden>
        {rays.map(([id, d]) => (
          <g key={id}>
            {hero.ranks[id] > 0 ? (
              <>
                <path d={d} className="stream-bed" />
                <path d={d} className={`stream ${fresh === id ? 'stream-surge' : ''}`} />
              </>
            ) : <path d={d} className="vein" />}
          </g>
        ))}
      </svg>
      {skillIds.map((id) => {
        const def = skills[id]
        const rank = hero.ranks[id]
        const block = upgradeBlock(hero, id)
        const west = artPoints[id][0] < SUN[0]
        const classes = ['inner art', west && 'inner-west', rank === 0 && 'inner-dim', rank >= MAX_RANK && 'inner-full', id === selected && 'inner-on', !block && 'inner-ready', fresh === id && 'point-fresh'].filter(Boolean).join(' ')
        return (
          <button key={id} type="button" className={classes} style={place(artPoints[id])} aria-pressed={id === selected} onClick={() => onSelect(id)}>
            <img src={iconUrl(id)} alt="" />
            <Brazier rank={rank} />
            <span className="inner-name">{def.name}{block === 'level' && <small>{numerals[def.unlockLevel]}级</small>}</span>
          </button>
        )
      })}
    </>
  )
}

/** 一只小铜炉，练成一重点起一簇火 */
function Brazier({ rank }: { rank: number }) {
  return (
    <svg className="brazier" viewBox="-36 -20 72 36" role="img" aria-label={digits[rank]}>
      {[0, 4, 1, 3, 2].map((i) => (
        <path key={i} className={i < rank ? 'lit' : ''} transform={`translate(${(i - 2) * 11.5} 4) scale(${1.12 - Math.abs(i - 2) * 0.09})`} d="M0,2 C-8,1 -9,-7 -4,-12 C-3,-9 -2,-9 -1,-11 C0,-14 -1,-17 1,-20 C3,-14 9,-10 7,-3 C6,1 3,2 0,2Z" />
      ))}
      <path className="brazier-pot" d="M-33,3 H33 L30,8 C20,14 -20,14 -30,8Z M-18,11 L-22,16 M18,11 L22,16" />
    </svg>
  )
}

export function ArtDetail({ id, world, fresh, onLearn }: { id: SkillId; world: World; fresh: number; onLearn: () => void }) {
  const def = skills[id]
  const { hero } = world
  const rank = hero.ranks[id]
  const block = upgradeBlock(hero, id)
  const why = block === 'max' ? '已臻化境，无可再进' : block === 'level' ? `道行到 ${def.unlockLevel} 级方可参悟` : block === 'points' ? '尚缺技能点，升级和立功都能得' : ''

  return (
    <article className="page art-page">
      {/* 秘籍上的一页图，换一门本事就翻一页 */}
      <figure key={`${id}-${fresh}`} className={['plate', rank === 0 && 'plate-faint', fresh && 'plate-fresh'].filter(Boolean).join(' ')}>
        <img src={plateUrl(id)} alt={`${def.name}的架势`} />
        <figcaption>第{numerals[skillIds.indexOf(id) + 1]}式</figcaption>
        <kbd><small>按</small>{def.key}</kbd>
      </figure>
      <h3>
        {def.name}
        <span key={fresh} className={fresh ? 'rank rank-stamp' : 'rank'}>{digits[rank]}</span>
      </h3>
      <p>{def.desc}</p>
      <dl>
        <div><dt>耗费</dt><dd>{def.fury ? `怒气 ${def.fury}` : `灵力 ${def.mp}`}</dd></div>
        <div><dt>调息</dt><dd>{(world.cooldownOf(id) / 60).toFixed(1)} 秒</dd></div>
      </dl>
      {/* 五级石阶：一重比一重高，写着这一重的威力 */}
      <ol className="steps" aria-label="每一重的威力">
        {Array.from({ length: MAX_RANK }, (_, i) => (
          <li key={i} className={i < rank ? 'step step-on' : i === rank ? 'step step-next' : 'step'} style={{ '--rise': i } as CSSProperties}>
            <b>{Math.round(rankPower(i + 1) * 100)}%</b>
            <span>{digits[i + 1]}</span>
          </li>
        ))}
      </ol>
      <p className={rank >= 3 ? 'realm realm-on' : 'realm'}><b>三重境</b>{def.perks[3]}</p>
      <p className={rank >= 5 ? 'realm realm-on' : 'realm'}><b>五重境</b>{def.perks[5]}</p>
      <div className="page-foot">
        {why ? <p className="why">{why}</p> : <button type="button" className="seal-btn" onClick={onLearn}>{rank === 0 ? '参悟' : '精进'}</button>}
      </div>
    </article>
  )
}
