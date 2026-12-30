import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import {
  ascendCost, ascended, BAG_SIZE, canAscend, enhanceCost, EXTRA_EVERY, EXTRA_STEP, extraBoost, formatStat, itemName, itemStats, levelPower, plusCap, plusCaps, rarityNames, REFUND, refineCost, sandValue, slotNames, slots, statNames,
  type Item, type StatId,
} from '../core/gear'
import { count, tenths } from '../core/words'
import type { World } from '../core/world'
import { gearUrl, partUrl } from '../render/art'
import type { UiSound } from '../render/scene'
import { GearCell, gradeStyle } from './GearCell'
import { Scroll } from './Scroll'
import type { UiStore } from './store'
import './forge-panel.css'

interface Props {
  world: World
  store: UiStore
  /** 行囊有变动：存档并播放对应音效 */
  onChange: (sound: UiSound) => void
}

type Craft = 'enhance' | 'refine' | 'ascend' | 'smelt'
const crafts: [Craft, string, string][] = [
  ['enhance', '锻打', `提升主属性，每满${count(EXTRA_EVERY)}锤，副属性也涨${tenths(EXTRA_STEP)}`],
  ['refine', '淬炼', '重抽一条副属性，不满意可以留着原来的'],
  ['ascend', '升品', '锻到顶之后升一档品质，上限也随之提高'],
  ['smelt', '熔炼', '用不上的装备投进炉里，化成灵砂'],
]

/** 炉边正在播放的特效。key 每次都变，连续操作时能重新播放 */
interface Show {
  craft: Craft
  key: number
  text: string
  great: boolean
  /** 投进炉里的装备图 */
  fed?: string[]
}

const SHOW_TIME: Record<Craft, number> = { enhance: 1150, refine: 1300, ascend: 2300, smelt: 1900 }

