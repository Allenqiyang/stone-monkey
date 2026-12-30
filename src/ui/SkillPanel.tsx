import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { innerBlock, innerIds, MAX_INNER, type InnerId } from '../core/inner'
import { skillIds, upgradeBlock, type SkillId } from '../core/skills'
import type { World } from '../core/world'
import { ArtDetail, ArtsChart, artPoints } from './ArtsPage'
import { FeatPage } from './FeatPage'
import { InnerChart, InnerDetail, innerPoints } from './InnerPage'
import { Scroll } from './Scroll'
import type { UiStore } from './store'
import './skill-panel.css'

interface Props {
  world: World
  store: UiStore
  onUpgrade: (id: SkillId) => boolean
  onPractise: (id: InnerId) => boolean
  onReset: () => void
}

/** 卷轴里的三页 */
type Page = 'arts' | 'inner' | 'feats'
const pageNames: Record<Page, string> = { arts: '本事', inner: '内功', feats: '功果' }

interface Burst {
  id: SkillId | InnerId
  at: [number, number]
  rank: number
  /** 破境的特效更盛 */
  great: boolean
  key: number
}

export function SkillPanel({ world, store, onUpgrade, onPractise, onReset }: Props) {
  // 游戏数据在 React 之外，这里只订阅“变了”这个信号
  useSyncExternalStore(store.subscribe, store.version)
  const [page, setPage] = useState<Page>('arts')
  const [selected, setSelected] = useState<SkillId>('launcher')
  const [inner, setInner] = useState<InnerId>('vigor')
  const [burst, setBurst] = useState<Burst | null>(null)
  const [scatter, setScatter] = useState(0)
  const [asking, setAsking] = useState(false)
  const timer = useRef(0)
  const open = store.screen === 'skills'

  // 关上卷轴时清掉特效，下次打开不会重播
  useEffect(() => {
    if (open) return
    setBurst(null)
    setScatter(0)
    setAsking(false)
  }, [open])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  if (!open) return null
  const { hero } = world
  const spent = hero.level - 1 + hero.bonus - hero.points
  const ready: Record<Page, boolean> = { arts: skillIds.some((id) => !upgradeBlock(hero, id)), inner: innerIds.some((id) => !innerBlock(hero, id)), feats: false }

  const celebrate = (next: Omit<Burst, 'key'>) => {
    setAsking(false)
    setBurst((last) => ({ ...next, key: (last?.key ?? 0) + 1 }))
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setBurst(null), 1700)
  }

  const learn = () => {
    if (!onUpgrade(selected)) return
    const rank = world.hero.ranks[selected]
    celebrate({ id: selected, at: artPoints[selected], rank, great: rank === 3 || rank === 5 })
  }

  const practise = () => {
    if (!onPractise(inner)) return
    const rank = world.hero.inner[inner]
    celebrate({ id: inner, at: innerPoints[inner], rank, great: rank === MAX_INNER })
  }

  const turn = (to: Page) => {
    setPage(to)
    setBurst(null)
    setScatter(0)
    setAsking(false)
  }

  const reset = () => {
    onReset()
    setAsking(false)
    setBurst(null)
    setScatter(Date.now())
  }

  return (
    <Scroll title="七十二般本事" onClose={() => store.show('none')}>
      {/* 两个同效动画轮换使用，连续参悟时每次都能重新震动 */}
      <div className={`arts ${burst ? `arts-quake-${burst.key % 2}` : ''}`}>
        <nav className="arts-tabs" role="tablist">
          {(Object.keys(pageNames) as Page[]).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={id === page} className={id === page ? 'tab tab-on' : 'tab'} onClick={() => turn(id)}>
              <span>{pageNames[id]}</span>{ready[id] && <i className="tab-dot" aria-label="有可以参悟的" />}
            </button>
          ))}
        </nav>
        {page === 'feats' && <FeatPage world={world} />}
        {page === 'inner' && (
          <>
            <div className="chart">
              <InnerChart world={world} selected={inner} fresh={burst ? (burst.id as InnerId) : null} onSelect={setInner} />
              {burst && <Insight key={burst.key} at={burst.at} great={burst.great} />}
              {scatter > 0 && <Scatter key={scatter} spots={Object.values(innerPoints)} />}
            </div>
            <InnerDetail id={inner} world={world} fresh={burst?.id === inner ? burst.key : 0} onLearn={practise} />
          </>
        )}
        {page === 'arts' && (
          <>
            <div className="chart">
              <ArtsChart world={world} selected={selected} fresh={burst ? (burst.id as SkillId) : null} onSelect={setSelected} />
              {burst && <Insight key={burst.key} at={burst.at} great={burst.great} />}
              {scatter > 0 && <Scatter key={scatter} spots={Object.values(artPoints)} />}
            </div>
            <ArtDetail id={selected} world={world} fresh={burst?.id === selected ? burst.key : 0} onLearn={learn} />
          </>
        )}

        <footer className="arts-foot">
          <p>
            道行 <b>{hero.level}</b> 级　余 <b className="cinnabar">{hero.points}</b> 点未悟
          </p>
          {asking ? (
            <p className="ask">
              本事和内功全部散去，返还 {spent} 点？
              <button type="button" className="ink-btn cinnabar" onClick={reset}>散功</button>
              <button type="button" className="ink-btn" onClick={() => setAsking(false)}>作罢</button>
            </p>
          ) : (
            <button type="button" className="ink-btn" disabled={spent <= 0} onClick={() => setAsking(true)}>
              散功重修
            </button>
          )}
        </footer>
      </div>
    </Scroll>
  )
}

