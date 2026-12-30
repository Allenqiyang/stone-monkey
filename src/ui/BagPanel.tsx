import { useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  BAG_SIZE, formatStat, itemName, itemStats, rarityNames, sandValue, slotNames, slots, statNames, themeDefs, themes,
  type Item, type StatId,
} from '../core/gear'
import type { World } from '../core/world'
import { figureUrl } from '../render/art'
import { GearCell, gradeStyle } from './GearCell'
import { Scroll } from './Scroll'
import type { UiStore } from './store'
import './bag-panel.css'

export type BagSound = 'equip' | 'smelt' | 'lock' | 'deny'

interface Props {
  world: World
  store: UiStore
  /** 行囊有变动：存档并播放对应音效 */
  onChange: (sound: BagSound) => void
}

export function BagPanel({ world, store, onChange }: Props) {
  useSyncExternalStore(store.subscribe, store.version)
  const [picked, setPicked] = useState<number | null>(null)
  if (store.screen !== 'bag') return null

  const { bag } = world
  const worn = slots.map((s) => bag.worn[s]).filter((i): i is Item => !!i)
  const item = [...bag.items, ...worn].find((i) => i.id === picked) ?? null
  const wearing = !!item && bag.worn[item.slot]?.id === item.id
  const plain = bag.items.filter((i) => i.rarity === 0 && !i.locked)
  const atHome = world.stage.id === 'home'

  const act = (done: unknown, sound: BagSound) => onChange(done ? sound : 'deny')
  const wear = (target: Item) => act(bag.worn[target.slot]?.id === target.id ? world.unequip(target.slot) : world.equip(target.id), 'equip')

  return (
    <Scroll title="行囊" onClose={() => store.show('none')}>
      <div className="bag">
        <div className="figure">
          <img className="figure-body" src={figureUrl(bag.worn.armor?.theme, bag.worn.weapon?.theme)} alt="石猴当前的装束" />
          {slots.map((slot, i) => (
            <div key={slot} className="peg" style={{ gridColumn: i % 2 ? 3 : 1, gridRow: Math.floor(i / 2) + 1 }}>
              <GearCell item={bag.worn[slot]} hint={slotNames[slot]} on={picked !== null && picked === bag.worn[slot]?.id} onPick={setPicked} onTwice={wear} />
              <span>{slotNames[slot]}</span>
            </div>
          ))}
        </div>

        <div className="chest">
          <div className="cells">
            {Array.from({ length: BAG_SIZE }, (_, i) => (
              <GearCell key={i} item={bag.items[i]} on={picked !== null && picked === bag.items[i]?.id} onPick={setPicked} onTwice={wear} />
            ))}
          </div>
          <p className="chest-foot">
            <span>已装 {bag.items.length} / {BAG_SIZE}　灵砂 <b>{bag.sand}</b></span>
            <button type="button" className="ink-btn" disabled={plain.length === 0} onClick={() => act(plain.map((i) => world.smelt(i.id)).length, 'smelt')}>
              熔尽凡品（{plain.length}）
            </button>
          </p>
          <ul className="suits">
            {themes.filter((t) => world.sets[t] > 0).map((t) => (
              <li key={t}>
                <b>{themeDefs[t].name}</b>
                <span aria-label={`${world.sets[t]} 件`}>{[1, 2, 3, 4].map((n) => <i key={n} className={n <= world.sets[t] ? 'lit' : ''} />)}</span>
                {world.sets[t] >= 2 && <em>{world.sets[t] >= 4 ? '四件已成' : '二件已成'}</em>}
              </li>
            ))}
          </ul>
        </div>

        <div className="ledger">
          {item ? (
            <ItemPage key={item.id} item={item} wearing={wearing} world={world}>
              <button type="button" className="seal-btn" onClick={() => wear(item)}>{wearing ? '卸下' : '佩戴'}</button>
              {atHome && <button type="button" className="ink-btn" onClick={() => store.show('forge', item.id)}>去炉边锻造</button>}
              <button type="button" className="ink-btn" onClick={() => act(world.toggleLock(item.id), 'lock')}>{item.locked ? '开锁' : '上锁'}</button>
              {!wearing && !item.locked && <button type="button" className="ink-btn" onClick={() => act(world.smelt(item.id), 'smelt')}>熔炼（得 {sandValue(item)}）</button>}
              {!atHome && <p className="item-kind">锻打、淬炼和升品，回听瀑崖找瓮爷</p>}
            </ItemPage>
          ) : (
            <Summary world={world} />
          )}
        </div>
      </div>
    </Scroll>
  )
}

function ItemPage({ item, wearing, world, children }: { item: Item; wearing: boolean; world: World; children: ReactNode }) {
  const def = themeDefs[item.theme]
  const count = world.sets[item.theme]
  const rival = wearing ? undefined : world.bag.worn[item.slot]
  const { level } = world.hero
  const mine = itemStats(item, level)
  // 与身上同部位的装备逐项比较
  const other = new Map<StatId, number>(rival ? itemStats(rival, level) : [])
  const lost = [...other].filter(([stat]) => !mine.some(([s]) => s === stat))

  return (
    <article className="item" style={gradeStyle(item.rarity)}>
      <h3>{itemName(item)}{item.plus > 0 && ` +${item.plus}`}</h3>
      <p className="item-kind">{rarityNames[item.rarity]}　{slotNames[item.slot]}{wearing && '　佩戴中'}</p>
      <ul>
        {mine.map(([stat, value], i) => {
          const gap = value - (other.get(stat) ?? 0)
          return (
            <li key={stat} className={i === 0 ? 'main' : ''}>
              {statNames[stat]} {formatStat(stat, value)}
              {rival && Math.abs(gap) >= (stat === 'hp' ? 0.5 : 0.0005) && <em className={gap > 0 ? 'up' : 'down'}>{gap > 0 ? '胜' : '逊'} {formatStat(stat, Math.abs(gap)).slice(1)}</em>}
            </li>
          )
        })}
        {lost.map(([stat, value]) => <li key={stat} className="lost">{statNames[stat]} <em className="down">失去 {formatStat(stat, value).slice(1)}</em></li>)}
      </ul>
      <p className={count >= 2 ? 'set set-on' : 'set'}><b>{def.name}二件</b>{def.two}</p>
      <p className={count >= 4 ? 'set set-on' : 'set'}><b>{def.name}四件</b>{def.four}</p>
      <div className="item-foot">{children}</div>
    </article>
  )
}

/** 没选中装备时，显示身上属性与套装总览 */
function Summary({ world }: { world: World }) {
  const stats = (Object.entries(world.stats) as [StatId, number][]).filter(([, v]) => v > 0)
  const sets = themes.filter((t) => world.sets[t] >= 2)
  return (
    <article className="item">
      <h3>身上加持</h3>
      {stats.length === 0 ? <p>还没有佩戴装备。小怪和 Boss 会掉落，走近即可拾取，在格子里点选后佩戴。</p> : (
        <ul>{stats.map(([stat, value]) => <li key={stat}>{statNames[stat]} {formatStat(stat, value)}</li>)}</ul>
      )}
      {sets.map((t) => (
        <p key={t} className="set set-on"><b>{themeDefs[t].name} {world.sets[t]} 件</b>{themeDefs[t].two}{world.sets[t] >= 4 && `；${themeDefs[t].four}`}</p>
      ))}
    </article>
  )
}
