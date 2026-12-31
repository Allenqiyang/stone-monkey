import { LURK_CREEP, LURK_LOCK, type AttackId } from './attacks'
import type { BoonId } from './boons'
import { enemyDefs, type Booty, type Enemy, type EnemyKind } from './enemies'
import type { FormEnd, FormKind } from './forms'
import { setPower, type Item, type StatId } from './gear'
import { placeBox, type Facing, type Rect } from './geometry'
import type { HeroMove, MoveId } from './moves'
import type { SkillId } from './skills'
import { dojo, type Route } from './stage'

export interface Player {
  x: number
  y: number
  vx: number
  vy: number
  facing: Facing
  grounded: boolean
  running: boolean
  move: MoveId | null
  moveFrame: number
  /** 当前这一招是否已经命中过任何目标 */
  hasHit: boolean
  hitstop: number
  airJumpsLeft: number
  coyote: number
  /** 当前上升是否由跳跃产生，只有这时松键才会削减高度 */
  jumpRising: boolean
  /** 本次滞空是否已打完空中普攻链 */
  airChainUsed: boolean
  hp: number
  /** 受击硬直剩余帧 */
  hurt: number
  /** 受击后的无敌剩余帧 */
  invuln: number
  /** 双脚被缠住的剩余帧，连按左右可以挣脱 */
  rooted: number
  /** 闪身已进行的帧数，0 表示没有在闪 */
  dodge: number
  dodgeDir: Facing
  dodgeCooldown: number
  airDodged: boolean
  /** 从墨里闪出来的，闪不远 */
  mired: boolean
  /** 本次闪身是否已触发过看破 */
  perfected: boolean
  /** 倒下后到复活的剩余帧 */
  dead: number
  /** 赶月盯着哪个敌人，0 是没有 */
  mark: number
  /** 正在使的这门本事花了多少灵力，蓄力被打断时退回 */
  paid: number
}

/** 小怪射出的鬼火、花瓣和珠子。被打回去后归玩家所有 */
export interface Shot {
  id: number
  owner: number
  /** 由哪一招射出，决定伤害和外观 */
  act: AttackId
  x: number
  y: number
  vx: number
  vy: number
  lob: boolean
  /** 贴地的钟浪和潮头：打不回去，只能跳过或闪过 */
  wave: boolean
  reflected: boolean
  /** 鹭羽套装甩出的羽刃 */
  feather?: boolean
  /** 打回去之后的伤害倍率 */
  power: number
  age: number
}

/** 落雷。先在地上预警，再劈下来，敌我不分 */
export interface Bolt {
  id: number
  x: number
  age: number
  /** 无底洞里掉的是钟乳石 */
  rock?: boolean
}

/** 一阵风：往哪边吹，从预告算起过了多少帧。见 wind.ts */
export interface Gust {
  dir: Facing
  age: number
  /** 吹多久 */
  blow: number
}

/** 断线鸢甩出来的线轴：贴地扫过去，再卡在地里。拽住之后，线一直绷到它醒来。见 kite.ts */
export interface Spool {
  owner: number
  x: number
  y: number
  dir: Facing
  from: number
  to: number
  /** 正扫过去、卡在地里、拽住了，以及冲天时提在半空拔河 */
  phase: 'out' | 'stuck' | 'caught' | 'tug'
  /** 这一段过了多少帧 */
  age: number
  /** 拔河：再过几帧才能拽下一把，以及被风吹偏了多远 */
  rest: number
  sway: number
}

/** 换地界时的黑场：过了多少帧，以及要去第几段。黑透了才挪人 */
export interface Crossing {
  t: number
  section: number
}
/** 换过去之后，画面再亮起来要多少帧 */
export const DAWN_FRAMES = 24

/** 第四段的追逐：黑风压到哪了，路上的东西各成了什么样。见 chase.ts */
export interface Chase {
  age: number
  /** 黑风的前沿，以及人在里面陷了多少帧 */
  front: number
  caught: number
  /** 跑到头之后过了多少帧，0 是还在跑 */
  over: number
  /** 竹篱什么时候散的，0 是还立着 */
  fences: { x: number; broken: number }[]
  /** 散鸢。没到跟前的不在场上 */
  flocks: Flock[]
  /** 已经放出来的散鸢和俯冲各到第几处 */
  sent: number
  swooped: number
  bells: { x: number; y: number; taken: number }[]
  /** 飞在前头的断线鸢 */
  lead: Enemy
}

/** 一群散鸢，三只一前一后，贴着头顶迎面飞来 */
export interface Flock {
  x: number
  /** 被撞散、打散之后过了多少帧，0 是还飞着 */
  struck: number
}

