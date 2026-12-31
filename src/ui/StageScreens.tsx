import { useSyncExternalStore } from 'react'
import { gradeRun, journey, stages, type Grade, type LevelId, type StageId } from '../core/stage'
import type { World } from '../core/world'
import { BoonChips, LeaveDive } from './AbyssScreens'
import { Scroll } from './Scroll'
import type { Best } from './storage'
import type { UiStore } from './store'
import './stage-screens.css'

const clock = (frames: number) => {
  const total = Math.round(frames / 60)
  return `${Math.floor(total / 60)} 分 ${String(total % 60).padStart(2, '0')} 秒`
}

/** 每一关在界面上的文案 */
const tales: Record<LevelId, { order: string; story: string; verdicts: Record<Grade, string> }> = {
  cloud: {
    order: '第一关', story: '穿过菇林、废窑、缠藤谷和断碑坡，去观星台敲响那口哑钟',
    verdicts: { 甲: '身手了得，钟声传遍群山', 乙: '哑钟已响，下次少挨几下', 丙: '一路磕磕绊绊，总算到了' },
  },
  ferry: {
    order: '第二关', story: '钟声惊醒了河底。冒雨走过沉没的渡口，去找那只吞掉满河灯火的老蜃',
    verdicts: { 甲: '满河灯火，一盏不少', 乙: '灯都亮了，衣裳也湿透了', 丙: '呛了几口水，好歹把灯捞回来了' },
  },
  mural: {
    order: '第三关', story: '满河灯火飘上后山，照醒了一面画壁。穿过墨色未干的长廊，拦住那支要给龙点睛的秃笔',
    verdicts: { 甲: '一滴墨没沾，墙上倒多了只威风的猴', 乙: '笔是拦住了，衣裳成了泼墨山水', 丙: '黑得像块墨锭，好歹没让龙飞走' },
  },
  ridge: {
    order: '第四关', story: '龙头画稿被风卷上山岭，糊在一只断线百年的老风筝头上。逆风上岭，把它的线拽回来',
    verdicts: { 甲: '线在手里，风在脚下', 乙: '风筝收回来了，头发也吹成了刺猬', 丙: '被风刮得找不着北，好歹没撒手' },
  },
}

interface MenuProps {
  world: World
  store: UiStore
  best: (id: LevelId) => Best | null
  /** 无底洞打通过的最深一层 */
  depth: () => number
  onEnter: (id: StageId) => void
}

export function StageMenu({ world, store, best, depth, onEnter }: MenuProps) {
  useSyncExternalStore(store.subscribe, store.version)
  if (store.screen !== 'menu') return null
  // 停在最近还没通关的一关上，回车就能接着闯
  const next = journey.find((id) => !best(id)) ?? journey[0]

  return (
    <Scroll title="出行" size="medium" onClose={() => store.show('none')}>
      <div className="stages">
        {journey.map((id) => {
          const { name, advice, reward } = stages[id]
          const record = best(id)
          return (
            <button key={id} type="button" className="stage-option" onClick={() => onEnter(id)} autoFocus={id === next}>
              <strong>{tales[id].order}　{name}</strong>
              <span>{tales[id].story}</span>
              <span className="stage-foot">
                <span className="prize">通关得灵砂　{(Object.entries(reward!) as [Grade, number][]).map(([grade, sand]) => `${grade} ${sand}`).join('　')}</span>
                <em>
                  {record ? `最佳 ${record.grade}，${clock(record.frames)}` : '尚未通关'}
                  {advice && world.hero.level < advice && `　建议 ${advice} 级再来，现在 ${world.hero.level} 级`}
                </em>
              </span>
            </button>
          )
        })}
        <div className="stage-pair">
          <button type="button" className="stage-option" onClick={() => store.show('cave')}>
            <strong>无底洞</strong>
            <span>一层层往下闯，每层挑一道机缘，见好就收</span>
            <em>{depth() > 0 ? `最深打通第 ${depth()} 层` : '还没下去过'}</em>
          </button>
          <button type="button" className="stage-option" onClick={() => onEnter('dojo')}>
            <strong>练武场</strong>
            <span>各类小怪随便打，倒下会重生。装备也会掉，只是少些</span>
          </button>
        </div>
        <nav>
          <button type="button" className="ink-btn" onClick={() => store.show('settings')}>设置</button>
        </nav>
      </div>
    </Scroll>
  )
}

