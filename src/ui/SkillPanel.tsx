import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { MAX_RANK, rankPower, skillIds, skills, upgradeBlock, type SkillId } from '../core/skills'
import type { World } from '../core/world'
import { iconUrl } from '../render/art'
import { Scroll } from './Scroll'
import type { UiStore } from './store'
import './skill-panel.css'

interface Props {
  world: World
  store: UiStore
  onUpgrade: (id: SkillId) => boolean
  onReset: () => void
}

/** 六个穴位在石猴打坐图上的位置，坐标对应 520 × 470 的画布 */
const points: Record<SkillId, [number, number]> = {
  pillar: [260, 46], bind: [260, 152], clones: [260, 262], launcher: [104, 306], whirl: [416, 306], cloud: [260, 392],
}

/** 经络走向：从丹田出发，通往其余各处 */
const channels: [SkillId, string][] = [
  ['launcher', 'M260,262 C214,232 150,236 104,306'],
  ['whirl', 'M260,262 C306,232 370,236 416,306'],
  ['cloud', 'M260,262 C246,308 274,348 260,392'],
  ['bind', 'M260,262 C272,226 248,190 260,152'],
  ['pillar', 'M260,152 C250,118 270,82 260,46'],
]

const digits = ['未悟', '一重', '二重', '三重', '四重', '五重']

interface Burst {
  id: SkillId
  rank: number
  key: number
}