export function ForgePanel({ world, store, onChange }: Props) {
  useSyncExternalStore(store.subscribe, store.version)
  const [craft, setCraft] = useState<Craft>('enhance')
  const [picked, setPicked] = useState<number | null>(null)
  const [line, setLine] = useState(0)
  const [marks, setMarks] = useState<ReadonlySet<number>>(new Set())
  const [asking, setAsking] = useState(false)
  const [show, setShow] = useState<Show | null>(null)
  const timer = useRef(0)
  const open = store.screen === 'forge'

  useEffect(() => {
    if (open) {
      // 从行囊带过来的那件，或者身上的兵器
      const first = store.focus ?? world.bag.worn.weapon?.id ?? Object.values(world.bag.worn)[0]?.id ?? world.bag.items[0]?.id ?? null
      setPicked(first)
      setCraft('enhance')
      return
    }
    setShow(null)
    setMarks(new Set())
    setAsking(false)
    // 没拿定主意就走开，按保留原样处理
    world.settle(false)
  }, [open, store, world])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  if (!open) return null
  const { bag } = world
  const item = picked === null ? null : world.itemOf(picked)
  const smelting = craft === 'smelt'
  const chosen = bag.items.filter((i) => marks.has(i.id) && !i.locked)

  const play = (next: Omit<Show, 'key'>) => {
    setShow((last) => ({ ...next, key: (last?.key ?? 0) + 1 }))
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setShow(null), SHOW_TIME[next.craft])
  }
  const turnTo = (next: Craft) => {
    setCraft(next)
    setAsking(false)
    world.settle(false)
  }
  const pick = (id: number) => {
    if (!smelting) {
      if (id !== picked) world.settle(false)
      setPicked(id)
      setLine(0)
      return
    }
    const target = bag.items.find((i) => i.id === id)
    if (!target || target.locked) return onChange('deny')
    const next = new Set(marks)
    if (!next.delete(id)) next.add(id)
    setMarks(next)
    setAsking(false)
  }

  const enhance = () => {
    if (!item || !world.enhance(item.id)) return onChange('deny')
    onChange('enhance')
    play({ craft, text: `+${item.plus}`, great: item.plus % EXTRA_EVERY === 0 })
  }
  const refine = () => {
    if (!item || !world.refine(item.id, line)) return onChange('deny')
    onChange('quench')
    play({ craft, text: '', great: false })
  }
  const settle = (accept: boolean) => {
    world.settle(accept)
    onChange(accept ? 'equip' : 'page')
  }
  const ascend = () => {
    if (!item || !world.ascend(item.id)) return onChange('deny')
    onChange('ascend')
    play({ craft, text: rarityNames[item.rarity], great: true })
  }
  const smelt = () => {
    const fed = chosen.slice(0, 12).map((i) => gearUrl(i.slot, i.theme))
    const gained = chosen.reduce((sum, i) => sum + world.smelt(i.id), 0)
    if (gained === 0) return onChange('deny')
    onChange('smelt')
    setMarks(new Set())
    setAsking(false)
    play({ craft, text: `灵砂 +${gained}`, great: fed.length > 3, fed })
  }

  const cell = (i?: Item, hint?: string) => (
    <GearCell key={i?.id ?? hint} item={i} hint={hint} on={!smelting && !!i && i.id === picked} marked={smelting && !!i && marks.has(i.id)} dim={smelting && !!i?.locked} onPick={pick} />
  )

  return (
    <Scroll title="瓮爷的炉子" onClose={() => store.show('none')}>
      <div className={`forge ${show && show.craft !== 'refine' ? `forge-quake-${show.key % 2} forge-quake-${show.craft}` : ''}`}>
        <div className="shelf">
          <h4>身上</h4>
          <div className={`cells ${smelting ? 'cells-off' : ''}`}>{slots.map((slot) => cell(bag.worn[slot], slotNames[slot]))}</div>
          <h4>行囊　{bag.items.length} / {BAG_SIZE}</h4>
          <div className="cells">
            {bag.items.map((i) => cell(i))}
            {Array.from({ length: BAG_SIZE - bag.items.length }, (_, i) => <span key={`empty${i}`} className="cell cell-empty" />)}
          </div>
        </div>

        <div className="hearth">
          <nav className="crafts">
            {crafts.map(([id, name]) => (
              <button key={id} type="button" className={id === craft ? 'plaque plaque-on' : 'plaque'} aria-pressed={id === craft} onClick={() => turnTo(id)}>{name}</button>
            ))}
          </nav>
          <Bench item={smelting ? null : item} craft={craft} show={show} queue={chosen} />
          <p className="craft-note">{crafts.find(([id]) => id === craft)![2]}</p>
          <p className="purse">
            <img src={partUrl('sandPile')} alt="" />
            灵砂 <b key={bag.sand}>{bag.sand}</b>
          </p>
        </div>

        <div className="ledger">
          {smelting ? (
            <article className="item">
              <h3>投炉</h3>
              <p className="item-kind">在左边勾选要熔的装备，上了锁的不会被选中</p>
              <div className="quick">
                {([0, 1, 2] as const).map((r) => {
                  const list = bag.items.filter((i) => i.rarity === r && !i.locked)
                  const all = list.length > 0 && list.every((i) => marks.has(i.id))
                  return (
                    <button
                      key={r}
                      type="button"
                      className="ink-btn"
                      disabled={list.length === 0}
                      onClick={() => {
                        const next = new Set(marks)
                        for (const i of list) all ? next.delete(i.id) : next.add(i.id)
                        setMarks(next)
                        setAsking(false)
                      }}
                    >
                      {all ? '不选' : '全选'}{rarityNames[r]}（{list.length}）
                    </button>
                  )
                })}
              </div>
              <dl className="tally">
                <div><dt>已选</dt><dd>{chosen.length} 件</dd></div>
                <div><dt>可得灵砂</dt><dd>{chosen.reduce((sum, i) => sum + sandValue(i), 0)}</dd></div>
              </dl>
              <p className="item-kind">锻打过的装备，花掉的灵砂会返还{tenths(REFUND)}</p>
              <div className="item-foot">
                {asking ? (
                  <>
                    <p className="warn">里面有 {chosen.filter((i) => i.rarity >= 2).length} 件灵品以上，当真要熔？</p>
                    <button type="button" className="seal-btn" onClick={smelt}>熔了</button>
                    <button type="button" className="ink-btn" onClick={() => setAsking(false)}>作罢</button>
                  </>
                ) : (
                  <button type="button" className="seal-btn" disabled={chosen.length === 0} onClick={() => (chosen.some((i) => i.rarity >= 2) ? setAsking(true) : smelt())}>投炉</button>
                )}
              </div>
            </article>
          ) : item ? (
            <article className="item" style={gradeStyle(item.rarity)}>
              <h3 key={`${item.id}-${item.plus}-${item.rarity}`} className={show ? 'forged' : ''}>{itemName(item)}{item.plus > 0 && ` +${item.plus}`}</h3>
              <p className="item-kind">{rarityNames[item.rarity]}　{slotNames[item.slot]}</p>
              {craft === 'enhance' && <Enhance item={item} level={world.hero.level} sand={bag.sand} onGo={enhance} onAscend={() => turnTo('ascend')} onSmelt={() => turnTo('smelt')} />}
              {craft === 'refine' && <Refine item={item} world={world} line={line} onLine={setLine} onGo={refine} onSettle={settle} onAscend={() => turnTo('ascend')} onSmelt={() => turnTo('smelt')} />}
              {craft === 'ascend' && <Ascend item={item} world={world} onGo={ascend} onEnhance={() => turnTo('enhance')} onSmelt={() => turnTo('smelt')} />}
            </article>
          ) : (
            <article className="item">
              <h3>空着手</h3>
              <p>还没有装备。出山门打一趟，小怪和 Boss 都会掉落。</p>
            </article>
          )}
        </div>
      </div>
    </Scroll>
  )
}

