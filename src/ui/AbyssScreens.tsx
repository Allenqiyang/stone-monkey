import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { affixDefs, BOSS_EVERY, entrances, LOSS, milestone, omenDefs, openingPicks, rerollCost } from '../core/abyss'
import { boonDefs, boonMax, type BoonId, type Boons } from '../core/boons'
import type { World } from '../core/world'
import { Scroll } from './Scroll'
import type { UiStore } from './store'
import './abyss-screens.css'

const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
/** 层数写成汉字，九十九层以内 */
export function numeral(n: number) {
  if (n <= 10) return digits[n]
  if (n > 99) return String(n)
  const [tens, ones] = [Math.floor(n / 10), n % 10]
  return `${tens > 1 ? digits[tens] : ''}十${ones ? digits[ones] : ''}`
}

const owned = (boons: Boons) => (Object.entries(boons) as [BoonId, number][]).filter(([, n]) => n > 0)

/** 手里这几道符，悬停能看到效果 */
export function BoonChips({ boons }: { boons: Boons }) {
  const list = owned(boons)
  if (list.length === 0) return null
  return (
    <ul className="chips">
      {list.map(([id, n]) => (
        <li key={id} className={boonDefs[id].rare ? 'chip chip-rare' : 'chip'} title={`${boonDefs[id].name}：${boonDefs[id].levels.slice(0, n).join('；')}`}>
          <b>{boonDefs[id].glyph}</b>{boonDefs[id].name}{n > 1 && <small>{digits[n]}重</small>}
        </li>
      ))}
    </ul>
  )
}

interface CaveProps {
  world: World
  store: UiStore
  record: () => { best: number; runs: number }
  onDive: (from: number) => void
}

/** 瀑布后面的洞口：说清规矩，挑从哪一层下去 */
export function CavePanel({ store, record, onDive }: CaveProps) {
  useSyncExternalStore(store.subscribe, store.version)
  if (store.screen !== 'cave') return null
  const { best, runs } = record()
  // 第一层总在，深处只列最近三处，免得越攒越长
  const [first, ...deeper] = entrances(best)
  const doors = [first, ...deeper.slice(-3)]
  const goal = (Math.floor(best / BOSS_EVERY) + 1) * BOSS_EVERY

  return (
    <Scroll title="无底洞" size="small" onClose={() => store.show('none')}>
      <div className="cave">
        <p className="cave-lead">瀑布后面有个洞，一层套着一层，没人见过底。</p>
        <ul className="cave-rules">
          <li>每清完一层，从三道<b>机缘</b>里挑一道。机缘只在这一趟有效，挑得巧能叠出奇效。</li>
          <li>灵砂先背在身上。清完一层可以<b>攀绳回去</b>全数带走；倒在里头，或者半路溜走，只剩一半。</li>
          <li>每五层有 Boss 守洞，打赢之后，下回能从那里直接往下。</li>
        </ul>
        <p className="cave-mark">
          <span>{runs > 0 ? <>下过 {runs} 趟，打通到<b>第 {best} 层</b></> : '还没下去过'}</span>
          <span className="cave-prize">头一回打通第 {goal} 层，另给 {milestone(goal)} 灵砂</span>
        </p>
        <div className="cave-doors">
          {doors.map((from) => (
            <button key={from} type="button" className={from === 1 ? 'seal-btn' : 'ink-btn'} onClick={() => onDive(from)} autoFocus={from === 1}>
              从第 {from} 层下去{from > 1 && <small>开场挑 {openingPicks(from)} 道机缘</small>}
            </button>
          ))}
        </div>
      </div>
    </Scroll>
  )
}

interface BoonProps {
  world: World
  store: UiStore
  onTake: (id: BoonId | 'breath') => void
  onReroll: () => boolean
  onMove: () => void
}

/** 刚摆出来时按键不算数，免得还在猛打就误选了 */
const GUARD = 420
const BURN_TIME = 760