export function SkillPanel({ world, store, onUpgrade, onReset }: Props) {
  // 游戏数据在 React 之外，这里只订阅“变了”这个信号
  useSyncExternalStore(store.subscribe, store.version)
  const [selected, setSelected] = useState<SkillId>('launcher')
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
  const spent = hero.level - 1 - hero.points

  const learn = () => {
    if (!onUpgrade(selected)) return
    setAsking(false)
    setBurst((last) => ({ id: selected, rank: world.hero.ranks[selected], key: (last?.key ?? 0) + 1 }))
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setBurst(null), 1700)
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
        <div className="chart">
          <Meditation />
          <svg className="channels" viewBox="0 0 520 470" aria-hidden>
            {channels.map(([id, d]) => (
              <g key={id}>
                <path d={d} className="vein" />
                {hero.ranks[id] > 0 && <path d={d} className={`flow ${burst?.id === id ? 'flow-surge' : ''}`} />}
              </g>
            ))}
          </svg>
          {skillIds.map((id) => (
            <Acupoint key={id} id={id} rank={hero.ranks[id]} ready={!upgradeBlock(hero, id)} selected={id === selected} fresh={burst?.id === id} onSelect={() => setSelected(id)} />
          ))}
          {burst && <Insight key={burst.key} at={points[burst.id]} rank={burst.rank} />}
          {scatter > 0 && <Scatter key={scatter} />}
        </div>

        <Detail id={selected} world={world} fresh={burst?.id === selected ? burst.key : 0} onLearn={learn} />

        <footer className="arts-foot">
          <p>
            道行 <b>{hero.level}</b> 级　余 <b className="cinnabar">{hero.points}</b> 点未悟
          </p>
          {asking ? (
            <p className="ask">
              散去所学，返还 {spent} 点？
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

function Acupoint({ id, rank, ready, selected, fresh, onSelect }: { id: SkillId; rank: number; ready: boolean; selected: boolean; fresh: boolean; onSelect: () => void }) {
  const [x, y] = points[id]
  const classes = ['point', rank === 0 && 'point-dim', selected && 'point-on', ready && 'point-ready', fresh && 'point-fresh'].filter(Boolean).join(' ')
  return (
    <button type="button" className={classes} style={{ left: `${(x / 520) * 100}%`, top: `${(y / 470) * 100}%` }} aria-pressed={selected} onClick={onSelect}>
      <img src={iconUrl(id)} alt="" />
      <span className="beads" aria-hidden>
        {Array.from({ length: MAX_RANK }, (_, i) => <i key={i} className={i < rank ? 'lit' : ''} />)}
      </span>
      <span className="point-name">{skills[id].name}</span>
    </button>
  )
}

function Detail({ id, world, fresh, onLearn }: { id: SkillId; world: World; fresh: number; onLearn: () => void }) {
  const def = skills[id]
  const { hero } = world
  const rank = hero.ranks[id]
  const block = upgradeBlock(hero, id)
  const why = block === 'max' ? '已臻化境，无可再进' : block === 'level' ? `道行到 ${def.unlockLevel} 级方可参悟` : block === 'points' ? '尚缺技能点，打倒小怪可升级' : ''

  return (
    <article className="page">
      <h3>
        {def.name}
        <span key={fresh} className={fresh ? 'rank rank-stamp' : 'rank'}>{digits[rank]}</span>
      </h3>
      <p>{def.desc}</p>
      <dl>
        <div><dt>施放</dt><dd>按 {def.key}</dd></div>
        <div><dt>耗费</dt><dd>{def.fury ? `怒气 ${def.fury}` : `灵力 ${def.mp}`}</dd></div>
        <div><dt>调息</dt><dd>{(world.cooldownOf(id) / 60).toFixed(1)} 秒</dd></div>
        <div>
          <dt>威力</dt>
          <dd>{Math.round(rankPower(rank) * 100)}%{rank > 0 && rank < MAX_RANK && <em> → {Math.round(rankPower(rank + 1) * 100)}%</em>}</dd>
        </div>
      </dl>
      <p className={rank >= 3 ? 'realm realm-on' : 'realm'}><b>三重境</b>{def.perks[3]}</p>
      <p className={rank >= 5 ? 'realm realm-on' : 'realm'}><b>五重境</b>{def.perks[5]}</p>
      <div className="page-foot">
        {why ? <p className="why">{why}</p> : <button type="button" className="seal-btn" onClick={onLearn}>{rank === 0 ? '参悟' : '精进'}</button>}
      </div>
    </article>
  )
}

/** 参悟特效：溅墨、落印、金光四散。到三重和五重时更盛，算作破境 */
function Insight({ at: [x, y], rank }: { at: [number, number]; rank: number }) {
  const great = rank === 3 || rank === 5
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
function Scatter() {
  return (
    <div className="scatter" aria-hidden>
      {skillIds.flatMap((id) =>
        Array.from({ length: 7 }, (_, i) => (
          <i
            key={`${id}${i}`}
            className="mote"
            style={{ left: `${(points[id][0] / 520) * 100}%`, top: `${(points[id][1] / 470) * 100}%`, '--dx': `${(i - 3) * 16}px`, '--dy': `${-70 - ((i * 31) % 60)}px`, '--wait': `${i * 50}ms` } as CSSProperties}
          />
        )),
      )}
    </div>
  )
}

/** 水墨打坐图：石猴盘膝而坐，长尾绕身 */
function Meditation() {
  return (
    <svg className="meditation" viewBox="0 0 520 470" aria-hidden>
      <defs>
        <filter id="wash" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="3" seed="4" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="11" />
        </filter>
      </defs>
      <g filter="url(#wash)">
        <path d="M20,430 C90,396 120,420 180,404 C240,388 300,416 350,402 C410,386 450,420 506,408 L506,456 L20,456Z" fill="#2b2018" fillOpacity=".12" />
        <path d="M372,392 C452,400 500,340 470,280 C452,244 420,250 424,216 C428,190 458,190 462,212" fill="none" stroke="#2b2018" strokeOpacity=".32" strokeWidth="15" strokeLinecap="round" />
        <g fill="#2b2018" fillOpacity=".25">
          <path d="M214,92 L186,72 L208,68 L196,36 L228,54 L236,18 L258,46 L280,14 L290,50 L322,32 L312,66 L336,72 L306,94 C322,142 296,170 260,170 C224,170 198,142 214,92Z" />
          <circle cx="204" cy="112" r="15" /><circle cx="316" cy="112" r="15" />
          <path d="M224,166 C176,178 158,214 128,286 C116,312 96,318 100,332 C126,340 148,320 166,292 L200,246 C204,286 196,320 186,346 L334,346 C324,320 316,286 320,246 L354,292 C372,320 394,340 420,332 C424,318 404,312 392,286 C362,214 344,178 296,166Z" />
          <path d="M260,352 C190,322 94,346 78,384 C74,414 156,428 260,402 C364,428 446,414 442,384 C426,346 330,322 260,352Z" />
        </g>
        <path d="M222,168 C240,184 280,184 298,168 M196,338 C226,350 294,350 324,338" fill="none" stroke="#a92a1c" strokeOpacity=".5" strokeWidth="9" strokeLinecap="round" />
      </g>
    </svg>
  )
}