/** 第四关的五套装备各自记着的事，见 ridge-gear.ts */
export interface Craft {
  /** 沙燕：二段跳之后还没出手；正在使的就是那头一击 */
  hop: 'ready' | 'on' | null
  /** 沙燕：这次离地多闪的那一次用掉没有；这次闪身划过谁了 */
  dashed: boolean
  grazed: Set<number>
  /** 龙鸢：空中普攻打完一轮，还能再来；正打着的是第二轮；这次离地已经来过第二轮 */
  ready: boolean
  encore: boolean
  spent: boolean
  /** 风囊刮的风、竹骨的竹刺各还要歇多久；等着蹿出来、正立着的竹刺 */
  galeRest: number
  spikeRest: number
  spikes: { x: number; age: number }[]
  /** 牵线：跟着的纸鹰，和多久之后再扑 */
  hawk: { x: number; y: number; act: 'perch' | 'dive' | 'back'; t: number; target: number } | null
  hawkRest: number
}

/** 地上的一洼墨。踩进去跑不快，从空中砸下去能把它溅干净 */
export interface Puddle {
  id: number
  x: number
  age: number
  /** 还有多少帧就干了 */
  left: number
}

/** 从墙上淌下来、还没落地的墨 */
export interface Leak {
  x: number
  age: number
}

/** 掉在地上的装备 */
export interface Loot {
  id: number
  item: Item
  x: number
  y: number
  vx: number
  vy: number
  age: number
}

/** 掉在地上、走过去就捡的：回体力的仙桃，回灵力的玉露 */
export interface Treat {
  id: number
  x: number
  y: number
  vy: number
  age: number
  /** 摆在平台上的，落到这么高为止。不写就是落到地上 */
  floor?: number
}

/** 闯关进度 */
export interface LevelRun {
  section: number
  wave: number
  phase: 'travel' | 'fight' | 'ending' | 'won'
  timer: number
  frames: number
  damageTaken: number
  maxCombo: number
  kills: number
  /** 倒下的次数，打到一半自己重来也算 */
  deaths: number
  /** 岔路口选了哪一条。选了就不能反悔，倒下重来也还是这条 */
  route: Route | null
  /** 追逐时已经拿过的风铃，重来时不再给 */
  bells: number[]
  /** 这一段里打倒过的、以及已经给过灵砂和装备的妖怪各有几只。重来时前者清零，后者不清 */
  tally: Partial<Record<EnemyKind, number>>
  paid: Partial<Record<EnemyKind, number>>
  /** 本次得到的灵砂，reward 是其中按评价给的部分 */
  sand: number
  reward: number
  /** 本次靠战绩换来几点技能点 */
  insight: number
}

export const newRun = (phase: LevelRun['phase']): LevelRun => ({
  section: 0, wave: 0, phase, timer: 0, frames: 0, damageTaken: 0, maxCombo: 0, kills: 0, deaths: 0, route: null, bells: [], tally: {}, paid: {}, sand: 0, reward: 0, insight: 0,
})

/** 淬炼出来、还没决定换不换的副属性 */
export interface Trial {
  id: number
  index: number
  extra: [StatId, number]
}

export interface PlayerHit {
  damage: number
  stun: number
  knockX: number
  knockY: number
  root?: number
  /** 被钩住：受伤后很快就能再次被打中 */
  grab?: boolean
  /** 连招里的前几下：没有受伤后的无敌，紧跟着的下一下还能打中 */
  chain?: boolean
}

export type HurtResult = 'hit' | 'dodged' | 'immune'

/** 脱离本体的攻击：分身、天降巨棍、蜃影、照样再使一遍的墨影，和横扫全场的墨龙 */
export interface Entity {
  id: number
  kind: 'clone' | 'pillar' | 'mirage' | 'shade' | 'wyrm'
  x: number
  y: number
  facing: Facing
  /** 负数表示还没登场 */
  age: number
  life: number
  scale: number
  hit: Set<number>
  /** 墨影在重放哪一招，以及对每个目标打了几下 */
  move?: SkillId
  log?: Map<number, { count: number; frame: number }>
}

/** 砚池套装留下的一洼金墨 */
export interface Gilt {
  id: number
  x: number
  age: number
  left: number
}

/** 门神套装的重影：过多少帧，在哪一片再打一下 */
export interface Echo {
  box: Rect
  x: number
  dir: Facing
  wait: number
}