/** 三选一：三道黄符垂下来，揭下一道就烧成灰，化进石猴身上 */
export function BoonPanel({ world, store, onTake, onReroll, onMove }: BoonProps) {
  useSyncExternalStore(store.subscribe, store.version)
  const { dive } = world
  const open = store.screen === 'boon' && !!dive
  const [at, setAt] = useState(1)
  const [taken, setTaken] = useState<BoonId | 'breath' | null>(null)
  const ready = useRef(0)
  const busy = useRef(false)
  const round = dive ? `${dive.drawn}-${dive.rerolls}` : ''

  useEffect(() => {
    if (!open) return
    ready.current = performance.now() + GUARD
    busy.current = false
    setTaken(null)
    setAt(1)
  }, [open, round])

  const offer = dive?.offer ?? []
  const take = (id: BoonId | 'breath' | undefined) => {
    if (!id || busy.current || performance.now() < ready.current) return
    busy.current = true
    setTaken(id)
    window.setTimeout(() => onTake(id), id === 'breath' ? 260 : BURN_TIME)
  }
  const reroll = () => {
    if (!busy.current && performance.now() >= ready.current) onReroll()
  }

  const latest = useRef({ take, reroll, at, offer, setAt, onMove })
  latest.current = { take, reroll, at, offer, setAt, onMove }
  useEffect(() => {
    if (!open) return
    const press = (e: KeyboardEvent) => {
      const now = latest.current
      const step = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 }[e.code]
      const pick = { Digit1: 0, Digit2: 1, Digit3: 2 }[e.code]
      if (step) {
        now.setAt((i) => (i + step + now.offer.length) % Math.max(1, now.offer.length))
        now.onMove()
      } else if (pick !== undefined) now.take(now.offer[pick])
      else if (['KeyJ', 'KeyE', 'Enter', 'Space'].includes(e.code) && !e.repeat) now.take(now.offer[now.at])
      else if (e.code === 'KeyS' || e.code === 'ArrowDown') now.take('breath')
      else if (e.code === 'KeyR' && !e.repeat) now.reroll()
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', press, true)
    return () => window.removeEventListener('keydown', press, true)
  }, [open])

  if (!open) return null
  const { floor, boons, haul, picks } = dive
  const cost = rerollCost(dive)
  const opening = dive.cleared < floor.depth

  return (
    <div className={taken ? 'boon-veil boon-done' : 'boon-veil'} role="dialog" aria-label="挑一道机缘">
      <header>
        <h2>机缘</h2>
        <p>{opening ? '下洞之前，先挑一道' : `第 ${floor.depth} 层已清，挑一道带下去`}{picks > 1 && `（还能挑 ${picks} 道）`}</p>
      </header>
      <div className="talismans" key={round}>
        {offer.map((id, i) => {
          const def = boonDefs[id]
          const have = boons[id] ?? 0
          const state = taken === id ? 'burning' : taken ? 'dropped' : at === i ? 'on' : ''
          return (
            <button
              key={id} type="button" className={`talisman ${def.rare ? 'talisman-rare' : ''} ${state}`} style={{ '--i': i } as CSSProperties}
              onPointerEnter={() => setAt(i)} onClick={() => take(id)}
            >
              <span className="talisman-paper">
                <svg className="talisman-frame" viewBox="0 0 100 180" preserveAspectRatio="none" aria-hidden>
                  <path d="M5,5 H95 V175 H5Z M9,9 H91 V171 H9Z" />
                  <path d="M28,20 C36,12 44,24 50,16 C56,24 64,12 72,20 M50,16 V26" />
                </svg>
                <i className="talisman-glyph" aria-hidden>{def.glyph}</i>
                <strong>{def.name}</strong>
                <span className="talisman-text">{def.levels[have]}</span>
                <em>{def.rare ? '稀罕' : have > 0 ? `再悟一重：${digits[have]}重变${digits[have + 1]}重` : boonMax(id) > 1 ? `最多${digits[boonMax(id)]}重` : '只此一重'}</em>
              </span>
              {taken === id && <span className="embers" aria-hidden>{Array.from({ length: 14 }, (_, k) => <i key={k} style={{ '--k': k } as CSSProperties} />)}</span>}
              <kbd>{i + 1}</kbd>
            </button>
          )
        })}
        {offer.length === 0 && <p className="boon-empty">能悟的都悟到头了。</p>}
      </div>
      <footer>
        <button type="button" className="boon-side" onClick={() => take('breath')}>
          <kbd>S</kbd>歇一口气<small>不挑，回复三成五体力（现在 {Math.ceil(world.player.hp)} / {world.maxHp}）</small>
        </button>
        <button type="button" className="boon-side" disabled={haul < cost || offer.length === 0} onClick={reroll}>
          <kbd>R</kbd>换一批<small>花此行 {cost} 灵砂（有 {haul}）</small>
        </button>
      </footer>
      <BoonChips boons={boons} />
    </div>
  )
}