/** 数值的前后对比 */
function Change({ stat, from, to, main }: { stat: StatId; from: number; to: number; main?: boolean }) {
  // 显示出来没差别的就不标箭头
  const rise = formatStat(stat, to) !== formatStat(stat, from)
  return (
    <li className={main ? 'main' : ''}>
      {statNames[stat]} {formatStat(stat, from)}
      {rise && <em className="up">→ {formatStat(stat, to)}</em>}
    </li>
  )
}

/** 灵砂够就能动手，不够就说差多少，并指一条路 */
function Pay({ label, cost, sand, onGo, onSmelt }: { label: string; cost: number; sand: number; onGo: () => void; onSmelt: () => void }) {
  if (sand >= cost) return <button type="button" className="seal-btn" onClick={onGo}>{label}（灵砂 {cost}）</button>
  return (
    <>
      <p className="warn">要 {cost} 灵砂，还差 {cost - sand}</p>
      <button type="button" className="ink-btn" onClick={onSmelt}>去熔几件</button>
    </>
  )
}

function Pips({ plus, cap }: { plus: number; cap: number }) {
  return (
    <p className="pips" aria-label={`已锻 ${plus} 次，上限 ${cap} 次`}>
      {Array.from({ length: Math.max(cap, plus) }, (_, i) => <i key={i} className={`${i < plus ? 'lit' : ''} ${(i + 1) % EXTRA_EVERY === 0 ? 'big' : ''}`} />)}
    </p>
  )
}

function Enhance({ item, level, sand, onGo, onAscend, onSmelt }: { item: Item; level: number; sand: number; onGo: () => void; onAscend: () => void; onSmelt: () => void }) {
  const full = item.plus >= plusCap(item)
  const now = itemStats(item, level)
  const next = full ? now : itemStats({ ...item, plus: item.plus + 1 }, level)
  const left = EXTRA_EVERY - (item.plus % EXTRA_EVERY)
  return (
    <>
      <Pips plus={item.plus} cap={plusCap(item)} />
      <ul>{now.map(([stat, value], i) => <Change key={stat} stat={stat} from={value} to={next[i][1]} main={i === 0} />)}</ul>
      {!full && item.extra.length > 0 && <p className="item-kind">{left === 1 ? `这一锤下去，副属性也涨${tenths(EXTRA_STEP)}` : `再锻 ${left} 锤，副属性涨${tenths(EXTRA_STEP)}`}</p>}
      <div className="item-foot">
        {!full ? <Pay label="锻打" cost={enhanceCost(item)} sand={sand} onGo={onGo} onSmelt={onSmelt} /> : item.rarity < 3 ? (
          <>
            <p className="warn">{rarityNames[item.rarity]}最多锻到 +{plusCap(item)}</p>
            <button type="button" className="seal-btn" onClick={onAscend}>去升品</button>
          </>
        ) : <p className="warn">仙品 +{plusCap(item)}，已臻化境</p>}
      </div>
    </>
  )
}

interface RefineProps {
  item: Item
  world: World
  line: number
  onLine: (line: number) => void
  onGo: () => void
  onSettle: (accept: boolean) => void
  onAscend: () => void
  onSmelt: () => void
}

