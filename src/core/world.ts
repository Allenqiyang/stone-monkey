import { clamGates, counter, daze, interrupt, isExposed, isShut, rally, rise, stepAi } from './ai'
import { dice, floorAt, floorSand, forecast, isBossFloor, LOSS, milestone, openingPicks, rerollCost, type Dive } from './abyss'
import { attacks, BLAST_RADIUS, BOLT_HALF, BOLT_LOCK, BOLT_WARN, GULP_REACH, SHIELD_HP, VEIL_FRAMES, type AttackId } from './attacks'
import { rollOffer, type BoonId } from './boons'
import { AMBUSH, FORM_FURY, FORM_INTRO, FORM_VEIL, formDefs, type Form, type FormEnd, type FormKind } from './forms'
import { enemyDefs, spawnEnemy, type Enemy, type EnemyKind, type Spawn } from './enemies'
import { approach, clamp, overlaps, placeBox, type Facing, type Rect } from './geometry'
import { InputBuffer, type InputFrame } from './input'
import {
  ascendCost, ascended, BAG_SIZE, blessed, bounty, canAscend, drops, enhanceCost, forge, newBag, noStats, plusCap, refineCost, refineRoll, rollRarity, sandValue, setCounts, totalStats,
  type Bag, type Item, type SetCounts, type Slot, type StatId, type Stats,
} from './gear'
import { cloneMoves, isActive, isFormMove, lightChain, THRUST_DRAG, totalFrames, type HitSpec, type MoveDef, type MoveId } from './moves'
import {
  freeRank, MAX_FURY, MAX_MP, maxHp, newHero, rankPower, skillIds, skills, upgradeBlock, xpToNext, type Hero, type SkillId,
} from './skills'
import { dojo, gradeRun, STATION_REACH, type Section, type StageDef, type Station } from './stage'
import { cloneTuning, jumpPhysics, type Tuning } from './tuning'

export { overlaps, placeBox }
export type { Facing, Rect }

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
  /** 本次闪身是否已触发过看破 */
  perfected: boolean
  /** 倒下后到复活的剩余帧 */
  dead: number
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

/** 回复体力的山桃 */
export interface Peach {
  id: number
  x: number
  y: number
  vy: number
  age: number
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
  deaths: number
  /** 本次得到的灵砂，reward 是其中按评价给的部分 */
  sand: number
  reward: number
}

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
}

export type HurtResult = 'hit' | 'dodged' | 'immune'

/** 脱离本体的攻击：分身、天降巨棍和蜃影 */
export interface Entity {
  id: number
  kind: 'clone' | 'pillar' | 'mirage'
  x: number
  y: number
  facing: Facing
  /** 负数表示还没登场 */
  age: number
  life: number
  scale: number
  hit: Set<number>
}

export const PILLAR_FALL = 14
export const BIND_FRAMES = 130
export const DEATH_FRAMES = 130
export const SLOW_FRAMES = 54
export const SHOT_REFLECT_DAMAGE = 32
/** 蜃影停留多久后炸开 */
export const MIRAGE_LIFE = 40
/** 莲灯四件套：灯罩重新撑起需要的帧数 */
export const WARD_FRAMES = 540
const SHOT_LIFE = 190
const SHOT_SIZE = 13

export type DenyReason = 'mp' | 'fury' | 'cooldown' | 'locked'

export type GameEvent =
  | { type: 'swing'; move: MoveId }
  | { type: 'hit'; move: MoveId; enemy: number; kind: EnemyKind; x: number; y: number; damage: number; dir: Facing; shake: number; final: boolean; bound: boolean; foe: boolean; armored: boolean; crit: boolean; soak: 'shield' | 'shell' | null; ambush: boolean }
  | { type: 'jump'; air: boolean; x: number; y: number }
  | { type: 'land'; x: number; y: number; speed: number }
  | { type: 'slamLand'; x: number; y: number }
  | { type: 'thrust'; x: number; y: number; dir: Facing; speed: number }
  | { type: 'shock'; x: number; y: number; dir: Facing }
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
  | { type: 'wave'; x: number }
  | { type: 'summon'; kind: EnemyKind; x: number }
  | { type: 'rage'; kind: EnemyKind; x: number; y: number }
  | { type: 'spawn'; x: number; y: number }
  | { type: 'sectionStart'; index: number; title: string; tip: string; boss: EnemyKind | null }
  | { type: 'sectionClear'; index: number }
  | { type: 'bossDown'; kind: EnemyKind; x: number; y: number }
  | { type: 'heal'; x: number; y: number; amount: number }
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
  | { type: 'sand'; x: number; y: number; amount: number }
  | { type: 'ward'; x: number; y: number }
  | { type: 'wardBreak'; x: number; y: number }
  | { type: 'tug'; from: number; to: number; y: number }
  | { type: 'transform'; kind: FormKind; x: number; y: number }
  | { type: 'formEnd'; kind: FormKind; reason: FormEnd; x: number; y: number }
  | { type: 'formDeny'; reason: 'fury' | 'dodge' | 'skill' | 'cooldown' }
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
const EDGE = 40
const RESPAWN_FRAMES = 170
/** 走进区域多深才会触发锁屏 */
const TRIGGER_DEPTH = 230
const PEACH_HEAL = 0.4
/** 老蜃醒来后，这段时间里韧性掉得很慢 */
const STEADY_FRAMES = 260
/** 菇林四件套：看破后的增伤持续帧 */
const EDGE_FRAMES = 240

// ---- 无底洞 ----
/** 从多高的地方掉进石室 */
const FALL_FROM = -560
const FLOOR_HEAL = 0.08
const BOSS_HEAL = 0.3
/** 洞里小怪多：经验减半，收服和升级时回复的体力也少 */
const DEEP_XP = 0.5
const KILL_HEAL = 0.02
const LEVEL_HEAL = 0.15
/** 不挑机缘，歇一口气回复的体力 */
const BREATH = 0.35
/** 灼烧的总帧数和每跳间隔 */
const BURN_FRAMES = 150
const BURN_GAP = 25
/** 回马枪：闪身之后多久内出棍有效 */
const FEINT_FRAMES = 90
const GIANT = 1.28

/** 变身苔石魈后蛮冲的速度 */
const RUSH_SPEED = 10.5

const lerpTo = (a: number, b: number, t: number) => a + (b - a) * t
/** 跳进洞口或攀上绳子，到画面全黑的帧数 */
export const SINK_FRAMES = 38

const isDead = (e: Enemy) => e.state === 'dead'
/** 已消散或刚起身的小怪打不到 */
const untouchable = (e: Enemy) => isDead(e) || e.safe > 0
/** 这些招式全程自己控制高度，不受重力影响 */
const steersItself = (e: Enemy) => e.act === 'drop' || e.act === 'dive'
/** 蓑衣鹭架不住的重招 */
const isHeavy = (move: MoveId, final: boolean) => move in skills || isFormMove(move) || move === 'light5' || move === 'thrust' || move === 'slam' || (move === 'air3' && final)

const grown = (b: Rect, k: number): Rect => (k === 1 ? b : { x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k })

export const hurtbox = (e: Enemy) => placeBox(grown(enemyDefs[e.kind].body, e.size), e.x, e.y, 1)

export class World {
  tuning: Tuning
  moves: Record<MoveId, MoveDef>
  hero: Hero = newHero()
  player!: Player
  enemies: Enemy[] = []
  entities: Entity[] = []
  shots: Shot[] = []
  /** 一还三多出来的几发，等这一轮飞行物结算完再加进去 */
  private extraShots: Shot[] = []
  bolts: Bolt[] = []
  peaches: Peach[] = []
  loot: Loot[] = []
  bag: Bag = newBag()
  trial: Trial | null = null
  /** 由身上装备算出的属性和套装件数，换装时重算 */
  stats: Stats = noStats()
  sets: SetCounts = setCounts({})
  /** 看破增伤的剩余帧 */
  edge = 0
  /** 莲灯四件套：身上是否撑着灯罩 */
  ward = false
  private wardClock = 0
  /** 距离上一道落雷的帧数 */
  private stormClock = 0
  /** 掉落和会心单独用一套随机数，不影响小怪行为 */
  luck = 20261228
  stage: StageDef
  /** 闯关进度，练武场里为空 */
  run: LevelRun | null = null
  /** 正在下无底洞时才有 */
  dive: Dive | null = null
  /** 七十二变：正变成什么 */
  form: Form | null = null
  /** 回马枪：还剩多少帧能触发，以及当前这一招是否已经带上 */
  feint = 0
  private feinted = false
  combo!: Combo
  frame = 0
  events: GameEvent[] = []
  /** 练习开关：技能不耗资源、没有冷却 */
  freeCast = false
  /** 小怪是否会主动进攻 */
  aggro = true
  /** 练习开关：受击但不掉体力 */
  immortal = false
  /** 看破后的子弹时间：小怪和鬼火变慢，玩家不受影响 */
  slow = 0
  private seed = 20261228
  private buffer = new InputBuffer()
  private lastTap: { dir: Facing; frame: number } | null = null
  /** 当前招式对每个目标的命中次数，以及上次命中的招式帧 */
  private hitLog = new Map<number, { count: number; frame: number }>()
  private nextId = 1

  constructor(tuning: Tuning = cloneTuning(), moves: Record<MoveId, MoveDef> = cloneMoves(), spawns: Spawn[] = dojo.spawns) {
    this.tuning = tuning
    this.moves = moves
    this.stage = { ...dojo, spawns }
    this.reset()
  }

  /** 进入一个场地。有分段的场地按闯关流程推进 */
  enterStage(stage: StageDef) {
    this.dive = null
    this.stage = stage
    this.run = stage.sections.length
      ? { section: 0, wave: 0, phase: 'travel', timer: 0, frames: 0, damageTaken: 0, maxCombo: 0, kills: 0, deaths: 0, sand: 0, reward: 0 }
      : null
    this.reset()
  }

  get section(): Section | null {
    return this.run ? (this.stage.sections[this.run.section] ?? null) : null
  }