export const PILLAR_FALL = 14
export const BIND_FRAMES = 130
export const DEATH_FRAMES = 130
export const SLOW_FRAMES = 54
export const SHOT_REFLECT_DAMAGE = 32
/** 蜃影停留多久后炸开 */
export const MIRAGE_LIFE = 40
/** 莲灯四件套：灯罩重新撑起需要的帧数 */
export const WARD_FRAMES = setPower.lotus.ward

/** 头一回碰上时要提点的：割线、破囊、挑散架子、打线轴 */
export type Lesson = 'string' | 'bag' | 'frame' | 'spool'

/** aloft 是没有敌人在半空，赶月追不了 */
export type DenyReason = 'mp' | 'fury' | 'cooldown' | 'locked' | 'aloft'

export type GameEvent =
  | { type: 'swing'; move: MoveId }
  | { type: 'hit'; move: MoveId; enemy: number; kind: EnemyKind; x: number; y: number; damage: number; dir: Facing; shake: number; final: boolean; bound: boolean; foe: boolean; armored: boolean; crit: boolean; soak: 'shield' | 'shell' | null; ambush: boolean }
  | { type: 'jump'; air: boolean; x: number; y: number }
  | { type: 'land'; x: number; y: number; speed: number }
  | { type: 'slamLand'; x: number; y: number }
  | { type: 'thrust'; x: number; y: number; dir: Facing; speed: number }
  | { type: 'shock'; x: number; y: number; dir: Facing }
  | { type: 'crater'; x: number; y: number }
  | { type: 'cleave'; x: number; y: number; dir: Facing }
  | { type: 'fumble'; x: number; y: number }
  | { type: 'enemyLand'; x: number; y: number; speed: number }
  | { type: 'cast'; skill: SkillId; x: number; y: number }
  | { type: 'cloneSpawn'; x: number; y: number }
  | { type: 'pillarHit'; x: number; scale: number }
  | { type: 'bound'; x: number; y: number }
  | { type: 'unbound'; x: number; y: number; power: number }
  | { type: 'kill'; kind: EnemyKind; x: number; y: number; xp: number }
  | { type: 'vanish'; kind: EnemyKind; x: number; y: number }
  | { type: 'respawn'; x: number }
  | { type: 'levelUp'; level: number }
  | { type: 'deny'; skill: SkillId; reason: DenyReason }
  | { type: 'alert'; enemy: number; x: number; y: number }
  | { type: 'windup'; enemy: number; attack: AttackId; x: number; y: number }
  | { type: 'foeSwing'; enemy: number; attack: AttackId; x: number; y: number; dir: Facing }
  | { type: 'shoot'; x: number; y: number }
  | { type: 'shotPop'; x: number; y: number }
  | { type: 'reflect'; x: number; y: number; dir: Facing }
  | { type: 'erupt'; x: number }
  | { type: 'quake'; x: number }
  | { type: 'crash'; x: number; dir: Facing }
  | { type: 'dizzy'; enemy: number; x: number; y: number }
  | { type: 'poiseBreak'; x: number; y: number }
  | { type: 'escape'; enemy: number; kind: EnemyKind; from: number; to: number }
  | { type: 'dodge'; x: number; y: number; dir: Facing }
  | { type: 'perfect'; x: number; y: number }
  | { type: 'playerHit'; x: number; y: number; damage: number; dir: Facing }
  | { type: 'rooted'; x: number }
  | { type: 'unrooted'; x: number }
  | { type: 'playerDown'; x: number }
  | { type: 'revive'; x: number }
  | { type: 'retry'; counted: boolean }
  | { type: 'wave'; x: number }
  | { type: 'summon'; kind: EnemyKind; x: number }
  | { type: 'rage'; kind: EnemyKind; x: number; y: number }
  | { type: 'spawn'; x: number; y: number }
  | { type: 'sectionStart'; index: number; title: string; tip: string; boss: EnemyKind | null }
  | { type: 'sectionClear'; index: number }
  | { type: 'bossDown'; kind: EnemyKind; x: number; y: number }
  | { type: 'heal'; x: number; y: number; amount: number }
  | { type: 'dew'; x: number; y: number; amount: number }
  | { type: 'feat'; why: string; points: number }
  | { type: 'won' }
  | { type: 'drop'; x: number; y: number; item: Item }
  | { type: 'loot'; x: number; y: number; item: Item; sand: number }
  | { type: 'snag'; x: number; y: number }
  | { type: 'chime'; x: number }
  | { type: 'dash'; x: number; dir: Facing }
  | { type: 'stab'; x: number }
  | { type: 'block'; enemy: number; x: number; y: number; dir: Facing }
  | { type: 'guardBreak'; x: number; y: number }
  | { type: 'shield'; enemy: number; x: number; y: number }
  | { type: 'shieldBreak'; x: number; y: number }
  | { type: 'blast'; x: number; y: number; hostile: boolean }
  | { type: 'hooked'; x: number }
  | { type: 'choke'; x: number; y: number }
  | { type: 'surge'; from: number; to: number }
  | { type: 'mirage'; xs: number[] }
  | { type: 'dispel'; x: number; y: number }
  | { type: 'veilBreak'; x: number; y: number }
  | { type: 'pry'; x: number; y: number }
  | { type: 'boltWarn'; x: number; rock?: boolean }
  | { type: 'bolt'; x: number; rock?: boolean }
  | { type: 'puddle'; x: number }
  | { type: 'mire'; x: number; first: boolean }
  | { type: 'splash'; x: number }
  | { type: 'leak'; x: number }
  | { type: 'surface'; x: number }
  | { type: 'swatted'; enemy: number; x: number }
  | { type: 'pinch'; enemy: number; what: Booty; x: number; y: number }
  | { type: 'refund'; what: Booty; amount: number; x: number; y: number }
  | { type: 'slip'; x: number; y: number }
  | { type: 'doorSlam'; x: number }
  | { type: 'drift'; x: number; dir: Facing }
  | { type: 'outline'; enemy: number; x: number; y: number; first: boolean }
  | { type: 'mended'; enemy: number; x: number }
  | { type: 'mimic'; enemy: number; move: HeroMove; x: number; y: number; dir: Facing }
  | { type: 'mimicLand'; x: number; y: number }
  | { type: 'baffled'; enemy: number; x: number; y: number }
  | { type: 'stroke'; kind: 'heng' | 'shu'; x: number; to: number }
  | { type: 'dip'; x: number }
  | { type: 'parched'; x: number; y: number }
  | { type: 'spit'; x: number; y: number }
  | { type: 'sketch'; x: number; y: number }
  | { type: 'sketched'; x: number; y: number }
  | { type: 'ring'; x: number; y: number }
  | { type: 'crosseyed'; x: number; y: number; damage: number }
  | { type: 'awaken'; x: number; y: number }
  | { type: 'swoop'; x: number; dir: Facing; high: boolean }
  | { type: 'gild'; x: number }
  | { type: 'doorEcho'; x: number; dir: Facing }
  | { type: 'shade'; move: SkillId; x: number; y: number; dir: Facing }
  | { type: 'wyrm'; x: number; dir: Facing }
  | { type: 'sand'; x: number; y: number; amount: number }
  | { type: 'ward'; x: number; y: number }
  | { type: 'wardBreak'; x: number; y: number }
  | { type: 'tug'; from: number; to: number; y: number }
  | { type: 'transform'; kind: FormKind; x: number; y: number }
  | { type: 'formEnd'; kind: FormKind; reason: FormEnd; x: number; y: number }
  | { type: 'formDeny'; reason: 'fury' | 'dodge' | 'skill' | 'cooldown' }
  /** 还没学会这种变身；图谱上收服够了，学会了 */
  | { type: 'formLocked'; kind: FormKind }
  | { type: 'formLearn'; kind: FormKind }
  /** 沙燕拍一下翅膀，还剩几下 */
  | { type: 'flap'; x: number; y: number; left: number }
  | { type: 'reveal'; x: number; y: number; ambush: boolean }
  | { type: 'skinHit'; x: number; y: number; damage: number; dir: Facing; heavy: boolean }
  | { type: 'stomp'; x: number; y: number; reach: number }
  | { type: 'floor'; depth: number }
  | { type: 'floorClear'; depth: number; sand: number; first: boolean }
  | { type: 'offer' }
  | { type: 'exits' }
  | { type: 'sink'; x: number }
  | { type: 'climb'; x: number }
  | { type: 'diveOver'; safe: boolean }
  | { type: 'undying'; x: number; y: number }
  | { type: 'nova'; boon: BoonId; x: number; y: number; reach: number }
  | { type: 'burn'; x: number; y: number; damage: number }
  | { type: 'ignite'; x: number; y: number }
  | { type: 'reap'; x: number; y: number }
  | { type: 'echo'; skill: SkillId }
  | { type: 'feint'; x: number; y: number }
  /** sudden 是没有预告、直接吹起来的，风囊鼬吹的就是 */
  | { type: 'gust'; dir: Facing; first: boolean; sudden: boolean }
  | { type: 'gustBlow'; dir: Facing }
  | { type: 'lend'; x: number; y: number; dir: Facing }
  | { type: 'ventNear'; x: number }
  | { type: 'ride'; x: number; y: number }
  | { type: 'bagBurst'; enemy: number; x: number; y: number; dir: Facing }
  | { type: 'bowled'; x: number; y: number; dir: Facing }
  | { type: 'cut'; x: number; y: number }
  | { type: 'hawkLost'; x: number; y: number; dir: Facing }
  | { type: 'hawkMade'; x: number; y: number }
  | { type: 'hawkLand'; x: number; y: number }
  | { type: 'stake'; x: number }
  | { type: 'splay'; x: number; y: number }
  | { type: 'planted'; x: number; y: number }
  | { type: 'shed'; x: number; y: number }
  | { type: 'scrape'; x: number; dir: Facing }
  | { type: 'spoolStuck'; x: number; dir: Facing }
  | { type: 'spoolBack'; x: number; to: number }
  /** 拽住了线轴，to 是它要摔在哪 */
  | { type: 'caught'; x: number; y: number; dir: Facing; to: number }
  | { type: 'felled'; x: number }
  | { type: 'soaring'; x: number }
  /** 拔河拽下一把，k 是离拽到地上还差多少，1 是到了 */
  | { type: 'heaved'; x: number; y: number; k: number }
  | { type: 'reeled'; x: number; y: number; damage: number }
  | { type: 'slipped'; x: number; y: number }
  | { type: 'rowWarn'; x: number }
  | { type: 'rowDive'; x: number }
  | { type: 'fled'; x: number; y: number }
  | { type: 'graze'; x: number; y: number; dir: Facing }
  | { type: 'squall'; x: number; y: number; dir: Facing }
  | { type: 'spikes'; x: number; reach: number }
  | { type: 'petDive'; x: number; y: number }
  | { type: 'petHit'; x: number; y: number }
  | { type: 'whirlUp'; x: number; y: number; reach: number }
  | { type: 'hint'; what: Lesson }
  /** 第一段清完，两块路牌亮起来；选定了一条；黑场之后到了另一块地界 */
  | { type: 'fork'; x: number }
  | { type: 'route'; route: Route; x: number }
  | { type: 'crossed'; x: number }
  /** 追逐：黑风压过来、撞上竹篱、竹篱散了、散鸢飞来、拿到风铃、断线鸢回头、陷在黑风里、跑出来了 */
  | { type: 'chaseStart'; x: number }
  | { type: 'trip'; x: number }
  | { type: 'fenceBreak'; x: number; dir: Facing }
  | { type: 'flock'; x: number }
  | { type: 'flockHit'; x: number; y: number }
  | { type: 'windBell'; x: number; y: number; left: number }
  | { type: 'engulfed'; x: number }
  | { type: 'chaseOver'; x: number }