function Refine({ item, world, line, onLine, onGo, onSettle, onAscend, onSmelt }: RefineProps) {
  if (item.extra.length === 0) {
    return (
      <>
        <p>凡品没有副属性，升到良品之后才有得淬。</p>
        <div className="item-foot"><button type="button" className="seal-btn" onClick={onAscend}>去升品</button></div>
      </>
    )
  }
  const boost = extraBoost(item.plus) * levelPower(world.hero.level)
  const trial = world.trial?.id === item.id ? world.trial : null
  const show = ([stat, value]: [StatId, number]) => `${statNames[stat]} ${formatStat(stat, value * boost)}`
  return (
    <>
      <div className="lines" role="radiogroup" aria-label="选一条副属性">
        {item.extra.map((extra, i) => (
          <button key={extra[0]} type="button" role="radio" aria-checked={i === line} className={i === line ? 'line line-on' : 'line'} disabled={!!trial} onClick={() => onLine(i)}>
            {show(extra)}
          </button>
        ))}
      </div>
      {trial && (
        <div className="trial" key={trial.extra[1]}>
          <span>淬出来的是</span>
          <strong>{show(trial.extra)}</strong>
          <span>换掉原来的 {show(item.extra[trial.index])}？</span>
        </div>
      )}
      <div className="item-foot">
        {trial ? (
          <>
            <button type="button" className="seal-btn" onClick={() => onSettle(true)}>换上</button>
            <button type="button" className="ink-btn" onClick={() => onSettle(false)}>留着原来的</button>
            <button type="button" className="ink-btn" disabled={world.bag.sand < refineCost(item)} onClick={onGo}>再淬一回（{refineCost(item)}）</button>
          </>
        ) : <Pay label="淬炼" cost={refineCost(item)} sand={world.bag.sand} onGo={onGo} onSmelt={onSmelt} />}
      </div>
    </>
  )
}

function Ascend({ item, world, onGo, onEnhance, onSmelt }: { item: Item; world: World; onGo: () => void; onEnhance: () => void; onSmelt: () => void }) {
  const { level } = world.hero
  if (item.rarity === 3) {
    const full = item.plus >= plusCap(item)
    return (
      <>
        <p>仙品已是顶上一档{full ? '，锻打也到了头。' : `，还能锻到 +${plusCap(item)}。`}</p>
        <ul>{itemStats(item, level).map(([stat, value], i) => <Change key={stat} stat={stat} from={value} to={value} main={i === 0} />)}</ul>
        {!full && <div className="item-foot"><button type="button" className="seal-btn" onClick={onEnhance}>去锻打</button></div>}
      </>
    )
  }
  // 预览用固定随机数，新添的那条不显示具体内容
  const next = ascended(item, () => 0.5)
  const [now, after] = [itemStats(item, level), itemStats(next, level)]
  return (
    <>
      <p className="grades"><b style={gradeStyle(item.rarity)}>{rarityNames[item.rarity]}</b>→<b style={gradeStyle(next.rarity)}>{rarityNames[next.rarity]}</b></p>
      <ul>
        {now.map(([stat, value], i) => <Change key={stat} stat={stat} from={value} to={after[i][1]} main={i === 0} />)}
        <li className="up">另添一条副属性</li>
        <li>锻打上限 +{plusCaps[item.rarity]}<em className="up">→ +{plusCaps[next.rarity]}</em></li>
      </ul>
      <div className="item-foot">
        {canAscend(item) ? <Pay label="升品" cost={ascendCost(item)} sand={world.bag.sand} onGo={onGo} onSmelt={onSmelt} /> : (
          <>
            <p className="warn">先锻到 +{plusCap(item)}，现在 +{item.plus}。升品要 {ascendCost(item)} 灵砂</p>
            <button type="button" className="ink-btn" onClick={onEnhance}>去锻打</button>
          </>
        )}
      </div>
    </>
  )
}

/** 火星飞溅的方向是固定算出来的，避免重绘时跳动 */
const sparks = (count: number, reach: number, wait: number) =>
  Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI * (0.06 + (0.88 * ((i * 0.618) % 1)))
    const far = reach * (0.5 + ((i * 0.377) % 1) * 0.7)
    return { '--dx': `${Math.cos(angle) * far}px`, '--dy': `${Math.sin(angle) * far}px`, '--wait': `${wait + (i % 4) * 22}ms` } as CSSProperties
  })