  /** 正站在哪样东西跟前。无底洞里要清完这一层，洞口和绳子才会出现 */
  get station(): Station | null {
    const { x } = this.player
    if (this.dive && this.dive.phase !== 'rest') return null
    const near = (this.stage.stations ?? []).filter((s) => Math.abs(s.x - x) < STATION_REACH)
    return near.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0] ?? null
  }

  /** 场上的 Boss，不含蜃景里的幻身 */
  get boss(): Enemy | null {
    return this.enemies.find((e) => enemyDefs[e.kind].boss && !e.phantom && !isDead(e)) ?? null
  }

  /** 是否处于锁屏战斗中 */
  get locked() {
    return !!this.dive || this.run?.phase === 'fight' || this.run?.phase === 'ending'
  }

  get minX() {
    return (this.locked && this.section ? this.section.left : 0) + EDGE
  }

  get maxX() {
    return (this.locked && this.section ? this.section.right : this.stage.width) - EDGE
  }

  /** 重置站位和小怪，保留等级与技能。闯关时回到当前段落的入口 */
  reset() {
    const { run } = this
    if (run && run.phase !== 'won') {
      run.phase = 'travel'
      run.wave = 0
      run.timer = 0
    }
    this.player = {
      x: this.section ? Math.max(this.stage.start, this.section.left - 60) : this.stage.start, y: GROUND_Y, vx: 0, vy: 0, facing: 1, grounded: true, running: false,
      move: null, moveFrame: 0, hasHit: false, hitstop: 0,
      airJumpsLeft: this.airJumps, coyote: 0, jumpRising: false, airChainUsed: false,
      hp: this.maxHp, hurt: 0, invuln: 0, rooted: 0,
      dodge: 0, dodgeDir: 1, dodgeCooldown: 0, airDodged: false, perfected: false, dead: 0,
    }
    this.peaches = []
    this.loot = []
    this.edge = 0
    this.enemies = this.stage.spawns.map((s) => spawnEnemy(this.nextId++, s))
    this.entities = []
    this.shots = []
    this.bolts = []
    this.stormClock = 0
    this.ward = false
    this.wardClock = 0
    this.slow = 0
    this.feint = 0
    this.feinted = false
    this.form = null
    this.combo = { hits: 0, damage: 0, linger: 0 }
    this.hero.mp = MAX_MP
    this.hero.fury = 0
    for (const id of skillIds) this.hero.cooldowns[id] = 0
    this.buffer.clear()
    this.hitLog.clear()
    this.lastTap = null
    this.events = []
  }

  get playerHitbox(): Rect | null {
    const p = this.player
    if (!p.move) return null
    const def = this.moves[p.move]
    if (!def.hits || !isActive(def, p.moveFrame)) return null
    const box = placeBox(grown(def.hitbox, this.bulk), p.x, p.y, p.facing)
    const wide = (p.move === 'whirl' && this.hero.ranks.whirl >= 3 ? 1.3 : 1) * this.reach
    if (wide === 1) return box
    // 如意随心：只朝棍子伸出去的方向变长；风火棍前后都长
    const extra = box.w * (wide - 1)
    return { x: box.x - (p.move === 'whirl' ? extra / 2 : p.facing > 0 ? 0 : extra), y: box.y - box.h * (this.reach - 1) * 0.5, w: box.w + extra, h: box.h * (1 + (this.reach - 1) * 0.5) }
  }

  get playerHurtbox(): Rect {
    const p = this.player
    if (this.form) return placeBox(grown(formDefs[this.form.kind].body, this.bulk), p.x, p.y, 1)
    const k = 1 + (this.bulk - 1) * 0.8
    return { x: p.x - 16 * k, y: p.y - 76 * k, w: 32 * k, h: 76 * k }
  }

  /** 这一趟无底洞里，某种机缘有几重 */
  boon(id: BoonId) {
    return this.dive?.boons[id] ?? 0
  }

  /** 金箍棒变长的倍率，画面也用它 */
  get reach() {
    return this.form ? 1 : 1 + this.boon('long') * 0.24
  }

  /** 法天象地后的体型 */
  get bulk() {
    return this.boon('giant') ? GIANT : 1
  }

  private get airJumps() {
    return this.form ? 0 : this.tuning.jump.airJumps + this.boon('leap')
  }

  emit(event: GameEvent) {
    this.events.push(event)
  }

  get maxHp() {
    return Math.round((maxHp(this.hero.level) + this.stats.hp) * (1 + this.boon('life') * 0.25))
  }

  private lucky() {
    this.luck = (this.luck * 1664525 + 1013904223) >>> 0
    return this.luck / 4294967296
  }

  /** 可复现的随机数，保证同样的操作得到同样的结果 */
  random() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  /** 推进一个逻辑帧 */
  step(input: InputFrame) {
    this.frame++
    this.events = []
    // 命中停顿期间也收输入，否则停顿时按的键会丢
    this.buffer.push(input)
    this.trackDoubleTap(input)
    this.stepResources()
    this.struggle(input)

    if (this.player.hitstop > 0) this.player.hitstop--
    else if (this.dive && ['sink', 'climb', 'done'].includes(this.dive.phase)) this.buffer.clear()
    else {
      this.stepPlayer(input)
      this.buffer.tick()
    }

    // 子弹时间里小怪每 3 帧才动 1 帧
    if (this.slow > 0) this.slow--
    const foesMove = this.slow === 0 || this.frame % 3 === 0
    for (const e of this.enemies) {
      if (e.hitstop > 0) e.hitstop--
      else if (foesMove) this.stepEnemy(e)
    }
    if (foesMove) this.separate()

    this.resolveMelee()
    this.stepShots(foesMove)
    if (foesMove) this.stepStorm()
    this.stepEntities()
    this.stepBurn()
    this.stepPeaches()
    this.stepLoot()
    this.stepRun()
    if (this.combo.linger > 0 && --this.combo.linger === 0) this.combo = { hits: 0, damage: 0, linger: 0 }
  }

  // ---------- 成长与技能 ----------

  upgradeSkill(id: SkillId): boolean {
    if (upgradeBlock(this.hero, id)) return false
    this.hero.points--
    this.hero.ranks[id]++
    return true
  }

  /** 散功重修：技能退回初始，按等级返还全部技能点 */
  resetSkills() {
    for (const id of skillIds) this.hero.ranks[id] = freeRank(id)
    this.hero.points = this.hero.level - 1
  }

  // ---------- 装备 ----------

  /** 换上存档或新的行囊 */
  useBag(bag: Bag) {
    this.bag = bag
    this.refit()
  }

  private refit() {
    this.stats = totalStats(this.bag.worn)
    this.sets = setCounts(this.bag.worn)
    this.player.hp = Math.min(this.player.hp, this.maxHp)
  }

  equip(id: number): boolean {
    const { items, worn } = this.bag
    const i = items.findIndex((n) => n.id === id)
    if (i < 0) return false
    const item = items[i]
    const old = worn[item.slot]
    // 换下来的放回原来那一格
    if (old) items[i] = old
    else items.splice(i, 1)
    worn[item.slot] = item
    this.refit()
    return true
  }

  unequip(slot: Slot): boolean {
    const { items, worn } = this.bag
    const item = worn[slot]
    if (!item || items.length >= BAG_SIZE) return false
    delete worn[slot]
    items.push(item)
    this.refit()
    return true
  }

  /** 行囊里和身上的装备都找得到 */
  itemOf(id: number): Item | null {
    return [...this.bag.items, ...Object.values(this.bag.worn)].find((n) => n?.id === id) ?? null
  }

  /** 熔成灵砂。穿在身上的要先卸下，上了锁的不熔 */
  smelt(id: number): number {
    const { items } = this.bag
    const i = items.findIndex((n) => n.id === id)
    if (i < 0 || items[i].locked) return 0
    const [item] = items.splice(i, 1)
    const sand = sandValue(item)
    this.bag.sand += sand
    if (this.trial?.id === id) this.trial = null
    return sand
  }

  toggleLock(id: number): boolean {
    const item = this.itemOf(id)
    if (!item) return false
    item.locked = !item.locked
    return true
  }

  private pay(cost: number): boolean {
    if (this.bag.sand < cost) return false
    this.bag.sand -= cost
    return true
  }

  /** 锻打：提升主属性，上限由品质决定 */
  enhance(id: number): boolean {
    const item = this.itemOf(id)
    if (!item || item.plus >= plusCap(item) || !this.pay(enhanceCost(item))) return false
    item.plus++
    this.refit()
    return true
  }

  /** 淬炼：重抽一条副属性，先放在一边等玩家拿主意 */
  refine(id: number, index: number): boolean {
    const item = this.itemOf(id)
    if (!item?.extra[index] || !this.pay(refineCost(item))) return false
    this.trial = { id, index, extra: refineRoll(item, index, () => this.lucky()) }
    return true
  }

  /** 淬炼的结果换上，或者作罢保留原来的 */
  settle(accept: boolean): boolean {
    const { trial } = this
    this.trial = null
    const item = trial && this.itemOf(trial.id)
    if (!item || !accept) return false
    item.extra[trial.index] = trial.extra
    this.refit()
    return true
  }

  /** 升品：锻到顶之后再往上走一档 */
  ascend(id: number): boolean {
    const item = this.itemOf(id)
    if (!item || !canAscend(item) || !this.pay(ascendCost(item))) return false
    Object.assign(item, ascended(item, this.hero.level, () => this.lucky()))
    if (this.trial?.id === id) this.trial = null
    this.refit()
    return true
  }

  private gainSand(amount: number, x: number, y: number) {
    if (!this.run || amount <= 0) return
    // 无底洞里的灵砂先背在身上，活着上去才算数
    if (this.dive) this.dive.haul += amount
    else this.bag.sand += amount
    this.run.sand += amount
    this.events.push({ type: 'sand', x, y, amount })
  }

  private dropLoot(e: Enemy) {
    const rule = drops[e.kind]
    if (!rule) return
    // 练武场小怪会无限重生，掉落减半
    // 无底洞里一层接一层，也少掉些；妖将必掉
    const chance = this.dive ? 0.36 * (1 + this.boon('greed') * 0.3) : this.run ? 1 : 0.5
    if (!e.elite && this.lucky() > (enemyDefs[e.kind].boss ? 1 : rule.chance * chance)) return
    for (let i = 0; i < rule.count; i++) {
      const rarity = rollRarity(blessed(rule.weights, (this.stage.fortune ?? 0) + (e.elite ? 0.8 : 0)), this.lucky())
      const item = forge(this.bag.nextId++, rule.theme, rarity, this.hero.level, () => this.lucky())
      this.loot.push({ id: item.id, item, x: e.x, y: e.y - 40, vx: (i - (rule.count - 1) / 2) * 3 + (this.lucky() - 0.5) * 2, vy: -7 - this.lucky() * 2, age: 0 })
      this.events.push({ type: 'drop', x: e.x, y: e.y - 40, item })
    }
  }

  private stepLoot() {
    const p = this.player
    // 通关收尾时，地上的装备全部飞向玩家，不会漏捡
    const pull = this.run?.phase === 'ending' ? Infinity : 150
    this.loot = this.loot.filter((n) => {
      n.age++
      const dx = p.x - n.x
      const dy = p.y - 40 - n.y
      if (n.age > 34 && p.dead === 0 && Math.hypot(dx, dy) < pull) {
        const speed = Math.min(16, 3 + (n.age - 34) * 0.4) / Math.max(1, Math.hypot(dx, dy))
        n.x += dx * speed
        n.y += dy * speed
        if (Math.hypot(p.x - n.x, p.y - 40 - n.y) > 30) return true
        this.pickUp(n)
        return false
      }
      n.x = clamp(n.x + n.vx, this.minX, this.maxX)
      n.vx *= 0.96
      n.vy = Math.min(n.vy + 0.45, 10)
      n.y = Math.min(GROUND_Y - 12, n.y + n.vy)
      return true
    })
  }

  private pickUp(n: Loot) {
    let sand = 0
    if (this.bag.items.length < BAG_SIZE) this.bag.items.push(n.item)
    else {
      // 行囊满了就地熔成灵砂
      sand = sandValue(n.item)
      if (this.dive) this.dive.haul += sand
      else this.bag.sand += sand
    }
    this.events.push({ type: 'loot', x: n.x, y: n.y, item: n.item, sand })
  }

  gainXp(xp: number) {
    const h = this.hero
    h.xp += xp
    while (h.xp >= xpToNext(h.level)) {
      h.xp -= xpToNext(h.level)
      h.level++
      h.points++
      h.mp = MAX_MP
      if (this.dive) this.mend(this.maxHp * LEVEL_HEAL)
      else this.player.hp = this.maxHp
      this.events.push({ type: 'levelUp', level: h.level })
    }
  }

  private stepResources() {
    const h = this.hero
    h.mp = Math.min(MAX_MP, h.mp + this.tuning.skill.mpRegen * (1 + this.stats.spirit + this.boon('pill') * 0.5))
    if (this.edge > 0) this.edge--
    if (this.feint > 0) this.feint--
    this.stepForm()
    if (this.sets.lotus >= 4 && !this.ward && this.player.dead === 0 && ++this.wardClock >= WARD_FRAMES) {
      this.ward = true
      this.events.push({ type: 'ward', x: this.player.x, y: this.player.y })
    }
    for (const id of skillIds) if (h.cooldowns[id] > 0) h.cooldowns[id]--
  }

  castBlock(id: SkillId): DenyReason | null {
    const h = this.hero
    if (h.ranks[id] === 0) return 'locked'
    if (this.freeCast) return null
    if (h.cooldowns[id] > 0) return 'cooldown'
    if (h.fury < this.furyOf(id)) return 'fury'
    return h.mp < this.mpOf(id) ? 'mp' : null
  }

  private mpOf(id: SkillId) {
    return skills[id].mp * this.tuning.skill.costScale * [1, 0.7, 0.5][this.boon('pill')]
  }

  furyOf(id: SkillId) {
    return skills[id].fury * (this.boon('ease') ? 0.65 : 1)
  }

  cooldownOf(id: SkillId) {
    const short = id === 'cloud' && this.hero.ranks.cloud >= 3 ? 0.6 : 1
    return Math.round(skills[id].cooldown * short * this.tuning.skill.cooldownScale * (1 - this.stats.haste))
  }

  private trySkills(dir: number): boolean {
    const p = this.player
    const def = p.move ? this.moves[p.move] : null
    for (const id of skillIds) {
      if (!this.buffer.has(id, this.tuning.combat.bufferFrames)) continue
      if (!p.grounded && !skills[id].air) continue
      const block = this.castBlock(id)
      if (block) {
        this.buffer.consume(id)
        this.events.push({ type: 'deny', skill: id, reason: block })
        continue
      }
      // 普攻打中后随时能接技能，技能之间要等到取消帧
      const fromLight = p.move !== null && !(p.move in skills) && p.hasHit
      if (def && !fromLight && p.moveFrame < def.cancelFrom) continue
      this.buffer.consume(id)
      if (!this.freeCast) {
        this.hero.mp -= this.mpOf(id)
        this.hero.fury -= this.furyOf(id)
        this.hero.cooldowns[id] = this.cooldownOf(id)
        if (this.boon('echo') && this.lucky() < [0, 0.25, 0.45][this.boon('echo')]) {
          this.hero.cooldowns[id] = 0
          this.events.push({ type: 'echo', skill: id })
        }
      }
      // 筋斗云能挣脱缠绕
      if (id === 'cloud') this.unroot()
      this.startMove(id, dir)
      if (id === 'cloud' && this.sets.clam >= 4) this.addEntity('mirage', p.x, p.y, 0, MIRAGE_LIFE, 1)
      if (id === 'launcher') this.tug()
      if (this.boon('hair')) for (let i = 0; i <= this.boon('hair'); i++) this.addEntity('clone', p.x - p.facing * (30 + i * 18), p.y, -6 - i * 6, 52, 1)
      this.events.push({ type: 'cast', skill: id, x: p.x, y: p.y })
      return true
    }
    return false
  }

  /** 技能本体之外的效果，在指定帧触发 */
  private fireSkill() {
    const p = this.player
    const ranks = this.hero.ranks
    if (!p.move) return
    const at = this.moves[p.move].startup + 1
    if (p.move === 'whirl' && this.boon('embers') && p.moveFrame >= at && p.moveFrame < at + this.moves.whirl.active && (p.moveFrame - at) % 11 === 0) this.fling()
    if (p.moveFrame !== at) return
    if (p.move === 'stone3') this.stomp(215, 42)
    if (p.move === 'thrust') this.events.push({ type: 'thrust', x: p.x, y: p.y, dir: p.facing, speed: Math.abs(p.vx) })

    if (p.move === 'clones') {
      const count = (ranks.clones >= 5 ? 7 : ranks.clones >= 3 ? 5 : 3) + (this.sets.clam >= 4 ? 2 : 0)
      for (let i = 0; i < count; i++) {
        this.addEntity('clone', p.x - p.facing * (26 + (i % 3) * 20), p.y, -1 - i * 5, 52, 1)
      }
    } else if (p.move === 'bind') {
      const area = placeBox(this.moves.bind.hitbox, p.x, p.y, p.facing)
      const base = Math.round(BIND_FRAMES * (ranks.bind >= 3 ? 1.4 : 1) * (this.sets.vine >= 2 ? 1.3 : 1))
      for (const e of this.enemies) {
        if (untouchable(e) || e.dying || !overlaps(area, hurtbox(e))) continue
        if (e.phantom) {
          this.dispel(e)
          continue
        }
        if (e.veil > 0) this.breakVeil(e)
        e.bound = enemyDefs[e.kind].boss ? Math.round(base / 2) : base
        interrupt(e, 40)
        e.storedX = e.storedY = 0
        this.events.push({ type: 'bound', x: e.x, y: e.y })
      }
    } else if (p.move === 'pillar') {
      const scale = ranks.pillar >= 3 ? 1.3 : 1
      this.addEntity('pillar', p.x + p.facing * 150, GROUND_Y, 0, 58, scale)
      if (ranks.pillar >= 5) this.addEntity('pillar', p.x + p.facing * 330, GROUND_Y, -14, 58, scale)
    } else if ((p.move === 'launcher' && ranks.launcher >= 5) || p.move === 'light5') {
      this.shock(p.x + p.facing * 90, p.facing, p.move)
      if (p.move === 'light5') {
        this.ember()
        this.callThunder()
      }
    }
  }

  /** 火尖轮：风火棍转动时朝附近的敌人甩出火团 */
  private fling() {
    const p = this.player
    const near = this.enemies.filter((e) => !untouchable(e) && !e.dying && Math.abs(e.x - p.x) < 520)
    const target = near.length > 0 ? near[Math.floor(this.lucky() * near.length)] : null
    const dx = target ? target.x - p.x : (this.lucky() < 0.5 ? -1 : 1) * 100
    const dy = target ? target.y - 44 - (p.y - 46) : -20
    const len = Math.max(1, Math.hypot(dx, dy))
    this.shots.push({
      id: this.nextId++, owner: -1, act: 'orb', x: p.x, y: p.y - 46, vx: (dx / len) * 10, vy: (dy / len) * 10, lob: false, wave: false, reflected: true, power: 0.5 * (1 + (this.boon('embers') - 1) * 0.8) * rankPower(this.hero.ranks.whirl), age: 0,
    })
  }

  /** 引雷诀：第五棍落下时，劈中身前最近的敌人 */
  private callThunder() {
    const n = this.boon('thunder')
    const p = this.player
    const target = n > 0 && this.enemies
      .filter((e) => !untouchable(e) && !e.dying && !e.phantom && (e.x - p.x) * p.facing > -60 && Math.abs(e.x - p.x) < 360)
      .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]
    if (!target) return
    this.events.push({ type: 'bolt', x: target.x })
    const area: Rect = { x: target.x - BOLT_HALF, y: -600, w: BOLT_HALF * 2, h: 606 }
    this.sweep(area, target.x, { damage: 70 * (1 + (n - 1) * 0.6), knockY: -8 }, 'light5')
  }

  /** 一片范围里的敌人都挨一下，朝两边震开 */
  private sweep(area: Rect, x: number, hit: { damage: number; knockX?: number; knockY?: number }, move: MoveId) {
    const { damage, knockX = 4, knockY = -9 } = hit
    for (const e of [...this.enemies]) {
      if (untouchable(e) || e.dying || !overlaps(area, hurtbox(e))) continue
      this.applyHit(e, { damage, hitstop: 5, hitstun: 42, knockX, knockY, airKnockX: knockX, airKnockY: -7, shake: 5 }, e.x >= x ? 1 : -1, move, area, true)
    }
  }

  /** 机缘带来的一圈气劲，以玩家为中心 */
  private nova(boon: BoonId, reach: number, hit: { damage: number; knockX?: number; knockY?: number }, low = false) {
    const p = this.player
    this.events.push({ type: 'nova', boon, x: p.x, y: p.y, reach })
    this.sweep({ x: p.x - reach, y: p.y - (low ? 50 : 170), w: reach * 2, h: low ? 130 : 200 }, p.x, hit, 'slam')
  }

  /** 三昧真火一跳一跳地烧，不打断动作 */
  private stepBurn() {
    if (!this.dive) return
    for (const e of this.enemies) {
      if (e.burn <= 0 || isDead(e) || e.dying) continue
      if (--e.burn % BURN_GAP !== 0) continue
      const damage = Math.max(1, Math.round(6 * this.boon('burn') * (1 + this.stats.attack)))
      this.events.push({ type: 'burn', x: e.x, y: e.y - enemyDefs[e.kind].body.h * 0.6, damage })
      if (e.shield > 0) e.shield = Math.max(0, e.shield - damage)
      else e.hp -= damage
      if (e.kind === 'clam' && e.gate < clamGates.length) e.hp = Math.max(1, e.hp)
      if (e.hp > 0) continue
      interrupt(e, 0)
      Object.assign(e, { state: 'stun', stun: 30, vx: 0 })
      this.kill(e, e.x >= this.player.x ? 1 : -1)
    }
  }

  /** 窑火四件套：重击甩出一团火 */
  private ember() {
    if (this.sets.jar < 4) return
    const p = this.player
    this.shots.push({
      id: this.nextId++, owner: -1, act: 'orb', x: p.x + p.facing * 60, y: p.y - 40, vx: p.facing * 11, vy: 0, lob: false, wave: false, reflected: true, power: 0.75, age: 0,
    })
  }

  /** 鹭羽四件套：闪身时甩出一道羽刃 */
  private feather() {
    if (this.sets.heron < 4) return
    const p = this.player
    const target = this.enemies
      .filter((e) => !untouchable(e) && !e.dying && Math.abs(e.x - p.x) < 460)
      .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]
    const dx = target ? target.x - p.x : p.facing * 100
    const dy = target ? target.y - 40 - (p.y - 46) : 0
    const len = Math.max(1, Math.hypot(dx, dy))
    this.shots.push({
      id: this.nextId++, owner: -1, act: 'orb', x: p.x, y: p.y - 46, vx: (dx / len) * 13, vy: (dy / len) * 13, lob: false, wave: false, reflected: true, feather: true, power: 0.6, age: 0,
    })
  }

  /** 沉锚四件套：挑山出手时把前方远处的小怪拽过来，有霸体的拽不动 */
  private tug() {
    if (this.sets.catfish < 4) return
    const p = this.player
    for (const e of this.enemies) {
      const gap = (e.x - p.x) * p.facing
      if (untouchable(e) || e.dying || e.phantom || e.bound > 0 || enemyDefs[e.kind].poise > 0 || gap < 80 || gap > 380 || Math.abs(e.y - p.y) > 120) continue
      interrupt(e, 30)
      e.tug = 7
      this.events.push({ type: 'tug', from: p.x, to: e.x, y: p.y - 46 })
    }
  }

  /** 鸣钟四件套：巨棍落地时荡开钟浪 */
  private chime(x: number, skip: Set<number>) {
    if (this.sets.bell < 4) return
    this.events.push({ type: 'chime', x })
    const area: Rect = { x: x - 430, y: -120, w: 860, h: 126 }
    for (const e of this.enemies) {
      if (untouchable(e) || skip.has(e.id) || !overlaps(area, hurtbox(e))) continue
      this.applyHit(e, {
        damage: 45, hitstop: 6, hitstun: 44, knockX: 6, knockY: -10, airKnockX: 6, airKnockY: -7, shake: 5,
      }, e.x >= x ? 1 : -1, 'pillar', area, true)
    }
  }

  /** 贴地震波，只打地面上的敌人 */
  private shock(x: number, dir: Facing, move: MoveId) {
    const { y } = this.player
    // 踏地：坠石的震波又宽又重
    const stomp = move === 'slam' ? this.boon('quake') : 0
    const half = 105 + stomp * 65
    const area: Rect = { x: x - half, y: y - 34, w: half * 2, h: 40 }
    this.events.push({ type: 'shock', x, y, dir })
    if (stomp) this.events.push({ type: 'nova', boon: 'quake', x, y, reach: half })
    for (const e of this.enemies) {
      if (!e.grounded || untouchable(e) || this.hitLog.has(e.id) || !overlaps(area, hurtbox(e))) continue
      // 正面被棍子直接打到的目标交给本体判定，震波只补范围外的
      if (this.playerHitbox && overlaps(this.playerHitbox, hurtbox(e))) continue
      this.applyHit(e, {
        damage: stomp ? 14 + stomp * 22 : 12, hitstop: 5, hitstun: 30, knockX: 2, knockY: stomp ? -10 : -6.5, airKnockX: 2, airKnockY: -5, shake: stomp ? 6 : 3,
      }, dir, move, area, true)
    }
  }

  private addEntity(kind: Entity['kind'], x: number, y: number, age: number, life: number, scale: number) {
    this.entities.push({
      id: this.nextId++, kind, x: clamp(x, this.minX, this.maxX), y, facing: this.player.facing, age, life, scale, hit: new Set(),
    })
  }

  private stepEntities() {
    for (const n of this.entities) {
      n.age++
      if (n.kind === 'clone') {
        if (n.age === 0) this.events.push({ type: 'cloneSpawn', x: n.x, y: n.y })
        if (n.age <= 0) continue
        n.x += n.facing * 9.5
        // 空中放出的分身会落到地面再冲
        n.y = Math.min(GROUND_Y, n.y + 7)
        this.entityHit(n, placeBox(this.moves.clones.hitbox, n.x, n.y, n.facing), 'clones')
      } else if (n.kind === 'mirage') {
        if (n.age === MIRAGE_LIFE - 1) this.blast(n.x, n.y - 44, false, 'cloud', 44)
      } else if (n.age === PILLAR_FALL) {
        this.events.push({ type: 'pillarHit', x: n.x, scale: n.scale })
        const b = this.moves.pillar.hitbox
        if (this.entityHit(n, { x: n.x + b.x * n.scale, y: b.y, w: b.w * n.scale, h: b.h }, 'pillar')) {
          this.player.hitstop = Math.max(this.player.hitstop, 7)
        }
        this.chime(n.x, n.hit)
      }
    }
    this.entities = this.entities.filter((n) => n.age < n.life && n.x > 0 && n.x < this.stage.width)
  }

  private entityHit(n: Entity, box: Rect, move: MoveId): boolean {
    let any = false
    for (const e of this.enemies) {
      if (untouchable(e) || n.hit.has(e.id) || !overlaps(box, hurtbox(e))) continue
      n.hit.add(e.id)
      const dir = move === 'pillar' && e.x !== n.x ? (Math.sign(e.x - n.x) as Facing) : n.facing
      this.applyHit(e, this.moves[move], dir, move, box, true)
      any = true
    }
    return any
  }

  // ---------- 玩家 ----------

  private trackDoubleTap(input: InputFrame) {
    for (const b of input.pressed) {
      if (b !== 'left' && b !== 'right') continue
      const dir: Facing = b === 'right' ? 1 : -1
      const last = this.lastTap
      if (last && last.dir === dir && this.frame - last.frame <= this.tuning.move.doubleTapWindow) {
        this.player.running = true
        this.lastTap = null
      } else {
        this.player.running = false
        this.lastTap = { dir, frame: this.frame }
      }
    }
  }

  private stepPlayer(input: InputFrame) {
    const p = this.player
    if (p.dodgeCooldown > 0) p.dodgeCooldown--
    if (p.dead > 0) {
      this.coast()
      if (--p.dead === 0) {
        if (this.run) this.run.deaths++
        if (this.dive) {
          // 保持倒地的样子，等结算
          p.dead = 1
          this.endDive(false)
          return
        }
        this.reset()
        this.player.invuln = 90
        this.events.push({ type: 'revive', x: this.player.x })
      }
      return
    }
    if (p.hurt > 0) {
      // 被打飞时要落地才能恢复行动
      if (p.hurt > 1 || p.grounded) p.hurt--
      this.coast()
      return
    }
    if (p.invuln > 0) p.invuln--
    if (p.rooted > 0 && --p.rooted === 0) this.events.push({ type: 'unrooted', x: p.x })
    if (p.dodge > 0) {
      this.stepDodge(input)
      return
    }

    // 变身亮相的一瞬定在原地
    if (this.form && this.form.age <= FORM_INTRO) {
      this.coast()
      return
    }

    const dir = (input.held.has('right') ? 1 : 0) - (input.held.has('left') ? 1 : 0)
    if (dir === 0 && p.grounded && !p.move) p.running = false

    if (p.move) {
      p.moveFrame++
      if (p.moveFrame > totalFrames(this.moves[p.move])) this.endMove()
    }

    this.tryActions(input, dir)
    this.fireSkill()
    if (this.form) this.moveForm(this.form, input, dir)
    else this.applyMovement(input, dir)
  }

  private endMove() {
    this.feinted = false
    this.player.move = null
    this.player.moveFrame = 0
    this.player.hasHit = false
    this.hitLog.clear()
  }

  private startMove(id: MoveId, dir: number) {
    const p = this.player
    this.endMove()
    // 出招瞬间允许转身，连招里也能反打
    if (dir !== 0) p.facing = dir as Facing
    p.move = id
    p.moveFrame = 1
    p.running = false
    // 回马枪落在闪身后的第一招上，定身法和分身本体不打人，不算数
    if (this.feint > 0 && this.moves[id].hits > 0) {
      this.feint = 0
      this.feinted = true
      this.events.push({ type: 'feint', x: p.x, y: p.y })
    }
    if (id === 'air3') p.airChainUsed = true
    if (id === 'slam') {
      p.vx *= 0.3
      p.vy = -3
      p.jumpRising = false
    }
    if (id in skills && !p.grounded) {
      p.vy = Math.min(p.vy, 0) * 0.3
      p.jumpRising = false
    }
    this.events.push({ type: 'swing', move: id })
  }

  private tryActions(input: InputFrame, dir: number) {
    const p = this.player
    const window = this.tuning.combat.bufferFrames
    const def = p.move ? this.moves[p.move] : null

    if (this.buffer.has('shift', window) && this.tryShift()) return
    if (this.form) {
      this.tryForm(this.form, input, dir)
      return
    }
    if (this.buffer.has('dodge', window) && this.tryDodge(dir)) return

    // 站在平台上按住下再跳：落到下面
    if (this.buffer.has('jump', window) && input.held.has('down') && p.grounded && p.y < GROUND_Y && !def) {
      this.buffer.consume('jump')
      p.grounded = false
      p.y += 1
      p.vy = 2
      return
    }

    if (this.buffer.has('jump', window) && p.rooted === 0) {
      // 命中后可以用跳跃取消后摇，这是挑飞后追击的关键
      const hitCancel = !!def && p.move !== 'slam' && p.move !== 'whirl' && p.hasHit && p.moveFrame > def.startup
      if ((!def || hitCancel) && this.tryJump()) return
    }

    if (this.trySkills(dir)) return
    if (def && p.moveFrame < def.cancelFrom) return
    if (!this.buffer.has('attack', window)) return

    // 技能收招后可以直接接第一段普攻
    const chain = (first: MoveId) => (p.move && !(p.move in skills) ? lightChain[p.move] : first)
    let next: MoveId | undefined
    // 奔跑中出手是突刺；被缠住双脚时冲不出去
    if (p.grounded) next = chain(p.running && p.rooted === 0 ? 'thrust' : 'light1')
    else if (input.held.has('down') && p.move !== 'slam') next = 'slam'
    else if (!p.airChainUsed) next = chain('air1')
    if (!next) return
    this.buffer.consume('attack')
    this.startMove(next, dir)
  }

  private tryJump(): boolean {
    const p = this.player
    const j = this.tuning.jump
    const fromGround = p.grounded || p.coyote > 0
    if (!fromGround && p.airJumpsLeft <= 0) return false

    // 二段跳沿用同一重力，只按目标高度换算起跳速度
    const { gravity, velocity } = jumpPhysics(j.height, j.apexFrames)
    p.vy = fromGround ? -velocity : -Math.sqrt(2 * gravity * j.airJumpHeight)
    if (!fromGround) p.airJumpsLeft--
    p.grounded = false
    p.coyote = 0
    p.jumpRising = true
    p.airChainUsed = false
    this.endMove()
    this.buffer.consume('jump')
    this.events.push({ type: 'jump', air: !fromGround, x: p.x, y: p.y })
    if (!fromGround && this.boon('leap')) this.nova('leap', 120, { damage: 26, knockX: 2, knockY: -7 }, true)
    return true
  }

  // ---------- 闪身与受击 ----------

  private tryDodge(dir: number): boolean {
    const p = this.player
    if (p.dodgeCooldown > 0 || p.rooted > 0 || (!p.grounded && p.airDodged)) return false
    if (p.move) {
      const def = this.moves[p.move]
      // 普攻除了判定帧都能取消成闪身，技能要等到取消帧
      const free = p.move in skills || p.move === 'slam' ? p.moveFrame >= def.cancelFrom : !isActive(def, p.moveFrame)
      if (!free) return false
    }
    this.endMove()
    this.feather()
    if (this.boon('feint')) this.feint = FEINT_FRAMES
    this.buffer.consume('dodge')
    p.dodge = 1
    p.perfected = false
    p.running = false
    p.jumpRising = false
    // 不按方向时向后撤步，保持面朝敌人
    p.dodgeDir = (dir || -p.facing) as Facing
    p.dodgeCooldown = Math.round(this.tuning.dodge.cooldown * (this.sets.shroom >= 2 ? 0.75 : 1))
    if (dir !== 0) p.facing = dir as Facing
    if (!p.grounded) {
      p.airDodged = true
      p.vy = Math.min(0, p.vy) * 0.3
    }
    this.events.push({ type: 'dodge', x: p.x, y: p.y, dir: p.dodgeDir })
    return true
  }

  private stepDodge(input: InputFrame) {
    const p = this.player
    const { frames, speed } = this.tuning.dodge
    // 后半段减速，收尾时可以立刻接攻击
    const t = p.dodge / frames
    p.vx = p.dodgeDir * speed * (t < 0.6 ? 1 : 1.6 - t)
    this.coast(false)
    if (++p.dodge > frames) {
      p.dodge = 0
      p.vx *= 0.4
      this.tryActions(input, 0)
    }
  }

  /** 不受操控时的惯性运动 */
  private coast(brake = true) {
    const p = this.player
    const { jump } = this.tuning
    if (brake) p.vx = approach(p.vx, 0, p.grounded ? 0.5 : 0.06)
    p.x = clamp(p.x + p.vx, this.minX, this.maxX)
    if (this.standing()) return
    const g = jumpPhysics(jump.height, jump.apexFrames).gravity * (p.dodge > 0 ? 0.35 : 1)
    const from = p.y
    p.y += p.vy + g / 2
    p.vy = Math.min(p.vy + g, jump.maxFall)
    this.tryLand(from)
  }

  private struggle(input: InputFrame) {
    const p = this.player
    if (p.rooted === 0) return
    for (const b of input.pressed) if (b === 'left' || b === 'right') p.rooted = Math.max(1, p.rooted - 11)
  }

  private unroot() {
    if (this.player.rooted === 0) return
    this.player.rooted = 0
    this.events.push({ type: 'unrooted', x: this.player.x })
  }

  /** 小怪的攻击碰到玩家 */
  hurtPlayer(hit: PlayerHit, dir: Facing): HurtResult {
    const p = this.player
    const { dodge, foe } = this.tuning
    if (p.dead > 0) return 'immune'
    if (p.dodge > 0 && p.dodge <= dodge.invincible) {
      if (p.dodge <= dodge.perfect && !p.perfected) {
        p.perfected = true
        this.slow = SLOW_FRAMES
        if (this.sets.shroom >= 4) this.edge = EDGE_FRAMES
        this.hero.fury = Math.min(MAX_FURY, this.hero.fury + 15)
        this.hero.mp = Math.min(MAX_MP, this.hero.mp + 10)
        this.events.push({ type: 'perfect', x: p.x, y: p.y })
        if (this.boon('gale')) this.nova('gale', 230, { damage: 55 * this.boon('gale'), knockX: 3, knockY: -13 })
      }
      return 'dodged'
    }
    if (p.invuln > 0) return 'immune'
    const def = p.move ? this.moves[p.move] : null
    const committed = !!def && p.moveFrame <= def.startup + def.active
    // 筋斗云和擎天柱施放期间无敌
    if (committed && (p.move === 'cloud' || p.move === 'pillar')) return 'immune'
    if (this.ward) {
      this.ward = false
      this.wardClock = 0
      p.invuln = 30
      this.events.push({ type: 'wardBreak', x: p.x, y: p.y })
      return 'dodged'
    }
    if (this.form) return this.hurtForm(this.form, hit, dir)
    // 风火棍转起来不会被打断，只受一半伤害
    const spinning = committed && p.move === 'whirl' && p.moveFrame > def!.startup
    // 镇石四件套：轻击打不断动作，体力过半以下更耐打
    const rocky = this.sets.brute >= 4
    const armored = spinning || (rocky && !hit.root && hit.damage <= 9)
    const guard = (1 - this.stats.guard) * (rocky && p.hp < this.maxHp / 2 ? 0.7 : 1) * (spinning ? 0.5 : 1)

    const damage = Math.max(1, Math.round(hit.damage * foe.damageScale * (this.stage.power?.damage ?? 1) * guard))
    if (!this.immortal) p.hp = Math.max(0, p.hp - damage)
    if (this.run) this.run.damageTaken += damage
    this.events.push({ type: 'playerHit', x: p.x, y: p.y - 44, damage, dir })
    this.combo.linger = Math.min(this.combo.linger, 24)
    p.hitstop = armored ? 2 : Math.min(9, 4 + Math.round(damage / 5))
    if (p.hp <= 0 && this.boon('undying')) {
      // 生死簿上的名字已经勾掉了：原地站起来，只灵一次
      delete this.dive!.boons.undying
      this.dive!.spent.push('undying')
      p.hp = Math.round(this.maxHp * 0.5)
      this.knock(dir, 0, 0)
      p.rooted = 0
      p.invuln = 110
      this.slow = SLOW_FRAMES
      this.events.push({ type: 'undying', x: p.x, y: p.y })
      this.nova('undying', 260, { damage: 90, knockX: 8, knockY: -11 })
      return 'hit'
    }
    if (p.hp > 0 && this.boon('thorns')) this.nova('thorns', 165, { damage: (24 + damage * 2) * this.boon('thorns'), knockX: 6, knockY: -6 })
    if (p.hp <= 0) {
      this.knock(dir, 5, -7)
      p.rooted = 0
      p.dead = DEATH_FRAMES
      this.events.push({ type: 'playerDown', x: p.x })
      return 'hit'
    }
    if (armored) {
      p.invuln = 12
      return 'hit'
    }

    if (hit.root) {
      this.endMove()
      p.vx = 0
      p.rooted = hit.root
      p.hurt = hit.stun
      // 被缠住后很快就能再次受伤，这才有威胁
      p.invuln = 16
      this.events.push({ type: 'rooted', x: p.x })
      return 'hit'
    }
    this.knock(dir, p.rooted > 0 ? 0 : hit.knockX * (this.sets.catfish >= 2 ? 0.5 : 1), p.rooted > 0 ? 0 : hit.knockY)
    p.hurt = hit.stun
    p.invuln = hit.grab ? 4 : 42
    if (hit.grab) this.events.push({ type: 'hooked', x: p.x })
    return 'hit'
  }

  // ---------- 七十二变 ----------

  /** 妖怪还没认出来 */
  get disguised() {
    return !!this.form && this.form.veil > 0
  }

  /** 听瀑崖和练武场里随便变，不耗怒气 */
  get freeForm() {
    return !this.run || this.freeCast
  }

  /** 按下变身键：没变就变，变了就变回来 */
  private tryShift(): boolean {
    const p = this.player
    this.buffer.consume('shift')
    if (this.form) {
      if (this.form.age < FORM_INTRO + 10) return false
      this.leaveForm('key')
      return true
    }
    if (!this.freeForm && this.hero.fury < FORM_FURY) {
      this.events.push({ type: 'formDeny', reason: 'fury' })
      return false
    }
    // 擎天柱已经出手就让它放完
    if (p.move === 'pillar') return false
    if (!this.freeForm) this.hero.fury -= FORM_FURY
    this.enterForm('brute')
    return true
  }

  enterForm(kind: FormKind) {
    const p = this.player
    const def = formDefs[kind]
    this.endMove()
    this.unroot()
    const maxHp = Math.round(this.maxHp * def.skin)
    this.form = { kind, hp: maxHp, maxHp, left: def.frames, age: 0, veil: FORM_VEIL, ambush: false, art: 0 }
    Object.assign(p, { dodge: 0, hurt: 0, running: false, jumpRising: false, vx: p.vx * 0.3, invuln: Math.max(p.invuln, FORM_INTRO + 12), airJumpsLeft: 0 })
    this.slow = Math.max(this.slow, FORM_INTRO)
    this.events.push({ type: 'transform', kind, x: p.x, y: p.y })
  }

  /** 变回石猴。皮囊是被打破的，碎石会崩开四周 */
  leaveForm(reason: FormEnd) {
    const { form, player: p } = this
    if (!form) return
    this.form = null
    this.endMove()
    p.hurt = 0
    p.airJumpsLeft = this.airJumps
    p.invuln = Math.max(p.invuln, reason === 'broken' ? 70 : 36)
    this.events.push({ type: 'formEnd', kind: form.kind, reason, x: p.x, y: p.y })
    if (reason === 'broken') this.sweep({ x: p.x - 170, y: p.y - 170, w: 340, h: 200 }, p.x, { damage: 40, knockX: 7, knockY: -9 }, 'stone3')
  }

  private stepForm() {
    const { form, dive, player: p } = this
    if (!form) return
    form.age++
    if (form.veil > 0) form.veil--
    if (form.art > 0) form.art--
    // 无底洞里只在打架时计时，挑机缘和跳洞不算
    if (!dive || dive.phase === 'fight') form.left--
    // 时间到了也把手里这一招打完
    if (form.left <= 0 && (!p.move || form.left < -90)) this.leaveForm('time')
  }

  /** 变身后的操作：主攻、看家本事、跳 */
  private tryForm(form: Form, input: InputFrame, dir: number) {
    const p = this.player
    const window = this.tuning.combat.bufferFrames
    const kind = formDefs[form.kind]
    const def = p.move ? this.moves[p.move] : null
    const refuse = (action: 'dodge' | SkillId, reason: 'dodge' | 'skill') => {
      if (!this.buffer.has(action, 0)) return
      this.buffer.consume(action)
      this.events.push({ type: 'formDeny', reason })
    }
    refuse('dodge', 'dodge')
    for (const id of skillIds) if (id !== 'launcher') refuse(id, 'skill')

    if (this.buffer.has('jump', window) && p.grounded && !def) {
      this.buffer.consume('jump')
      if (input.held.has('down') && p.y < GROUND_Y) {
        Object.assign(p, { grounded: false, y: p.y + 1, vy: 2 })
        return
      }
      Object.assign(p, { grounded: false, vy: -jumpPhysics(kind.jump.height, kind.jump.apexFrames).velocity, jumpRising: true })
      this.events.push({ type: 'jump', air: false, x: p.x, y: p.y })
      return
    }

    // 蛮冲途中随时能接震地，冲到跟前就砸
    const rushing = p.move === 'stoneRush' && p.moveFrame > def!.startup + 4
    const free = !def || rushing || p.moveFrame >= def.cancelFrom
    if (!free) return

    if (this.buffer.has('launcher', window) && p.grounded && !rushing) {
      this.buffer.consume('launcher')
      if (form.art > 0 && !this.freeCast) this.events.push({ type: 'formDeny', reason: 'cooldown' })
      else {
        form.art = kind.artCooldown
        this.startFormMove(form, kind.art, dir)
        return
      }
    }
    if (!this.buffer.has('attack', window)) return
    const next = !p.grounded ? (p.move ? undefined : kind.air) : p.move ? (kind.chain[p.move] ?? kind.first) : kind.first
    if (!next) return
    this.buffer.consume('attack')
    this.startFormMove(form, next, dir)
  }

  private startFormMove(form: Form, id: MoveId, dir: number) {
    const p = this.player
    const { vx } = p
    this.startMove(id, dir)
    // 先动手就露馅，这一下算偷袭
    form.ambush = form.veil > 0
    if (form.veil > 0) this.reveal(form, true)
    // 冲刺中接震地，带着冲劲砸下去
    if (id === 'stone3') p.vx = vx * 0.7
    if (id === 'stoneDrop') p.vy = Math.min(p.vy, -4)
  }

  /** 露馅。ambush 表示是自己先动的手 */
  private reveal(form: Form, ambush = false) {
    form.veil = 0
    this.events.push({ type: 'reveal', x: this.player.x, y: this.player.y, ambush })
  }

  private moveForm(form: Form, input: InputFrame, dir: number) {
    const p = this.player
    const kind = formDefs[form.kind]
    const { move, jump } = this.tuning
    const def = p.move ? this.moves[p.move] : null
    const active = !!def && p.moveFrame > def.startup && p.moveFrame <= def.startup + def.active
    if (p.move === 'stoneRush') p.vx = active ? approach(p.vx, p.facing * RUSH_SPEED, 2.4) : p.moveFrame <= def!.startup ? -p.facing * 1.6 : approach(p.vx, 0, 0.8)
    else if (def && p.grounded) {
      if (def.lunge && p.moveFrame === def.lungeAt) p.vx = Math.max(Math.abs(p.vx), def.lunge) * p.facing
      else p.vx = approach(p.vx, 0, move.groundFriction * 0.5)
    } else if (p.move === 'stoneDrop') p.vx = approach(p.vx, 0, 0.18)
    else if (dir !== 0) {
      if (!def) p.facing = dir as Facing
      p.vx = approach(p.vx, dir * (p.running ? kind.run : kind.walk) * (1 + this.stats.speed), p.grounded ? 0.7 : 0.4)
    } else p.vx = approach(p.vx, 0, p.grounded ? move.groundFriction : 0.15)

    const from = p.x
    p.x = clamp(p.x + p.vx, this.minX, this.maxX)
    if (p.move === 'stoneRush' && active) {
      const front = p.x + p.facing * 40
      const back = from + p.facing * 40
      const wall = p.x <= this.minX || p.x >= this.maxX
      if (wall || this.stage.steles.some((x) => (front - x) * p.facing >= 0 && (back - x) * p.facing < 0)) this.ram()
    }

    // 冲出高台边缘时照常往下掉
    if (this.standing()) return
    if (p.jumpRising && p.vy < 0 && !input.held.has('jump')) {
      p.vy *= jump.shortHopCut
      p.jumpRising = false
    }
    if (p.vy >= 0) p.jumpRising = false
    const base = jumpPhysics(kind.jump.height, kind.jump.apexFrames).gravity
    const falling = p.move === 'stoneDrop' && p.moveFrame > this.moves.stoneDrop.startup
    const y = p.y
    const g = falling ? base * 3.4 : base * (p.vy >= 0 ? jump.fallMultiplier : 1)
    p.y += p.vy + g / 2
    p.vy = Math.min(p.vy + g, falling ? jump.maxFall * 1.6 : jump.maxFall)
    this.tryLand(y)
  }

  /** 蛮冲一头撞上硬物：妖怪会撞晕，猴哥只是把它撞塌一片 */
  private ram() {
    const p = this.player
    const def = this.moves.stoneRush
    p.moveFrame = def.startup + def.active
    p.vx = -p.facing * 4
    p.hitstop = Math.max(p.hitstop, 8)
    this.events.push({ type: 'crash', x: p.x + p.facing * 46, dir: p.facing })
    this.stomp(200, 64)
  }

  /** 震开四周地面上的敌人。刚被拳头直接打到的不再挨一次 */
  private stomp(reach: number, damage: number) {
    const p = this.player
    const wide = reach * this.bulk
    const area: Rect = { x: p.x - wide, y: p.y - 46, w: wide * 2, h: 54 }
    this.events.push({ type: 'stomp', x: p.x, y: p.y, reach: wide })
    for (const e of [...this.enemies]) {
      if (untouchable(e) || e.dying || this.hitLog.has(e.id) || !overlaps(area, hurtbox(e))) continue
      if (this.playerHitbox && overlaps(this.playerHitbox, hurtbox(e))) continue
      this.hitLog.set(e.id, { count: 99, frame: p.moveFrame })
      this.applyHit(e, { damage, hitstop: 6, hitstun: 42, knockX: 1.4, knockY: -11, airKnockX: 1.4, airKnockY: -8, shake: 6 }, e.x >= p.x ? 1 : -1, 'stone3', area, true)
    }
  }

  /** 伤害先由皮囊扛着，不伤本体。小招打不断动作，重招也只是顿一下 */
  private hurtForm(form: Form, hit: PlayerHit, dir: Facing): HurtResult {
    const p = this.player
    const kind = formDefs[form.kind]
    const damage = Math.max(1, Math.round(hit.damage * this.tuning.foe.damageScale * (this.stage.power?.damage ?? 1) * (1 - this.stats.guard) * kind.guard))
    if (!this.immortal) form.hp = Math.max(0, form.hp - damage)
    if (form.veil > 0) this.reveal(form)
    const swinging = p.move === 'stoneRush' || p.move === 'stoneDrop' || p.move === 'stone3'
    const heavy = hit.damage >= kind.sturdy && !swinging
    this.events.push({ type: 'skinHit', x: p.x, y: p.y - 60, damage, dir, heavy })
    if (form.hp <= 0) {
      this.leaveForm('broken')
      return 'hit'
    }
    p.hitstop = Math.max(p.hitstop, heavy ? 5 : 2)
    p.invuln = heavy ? 34 : 12
    if (heavy) {
      this.endMove()
      p.vx = dir * 3.4
      p.hurt = 12
    }
    return 'hit'
  }

  private knock(dir: Facing, kx: number, ky: number) {
    const p = this.player
    this.endMove()
    p.dodge = 0
    p.running = false
    p.jumpRising = false
    p.facing = -dir as Facing
    p.vx = kx * dir
    if (ky < 0 || !p.grounded) {
      p.vy = Math.min(ky, -2)
      p.grounded = false
    }
  }

  private applyMovement(input: InputFrame, dir: number) {
    const p = this.player
    if (p.rooted > 0) {
      // 双脚被缠住：不能移动，但仍能原地出招
      if (!p.move && dir !== 0) p.facing = dir as Facing
      p.vx = 0
      return
    }
    const { move, jump } = this.tuning
    const def = p.move ? this.moves[p.move] : null
    const dashing = p.move === 'cloud' && p.moveFrame <= def!.startup + def!.active
    const whirling = p.move === 'whirl' && p.moveFrame <= def!.startup + def!.active

    if (dashing) {
      p.vx = p.facing * (p.moveFrame <= def!.startup ? 4 : 19)
    } else if (whirling) {
      const speed = move.walkSpeed * (1 + this.stats.speed) * (this.hero.ranks.whirl >= 5 ? 1.7 : 0.85)
      p.vx = approach(p.vx, dir * speed, 0.8)
    } else if (p.move === 'thrust') {
      // 起手压低身子，带着跑动的惯性；刺出的一瞬猛地前冲，随后越滑越慢
      if (p.moveFrame === def!.lungeAt) p.vx = def!.lunge * p.facing
      else p.vx *= p.moveFrame < def!.lungeAt ? 0.8 : THRUST_DRAG
    } else if (def && p.grounded) {
      if (def.lunge && p.moveFrame === def.lungeAt) p.vx = def.lunge * p.facing
      else p.vx = approach(p.vx, 0, p.move === 'cloud' ? 2.6 : move.groundFriction * 0.5)
    } else if (p.move === 'slam' || p.move === 'cloud') {
      p.vx = approach(p.vx, 0, p.move === 'slam' ? 0.2 : 2)
    } else if (dir !== 0) {
      if (!def) p.facing = dir as Facing
      const speed = (p.running ? move.runSpeed : move.walkSpeed) * (1 + this.stats.speed)
      p.vx = approach(p.vx, dir * speed, p.grounded ? move.groundAccel : move.airAccel)
    } else {
      p.vx = approach(p.vx, 0, p.grounded ? move.groundFriction : move.airAccel * 0.4)
    }

    p.x = clamp(p.x + p.vx, this.minX, this.maxX)
    if (this.standing()) return
    if (dashing) {
      p.vy = 0
      return
    }

    if (p.coyote > 0) p.coyote--
    if (p.jumpRising && p.vy < 0 && !input.held.has('jump')) {
      p.vy *= jump.shortHopCut
      p.jumpRising = false
    }
    if (p.vy >= 0) p.jumpRising = false

    const base = jumpPhysics(jump.height, jump.apexFrames).gravity
    const slamming = p.move === 'slam' && p.moveFrame > this.moves.slam.startup
    // 空中施法时下落放缓，给连招留出时间
    const casting = p.move !== null && p.move in skills && p.moveFrame <= def!.startup + def!.active
    const g = slamming ? base * 3 : casting ? base * 0.22 : p.vy >= 0 ? base * jump.fallMultiplier : base
    const cap = slamming ? jump.maxFall * 1.5 : casting ? 1.6 : jump.maxFall
    // 梯形积分，保证实际跳跃高度与参数一致
    const from = p.y
    p.y += p.vy + g / 2
    p.vy = Math.min(p.vy + g, cap)
    this.tryLand(from)
  }

  // ---------- 平台 ----------

  private supported(x: number, y: number) {
    return y >= GROUND_Y || this.stage.platforms.some((f) => Math.abs(f.y - y) < 0.01 && x >= f.x && x <= f.x + f.w)
  }

  /** 从 from 落到 to 的途中最先碰到的表面，没有则返回 null */
  private surface(x: number, from: number, to: number): number | null {
    const tops = this.stage.platforms.filter((f) => x >= f.x && x <= f.x + f.w && from <= f.y && to >= f.y).map((f) => f.y)
    if (tops.length > 0) return Math.min(...tops)
    return to >= GROUND_Y ? GROUND_Y : null
  }

  /** 某个位置正下方的地面高度，用来画影子 */
  floorBelow(x: number, y: number) {
    const tops = this.stage.platforms.filter((f) => x >= f.x && x <= f.x + f.w && f.y >= y - 0.01).map((f) => f.y)
    return tops.length > 0 ? Math.min(...tops) : GROUND_Y
  }

  /** 是否站稳。走出平台边缘时转为下落，并留出一小段补跳时间 */
  private standing() {
    const p = this.player
    if (p.grounded && !this.supported(p.x, p.y)) {
      p.grounded = false
      p.vy = 0
      p.coyote = this.tuning.jump.coyote
    }
    return p.grounded
  }

  private tryLand(from: number) {
    const p = this.player
    if (p.vy < 0) return
    const floor = this.surface(p.x, from, p.y)
    if (floor !== null) this.landPlayer(floor)
  }

  private landPlayer(floor: number) {
    const p = this.player
    const speed = p.vy
    p.y = floor
    p.vy = 0
    p.grounded = true
    p.jumpRising = false
    p.airJumpsLeft = this.airJumps
    p.airChainUsed = false
    p.airDodged = false

    if (p.move === 'stoneDrop') {
      const def = this.moves.stoneDrop
      p.vx = 0
      p.moveFrame = Math.max(p.moveFrame, def.startup + def.active)
      this.stomp(230, 50)
      return
    }
    if (this.form && speed > 9 && !p.move) this.stomp(110, 16)
    if (p.move === 'slam') {
      const def = this.moves.slam
      p.vx = 0
      // 跳过剩余判定帧，直接进入后摇
      p.moveFrame = Math.max(p.moveFrame, def.startup + def.active)
      this.events.push({ type: 'slamLand', x: p.x, y: p.y })
      this.shock(p.x, p.facing, 'slam')
      this.ember()
      return
    }
    // 落地取消空中招式，落地后可以立刻接地面连招；技能则继续放完
    if (p.move && !(p.move in skills)) this.endMove()
    this.events.push({ type: 'land', x: p.x, y: p.y, speed })
  }

  // ---------- 小怪 ----------

  private stepEnemy(e: Enemy) {
    const t = this.tuning.enemy
    // 「疾」：走得快，歇得也短
    const pace = e.elite === 'swift' && !e.act ? 1.55 : 1
    if (pace > 1 && e.cooldown > 1) e.cooldown--
    if (e.state === 'dead') {
      if (--e.deadTimer <= 0 && !this.run) {
        Object.assign(e, spawnEnemy(e.id, { kind: e.kind, x: e.home }))
        this.events.push({ type: 'respawn', x: e.x })
      }
      return
    }
    if (e.bound > 0) {
      if (--e.bound === 0) this.release(e)
      return
    }

    // 一段时间没挨打，韧性恢复
    if (++e.calm > 150) e.poise = enemyDefs[e.kind].poise
    if (e.stun > 0) e.stun--
    if (e.steady > 0) e.steady--
    if (e.dizzy > 0 && --e.dizzy === 0 && e.kind === 'clam') e.steady = STEADY_FRAMES
    if (e.safe > 0) e.safe--
    if (e.snag > 0 && --e.snag === 0 && e.state === 'stun' && !e.dying) {
      e.bound = 50
      e.storedX = e.storedY = 0
      this.events.push({ type: 'snag', x: e.x, y: e.y })
    }
    if (e.veil > 0 && --e.veil === 0 && e.phantom) {
      this.dispel(e)
      return
    }
    if (e.tug > 0) {
      e.tug--
      e.x += (this.player.x + this.player.facing * 62 - e.x) * 0.45
      return
    }
    if (e.state === 'idle') stepAi(this, e)
    // 自爆之后不再继续
    if (isDead(e) || steersItself(e)) return
    const { hover } = enemyDefs[e.kind]
    if (hover && e.state === 'idle') {
      e.walk *= pace
      this.floatEnemy(e, hover)
      return
    }
    if (e.kind === 'puffer' && e.dying && this.enemies.some((o) => o !== e && !untouchable(o) && !o.dying && overlaps(hurtbox(o), hurtbox(e)))) {
      this.burstCorpse(e)
      return
    }
    // 站在高台上的小怪不会自己走下来，被打出边缘才会掉落
    if (e.grounded && e.y < GROUND_Y && !this.supported(e.x + e.walk, e.y)) e.walk = 0
    if (e.grounded && !this.supported(e.x, e.y)) {
      e.grounded = false
      e.vy = 0
    }
    if (e.grounded) {
      e.vx = approach(e.vx, 0, t.friction)
      if (e.stun === 0 && e.state !== 'idle') {
        const wasDown = e.state === 'down'
        e.state = 'idle'
        e.juggle = 0
        if (wasDown && e.dizzy === 0) rise(this, e)
      }
      if (e.state === 'idle' && (e.kind === 'dummy' || !this.aggro) && Math.abs(this.player.x - e.x) > 12) e.facing = this.player.x > e.x ? 1 : -1
    } else {
      const g = t.gravity * (1 + e.juggle * this.tuning.combat.juggleGravityStep)
      const from = e.y
      e.y += e.vy + g / 2
      e.vy = Math.min(e.vy + g, t.maxFall)
      const floor = e.vy >= 0 ? this.surface(e.x, from, e.y) : null
      if (floor !== null) this.landEnemy(e, floor)
    }

    e.x += e.vx + e.walk * pace
    if (e.x < this.minX || e.x > this.maxX) {
      e.x = clamp(e.x, this.minX, this.maxX)
      e.vx *= -0.4
      if (e.act === 'charge') this.crash(e)
    }
    // 额头先碰到石碑，所以按身前的位置判断
    const front = e.x + e.facing * 46
    if (e.act === 'charge' && e.walk !== 0 && this.stage.steles.some((x) => (front - x) * e.facing >= 0 && (front - e.walk - x) * e.facing < 0)) this.crash(e)
  }

  /** 悬浮的小怪不受重力影响，鼓气时压低身子追人 */
  private floatEnemy(e: Enemy, hover: number) {
    const target = e.act === 'burst' ? clamp(this.player.y - 6, -240, -10) : -hover + Math.sin(this.frame * 0.05 + e.id) * 9
    e.grounded = false
    e.juggle = 0
    e.vy = 0
    e.y = approach(e.y, target, 2.6)
    e.vx = approach(e.vx, 0, 0.25)
    e.x = clamp(e.x + e.vx + e.walk, this.minX, this.maxX)
  }

  /** 蛮冲撞上硬物，把自己撞晕 */
  private crash(e: Enemy) {
    this.events.push({ type: 'crash', x: e.x + e.facing * 46, dir: e.facing })
    interrupt(e, 60)
    daze(this, e, 190)
  }

  /** 站着的小怪互相推开一点，不会叠成一团 */
  private separate() {
    const list = this.enemies.filter((e) => e.grounded && e.state === 'idle' && e.bound === 0 && e.kind !== 'dummy')
    for (const a of list) {
      for (const b of list) {
        if (a.id >= b.id || a.act || b.act) continue
        const gap = b.x - a.x
        const need = (enemyDefs[a.kind].body.w + enemyDefs[b.kind].body.w) * 0.42
        if (Math.abs(gap) >= need) continue
        const push = (gap >= 0 ? 1 : -1) * 0.5
        a.x = clamp(a.x - push, this.minX, this.maxX)
        b.x = clamp(b.x + push, this.minX, this.maxX)
      }
    }
  }

  // ---------- 小怪的攻击 ----------

  /** 判定框碰到玩家则造成伤害。返回这一招是否已经有结果 */
  strike(e: Enemy, box: Rect, hit: PlayerHit): boolean {
    if (e.struck) return true
    if (!overlaps(box, this.playerHurtbox)) return false
    const dir: Facing = this.player.x >= e.x ? 1 : -1
    const result = this.hurtPlayer(hit, dir)
    if (result === 'immune') return false
    e.struck = true
    if (result === 'hit') e.hitstop = 5
    return true
  }

  /** 笨重的攻击会误伤同伙，可以借力打力 */
  trample(e: Enemy, box: Rect, damage: number) {
    for (const o of this.enemies) {
      if (o === e || untouchable(o) || enemyDefs[o.kind].poise > 0 || e.trampled.includes(o.id) || !overlaps(box, hurtbox(o))) continue
      e.trampled.push(o.id)
      const dir: Facing = o.x >= e.x ? 1 : -1
      this.applyHit(o, {
        damage, hitstop: 4, hitstun: 40, knockX: 7, knockY: -9, airKnockX: 7, airKnockY: -7, shake: 4,
      }, dir, 'light1', box, true, true)
    }
  }

  shoot(e: Enemy, vx: number, vy: number, act: AttackId) {
    const lob = act === 'volley' || act === 'drip' || act === 'pearls'
    const [dx, dy] = act === 'drip' ? [0, -6] : act === 'pearls' ? [58, -72] : [30, -54]
    const shot: Shot = { id: this.nextId++, owner: e.id, act, x: e.x + e.facing * dx, y: e.y + dy, vx, vy, lob, wave: false, reflected: false, power: 1, age: 0 }
    this.shots.push(shot)
    this.events.push({ type: 'shoot', x: shot.x, y: shot.y })
  }

  /** 钟浪：从钟底向一侧贴地推出去 */
  wave(e: Enemy, dir: Facing) {
    this.shots.push({
      id: this.nextId++, owner: e.id, act: 'toll', x: e.x + dir * 60, y: -16, vx: dir * (e.rage ? 6.8 : 5.8), vy: 0, lob: false, wave: true, reflected: false, power: 1, age: 0,
    })
    if (dir === 1) this.events.push({ type: 'wave', x: e.x })
  }

  /** 唤潮：两道潮头从场地两边向中间夹 */
  surge(e: Enemy) {
    const speed = e.rage ? 6.6 : 5.6
    for (const dir of [1, -1] as const) {
      this.shots.push({
        id: this.nextId++, owner: e.id, act: 'surge', x: dir === 1 ? this.minX - 20 : this.maxX + 20, y: -16, vx: dir * speed, vy: 0, lob: false, wave: true, reflected: false, power: 1, age: 0,
      })
    }
    this.events.push({ type: 'surge', from: this.minX, to: this.maxX })
  }

  /** 铁锚拖着玩家往回走 */
  reel(x: number) {
    const p = this.player
    if (p.dead > 0) return
    p.x = clamp(x, this.minX, this.maxX)
    p.vx = 0
    p.hurt = 6
  }

  /** 看准锚头挥棍，能把铁锚打回去，把它自己拽个趔趄 */
  deflect(e: Enemy, box: Rect): boolean {
    const swing = this.playerHitbox
    if (!swing || !overlaps(swing, box)) return false
    const p = this.player
    interrupt(e, 60)
    daze(this, e, 130)
    p.hitstop = Math.max(p.hitstop, 7)
    p.hasHit = true
    this.hero.fury = Math.min(MAX_FURY, this.hero.fury + 12)
    this.events.push({ type: 'reflect', x: box.x + box.w / 2, y: box.y + box.h / 2, dir: p.facing })
    return true
  }

  /** 撑灯：给同伙罩上一层灯火 */
  bless(e: Enemy) {
    const ally = this.enemies.find((o) => o.id === e.ally && !isDead(o) && !o.dying)
    if (!ally) return
    ally.shield = SHIELD_HP * (enemyDefs[ally.kind].boss ? 2 : 1)
    this.events.push({ type: 'shield', enemy: ally.id, x: ally.x, y: ally.y })
  }

  /** 鲸吞：身前的一切都被往嘴里拽，鼓灯鲀也不例外 */
  inhale(e: Enemy) {
    const p = this.player
    const mouth = e.x + e.facing * 52
    const gap = mouth - p.x
    const inFront = (p.x - e.x) * e.facing > 0 && Math.abs(gap) < GULP_REACH
    if (inFront && p.dead === 0 && p.dodge === 0 && p.hurt === 0 && p.move !== 'cloud') {
      const force = (this.form ? 0.35 : 1) * (e.rage ? 3.4 : 2.8) * (1 - (0.45 * Math.abs(gap)) / GULP_REACH)
      p.x = clamp(p.x + Math.sign(gap) * Math.min(force, Math.abs(gap)), this.minX, this.maxX)
    }
    for (const o of this.enemies) {
      if (o.kind !== 'puffer' || isDead(o) || (o.x - e.x) * e.facing < 0) continue
      o.x = approach(o.x, mouth, 5)
      o.y = approach(o.y, -34, 4)
      if (Math.abs(o.x - mouth) > 30) continue
      // 把河灯吞进肚里炸开，壳都合不上
      Object.assign(o, { state: 'dead', deadTimer: RESPAWN_FRAMES, act: null })
      this.events.push({ type: 'blast', x: mouth, y: -60, hostile: false }, { type: 'choke', x: e.x, y: e.y })
      interrupt(e, 60)
      daze(this, e, 210)
      this.applyHit(e, {
        damage: 110, hitstop: 10, hitstun: 40, knockX: 0, knockY: 0, airKnockX: 0, airKnockY: 0, shake: 9,
      }, e.facing, 'light1', hurtbox(e), true, true)
      return
    }
  }

  /** 蜃景：真身换到三处之一，另外两处留下幻身 */
  mirage(e: Enemy) {
    const [lo, hi] = [this.minX + 130, this.maxX - 130]
    const spots = [lo, (lo + hi) / 2, hi]
    const real = Math.min(2, Math.floor(this.random() * 3))
    spots.forEach((x, i) => {
      const facing: Facing = this.player.x > x ? 1 : -1
      if (i === real) Object.assign(e, { x, facing, veil: VEIL_FRAMES })
      else this.enemies.push({ ...spawnEnemy(this.nextId++, { kind: e.kind, x }), facing, alert: true, phantom: true, veil: VEIL_FRAMES, cooldown: 20, rage: e.rage })
    })
    this.events.push({ type: 'mirage', xs: spots })
  }

  /** 幻身散去 */
  private dispel(e: Enemy) {
    Object.assign(e, { state: 'dead', deadTimer: RESPAWN_FRAMES, act: null })
    this.events.push({ type: 'dispel', x: e.x, y: e.y })
  }

  /** 识破真身：幻身全散，老蜃愣在原地 */
  private breakVeil(e: Enemy) {
    e.veil = 0
    for (const o of this.enemies) if (o.phantom && !isDead(o)) this.dispel(o)
    interrupt(e, 60)
    daze(this, e, 170)
    this.events.push({ type: 'veilBreak', x: e.x, y: e.y })
  }

  /** 鼓灯鲀自己撑不住炸开 */
  selfDestruct(e: Enemy) {
    Object.assign(e, { state: 'dead', deadTimer: RESPAWN_FRAMES, act: null })
    this.blast(e.x, e.y - 28, true)
  }

  /** 被打飞的鼓灯鲀撞上东西炸开，只伤同伙 */
  private burstCorpse(e: Enemy) {
    Object.assign(e, { state: 'dead', deadTimer: RESPAWN_FRAMES, vx: 0, vy: 0 })
    this.blast(e.x, e.y - 28, false)
  }

  /** 一团爆炸。hostile 表示会伤到玩家；小怪无论如何都会被波及 */
  private blast(x: number, y: number, hostile: boolean, move: MoveId = 'light1', damage = 85, radius = BLAST_RADIUS) {
    const p = this.player
    this.events.push({ type: 'blast', x, y, hostile })
    if (hostile && Math.hypot(p.x - x, p.y - 40 - y) < radius) this.hurtPlayer(attacks.burst, p.x >= x ? 1 : -1)
    const area: Rect = { x: x - radius, y: y - radius, w: radius * 2, h: radius * 2 }
    for (const e of [...this.enemies]) {
      if (untouchable(e) || e.dying || !overlaps(area, hurtbox(e))) continue
      this.applyHit(e, {
        damage, hitstop: 6, hitstun: 42, knockX: 6, knockY: -9, airKnockX: 6, airKnockY: -7, shake: 5,
      }, e.x >= x ? 1 : -1, move, area, true, move === 'light1')
    }
  }

  // ---------- 落雷 ----------

  /** 雷雨段落里，每隔一阵就有一道雷追着玩家落下，可以引去劈小怪 */
  private stepStorm() {
    const { run, section, player: p } = this
    if (run?.phase === 'fight' && run.timer === 0 && section?.storm && p.dead === 0) {
      if (++this.stormClock >= section.storm * (this.boss?.rage ? 0.75 : 1)) {
        this.stormClock = 0
        const rock = section.rocks
        this.bolts.push({ id: this.nextId++, x: p.x, age: 0, rock })
        this.events.push({ type: 'boltWarn', x: p.x, rock })
        // 钟乳石成双成对地掉，另一根随便落在哪
        if (rock) this.bolts.push({ id: this.nextId++, x: lerpTo(this.minX, this.maxX, this.random()), age: -14, rock })
      }
    }
    this.bolts = this.bolts.filter((b) => {
      b.age++
      // 石头掉在哪就是哪，只有雷会追人
      if (b.age < BOLT_WARN - BOLT_LOCK && !b.rock) b.x = clamp(approach(b.x, p.x, 7), this.minX, this.maxX)
      if (b.age === BOLT_WARN) this.strikeBolt(b.x, b.rock)
      return b.age < BOLT_WARN + 14
    })
  }

  private strikeBolt(x: number, rock = false) {
    const p = this.player
    this.events.push({ type: 'bolt', x, rock })
    // 石头不长眼，深处也不会像妖怪那样越砸越狠
    const sting = rock ? 13 / Math.sqrt(this.stage.power?.damage ?? 1) : 15
    if (Math.abs(p.x - x) < BOLT_HALF + 14) this.hurtPlayer({ damage: sting, stun: 28, knockX: 5, knockY: -9 }, p.x >= x ? 1 : -1)
    const area: Rect = { x: x - BOLT_HALF, y: -600, w: BOLT_HALF * 2, h: 606 }
    for (const e of [...this.enemies]) {
      if (untouchable(e) || e.dying || !overlaps(area, hurtbox(e))) continue
      // 老蜃合着壳也扛不住雷，会被劈开
      const shut = !e.phantom && isShut(e)
      if (shut) {
        interrupt(e, 40)
        daze(this, e, 100)
        this.events.push({ type: 'pry', x: e.x, y: e.y })
      } else if (enemyDefs[e.kind].poise > 0) e.poise = Math.max(1, e.poise - 60)
      this.applyHit(e, {
        damage: 62, hitstop: 8, hitstun: 50, knockX: 3, knockY: shut ? 0 : -10, airKnockX: 3, airKnockY: -7, shake: 7,
      }, e.x >= x ? 1 : -1, 'light1', area, true, true)
    }
  }

  /** Boss 召来帮手，第二次的搭配更难缠 */
  summon(e: Enemy) {
    this.events.push({ type: 'summon', kind: e.kind, x: e.x })
    const [first, second]: EnemyKind[][] = e.kind === 'clam' ? [['puffer', 'puffer'], ['lotus', 'heron']] : [['shroom', 'shroom'], ['jar', 'shroom']]
    const kinds = e.summons === 1 ? first : second
    kinds.forEach((kind, i) => this.addEnemy({ kind, x: clamp(e.x + (i ? 1 : -1) * 240, this.minX, this.maxX) }))
  }

  private addEnemy(spawn: Spawn) {
    const e = spawnEnemy(this.nextId++, spawn, this.stage.power?.hp)
    e.facing = this.player.x > e.x ? 1 : -1
    e.alert = true
    e.cooldown = 40
    e.safe = 16
    this.enemies.push(e)
    this.events.push({ type: 'spawn', x: e.x, y: e.y })
    return e
  }

  private stepShots(foesMove: boolean) {
    const swing = this.playerHitbox
    this.shots = this.shots.filter((s) => {
      // 打回去的鬼火不受子弹时间影响
      if (foesMove || s.reflected) {
        s.age++
        s.x += s.vx
        s.y += s.vy
        if (s.lob && !s.reflected) s.vy += 0.21
      }
      if (s.wave) {
        const wave: Rect = { x: s.x - 17, y: -36, w: 34, h: 36 }
        const { damage, stun, knockX, knockY } = attacks[s.act]
        if (overlaps(wave, this.playerHurtbox)) this.hurtPlayer({ damage, stun, knockX, knockY }, s.vx >= 0 ? 1 : -1)
        return s.age < SHOT_LIFE && s.x > this.minX - EDGE && s.x < this.maxX + EDGE
      }
      const box: Rect = { x: s.x - SHOT_SIZE, y: s.y - SHOT_SIZE, w: SHOT_SIZE * 2, h: SHOT_SIZE * 2 }
      const pop = () => {
        this.events.push({ type: 'shotPop', x: s.x, y: s.y })
        return false
      }

      if (!s.reflected && swing && overlaps(box, swing)) {
        this.reflect(s)
        return true
      }
      if (s.reflected) {
        const target = this.enemies.find((e) => !untouchable(e) && !e.dying && overlaps(box, hurtbox(e)))
        if (target) {
          // 趁老蜃张口打进嘴里，格外疼
          const inside = target.kind === 'clam' && !target.phantom && !isShut(target) ? 1.8 : 1
          this.applyHit(target, {
            damage: SHOT_REFLECT_DAMAGE * s.power * inside, hitstop: 7, hitstun: 44, knockX: 5, knockY: -6, airKnockX: 5, airKnockY: -5, shake: 5,
          }, s.vx >= 0 ? 1 : -1, 'light1', box, true)
          return pop()
        }
      } else if (overlaps(box, this.playerHurtbox)) {
        const { damage, stun, knockX, knockY } = attacks[s.act]
        const result = this.hurtPlayer({ damage, stun, knockX, knockY }, s.vx >= 0 ? 1 : -1)
        if (result === 'hit') return pop()
      }
      if (s.y >= GROUND_Y - 4) return pop()
      return s.age < SHOT_LIFE && s.x > this.minX - EDGE && s.x < this.maxX + EDGE
    })
    this.shots.push(...this.extraShots.splice(0))
  }

  /** 用棍子把鬼火打回给主人 */
  private reflect(s: Shot) {
    const p = this.player
    const owner = this.enemies.find((e) => e.id === s.owner && e.state !== 'dead')
    const tx = owner ? owner.x : s.x + p.facing * 200
    const ty = owner ? owner.y - 45 : s.y
    const len = Math.max(1, Math.hypot(tx - s.x, ty - s.y))
    s.vx = ((tx - s.x) / len) * 11
    s.vy = ((ty - s.y) / len) * 11
    s.reflected = true
    s.power = this.sets.jar >= 2 ? 1.8 : 1
    s.age = 0
    // 一还三：两旁再各补一发
    if (this.boon('volley')) {
      for (const turn of [-0.22, 0.22]) {
        const [c, d] = [Math.cos(turn), Math.sin(turn)]
        this.extraShots.push({ ...s, id: this.nextId++, vx: s.vx * c - s.vy * d, vy: s.vx * d + s.vy * c })
      }
    }
    p.hitstop = Math.max(p.hitstop, 4)
    p.hasHit = true
    this.hero.fury = Math.min(MAX_FURY, this.hero.fury + 6)
    this.events.push({ type: 'reflect', x: s.x, y: s.y, dir: s.vx >= 0 ? 1 : -1 })
  }

  private landEnemy(e: Enemy, floor: number) {
    const t = this.tuning.enemy
    const speed = e.vy
    e.y = floor
    this.events.push({ type: 'enemyLand', x: e.x, y: e.y, speed })
    if (e.state === 'idle' && !e.act && !e.dying) {
      // 只是从高处落下，不算被击倒
      e.vy = 0
      e.grounded = true
      return
    }
    if (e.act === 'butt' && !e.dying) {
      // 扑空落地：跳过剩余判定，直接进入踉跄
      e.vx = e.vy = 0
      e.grounded = true
      e.actFrame = Math.max(e.actFrame, e.windup + attacks.butt.active)
      return
    }
    if (e.dying && e.kind === 'puffer') {
      this.burstCorpse(e)
      return
    }
    if (e.dying) {
      e.state = 'dead'
      e.deadTimer = RESPAWN_FRAMES
      e.vx = e.vy = 0
      this.events.push({ type: 'vanish', kind: e.kind, x: e.x, y: e.y })
      this.lastWords(e)
      return
    }
    if (!e.bounced && speed >= t.bounceMinSpeed) {
      e.bounced = true
      e.vy = -speed * t.bounce
      return
    }
    e.vy = 0
    e.grounded = true
    e.state = 'down'
    e.stun = t.downFrames
  }

  /** 妖将落地消散时的花样 */
  private lastWords(e: Enemy) {
    if (e.elite === 'blast') this.blast(e.x, e.y - 34, true, 'light1', 85, 150)
    else if (e.elite === 'split') for (const side of [-1, 1]) this.addEnemy({ kind: 'shroom', x: clamp(e.x + side * 46, this.minX, this.maxX) })
  }

  /** 定身解除：积攒的击退一次性爆发 */
  private release(e: Enemy) {
    const power = Math.hypot(e.storedX, e.storedY)
    this.events.push({ type: 'unbound', x: e.x, y: e.y, power })
    if (this.boon('shatter')) {
      e.storedX = e.storedY = 0
      this.blast(e.x, e.y - 40, false, 'bind', 55 * this.boon('shatter'), 130)
      return
    }
    if (power === 0) return
    e.state = 'stun'
    e.stun = 40
    e.vx = clamp(e.storedX, -20, 20)
    e.vy = clamp(e.storedY, -16, 14)
    e.bounced = false
    if (e.vy < 0) e.grounded = false
    e.storedX = e.storedY = 0
  }

  // ---------- 命中 ----------

  private resolveMelee() {
    const p = this.player
    const box = this.playerHitbox
    if (!p.move || !box || p.hitstop > 0) return
    const move = p.move
    const def = this.moves[move]

    for (const e of this.enemies) {
      if (untouchable(e) || !overlaps(box, hurtbox(e))) continue
      const log = this.hitLog.get(e.id) ?? { count: 0, frame: -Infinity }
      if (log.count >= def.hits || p.moveFrame - log.frame < def.hitGap) continue

      // 最后一段，或者判定即将结束来不及再打一段，都按收尾处理
      const final = log.count + 1 === def.hits || p.moveFrame + def.hitGap > def.startup + def.active
      this.hitLog.set(e.id, { count: final ? def.hits : log.count + 1, frame: p.moveFrame })

      if (final) this.applyHit(e, def, p.facing, move, box, true)
      else {
        // 多段的中间几下把敌人拢在身前，保证后续打得中
        const pull = move === 'whirl' ? clamp((p.x + p.facing * 40 - e.x) * 0.14, -6, 6) * p.facing : 1.2
        this.applyHit(e, {
          damage: def.tickDamage, hitstop: def.tickStop, hitstun: def.hitGap + 18, shake: Math.min(def.shake, 1.6),
          knockX: pull, knockY: 0, airKnockX: pull, airKnockY: -2.6,
        }, p.facing, move, box, false)
      }

      // 突刺一路贯穿，后面几个只略顿一下，冲势不断
      const stop = (move === 'thrust' || move === 'stoneRush') && p.hasHit ? 2 : final ? def.hitstop : def.tickStop
      if (!p.hasHit) this.onFirstHit(move)
      p.hasHit = true
      p.hitstop = Math.max(p.hitstop, Math.round(stop * this.tuning.combat.hitstopScale))
      if (!p.grounded && def.selfLift) {
        p.vy = -def.selfLift
        p.jumpRising = false
      }
    }
  }

  private onFirstHit(move: MoveId) {
    const h = this.hero
    if (move === 'launcher' && h.ranks.launcher >= 3) h.mp = Math.min(MAX_MP, h.mp + 8)
    if (move === 'cloud' && h.ranks.cloud >= 5) h.cooldowns.cloud = Math.floor(h.cooldowns.cloud / 2)
  }

  /** 蓑衣鹭正面架招：轻击只擦破点皮，架住三下就反击；重招和技能能破开架势 */
  private parried(e: Enemy, dir: Facing, move: MoveId, final: boolean, box: Rect): boolean {
    if (e.kind !== 'heron' || !this.aggro || e.state !== 'idle' || e.act || !e.grounded || e.bound > 0 || e.dizzy > 0 || e.facing !== -dir) return false
    const y = e.y - 62
    if (isHeavy(move, final)) {
      e.blocks = 0
      e.dizzy = 90
      this.events.push({ type: 'guardBreak', x: e.x, y })
      return false
    }
    e.calm = 0
    e.hitstop = Math.max(e.hitstop, 4)
    e.vx = dir * 2.2
    this.combo.linger = Math.max(this.combo.linger, 40)
    this.events.push({ type: 'block', enemy: e.id, x: Math.max(box.x, Math.min(box.x + box.w, e.x - dir * 24)), y, dir })
    if (++e.blocks >= 3) counter(this, e)
    return true
  }

  private applyHit(e: Enemy, spec: HitSpec, dir: Facing, move: MoveId, box: Rect, final: boolean, foe = false) {
    // 幻身一碰就散；碰到真身则蜃景破灭
    if (e.phantom) {
      this.dispel(e)
      return
    }
    if (e.veil > 0) this.breakVeil(e)
    if (!foe && this.parried(e, dir, move, final, box)) return
    const c = this.tuning.combat
    const s = this.tuning.skill
    const ranks = this.hero.ranks
    const bound = e.bound > 0
    const airborne = !e.grounded
    const weight = enemyDefs[e.kind].weight
    const kx = ((airborne ? spec.airKnockX : spec.knockX) * c.knockbackScale * dir) / weight
    // 重的小怪也要能被挑起来，纵向只打折一半
    const ky = ((airborne ? spec.airKnockY : spec.knockY) * c.knockbackScale) / (1 + (weight - 1) / 2)

    let power = move in skills ? rankPower(ranks[move as SkillId]) : 1
    if (bound) power *= s.boundBonus + (ranks.bind >= 5 ? 0.3 : 0)
    if (e.dizzy > 0) power *= 1.5
    const exposed = isExposed(e)
    if (exposed) power *= 1.35
    const shut = isShut(e)
    if (shut) power *= 0.3
    let crit = false
    let ambush = false
    // 妖怪之间的误伤和落石，要跟得上无底洞里越来越厚的体力
    if (foe && this.dive) power *= this.stage.power?.hp ?? 1
    if (!foe) {
      power *= (1 + this.stats.attack) * (this.edge > 0 ? 1.4 : 1) * (airborne && this.sets.puffer >= 2 ? 1.2 : 1)
      if (this.boon('giant')) power *= 1.3
      if (this.boon('brink') && this.player.hp < this.maxHp / 2) power *= 1 + this.boon('brink') * 0.45
      ambush = !!this.form?.ambush && move === this.player.move
      if (ambush) power *= AMBUSH
      const feint = this.feinted && move === this.player.move
      if (feint) power *= 1 + this.boon('feint') * 0.6
      const chance = this.stats.crit + this.boon('eyes') * 0.15
      crit = (chance > 0 && this.lucky() < chance) || feint
      if (crit) power *= 1.5 + this.stats.critDamage
      if (crit && this.boon('eyes')) for (const id of skillIds) this.hero.cooldowns[id] = Math.max(0, this.hero.cooldowns[id] - 20)
    }
    const damage = Math.max(1, Math.round(spec.damage * power))

    // 灯罩碎掉之前，体力和动作都不受影响
    const soaked = e.shield > 0
    if (soaked) {
      e.shield = Math.max(0, e.shield - damage * (move in skills || isFormMove(move) ? 1.5 : 1))
      if (e.shield === 0) this.events.push({ type: 'shieldBreak', x: e.x, y: e.y })
    } else e.hp -= damage
    e.calm = 0
    // 老蜃身形太重，打不出硬直；体力关口没闯完之前也不会倒下
    const hulk = e.kind === 'clam'
    if (hulk && e.gate < clamGates.length) e.hp = Math.max(1, e.hp)
    if (!foe && this.dive && !e.dying) {
      // 收妖葫芦：剩下一口气的小怪直接收走
      if (this.boon('reap') && !enemyDefs[e.kind].boss && e.hp > 0 && !soaked && e.hp < e.maxHp * [0, 0.18, 0.3][this.boon('reap')]) {
        e.hp = 0
        this.events.push({ type: 'reap', x: e.x, y: e.y })
      }
      if (this.boon('burn') && e.hp > 0 && this.lucky() < 0.3) {
        if (e.burn <= 0) this.events.push({ type: 'ignite', x: e.x, y: e.y })
        e.burn = BURN_FRAMES
      }
    }
    const lethal = e.hp <= 0 && !e.dying
    if (!foe) {
      this.combo = { hits: this.combo.hits + 1, damage: this.combo.damage + damage, linger: c.comboWindow }
      this.hero.mp = Math.min(MAX_MP, this.hero.mp + (move in skills ? 0 : s.mpOnHit))
      // 绝技本身不攒怒气，避免无限循环
      if (move !== 'pillar' && !this.form) this.hero.fury = Math.min(MAX_FURY, this.hero.fury + s.furyOnHit * (final ? 1 : 0.4) * (1 + this.stats.rage))
      if (this.boon('drain') && this.combo.hits % 15 === 0) this.mend(this.maxHp * [0, 0.03, 0.05][this.boon('drain')])
      if (this.stats.leech > 0 && this.player.dead === 0) this.player.hp = Math.min(this.maxHp, this.player.hp + damage * this.stats.leech)
    }

    // 霸体：韧性打空前只掉血、不后退、不中断出招。技能削韧更快，绝技直接击破
    const { boss, poise } = enemyDefs[e.kind]
    let armored = soaked
    if (poise > 0 && !soaked && this.aggro && !bound && !lethal && e.dizzy === 0 && (e.grounded || boss) && e.state === 'idle') {
      const steady = e.steady > 0 ? 0.25 : 1
      e.poise -= move === 'pillar' && steady === 1 ? Infinity : damage * (move in skills || isFormMove(move) ? 1.7 : 1) * (exposed ? 1.5 : 1) * steady
      armored = e.poise > 0
      if (!armored) {
        e.poise = poise
        this.events.push({ type: 'poiseBreak', x: e.x, y: e.y })
        // Boss 被破防后会晕一阵，这是最好的输出机会
        if (hulk) interrupt(e, 36)
        if (boss) daze(this, e, hulk ? 160 : 200)
      }
    }
    e.hitstop = Math.max(e.hitstop, Math.round(spec.hitstop * c.hitstopScale * (armored ? 0.5 : 1)))
    if (boss && !e.rage && !lethal && e.hp < e.maxHp / 2) {
      e.rage = true
      this.events.push({ type: 'rage', kind: e.kind, x: e.x, y: e.y })
    }

    const hurt = hurtbox(e)
    this.events.push({
      type: 'hit', move, enemy: e.id, kind: e.kind, damage, dir, final, bound, foe, armored, crit, soak: soaked ? 'shield' : shut ? 'shell' : null, ambush, shake: spec.shake * c.shakeScale,
      x: (Math.max(box.x, hurt.x) + Math.min(box.x + box.w, hurt.x + hurt.w)) / 2,
      y: (Math.max(box.y, hurt.y) + Math.min(box.y + box.h, hurt.y + hurt.h)) / 2,
    })

    if (hulk && !lethal) {
      if (e.gate < clamGates.length && e.hp < e.maxHp * clamGates[e.gate][0]) rally(this, e)
      return
    }
    if (armored) return
    e.facing = -dir as Facing
    interrupt(e, 36)
    e.alert = this.aggro
    if (bound && !lethal) {
      e.storedX += kx * 0.55
      e.storedY += ky * 0.55
      return
    }

    e.state = 'stun'
    e.stun = Math.round(spec.hitstun * c.hitstunScale)
    e.vx = kx
    e.bounced = false
    if (airborne || ky < 0) {
      e.vy = ky
      e.grounded = false
      e.juggle++
    }
    // 缠藤四件套：升到半空后被藤丝缠住
    if (move === 'launcher' && this.sets.vine >= 4 && !boss) e.snag = 16
    if (lethal) this.kill(e, dir)
  }

  private kill(e: Enemy, dir: Facing) {
    const { xp, boss } = enemyDefs[e.kind]
    if (boss) {
      // Boss 倒下，帮手随之溃散，并给一段慢动作
      this.slow = 90
      this.shots = []
      this.bolts = []
      this.events.push({ type: 'bossDown', kind: e.kind, x: e.x, y: e.y })
      for (const o of this.enemies) {
        if (o === e || o.state === 'dead') continue
        Object.assign(o, { state: 'dead', deadTimer: RESPAWN_FRAMES, act: null, dying: true })
        this.events.push({ type: 'vanish', kind: o.kind, x: o.x, y: o.y })
      }
    }
    e.dying = true
    e.bound = 0
    // 最后一击一定打飞，落地才消散
    e.grounded = false
    e.vy = Math.min(e.vy, -7)
    e.vx = Math.max(Math.abs(e.vx), 4.5) * dir
    this.events.push({ type: 'kill', kind: e.kind, x: e.x, y: e.y, xp })
    if (this.run) this.run.kills++
    // 收服一只小怪回一点体力。无底洞里小怪多，每只回得少些
    this.player.hp = Math.min(this.maxHp, this.player.hp + Math.round(this.maxHp * (this.dive ? KILL_HEAL : 0.07) * this.mending))
    this.gainXp(this.dive ? xp * DEEP_XP : xp)
    this.gainSand(Math.round((bounty[e.kind] ?? 0) * (e.elite ? 2 : 1) * this.greed), e.x, e.y - 40)
    this.dropLoot(e)
    // 撑灯的一倒，同伙身上的灯罩全碎
    if (e.kind === 'lotus' && !this.enemies.some((o) => o !== e && o.kind === 'lotus' && !isDead(o) && !o.dying)) {
      for (const o of this.enemies) {
        if (o.shield <= 0) continue
        o.shield = 0
        this.events.push({ type: 'shieldBreak', x: o.x, y: o.y })
      }
    }
    if (this.sets.puffer >= 4 && !boss && e.kind !== 'puffer') this.blast(e.x, e.y - 40, false, 'light1', 40, 105)
  }

  /** 莲灯两件套：回复的体力更多 */
  private get mending() {
    return this.sets.lotus >= 2 ? 1.6 : 1
  }

  // ---------- 闯关流程 ----------

  private stepRun() {
    const { run, section } = this
    if (!run || run.phase === 'won') return
    const p = this.player
    if (p.dead === 0) run.frames++
    run.maxCombo = Math.max(run.maxCombo, this.combo.hits)
    // 闯关时小怪不重生，消散动画放完就移除
    this.enemies = this.enemies.filter((e) => e.state !== 'dead' || e.deadTimer > RESPAWN_FRAMES - 30)
    if (this.dive) {
      this.stepDive(this.dive, run)
      return
    }

    if (run.phase === 'ending') {
      if (--run.timer > 0) return
      run.phase = 'won'
      // 评价越高，灵砂越多
      run.reward = this.stage.reward?.[gradeRun(run, this.stage.par)] ?? 0
      this.gainSand(run.reward, p.x, p.y - 60)
      this.events.push({ type: 'won' })
      return
    }
    if (!section || p.dead > 0) return

    if (run.phase === 'travel') {
      if (p.x < section.left + TRIGGER_DEPTH) return
      run.phase = 'fight'
      run.wave = 0
      run.timer = 50
      this.events.push({ type: 'sectionStart', index: run.section, title: section.title, tip: section.tip, boss: section.boss ? section.waves[0][0].kind : null })
      return
    }

    if (run.timer > 0) {
      if (--run.timer === 0) this.spawnWave(section.waves[run.wave], !!section.boss)
      return
    }
    if (this.enemies.some((e) => e.state !== 'dead')) return
    if (++run.wave < section.waves.length) {
      run.timer = 45
      return
    }
    if (section.boss) {
      run.phase = 'ending'
      run.timer = 150
      return
    }
    this.events.push({ type: 'sectionClear', index: run.section })
    run.section++
    run.phase = 'travel'
    this.peaches.push({ id: this.nextId++, x: clamp(p.x + p.facing * 90, section.left + EDGE, section.right - EDGE), y: -150, vy: -3, age: 0 })
  }

  // ---------- 无底洞 ----------

  /** 聚宝盆：灵砂的倍率 */
  private get greed() {
    return 1 + this.boon('greed') * 0.5
  }

  /** 从第 from 层下洞。best 是之前打通的最深一层，用来判断有没有彩头 */
  startDive(from = 1, seed = this.luck, best = 0) {
    const floor = floorAt(seed, from)
    this.dive = {
      seed, from, floor, next: floorAt(seed, from + 1), phase: 'drop', timer: 0, boons: {}, spent: [], offer: [],
      picks: openingPicks(from), drawn: 0, rerolls: 0, haul: 0, cleared: 0, best, safe: false, kept: 0,
    }
    this.run = { section: 0, wave: 0, phase: 'fight', timer: 0, frames: 0, damageTaken: 0, maxCombo: 0, kills: 0, deaths: 0, sand: 0, reward: 0 }
    this.stage = floor.stage
    this.reset()
    this.fallIn()
  }

  /** 从洞顶掉进这一层 */
  private fallIn() {
    const dive = this.dive!
    Object.assign(this.player, { y: FALL_FROM, grounded: false, airJumpsLeft: 0 })
    dive.phase = 'drop'
    dive.timer = 0
    this.run!.phase = 'fight'
    // 洞口的名牌预告下一层，好让人拿主意
    this.stage.stations!.find((s) => s.id === 'hole')!.prompt = `跳下去，${forecast(dive.next)}`
    this.events.push({ type: 'floor', depth: dive.floor.depth })
  }

  /** 换到下一层：体力、灵力、怒气和冷却都原样带下去 */
  private descend(dive: Dive) {
    const { hp } = this.player
    const { mp, fury } = this.hero
    const cooldowns = { ...this.hero.cooldowns }
    const { form } = this
    dive.floor = dive.next
    dive.next = floorAt(dive.seed, dive.floor.depth + 1)
    this.stage = dive.floor.stage
    this.reset()
    this.player.hp = hp
    this.form = form
    Object.assign(this.hero, { mp, fury, cooldowns })
    this.fallIn()
  }

  private stepDive(dive: Dive, run: LevelRun) {
    const p = this.player
    if (p.dead > 0) return
    dive.timer++
    const { waves, boss } = this.stage.sections[0]
    if (dive.phase === 'drop') {
      if (!p.grounded || dive.timer < 20) return
      if (dive.picks > 0) this.openOffer(dive)
      else this.openFloor(dive, run)
    } else if (dive.phase === 'fight') {
      if (run.timer > 0) {
        if (--run.timer > 0) return
        this.spawnWave(waves[run.wave], !!boss)
        if (this.boon('dome')) this.raiseDome()
        return
      }
      if (this.enemies.some((e) => e.state !== 'dead')) return
      if (++run.wave < waves.length) run.timer = 36
      else this.clearFloor(dive, run)
    } else if (dive.phase === 'clear') {
      // 等地上的东西都飞到手里
      if (dive.timer > 60 && (this.loot.length === 0 || dive.timer > 240)) this.openOffer(dive)
    } else if (dive.phase === 'sink') {
      if (dive.timer >= SINK_FRAMES) this.descend(dive)
    } else if (dive.phase === 'climb' && dive.timer >= SINK_FRAMES) this.endDive(true)
  }

  private openFloor(dive: Dive, run: LevelRun) {
    const { title, tip, boss, waves } = this.stage.sections[0]
    dive.phase = 'fight'
    run.wave = 0
    run.timer = 50
    this.events.push({ type: 'sectionStart', index: 0, title, tip, boss: boss ? waves[0][0].kind : null })
  }

  private raiseDome() {
    if (this.ward) return
    this.ward = true
    this.events.push({ type: 'ward', x: this.player.x, y: this.player.y })
  }

  private mend(amount: number) {
    const p = this.player
    const gain = Math.round(Math.min(this.maxHp - p.hp, amount * this.mending))
    if (gain <= 0 || p.dead > 0) return
    p.hp += gain
    this.events.push({ type: 'heal', x: p.x, y: p.y, amount: gain })
  }

  private clearFloor(dive: Dive, run: LevelRun) {
    const { depth, omen } = dive.floor
    const p = this.player
    // 头一回打通，另有彩头
    const first = depth > dive.best && milestone(depth) > 0
    const sand = Math.round(floorSand(depth, omen) * this.greed) + (first ? milestone(depth) : 0)
    dive.phase = 'clear'
    dive.timer = 0
    dive.cleared = Math.max(dive.cleared, depth)
    // 收尾时地上的装备全部飞过来，雷和石头也停了
    run.phase = 'ending'
    this.bolts = []
    this.shots = this.shots.filter((s) => s.reflected)
    this.gainSand(sand, p.x, p.y - 60)
    this.mend(this.maxHp * (isBossFloor(depth) ? BOSS_HEAL : FLOOR_HEAL))
    dive.picks++
    this.events.push({ type: 'floorClear', depth, sand, first })
  }

  private openOffer(dive: Dive) {
    dive.offer = rollOffer(
      { boons: dive.boons, ranks: this.hero.ranks, spent: dive.spent, lucky: dive.cleared > 0 && isBossFloor(dive.cleared) },
      dice(dive.seed, dive.floor.depth, 1000 + dive.drawn * 31 + dive.rerolls),
    )
    dive.phase = 'pick'
    this.events.push({ type: 'offer' })
  }

  /** 挑一个机缘 */
  takeBoon(id: BoonId): boolean {
    const { dive } = this
    if (dive?.phase !== 'pick' || !dive.offer.includes(id)) return false
    const before = this.maxHp
    dive.boons[id] = this.boon(id) + 1
    // 蟠桃宴涨多少上限，就补多少体力
    this.player.hp += this.maxHp - before
    this.picked(dive)
    return true
  }

  /** 不挑，歇一口气 */
  takeBreath(): boolean {
    const { dive } = this
    if (dive?.phase !== 'pick') return false
    this.mend(this.maxHp * BREATH)
    this.picked(dive)
    return true
  }

  /** 花此行的灵砂换一批机缘，越换越贵 */
  reroll(): boolean {
    const { dive } = this
    if (dive?.phase !== 'pick' || dive.haul < rerollCost(dive)) return false
    dive.haul -= rerollCost(dive)
    dive.rerolls++
    this.openOffer(dive)
    return true
  }

  private picked(dive: Dive) {
    dive.drawn++
    dive.picks--
    dive.timer = 0
    if (dive.picks > 0) this.openOffer(dive)
    // 开场挑完就开打；清完一层挑完，洞口和绳子才出现
    else if (this.run!.phase === 'fight') this.openFloor(dive, this.run!)
    else {
      dive.phase = 'rest'
      this.events.push({ type: 'exits' })
    }
  }

  /** 跳进洞口，去下一层 */
  sink(): boolean {
    return this.leaveFloor('sink')
  }

  /** 攀绳回去，此行所得全部带走 */
  climb(): boolean {
    return this.leaveFloor('climb')
  }

  private leaveFloor(how: 'sink' | 'climb'): boolean {
    const { dive, player: p } = this
    if (dive?.phase !== 'rest' || p.dead > 0) return false
    dive.phase = how
    dive.timer = 0
    this.endMove()
    p.x = this.stage.stations!.find((s) => s.id === (how === 'sink' ? 'hole' : 'rope'))!.x
    Object.assign(p, { vx: 0, vy: 0, y: GROUND_Y, grounded: true, running: false, dodge: 0 })
    this.events.push({ type: how, x: p.x })
    return true
  }

  /** 清完了这一层，此刻离开不会丢灵砂 */
  get atRest() {
    const phase = this.dive?.phase
    if (phase === 'clear' || phase === 'pick') return this.run?.phase === 'ending'
    return phase === 'rest' || phase === 'sink' || phase === 'climb'
  }

  /** 此刻离开能带回多少灵砂 */
  get takeHome() {
    return this.dive ? Math.floor(this.dive.haul * (this.atRest ? 1 : 1 - LOSS)) : 0
  }

  /** 这一趟结束。平安上来全数带回，倒下或半路溜走只剩一半 */
  endDive(safe = this.atRest) {
    const { dive } = this
    if (!dive || dive.phase === 'done') return
    dive.kept = Math.floor(dive.haul * (safe ? 1 : 1 - LOSS))
    dive.safe = safe
    dive.phase = 'done'
    this.bag.sand += dive.kept
    this.run!.phase = 'won'
    this.events.push({ type: 'diveOver', safe })
  }

  private spawnWave(wave: Spawn[], boss: boolean) {
    for (const spawn of wave) {
      // 不在玩家脸上刷怪
      const close = Math.abs(spawn.x - this.player.x) < 140 && !spawn.y
      const away = spawn.x >= this.player.x ? 1 : -1
      const e = this.addEnemy(close ? { ...spawn, x: clamp(this.player.x + away * 230, this.minX, this.maxX) } : spawn)
      if (!boss) continue
      // Boss 登场亮相，这段时间双方都打不到对方
      e.safe = 100
      e.cooldown = 110
    }
  }

  private stepPeaches() {
    const p = this.player
    const life = this.maxHp
    this.peaches = this.peaches.filter((n) => {
      n.age++
      n.vy = Math.min(n.vy + 0.4, 9)
      n.y = Math.min(GROUND_Y, n.y + n.vy)
      if (n.age < 20 || p.dead > 0 || Math.abs(n.x - p.x) > 40 || Math.abs(n.y - p.y) > 80) return true
      const amount = Math.min(life - p.hp, Math.round(life * PEACH_HEAL * this.mending))
      p.hp += amount
      this.events.push({ type: 'heal', x: p.x, y: p.y, amount })
      return false
    })
  }
}