export interface Combo {
  hits: number
  damage: number
  /** 剩余多少帧没打中就断连击 */
  linger: number
}

export const STAGE_WIDTH = dojo.width
export const GROUND_Y = 0
/** 石碑：不挡玩家，但蛮冲的苔石魈会一头撞上去 */
export const STELES = dojo.steles
export const EDGE = 40
export const RESPAWN_FRAMES = 170
/** 跳进洞口或攀上绳子，到画面全黑的帧数 */
export const SINK_FRAMES = 38
export const isDead = (e: Enemy) => e.state === 'dead'
/** 墨蝌蚪正潜在地下，只露出一个墨包 */
export const isSunk = (e: Enemy) => e.act === 'lurk' && e.actFrame > e.windup && e.actFrame <= e.windup + LURK_CREEP + LURK_LOCK
/** 墨包已经停住，马上要蹿出来 */
export const isBrewing = (e: Enemy) => isSunk(e) && e.actFrame > e.windup + LURK_CREEP
/** 门神倒成了地上一圈白描轮廓 */
export const isFlat = (e: Enemy) => e.state === 'flat'
/** 秃笔翁正跃在墙前画龙 */
export const isPainting = (e: Enemy) => e.act === 'dragon' && e.actFrame <= e.windup
/** 断线鸢冲进了云里 */
export const isSoaring = (e: Enemy) => e.act === 'soar' && e.y < -260
/** 已消散、刚起身、潜在地下、只剩轮廓、正跃在墙前画龙、冲进云里、正在飞走、在前头领路的打不到 */
export const untouchable = (e: Enemy) => isDead(e) || e.safe > 0 || isSunk(e) || isFlat(e) || isPainting(e) || isSoaring(e) || e.away > 0 || !!e.kite?.lead
export const grown = (b: Rect, k: number): Rect => (k === 1 ? b : { x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k })
export const hurtbox = (e: Enemy) => placeBox(grown(enemyDefs[e.kind].body, e.size), e.x, e.y, 1)
