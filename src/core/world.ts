import { LOSS, type Dive } from './abyss'
import { boonPower, type BoonId } from './boons'
import { castBlock, cooldownOf, furyOf, resetSkills, stepBurn, stepEntities, stepResources, upgradeInner, upgradeSkill } from './casting'
import { resolveMelee } from './combat'
import { watch } from './copying'
import { climb, endDive, reroll, sink, startDive, takeBoon, takeBreath } from './dive'
import { enemyDefs, spawnEnemy, type Enemy, type Spawn } from './enemies'
import { ascend, enhance, equip, itemOf, refine, refit, settle, smelt, toggleLock, unequip } from './equipment'
import { newFeats, type Feats } from './feats'
import { snip } from './flyer'
import { separate, stepEnemy } from './foes'
import { formDefs, type Form } from './forms'
import { newBag, noStats, setCounts, setPower, type Bag, type Item, type SetCounts, type Slot, type Stats } from './gear'
import { placeBox, type Facing, type Rect } from './geometry'
import { pairUp } from './guards'
import { stepHeirlooms } from './heirlooms'
import { innerPower, LEECH_CAP, type InnerId } from './inner'
import { InputBuffer, type InputFrame } from './input'
import { stepRun, takeRoute } from './journey'
import { stepSpool, yank } from './kite'
import { cloneMoves, isActive, type MoveDef, type MoveId } from './moves'
import { hurtPlayer, stepPlayer, struggle, trackDoubleTap } from './player'
import { stepPuddles } from './puddles'
import { pickUp, stepLoot, stepTreats } from './rewards'
import { newCraft, stepCraft } from './ridge-gear'
import { stepShots } from './shots'
import { MAX_MP, maxHp, newHero, perkPower, skillIds, type Hero, type SkillId } from './skills'
import { dojo, STATION_REACH, type Route, type Section, type StageDef, type Station, type Zone } from './stage'
import { EDGE, GROUND_Y, grown, isDead, newRun, SINK_FRAMES, type Bolt, type Chase, type Combo, type Craft, type Crossing, type DenyReason, type Echo, type Entity, type GameEvent, type Gilt, type Gust, type HurtResult, type Leak, type Lesson, type LevelRun, type Loot, type Player, type PlayerHit, type Puddle, type Shot, type Spool, type Treat, type Trial } from './state'
import { stepStorm } from './storm'
import { cloneTuning, type Tuning } from './tuning'
import { stepVents, stepWind } from './wind'
import { stepWyrm, type Wyrm } from './wyrm'

export { overlaps, placeBox } from './geometry'
export type { Facing, Rect } from './geometry'
export * from './state'

export class World {
  tuning: Tuning
  moves: Record<MoveId, MoveDef>
  hero: Hero = newHero()
  player!: Player
  enemies: Enemy[] = []
  entities: Entity[] = []
  shots: Shot[] = []
  /** 一还三多出来的几发，等这一轮飞行物结算完再加进去 */
  extraShots: Shot[] = []
  bolts: Bolt[] = []
  /** 地上的墨洼，越靠前越早干；以及墙上正往下淌的墨 */
  puddles: Puddle[] = []
  leaks: Leak[] = []
  leakClock = 0
  /** 第三关的套装：地上的金墨、等着打出来的重影，以及墨影和墨龙还要歇多久 */
  gilt: Gilt[] = []
  echoes: Echo[] = []
  shadeRest = 0
  wyrmRest = 0
  /** 第四关的套装各自记着的事 */
  craft: Craft = newCraft()
  /** 秃笔翁画在墙上的龙 */
  wyrm: Wyrm | null = null
  /** 断线鸢甩出来的线轴 */
  spool: Spool | null = null
  /** 第四段的追逐，以及换地界时的黑场 */
  chase: Chase | null = null
  crossing: Crossing | null = null
  /** 上一帧是不是踩在墨里，和这一趟已经提点过的事 */
  wet = false
  told = new Set<'ink' | 'pair' | 'gust' | 'vent' | Lesson>()
  peaches: Treat[] = []
  /** 玉露，和连着几只小怪没掉过了 */
  dews: Treat[] = []
  dry = 0
  /** 这一刻还能吸多少血，按体力上限的几成算，会慢慢补满 */
  sip = LEECH_CAP
  /** 换得来技能点的战绩 */
  feats: Feats = newFeats()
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
  wardClock = 0
  /** 距离上一道落雷的帧数 */
  stormClock = 0
  /** 正在刮的阵风、离上一阵过了多久、最近两阵往哪边吹 */
  wind: Gust | null = null
  gustClock = 0
  gusts: Facing[] = []
  /** 石猴是不是在上升气流里，以及最近一次被风托着是哪一帧 */
  lofted = false
  rideFrame = -Infinity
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
  feinted = false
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
  buffer = new InputBuffer()
  lastTap: { dir: Facing; frame: number } | null = null
  /** 当前招式对每个目标的命中次数，以及上次命中的招式帧 */
  hitLog = new Map<number, { count: number; frame: number }>()
  nextId = 1