/** 炉边的演示台：铁砧、锤子、炉火，以及四种工序各自的特效 */
function Bench({ item, craft, show, queue }: { item: Item | null; craft: Craft; show: Show | null; queue: Item[] }) {
  const smelting = craft === 'smelt'
  const active = show?.craft === craft ? show : null
  let effect: ReactNode = null
  if (active && (craft === 'enhance' || craft === 'ascend')) {
    const strikes = craft === 'ascend' ? [130, 330, 530] : [150, 420]
    effect = (
      <div key={active.key} className={`strike strike-${craft} ${active.great ? 'strike-great' : ''}`} aria-live="polite">
        <img className="maul" src={partUrl('wengHammer', 3)} alt="" />
        {strikes.flatMap((wait) => sparks(active.great ? 18 : 12, active.great ? 190 : 140, wait).map((style, i) => <i key={`${wait}${i}`} className="spark" style={style} />))}
        {strikes.map((wait) => <i key={wait} className="impact" style={{ '--wait': `${wait}ms` } as CSSProperties} />)}
        {active.great && <><i className="halo" /><i className="halo halo-late" /></>}
        <strong className="stamp">{active.text}</strong>
      </div>
    )
  } else if (active && craft === 'refine') {
    effect = (
      <div key={active.key} className="quench">
        {Array.from({ length: 11 }, (_, i) => <i key={i} className="steam" style={{ left: `${-70 + i * 14}px`, '--dx': `${(i - 5) * 9}px`, '--wait': `${(i % 4) * 90}ms` } as CSSProperties} />)}
      </div>
    )
  } else if (active) {
    effect = (
      <div key={active.key} className="feed" aria-live="polite">
        {active.fed!.map((url, i) => (
          <img key={i} src={url} alt="" style={{ '--from': `${(i - (active.fed!.length - 1) / 2) * 42}px`, '--wait': `${i * 60}ms` } as CSSProperties} />
        ))}
        <i className="flare" />
        {sparks(26, 210, 620).map((style, i) => <i key={i} className="spark spark-sand" style={style} />)}
        <strong className="gain">{active.text}</strong>
      </div>
    )
  }

  return (
    <div className={`bench ${smelting ? 'bench-furnace' : ''}`}>
      <svg className="bench-back" viewBox="0 0 420 300" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <defs>
          <radialGradient id="heat" cx=".5" cy=".9" r=".7"><stop offset="0" stopColor="#ffb648" /><stop offset=".45" stopColor="#d9571f" stopOpacity=".7" /><stop offset="1" stopColor="#3a1410" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="420" height="300" fill="#231518" />
        {[0, 1, 2, 3, 4, 5, 6].map((r) => [0, 1, 2, 3, 4, 5, 6].map((c) => <rect key={`${r}${c}`} x={c * 66 - (r % 2) * 33} y={r * 38} width="62" height="34" fill={(r + c) % 3 ? '#33211f' : '#3d2824'} />))}
        <rect className="heat" width="420" height="300" fill="url(#heat)" />
        {smelting && (
          <g>
            <path d="M84,300 C80,170 130,104 210,104 C290,104 340,170 336,300Z" fill="#584a4c" stroke="#1c1728" strokeWidth="5" />
            <path d="M118,300 C116,196 154,142 210,142 C266,142 304,196 302,300Z" fill="#160a0c" stroke="#1c1728" strokeWidth="4" />
          </g>
        )}
      </svg>
      {smelting ? (
        <>
          <svg className="fire" viewBox="0 0 200 150" aria-hidden>
            <path className="tongue" d="M20,150 C10,100 44,96 40,56 C64,74 66,34 88,8 C100,44 124,34 128,66 C150,58 152,98 172,104 C190,122 184,142 180,150Z" fill="#e0481c" />
            <path className="tongue tongue-2" d="M44,150 C40,112 66,112 66,78 C84,92 88,62 102,42 C112,72 128,70 130,98 C150,110 154,136 150,150Z" fill="#ff9a2c" />
            <path className="tongue tongue-3" d="M70,150 C70,126 86,124 88,102 C98,112 104,96 110,84 C116,106 132,118 128,150Z" fill="#fff0a8" />
          </svg>
          {!active && queue.length > 0 && <div className="queue">{queue.slice(0, 8).map((i) => <img key={i.id} src={gearUrl(i.slot, i.theme)} alt="" />)}{queue.length > 8 && <span>等 {queue.length} 件</span>}</div>}
        </>
      ) : (
        <>
          <img className="bench-anvil" src={partUrl('anvil', 3)} alt="" />
          {item && (
            <div key={active?.key ?? 'rest'} className={`work ${active ? `work-${craft}` : ''}`} style={gradeStyle(item.rarity)}>
              <img src={gearUrl(item.slot, item.theme)} alt={itemName(item)} />
            </div>
          )}
        </>
      )}
      {effect}
    </div>
  )
}