interface DiveResultProps {
  world: World
  store: UiStore
  newRecord: () => boolean
  onAgain: () => void
  onHome: () => void
}

function verdict(safe: boolean, cleared: number, record: boolean) {
  if (safe) return record ? '见过更深处的光景，还能全须全尾地上来' : '见好就收，也是本事'
  if (cleared === 0) return '洞口都没焐热，就被打回来了'
  return record ? '倒在了从没到过的地方' : '栽了一跤，下回再来讨'
}

export function DiveResult({ world, store, newRecord, onAgain, onHome }: DiveResultProps) {
  useSyncExternalStore(store.subscribe, store.version)
  const { dive, run } = world
  if (store.screen !== 'dive' || !dive || !run) return null
  const seconds = Math.round(run.frames / 60)
  return (
    <Scroll title="无底洞" size="small">
      <div className="result dive-result">
        <div className={dive.safe ? 'depth-seal' : 'depth-seal depth-seal-lost'}><b>{numeral(dive.cleared)}</b>层</div>
        <p className="verdict">{verdict(dive.safe, dive.cleared, newRecord())}</p>
        <dl>
          <div><dt>打通到</dt><dd>第 {dive.cleared} 层{newRecord() && <b>新纪录</b>}</dd></div>
          {!dive.safe && <div><dt>倒在</dt><dd>第 {dive.floor.depth} 层，{omenDefs[dive.floor.omen].name}{dive.floor.affix && `「${affixDefs[dive.floor.affix].glyph}」`}</dd></div>}
          <div><dt>用时</dt><dd>{Math.floor(seconds / 60)} 分 {String(seconds % 60).padStart(2, '0')} 秒</dd></div>
          <div><dt>收服妖怪</dt><dd>{run.kills}<small>最高 {run.maxCombo} 连击</small></dd></div>
          <div><dt>带回灵砂</dt><dd className="sand">{dive.kept}{!dive.safe && dive.haul > 0 && <small>攒了 {dive.haul}，撒掉一半</small>}</dd></div>
        </dl>
        <BoonChips boons={dive.boons} />
        <nav>
          <button type="button" className="seal-btn" onClick={onHome} autoFocus>回听瀑崖</button>
          <button type="button" className="ink-btn" onClick={onAgain}>再下一趟</button>
        </nav>
      </div>
    </Scroll>
  )
}

/** 洞里按 Esc 时的去留。没清完就走要丢一半，先问一句 */
export function LeaveDive({ world, onLeave }: { world: World; onLeave: () => void }) {
  const [asking, setAsking] = useState(false)
  const { dive } = world
  if (!dive) return null
  if (world.atRest) return <button type="button" className="ink-btn" onClick={onLeave}>攀绳回去，带走 {dive.haul} 灵砂</button>
  if (!asking) return <button type="button" className="ink-btn" onClick={() => setAsking(true)}>丢下这一层，溜回去</button>
  return (
    <span className="leave-ask">
      这一层还没清完，灵砂要撒掉{LOSS === 0.5 ? '一半' : '一些'}，只带得回 {world.takeHome}。
      <button type="button" className="seal-btn" onClick={onLeave}>还是走</button>
      <button type="button" className="ink-btn" onClick={() => setAsking(false)}>再打打看</button>
    </span>
  )
}
