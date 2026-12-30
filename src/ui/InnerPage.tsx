import { Fragment, type CSSProperties } from 'react'
import { branchNames, innerBlock, innerCost, innerDefs, innerIds, MAX_INNER, type Branch, type InnerId } from '../core/inner'
import type { World } from '../core/world'
import { innerUrl } from '../render/art'
import { mountainFrame, mountainUrl } from '../render/mountain'
import './inner-page.css'

const digits = ['未悟', '一重', '二重', '三重', '四重', '五重']
const numerals = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九']
/** 二十以内的中文数字，竖排题签上用 */
const chinese = (value: number) => (value < 10 ? numerals[value] : `十${value === 10 ? '' : numerals[value - 10]}`)

/** 神在眉心，气在胸口，精在丹田，各管一层：朱印的位置，近身一对印的高度，外侧一对印的高度。坐标对应 520 × 470 的画布 */
const tiers: [Branch, seal: number, near: number, far: number][] = [['spirit', 62, 70, 124], ['breath', 214, 210, 262], ['essence', 340, 346, 382]]
const columns = [146, 374, 52, 468]

/** 每门内功在山水图上的位置。先练得到的靠近身子，后练得到的在外侧云上 */
export const innerPoints = Object.fromEntries(
  tiers.flatMap(([branch, , near, far]) => innerIds.filter((id) => innerDefs[id].branch === branch).map((id, i) => [id, [columns[i], i < 2 ? near : far]])),
) as Record<InnerId, [number, number]>

/** 真气的走向：从朱印出来，外侧的先从近身那一处底下穿过去 */
const veins = tiers.flatMap(([branch, seal, near, far]) =>
  innerIds.filter((id) => innerDefs[id].branch === branch).map((id, i): [InnerId, string] => {
    const side = i % 2 ? 1 : -1
    const start = `M260,${seal} C${260 + side * 40},${seal - 26} ${260 + side * 70},${near + 26} ${260 + side * 114},${near}`
    return [id, i < 2 ? start : `${start} S${260 + side * 170},${far + 10} ${260 + side * 208},${far}`]
  }),
)

const place = ([x, y]: [number, number]): CSSProperties => ({ left: `${(x / 520) * 100}%`, top: `${(y / 470) * 100}%` })

interface ChartProps {
  world: World
  selected: InnerId
  fresh: InnerId | null
  onSelect: (id: InnerId) => void
}

/** 内景图：石猴打坐成山，精气神从三枚朱印里流向十二处 */
export function InnerChart({ world, selected, fresh, onSelect }: ChartProps) {
  const { hero } = world
  return (
    <>
      <img className="mountain" src={mountainUrl()} style={mountainFrame} alt="" />
      <svg className="channels" viewBox="0 0 520 470" aria-hidden>
        {veins.map(([id, d]) => (
          <g key={id}>
            {hero.inner[id] > 0 ? (
              <>
                <path d={d} className="stream-bed" />
                <path d={d} className={`stream ${fresh === id ? 'stream-surge' : ''}`} />
              </>
            ) : <path d={d} className="vein" />}
          </g>
        ))}
      </svg>
      {tiers.map(([branch, y]) => <b key={branch} className="dantian" style={place([260, y])}>{branchNames[branch]}</b>)}
      {innerIds.map((id) => {
        const def = innerDefs[id]
        const rank = hero.inner[id]
        const block = innerBlock(hero, id)
        const west = innerPoints[id][0] < 260
        const classes = ['inner', west && 'inner-west', rank === 0 && 'inner-dim', rank >= MAX_INNER && 'inner-full', id === selected && 'inner-on', !block && 'inner-ready', fresh === id && 'point-fresh'].filter(Boolean).join(' ')
        return (
          <button key={id} type="button" className={classes} style={place(innerPoints[id])} aria-pressed={id === selected} onClick={() => onSelect(id)}>
            <img src={innerUrl(id)} alt="" />
            <Lotus rank={rank} />
            <span className="inner-name">{def.name}{block === 'level' && <small>{chinese(def.unlockLevel)}级</small>}</span>
          </button>
        )
      })}
    </>
  )
}

/** 五瓣莲台，练成一重开一瓣 */
function Lotus({ rank }: { rank: number }) {
  // 两边的花瓣在后，当中一瓣压在最前
  return (
    <svg className="lotus" viewBox="-34 -15 68 32" role="img" aria-label={digits[rank]}>
      <path className="lotus-seat" d="M-26,8 C-12,15 12,15 26,8 C16,17 -16,17 -26,8Z" />
      {[0, 4, 1, 3, 2].map((i) => (
        <path key={i} className={i < rank ? 'lit' : ''} transform={`translate(${(i - 2) * 9} 9) rotate(${(i - 2) * 24})`} d="M0,4 C-10,0 -8,-11 0,-19 C8,-11 10,0 0,4Z" />
      ))}
    </svg>
  )
}

/** 竹简上竖着写，数目横着写，读起来不费劲 */
function Upright({ text }: { text: string }) {
  return text.split(/([+-]?\d[\d.]*%?)/).map((part, i) => <Fragment key={i}>{i % 2 ? <b>{part}</b> : part.trim()}</Fragment>)
}

export function InnerDetail({ id, world, fresh, onLearn }: { id: InnerId; world: World; fresh: number; onLearn: () => void }) {
  const def = innerDefs[id]
  const { hero } = world
  const rank = hero.inner[id]
  const block = innerBlock(hero, id)
  const cost = innerCost(rank)
  const why = block === 'max' ? '已臻化境，无可再进' : block === 'level' ? `道行到 ${def.unlockLevel} 级方可参悟` : block === 'points' ? `要 ${cost} 点技能点，还差 ${cost - hero.points} 点` : ''

  return (
    <article className="page inner-page">
      <header>
        <img src={innerUrl(id)} alt="" className={rank ? '' : 'faint'} />
        <h3>
          {def.name}
          <span key={fresh} className={fresh ? 'rank rank-stamp' : 'rank'}>{digits[rank]}</span>
        </h3>
        <p>{def.desc}</p>
      </header>
      <ol className="bamboo">
        {Array.from({ length: MAX_INNER }, (_, i) => (
          <li key={i} className={i < rank ? 'slat slat-on' : i === rank ? 'slat slat-next' : 'slat'}>
            <h4>{digits[i + 1]}</h4>
            <p><Upright text={def.effect(i + 1)} /></p>
            <span>{i < rank ? '悟' : <>{numerals[innerCost(i)]}点</>}</span>
          </li>
        ))}
      </ol>
      {def.perk && <p className={rank >= MAX_INNER ? 'realm realm-on' : 'realm'}><b>五重境</b>{def.perk}</p>}
      <div className="page-foot">
        {why ? <p className="why">{why}</p> : <button type="button" className="seal-btn" onClick={onLearn}>{rank === 0 ? '参悟' : '精进'}，花 {cost} 点</button>}
      </div>
    </article>
  )
}