  constructor(tuning: Tuning = cloneTuning(), moves: Record<MoveId, MoveDef> = cloneMoves(), spawns: Spawn[] = dojo.spawns) {
    this.tuning = tuning
    this.moves = moves
    this.stage = { ...dojo, spawns }
    this.reset()
  }

  /** 进入一个场地。有分段的场地按闯关流程推进 */
  enterStage(stage: StageDef) {
    this.dive = null
    this.told.clear()
    this.dry = 0
    this.stage = stage
    this.run = stage.sections.length ? newRun('travel') : null
    this.reset()
  }

  get section(): Section | null {
    const section = this.run ? this.stage.sections[this.run.section] : null
    // 还没选路的时候，两条都不算
    return section && (!section.route || section.route === this.run!.route) ? section : null
  }

  /** 正站在岔路口，等着选路 */
  get fork() {
    const { run } = this
    return run?.phase === 'travel' && !run.route && !!this.stage.sections[run.section]?.route
  }

  /** 此刻待在哪块地界。没分地界的关卡就是一整块 */
  get zone(): Zone {
    const { x } = this.player
    return this.stage.zones?.find((z) => x >= z.left && x <= z.right) ?? { left: 0, right: this.stage.width }
  }

  /** 人和镜头此刻最多能走到哪：锁屏时是这一段，平时是这块地界 */
  get bounds(): Zone {
    return this.locked && this.section ? this.section : this.zone
  }