interface PauseProps {
  world: World
  store: UiStore
  onRetry: () => void
  onHome: () => void
  /** 从无底洞里离开 */
  onSurface: () => void
}

/** 关卡里按 Esc：歇一歇，或者打道回府 */
export function PauseMenu({ world, store, onRetry, onHome, onSurface }: PauseProps) {
  useSyncExternalStore(store.subscribe, store.version)
  if (store.screen !== 'pause') return null
  const { stage, section, run, dive } = world
  return (
    <Scroll title="暂歇" size="small" onClose={() => store.show('none')}>
      <div className="pause">
        <h3>{stage.name}{section && <span>{section.title}</span>}</h3>
        <button type="button" className="seal-btn" onClick={() => store.show('none')} autoFocus>继续</button>
        {dive && <BoonChips boons={dive.boons} />}
        {run && !dive && (run.phase === 'travel' || run.phase === 'fight') && <button type="button" className="ink-btn" onClick={onRetry}>从这一段重来</button>}
        <button type="button" className="ink-btn" onClick={() => store.show('skills')}>本事</button>
        <button type="button" className="ink-btn" onClick={() => store.show('bag')}>行囊</button>
        <button type="button" className="ink-btn" onClick={() => store.show('settings')}>设置</button>
        {dive ? <LeaveDive world={world} onLeave={onSurface} /> : <button type="button" className="ink-btn" onClick={onHome}>回听瀑崖</button>}
        <p>{dive ? `此行攒了 ${dive.haul} 灵砂。捡到的装备和经验已经是你的，丢不了。` : run ? `${run.phase === 'fight' ? '从这一段重来算一次倒下，打过的妖怪只给经验，不再掉东西。' : ''}回去之后本关要从头走，捡到的装备、灵砂和经验都带走。` : '捡到的装备和经验都带走。'}</p>
      </div>
    </Scroll>
  )
}

interface ResultProps {
  world: World
  store: UiStore
  newRecord: () => boolean
  onEnter: (id: StageId) => void
  onHome: () => void
}

export function ResultScreen({ world, store, newRecord, onEnter, onHome }: ResultProps) {
  useSyncExternalStore(store.subscribe, store.version)
  const { run, stage } = world
  if (store.screen !== 'result' || !run) return null
  const grade = gradeRun(run, stage.par)
  const id = stage.id as LevelId
  const next = journey[journey.indexOf(id) + 1]

  return (
    <Scroll title={stage.name} size="small">
      <div className="result">
        <div className={`grade grade-${grade === '甲' ? 'a' : grade === '乙' ? 'b' : 'c'}`}>{grade}</div>
        <p className="verdict">{tales[id].verdicts[grade]}</p>
        <dl>
          <div><dt>用时</dt><dd>{clock(run.frames)}{newRecord() && <b>新纪录</b>}</dd></div>
          <div><dt>受到伤害</dt><dd>{run.damageTaken}</dd></div>
          <div><dt>最高连击</dt><dd>{run.maxCombo}</dd></div>
          <div><dt>倒下、重来</dt><dd>{run.deaths}</dd></div>
          {run.insight > 0 && <div><dt>立功</dt><dd className="sand">技能点 +{run.insight}</dd></div>}
          <div><dt>得灵砂</dt><dd className="sand">{run.sand}<small>其中评价奖励 {run.reward}</small></dd></div>
        </dl>
        <nav>
          <button type="button" className="seal-btn" onClick={onHome} autoFocus>回听瀑崖</button>
          {next && <button type="button" className="ink-btn" onClick={() => onEnter(next)}>去{tales[next].order}</button>}
          <button type="button" className="ink-btn" onClick={() => onEnter(id)}>再闯</button>
        </nav>
      </div>
    </Scroll>
  )
}