/** 参悟特效：溅墨、落印、金光四散。本事到三重和五重、内功到五重时更盛，算作破境 */
function Insight({ at: [x, y], great }: { at: [number, number]; great: boolean }) {
  const motes = Array.from({ length: great ? 34 : 20 }, (_, i) => {
    const angle = (i / (great ? 34 : 20)) * Math.PI * 2 + (i % 3) * 0.12
    const reach = 74 + ((i * 47) % 70) * (great ? 1.5 : 1)
    return { '--dx': `${Math.cos(angle) * reach}px`, '--dy': `${Math.sin(angle) * reach}px`, '--wait': `${240 + (i % 5) * 36}ms` } as CSSProperties
  })
  return (
    <div className={`insight ${great ? 'insight-great' : ''}`} style={{ left: `${(x / 520) * 100}%`, top: `${(y / 470) * 100}%` }} aria-live="polite">
      <svg className="splash" viewBox="-100 -100 200 200" aria-hidden>
        <path d="M-8,-62 C10,-80 22,-58 36,-60 C58,-62 52,-34 66,-24 C84,-10 62,6 66,24 C70,46 44,42 34,56 C22,74 6,58 -10,64 C-32,72 -36,50 -52,44 C-74,34 -56,14 -66,-2 C-76,-22 -54,-26 -48,-42 C-40,-62 -24,-48 -8,-62Z" />
        <circle cx="78" cy="-46" r="7" /><circle cx="-82" cy="-34" r="5" /><circle cx="-70" cy="58" r="8" /><circle cx="60" cy="70" r="5" /><circle cx="90" cy="20" r="3.4" /><circle cx="-6" cy="-88" r="4.4" /><circle cx="14" cy="88" r="6" />
      </svg>
      <i className="halo" /><i className="halo halo-late" />
      {motes.map((style, i) => <i key={i} className="mote" style={style} />)}
      <strong className="stamp">{great ? '破境' : '悟'}</strong>
    </div>
  )
}

/** 散功：各处穴位的灵光一齐飘散 */
function Scatter({ spots }: { spots: [number, number][] }) {
  return (
    <div className="scatter" aria-hidden>
      {spots.flatMap(([x, y], n) =>
        Array.from({ length: 7 }, (_, i) => (
          <i
            key={`${n}-${i}`}
            className="mote"
            style={{ left: `${(x / 520) * 100}%`, top: `${(y / 470) * 100}%`, '--dx': `${(i - 3) * 16}px`, '--dy': `${-70 - ((i * 31) % 60)}px`, '--wait': `${i * 50}ms` } as CSSProperties}
          />
        )),
      )}
    </div>
  )
}
