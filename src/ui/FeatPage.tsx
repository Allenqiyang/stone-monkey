import { BOSS_EVERY } from '../core/abyss'
import { enemyDefs } from '../core/enemies'
import { dwellers, featPoints, featPower, huntGoals, type Quarry } from '../core/feats'
import { formDefs } from '../core/forms'
import { journey, stages } from '../core/stage'
import type { World } from '../core/world'
import { figureUrl } from '../render/art'
import { pitUrl, portrait, sceneUrl } from '../render/pictures'
import './feat-page.css'

/** 功果：三关各一幅长卷，收服过的妖怪显出真容；右边一口竖井，看无底洞下到了哪里 */
export function FeatPage({ world }: { world: World }) {
  const { feats } = world
  return (
    <div className="feats">
      <div className="handscrolls">
        {journey.map((id) => {
          const grade = feats.grades[id]
          return (
            <section key={id} className={grade ? 'handscroll' : 'handscroll handscroll-dim'}>
              <i className="vista" style={{ backgroundImage: `url("${sceneUrl(id)}")` }} />
              <header>
                <h3>{stages[id].name}</h3>
                <Seal on={!!grade} text="通关" points={featPower.clear} />
                <Seal on={grade === '甲'} text="拿甲" points={featPower.ace} />
              </header>
              <ul>
                {dwellers[id].map((kind) => <Beast key={kind} kind={kind} n={feats.hunts[kind]} />)}
              </ul>
            </section>
          )
        })}
      </div>
      <Pit depth={feats.depth} />
      <p className="feats-note">
        头一回立下的战绩另给技能点，共换来 <b className="cinnabar">{featPoints(feats)}</b> 点。小怪收服满 {featPower.hunts.join('、')} 只，Boss 打赢 {featPower.bosses.join('、')} 次，各得 1 点，练武场里的不算。沙燕收服满 {formDefs.swallow.learn!.count} 只，还能学会变沙燕。
      </p>
    </div>
  )
}

/** 朱印：到手的盖实，没到手的只勾个框，写明值几点 */
function Seal({ on, text, points }: { on: boolean; text: string; points: number }) {
  return <span className={on ? 'chop chop-on' : 'chop'}>{text}{!on && <small>+{points}</small>}</span>
}

function Beast({ kind, n }: { kind: Quarry; n: number }) {
  const { url, width, sink, lift } = portrait(kind)
  const goals = huntGoals(kind)
  const next = goals.find((goal) => n < goal)
  const reached = goals.filter((goal) => n >= goal).length
  return (
    <li className={['beast', n === 0 && 'beast-shade', !next && 'beast-full'].filter(Boolean).join(' ')}>
      {/* 图的下沿比脚底低一截，按比例往下挪，让脚踩在地上 */}
      <span className="beast-figure" style={{ bottom: lift }}><img src={url} alt="" style={{ width, transform: `translateY(${sink * 100}%)` }} /></span>
      <span className="beast-slip" aria-label={`${enemyDefs[kind].name}，收服 ${n} 只，得了 ${reached} 点，共 ${goals.length} 点`}>
        <b>{enemyDefs[kind].name}</b>
        <small>{next ? `${n} / ${next}` : `圆满 ${n}`}</small>
        <span className="goals">{goals.map((goal) => <i key={goal} className={n >= goal ? 'lit' : ''} />)}</span>
      </span>
    </li>
  )
}

/** 竖井里一次看得见几处歇脚的平台 */
const LEDGES = 6

/** 无底洞：每打通五层亮一盏灯，石猴吊在下到的最深处 */
function Pit({ depth }: { depth: number }) {
  const done = Math.floor(depth / BOSS_EVERY)
  // 走得深了，画面跟着往下移，始终看得见下一个目标
  const first = Math.max(0, done - LEDGES + 2)
  const at = (floor: number) => `${16 + ((floor / BOSS_EVERY - first - 1) / (LEDGES - 1)) * 69}%`
  return (
    <section className="pit" style={{ backgroundImage: `url("${pitUrl()}")` }}>
      <h3>无底洞</h3>
      {depth > 0 && <span className="pit-rope" style={{ height: at(depth) }}><img src={figureUrl()} alt="" /></span>}
      <ol>
        {Array.from({ length: LEDGES }, (_, i) => (first + i + 1) * BOSS_EVERY).map((floor) => (
          <li key={floor} className={floor <= depth ? 'ledge ledge-on' : floor === (done + 1) * BOSS_EVERY ? 'ledge ledge-next' : 'ledge'} style={{ top: at(floor) }}>
            <i /><b>{floor}</b><small>{floor <= depth ? '层' : `+${featPower.floors}`}</small>
          </li>
        ))}
      </ol>
      <p>{depth > 0 ? <>打通 <b>{depth}</b> 层</> : '还没下去过'}</p>
    </section>
  )
}