  /** 正站在哪样东西跟前。无底洞里要清完这一层，洞口和绳子才会出现；路牌要清完第一段才亮 */
  get station(): Station | null {
    const { x } = this.player
    if (this.dive ? this.dive.phase !== 'rest' : this.run && (!this.fork || this.crossing)) return null
    const near = (this.stage.stations ?? []).filter((s) => Math.abs(s.x - x) < STATION_REACH)
    return near.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0] ?? null
  }

  /** 场上的 Boss，不含蜃景里的幻身 */
  get boss(): Enemy | null {
    return this.enemies.find((e) => enemyDefs[e.kind].boss && !e.phantom && !e.kite?.lead && !isDead(e)) ?? null
  }

  /** 是否处于锁屏战斗中 */
  get locked() {
    return !!this.dive || this.run?.phase === 'fight' || this.run?.phase === 'ending'
  }

  get minX() {
    return this.bounds.left + EDGE
  }

  get maxX() {
    return this.bounds.right - EDGE
  }

  /** 重置站位和小怪，保留等级与技能。闯关时回到当前段落的入口 */
  reset() {
    const { run } = this
    if (run && run.phase !== 'won') {
      run.phase = 'travel'
      run.wave = 0
      run.timer = 0
      run.tally = {}
    }
    this.player = {
      x: this.entry, y: GROUND_Y, vx: 0, vy: 0, facing: 1, grounded: true, running: false,
      move: null, moveFrame: 0, hasHit: false, hitstop: 0,
      airJumpsLeft: this.airJumps, coyote: 0, jumpRising: false, airChainUsed: false,
      hp: this.maxHp, hurt: 0, invuln: 0, rooted: 0,
      dodge: 0, dodgeDir: 1, dodgeCooldown: 0, airDodged: false, mired: false, perfected: false, dead: 0, mark: 0, paid: 0,
    }
    this.sip = LEECH_CAP
    this.edge = 0
    this.crossing = null
    this.clearField()
    this.enemies = this.stage.spawns.map((s) => spawnEnemy(this.nextId++, s))
    pairUp(this.enemies)
    this.shadeRest = 0
    this.wyrmRest = 0
    this.wet = false
    this.ward = false
    this.wardClock = 0
    this.slow = 0
    this.feint = 0
    this.feinted = false
    this.form = null
    this.combo = { hits: 0, damage: 0, linger: 0 }
    this.hero.mp = this.maxMp
    this.hero.fury = 0
    for (const id of skillIds) this.hero.cooldowns[id] = 0
    this.buffer.clear()
    this.hitLog.clear()
    this.lastTap = null
    this.events = []
  }

  /** 从哪儿起步：这一段的入口；还没选路就在路牌前面 */
  private get entry() {
    const { stage, section, run } = this
    if (section) return Math.max(stage.start, section.left - 60)
    return this.fork ? stage.sections[run!.section - 1].right : stage.start
  }

  /** 场上的东西全部收走：妖怪、飞行物、地上的墨、正刮着的风。重来和换地界时用 */
  clearField() {
    this.peaches = []
    this.dews = []
    this.loot = []
    this.enemies = []
    this.entities = []
    this.shots = []
    this.bolts = []
    this.stormClock = 0
    this.wind = null
    this.gustClock = 0
    this.gusts = []
    this.lofted = false
    this.puddles = []
    this.leaks = []
    this.leakClock = 0
    this.wyrm = null
    this.spool = null
    this.chase = null
    this.gilt = []
    this.echoes = []
    this.craft = newCraft()
  }

  /** 从这一段的入口再来。地上没捡的装备先收好，因为打过的妖怪不会再掉 */
  restart() {
    const left = this.run ? this.loot : []
    this.reset()
    for (const n of left) pickUp(this, n)
  }

  /** 玩家自己要重来。打到一半的算一次倒下；还没开打就只是走回去，体力不会凭空补满 */
  retry() {
    const phase = this.run?.phase
    if (this.dive || this.crossing || phase === 'ending' || phase === 'won') return
    const { hp, dead } = this.player
    const counted = phase === 'fight' || dead > 0
    if (this.run && counted) this.run.deaths++
    this.restart()
    if (!this.run) return
    if (!counted) this.player.hp = hp
    this.emit({ type: 'retry', counted })
  }

  get playerHitbox(): Rect | null {
    const p = this.player
    if (!p.move) return null
    const def = this.moves[p.move]
    if (!def.hits || !isActive(def, p.moveFrame)) return null
    const box = placeBox(grown(def.hitbox, this.bulk), p.x, p.y, p.facing)
    const wide = (p.move === 'whirl' && this.hero.ranks.whirl >= 3 ? 1 + perkPower.whirl.range : 1) * this.reach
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
    return this.form ? 1 : 1 + this.boon('long') * boonPower.long.reach
  }

  /** 法天象地后的体型 */
  get bulk() {
    return this.boon('giant') ? 1 + boonPower.giant.size : 1
  }

  get airJumps() {
    return this.form ? 0 : this.tuning.jump.airJumps + this.boon('leap')
  }

  /** 头一回碰上什么新鲜事，提点一句。一趟只说一次 */
  hint(what: Lesson) {
    if (this.told.has(what)) return
    this.told.add(what)
    this.emit({ type: 'hint', what })
  }

  emit(...events: GameEvent[]) {
    this.events.push(...events)
  }

  get maxHp() {
    return Math.round((maxHp(this.hero.level) + this.stats.hp) * (1 + this.boon('life') * boonPower.life.hp) * (1 + this.hero.inner.vigor * innerPower.vigor.hp))
  }

  get maxMp() {
    return MAX_MP + this.hero.inner.sea * innerPower.sea.mp
  }

  lucky() {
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
    trackDoubleTap(this, input)
    stepResources(this)
    struggle(this, input)

    if (this.player.hitstop > 0) this.player.hitstop--
    else if (this.dive && ['sink', 'climb', 'done'].includes(this.dive.phase)) this.buffer.clear()
    else if (this.crossing && this.crossing.t < SINK_FRAMES) this.buffer.clear()
    else {
      stepPlayer(this, input)
      this.buffer.tick()
    }
    watch(this)

    // 子弹时间里小怪每 3 帧才动 1 帧
    if (this.slow > 0) this.slow--
    const foesMove = this.slow === 0 || this.frame % 3 === 0
    for (const e of this.enemies) {
      if (e.hitstop > 0) e.hitstop--
      else if (foesMove) stepEnemy(this, e)
    }
    if (foesMove) separate(this)

    resolveMelee(this)
    snip(this)
    yank(this)
    stepShots(this, foesMove)
    if (foesMove) stepStorm(this)
    if (foesMove) stepWyrm(this)
    if (foesMove) stepSpool(this)
    if (foesMove) stepWind(this)
    stepVents(this)
    stepPuddles(this)
    stepEntities(this)
    stepHeirlooms(this)
    stepCraft(this)
    stepBurn(this)
    stepTreats(this)
    stepLoot(this)
    stepRun(this)
    if (this.combo.linger > 0 && --this.combo.linger === 0) this.combo = { hits: 0, damage: 0, linger: 0 }
  }

  /** 换上存档或新的行囊 */
  useBag(bag: Bag) {
    this.bag = bag
    refit(this)
  }

  /** 妖怪还没认出来 */
  get disguised() {
    return !!this.form && this.form.veil > 0
  }

  /** 听瀑崖和练武场里随便变，不耗怒气 */
  get freeForm() {
    return !this.run || this.freeCast
  }

  supported(x: number, y: number) {
    return y >= GROUND_Y || this.stage.platforms.some((f) => Math.abs(f.y - y) < 0.01 && x >= f.x && x <= f.x + f.w)
  }

  /** 从 from 落到 to 的途中最先碰到的表面，没有则返回 null */
  surface(x: number, from: number, to: number): number | null {
    const tops = this.stage.platforms.filter((f) => x >= f.x && x <= f.x + f.w && from <= f.y && to >= f.y).map((f) => f.y)
    if (tops.length > 0) return Math.min(...tops)
    return to >= GROUND_Y ? GROUND_Y : null
  }

  /** 某个位置正下方的地面高度，用来画影子 */
  floorBelow(x: number, y: number) {
    const tops = this.stage.platforms.filter((f) => x >= f.x && x <= f.x + f.w && f.y >= y - 0.01).map((f) => f.y)
    return tops.length > 0 ? Math.min(...tops) : GROUND_Y
  }

  /** 莲灯两件套：回复的体力更多 */
  get mending() {
    return this.sets.lotus >= 2 ? 1 + setPower.lotus.mend : 1
  }

  /** 玉露和吐纳回灵力的倍率：装备的灵力恢复，加上九转金丹 */
  get clarity() {
    return 1 + this.stats.spirit + this.boon('pill') * boonPower.pill.regen
  }

  /** 聚宝盆：灵砂的倍率 */
  get greed() {
    return 1 + this.boon('greed') * boonPower.greed.sand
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

  // ---------- 对外入口 ----------
  // 界面、画面和测试从这里进来，实际做事的是各个模块

  upgradeSkill(id: SkillId): boolean {
    return upgradeSkill(this, id)
  }

  upgradeInner(id: InnerId): boolean {
    return upgradeInner(this, id)
  }

  /** 散功重修：本事和内功都退回初始，返还全部技能点 */
  resetSkills() {
    return resetSkills(this)
  }

  equip(id: number): boolean {
    return equip(this, id)
  }

  unequip(slot: Slot): boolean {
    return unequip(this, slot)
  }

  /** 行囊里和身上的装备都找得到 */
  itemOf(id: number): Item | null {
    return itemOf(this, id)
  }

  /** 熔成灵砂。穿在身上的要先卸下，上了锁的不熔 */
  smelt(id: number): number {
    return smelt(this, id)
  }

  toggleLock(id: number): boolean {
    return toggleLock(this, id)
  }

  /** 锻打：提升主属性，上限由品质决定 */
  enhance(id: number): boolean {
    return enhance(this, id)
  }

  /** 淬炼：重抽一条副属性，先放在一边等玩家拿主意 */
  refine(id: number, index: number): boolean {
    return refine(this, id, index)
  }

  /** 淬炼的结果换上，或者作罢保留原来的 */
  settle(accept: boolean): boolean {
    return settle(this, accept)
  }

  /** 升品：锻到顶之后再往上走一档 */
  ascend(id: number): boolean {
    return ascend(this, id)
  }

  castBlock(id: SkillId): DenyReason | null {
    return castBlock(this, id)
  }

  furyOf(id: SkillId) {
    return furyOf(this, id)
  }

  cooldownOf(id: SkillId) {
    return cooldownOf(this, id)
  }

  /** 小怪的攻击碰到玩家 */
  hurtPlayer(hit: PlayerHit, dir: Facing): HurtResult {
    return hurtPlayer(this, hit, dir)
  }

  /** 在岔路口选一条路 */
  takeRoute(route: Route): boolean {
    return takeRoute(this, route)
  }

  /** 从第 from 层下洞。best 是之前打通的最深一层，用来判断有没有彩头 */
  startDive(from = 1, seed = this.luck, best = 0) {
    return startDive(this, from, seed, best)
  }

  /** 挑一个机缘 */
  takeBoon(id: BoonId): boolean {
    return takeBoon(this, id)
  }

  /** 不挑，歇一口气 */
  takeBreath(): boolean {
    return takeBreath(this)
  }

  /** 花此行的灵砂换一批机缘，越换越贵 */
  reroll(): boolean {
    return reroll(this)
  }

  /** 跳进洞口，去下一层 */
  sink(): boolean {
    return sink(this)
  }

  /** 攀绳回去，此行所得全部带走 */
  climb(): boolean {
    return climb(this)
  }

  /** 这一趟结束。平安上来全数带回，倒下或半路溜走只剩一半 */
  endDive(safe = this.atRest) {
    return endDive(this, safe)
  }
}
