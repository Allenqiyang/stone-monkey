import Phaser from 'phaser'
import { anchorAt, attackPhase } from '../core/ai'
import {
  attacks, BLAST_RADIUS, BOLT_HALF, BOLT_LOCK, BOLT_WARN, DIVE_LOCK, DROP_LOCK, DROP_REACH, GULP_REACH, HOOK_HEIGHT, HOOK_RANGE, QUAKE_REACH, SNARE_LOCK, SNARE_RADIUS, type AttackId,
} from '../core/attacks'
import { boonDefs, type BoonId } from '../core/boons'
import { FixedClock } from '../core/clock'
import { THRUST_DRAG, type FormMove } from '../core/moves'
import { enemyDefs, spawnEnemy, type Enemy } from '../core/enemies'
import { FORM_INTRO, formDefs } from '../core/forms'
import { emptyInput } from '../core/input'
import { itemName, rarityNames, type Item } from '../core/gear'
import type { LevelId, StageDef, Station, StationId } from '../core/stage'
import { hurtbox, PILLAR_FALL, SINK_FRAMES, placeBox, type World } from '../core/world'
import { gearKey, makePart, registerArt } from './art'
import { Sfx } from './audio'
import { Background, buildProps, drawGround, drawPlatform, HORIZON, VIEW_H, VIEW_W } from './background'
import { clamp01, lerp, type G } from './draw'
import { Effects, preloadEffects, prepareEffects } from './effects'
import { EnemyRig, type Guise } from './enemy'
import { Homestead } from './home'
import { Hud, label } from './hud'
import { Keyboard } from './keyboard'
import { ClonePool, GhostTrail, MonkeyRig } from './monkey'
import { moodAt } from './cavern'
import { Pit } from './pit'
import { drawRain, drawSplashes } from './rain'

/** 画布按 2 倍分辨率渲染，高清屏上不发虚 */
export const RENDER_SCALE = 2
/** 战斗镜头的放大倍数 */
const ZOOM = 1.25
/** 一屏能看到的世界宽度 */
const SPAN = VIEW_W / ZOOM
const NUMBER_POOL = 24
/** 七个分身，加上蜃楼套装的两个分身和一道蜃影；满把毫毛还会再多几个 */
const MAX_CLONES = 18
const ROOT_LIFE = 34

/** 变身后的招式各用妖怪的哪套动作 */
const guiseActs: Record<FormMove, Guise['act']> = { stone1: 'punch', stone2: 'chop', stone3: 'slam', stoneDrop: 'slam', stoneRush: 'charge' }
/** 变身后围巾系的位置和尾巴根，以脚底为原点、面朝右 */
const disguises = { brute: { neck: { x: -14, y: -82 }, hip: { x: -26, y: -30 } } }
const DENY_LINES = { dodge: '石头身子，闪不动', skill: '变身时只会 J 和 U，按 Q 变回来', cooldown: '还在喘气，等等再冲', fury: '怒气攒满才能变身' }

/** 每种飞行物的贴图与拖尾颜色 */
const shotLooks: Partial<Record<AttackId, { key: string; trail: number }>> = {
  petal: { key: 'petalShot', trail: 0xff9fc0 },
  drip: { key: 'oilDrop', trail: 0xff8a3c },
  pearls: { key: 'pearlShot', trail: 0xb9a5ff },
}
const BOSS_LINES: Partial<Record<Enemy['kind'], { summon: string; rage: string }>> = {
  bell: { summon: '哑钟唤来了帮手', rage: '裂口燃起，哑钟发怒了' },
  clam: { summon: '老蜃唤来了帮手', rage: '楼台晃动，老蜃发怒了' },
}

export interface ViewOptions {
  speed: number
  showBoxes: boolean
  showFrames: boolean
  paused: boolean
  volume: number
}

export interface SceneHooks {
  viewChanged: () => void
  won: () => void
  /** 按下 Esc：在主页是出行，在关卡里是暂歇 */
  escape: () => void
  /** 主页里与某处打交道 */
  visit: (id: StationId) => void
  cleared: (id: LevelId) => boolean
  /** 无底洞打通过的最深一层 */
  depth: () => number
  /** 摆出机缘让玩家挑；以及这一趟结束 */
  offer: () => void
  diveOver: () => void
  heroChanged: () => void
  togglePanel: () => void
  toggleBag: () => void
  toggleTuning: () => void
  bagChanged: () => void
  panelOpen: () => boolean
}

/** 各档品质的光色 */
const GRADES = [0xd8c7a0, 0x7fe39a, 0xc58bff, 0xffc83d]
const GRADE_TEXT = ['#e8dcc0', '#9df0b0', '#dcb4ff', '#ffd75e']

export type UiSound = 'page' | 'insight' | 'realm' | 'scatter' | 'equip' | 'enhance' | 'smelt' | 'deny' | 'quench' | 'ascend' | 'lock'

export class GameScene extends Phaser.Scene {
  private clock = new FixedClock()
  private lastTime = 0
  private keyboard!: Keyboard
  private sfx = new Sfx()
  private monkey!: MonkeyRig
  private clones!: ClonePool
  private rigs = new Map<number, EnemyRig>()
  private runes: Phaser.GameObjects.Image[] = []
  private pillars: Phaser.GameObjects.Image[] = []
  private rideCloud!: Phaser.GameObjects.Image
  private ghosts!: GhostTrail
  private orbs: Phaser.GameObjects.Image[] = []
  private orbLayer!: Phaser.GameObjects.Container
  /** 破土而出的树根，以及缠在玩家脚上的那一丛 */
  private roots: { image: Phaser.GameObjects.Image; age: number }[] = []
  private shackle!: Phaser.GameObjects.Image
  private effects!: Effects
  private hud!: Hud
  private background!: Background
  private skyRoot!: Phaser.GameObjects.Container
  private ground!: G
  private props!: Phaser.GameObjects.Container
  /** 变身后代替石猴出场的妖怪骨骼 */
  private skin: EnemyRig | null = null
  private skinLayer!: Phaser.GameObjects.Container
  private actor: Enemy = spawnEnemy(0, { kind: 'brute', x: 0 })
  private homestead: Homestead | null = null
  private pit: Pit | null = null
  /** 灯灭时的暗幕，盖在角色上、特效下 */
  private shade!: Phaser.GameObjects.Container
  private scarfG!: G
  /** 进游戏时要说的一句话 */
  greeting = ''
  /** 主页的名牌和气泡，盖在角色上面 */
  private signs!: Phaser.GameObjects.Container
  private signG!: G
  /** 当前画面对应的场地，换场地时重建布景 */
  private built: StageDef | null = null
  private waves: Phaser.GameObjects.Image[] = []
  private peaches: Phaser.GameObjects.Image[] = []
  private loot: { beam: Phaser.GameObjects.Image; icon: Phaser.GameObjects.Image }[] = []
  /** 抛出去的铁锚，和石猴身上的灯罩 */
  private anchors: Phaser.GameObjects.Image[] = []
  private ward!: Phaser.GameObjects.Image
  private stage!: Phaser.GameObjects.Container
  private enemyLayer!: Phaser.GameObjects.Container
  private shadows!: G
  private trailG!: G
  private overlay!: G
  private screen!: G
  private numbers: Phaser.GameObjects.Text[] = []
  private camX = 0
  private camY = 0
  private time0 = 0
  private prev = { x: 0, y: 0, cx: 0, cy: 0, enemies: new Map<number, { x: number; y: number }>() }

  constructor(
    private world: World,
    private view: ViewOptions,
    private art: Map<string, HTMLCanvasElement>,
    private hooks: SceneHooks,
  ) {
    super('game')
  }

  preload() {
    preloadEffects(this)
  }

  create() {
    registerArt(this, this.art)
    prepareEffects(this)
    this.skyRoot = this.add.container(0, 0).setScale(RENDER_SCALE)

    this.stage = this.add.container(0, 0)
    const graphics = () => this.add.graphics()
    const layer = () => this.add.container(0, 0)
    this.ground = graphics()
    this.shadows = graphics()
    this.enemyLayer = layer()
    this.trailG = graphics().setBlendMode(Phaser.BlendModes.ADD)
    this.overlay = graphics()
    const scarfG = graphics()
    this.scarfG = scarfG
    const [back, pillarLayer, cloneLayer, front, props, ghostLayer, rootLayer] = [layer(), layer(), layer(), layer(), layer(), layer(), layer()]
    this.orbLayer = layer()
    this.shade = layer()
    this.skinLayer = layer()
    this.props = props
    this.ghosts = new GhostTrail(this, ghostLayer)
    this.shackle = makePart(this, 'snare').setVisible(false)
    this.ward = makePart(this, 'lampShade').setVisible(false)
    for (let i = 0; i < 4; i++) {
      const image = makePart(this, 'snare').setVisible(false)
      rootLayer.add(image)
      this.roots.push({ image, age: ROOT_LIFE })
    }
    this.monkey = new MonkeyRig(this, scarfG)
    this.clones = new ClonePool(this, cloneLayer, MAX_CLONES)
    this.rideCloud = makePart(this, 'cloud').setVisible(false)
    for (let i = 0; i < 2; i++) this.pillars.push(makePart(this, 'pillar').setVisible(false))
    pillarLayer.add(this.pillars)
    this.stage.add([
      props, this.ground, back, this.shadows, pillarLayer, this.enemyLayer, cloneLayer, ghostLayer, scarfG, this.monkey.puppet.root, this.skinLayer,
      this.shackle, rootLayer, this.rideCloud, this.shade, this.ward, this.orbLayer, this.trailG, front, this.overlay,
    ])
    this.effects = new Effects(this, front, back)
    this.signG = graphics()
    this.signs = layer()
    this.stage.add([this.signG, this.signs])
    for (let i = 0; i < NUMBER_POOL; i++) {
      const t = label(this, 0, 0, 22, '#fff2c9', RENDER_SCALE * ZOOM).setOrigin(0.5).setVisible(false)
      this.numbers.push(t)
      this.stage.add(t)
    }

    this.screen = graphics()
    const hud = this.add.container(0, 0).setScale(RENDER_SCALE)
    this.hud = new Hud(this, hud, RENDER_SCALE)

    this.keyboard = new Keyboard()
    this.keyboard.onKey = (code) => this.handleKey(code)
    this.input.on('pointerdown', (at: Phaser.Input.Pointer) => {
      const station = this.stationAt(at)
      if (station) this.visit(station)
    })
    this.input.on('pointermove', (at: Phaser.Input.Pointer) => {
      this.game.canvas.style.cursor = this.stationAt(at) ? 'pointer' : ''
    })
    this.refit()
    this.buildStage()
    // 第一帧画面就要有小怪，不能等逻辑帧
    this.syncRigs()
    this.camX = this.cameraTarget().x
    this.savePrevious()
    this.lastTime = performance.now()
    if (this.greeting) this.hud.say(this.greeting, '#ecd0ff', 260)
  }

  /** 换装后更新外观，分身也跟着换 */
  refit() {
    const { armor, weapon } = this.world.bag.worn
    this.monkey.puppet.wear(armor?.theme, weapon?.theme)
    this.clones.wear(armor?.theme, weapon?.theme)
    this.homestead?.dress()
  }

  /** 鼠标点在主页的哪样东西上 */
  private stationAt(at: Phaser.Input.Pointer): Station | null {
    // 洞里要等洞口和绳子出现
    if (this.hooks.panelOpen() || !(this.homestead || this.world.dive?.phase === 'rest')) return null
    const x = this.camX + at.x / RENDER_SCALE / ZOOM
    const y = (at.y / RENDER_SCALE - HORIZON) / ZOOM + this.camY
    if (y < -270 || y > 12) return null
    return this.world.stage.stations?.find((s) => Math.abs(s.x - x) < 78) ?? null
  }

  /** 与主页里的东西打交道；在无底洞里则是跳下去或攀绳回去 */
  private visit(station: Station) {
    const { sfx, hud, homestead } = this
    if (station.id === 'hole') this.world.sink()
    else if (station.id === 'rope') this.world.climb()
    if (!homestead) return
    sfx.unlock()
    if (station.needs && !this.hooks.cleared(station.needs)) {
      sfx.deny()
      hud.say(station.vacant!.prompt, '#ffd0b0')
    } else if (station.id === 'bell') {
      if (homestead.ringBell()) sfx.bell(1, 0.6)
      hud.say('铛——钟声绕着山崖转了三圈', '#bfeccf')
    } else if (station.id === 'pond') {
      if (homestead.tickle()) sfx.mirage()
      hud.say('老蜃打了个嗝，吐出几盏河灯', '#e6dcff')
    } else this.hooks.visit(station.id)
  }

  /** 供界面播放音效 */
  playUi(name: UiSound) {
    const { sfx } = this
    sfx.unlock()
    if (name === 'insight' || name === 'realm') sfx.insight(name === 'realm')
    else sfx[name]()
  }

  /** 行囊打开后，新装备提示清零 */
  seenLoot() {
    this.hud.fresh = 0
  }

  private buildStage() {
    const { stage } = this.world
    if (this.built === stage) return
    this.built = stage
    this.background = new Background(this, this.skyRoot, stage)
    this.background.lanterns = this.hooks.cleared('ferry')
    drawGround(this.ground, stage)
    for (const f of stage.platforms) drawPlatform(this.ground, f, stage)
    buildProps(this, this.props, stage)
    this.signs.removeAll(true)
    this.signG.clear()
    this.game.canvas.style.cursor = ''
    this.homestead = stage.id !== 'home' ? null : new Homestead(this, this.props, this.signs, this.world, this.effects, {
      cleared: this.hooks.cleared, fresh: () => this.hud.fresh, clink: (gain) => this.sfx.clink(gain), depth: this.hooks.depth,
    }, RENDER_SCALE * ZOOM)
    this.pit?.destroy()
    this.shade.removeAll(true)
    this.pit = stage.id === 'abyss' ? new Pit(this, this.shade, this.orbLayer, this.signs, this.world, RENDER_SCALE * ZOOM) : null
    this.sfx.ambience(stage.id === 'ferry' ? 'rain' : stage.id === 'home' ? 'falls' : stage.id === 'abyss' ? 'cave' : null)
    if (this.homestead) this.hud.banner(stage.name, this.hooks.cleared('cloud') ? '歇歇脚，再出发' : '四处走走，按 E 打交道；山门在右手边')
    this.camX = this.cameraTarget().x
    this.camY = this.pit ? this.cameraTarget().y : 0
    this.syncRigs()
    this.savePrevious()
  }

  private handleKey(code: string) {
    this.sfx.unlock()
    const global: Record<string, () => void> = { KeyC: this.hooks.togglePanel, KeyB: this.hooks.toggleBag, KeyT: this.hooks.toggleTuning }
    if (global[code]) {
      global[code]()
      return
    }
    if (this.hooks.panelOpen()) return
    if (code === 'Escape') {
      this.hooks.escape()
      return
    }
    const { station } = this.world
    if (code === 'KeyE' && station) {
      this.visit(station)
      return
    }
    if (code === 'Digit1') this.view.showBoxes = !this.view.showBoxes
    else if (code === 'Digit2') this.view.paused = !this.view.paused
    else if (code === 'Digit3') {
      this.view.paused = true
      this.tick()
    } else if (code === 'KeyR' && !this.homestead && !this.pit) this.world.reset()
    else return
    this.hooks.viewChanged()
  }

  update() {
    const now = performance.now()
    const delta = now - this.lastTime
    this.lastTime = now
    this.sfx.volume = this.view.volume
    const panel = this.hooks.panelOpen()
    if (this.keyboard.enabled === panel) {
      this.keyboard.enabled = !panel
      this.keyboard.clear()
    }
    this.buildStage()
    const stopped = this.view.paused || panel
    this.sfx.hush(stopped)
    if (!stopped) {
      const steps = this.clock.advance(delta * this.view.speed)
      for (let i = 0; i < steps; i++) this.tick()
    }
    this.render(stopped ? 1 : this.clock.alpha)
  }

  /** 推进一个逻辑帧，并把事件交给特效和音效 */
  tick(input = this.keyboard?.read() ?? emptyInput) {
    this.savePrevious()
    this.time0++
    this.world.step(input)
    this.syncRigs()
    this.handleEvents()
    this.emitMoveEffects()
    this.tickForm()
    this.monkey.tick(this.world)
    for (const e of this.world.enemies) this.rigs.get(e.id)?.tick(e, this.world.slow > 0)
    this.ghosts.tick()
    for (const root of this.roots) if (root.age < ROOT_LIFE) root.age++
    this.effects.tick()
    this.homestead?.tick()
    this.pit?.tick()
    // 洞顶不时滴下一滴水
    if (this.pit && this.time0 % 67 === 0 && Math.random() < 0.45) this.sfx.drip()
    this.hud.tick(this.world)

    const target = this.cameraTarget()
    this.camX = lerp(this.camX, target.x, 0.11)
    this.camY = lerp(this.camY, target.y, 0.13)
  }

  /** 变身时把玩家的动作转成妖怪骨骼的姿势 */
  private tickForm() {
    const { world, monkey } = this
    const { form, player: p } = world
    if (!form) {
      this.skin?.root.destroy()
      this.skin = null
      monkey.disguise = null
      return
    }
    if (!this.skin) {
      this.skin = new EnemyRig(this, form.kind, true)
      this.skinLayer.add(this.skin.root)
      this.skin.respawn()
    }
    monkey.disguise = disguises[form.kind]
    const guise: Guise = { act: null, wind: 0, strike: 0, rec: 0, pace: p.running && !p.move ? 1.7 : 1 }
    if (p.move) {
      const def = world.moves[p.move]
      const t = p.moveFrame - def.startup
      guise.act = guiseActs[p.move as FormMove]
      if (t <= 0) guise.wind = Math.max(0.01, p.moveFrame / def.startup)
      // 坠山在空中一直高举双拳，落地才砸下
      else if (t <= def.active && p.move === 'stoneDrop') guise.wind = 1
      // 判定第一帧拳头就要到位，不能慢半拍
      else if (t <= def.active) guise.strike = Math.max(0.34, t / def.active)
      else guise.rec = Math.min(1, (t - def.active) / def.recovery)
    }
    this.skin.guise = guise
    Object.assign(this.actor, { x: p.x, y: p.y, facing: p.facing, grounded: p.grounded, hitstop: p.hitstop, walk: !p.move && Math.abs(p.vx) > 0.6 ? p.facing : 0, size: world.bulk, hp: form.hp })
    this.skin.tick(this.actor, false)
  }

  /** 小怪列表变化（如重置）时，同步创建或销毁对应的骨骼 */
  private syncRigs() {
    const alive = new Set(this.world.enemies.map((e) => e.id))
    for (const [id, rig] of this.rigs) {
      if (alive.has(id)) continue
      rig.root.destroy()
      this.rigs.delete(id)
    }
    for (const e of this.world.enemies) {
      if (this.rigs.has(e.id)) continue
      const rig = new EnemyRig(this, e.kind)
      this.rigs.set(e.id, rig)
      this.enemyLayer.add(rig.root)
    }
    while (this.runes.length < this.world.enemies.length) {
      const rune = this.add.image(0, 0, 'magic_05').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd75e).setVisible(false)
      this.runes.push(rune)
      this.stage.addAt(rune, this.stage.getIndex(this.enemyLayer) + 1)
    }
  }

  private savePrevious() {
    const p = this.world.player
    const enemies = new Map(this.world.enemies.map((e) => [e.id, { x: e.x, y: e.y }]))
    this.prev = { x: p.x, y: p.y, cx: this.camX, cy: this.camY, enemies }
  }

  private cameraTarget() {
    const { player: p, locked, section, stage } = this.world
    let focus = p.x + p.facing * 50
    // Boss 战把镜头往 Boss 那边带，登场时居中亮相
    const { boss } = this.world
    // 蜃景期间不能偏向真身，否则镜头就泄了底
    if (boss && boss.veil === 0) focus = p.x + Math.max(-420, Math.min(420, boss.x - p.x)) * (boss.safe > 20 ? 0.55 : 0.36)
    const left = locked && section ? section.left : 0
    const right = locked && section ? section.right : stage.width
    return { x: Math.max(left, Math.min(right - SPAN, focus - SPAN / 2)), y: Math.min(0, (p.y + 130) * 0.6) }
  }

  private handleEvents() {
    const { sfx, effects: fx, hud } = this
    for (const e of this.world.events) {
      switch (e.type) {
        case 'swing':
          sfx.swing(e.move)
          break
        case 'hit':
          sfx.hit(e.armored ? 1 : e.shake)
          this.rigs.get(e.enemy)?.hit(e.final, e.armored)
          fx.hit({ ...e, power: e.armored ? Math.min(2, e.shake) : e.shake })
          if (!e.foe) hud.hit()
          if (e.ambush) fx.shout(e.x, e.y - 96, '偷袭', '#ffe14d')
          break
        case 'jump':
          sfx.jump(e.air)
          if (e.air) {
            this.monkey.airJump()
            fx.puff(e.x, e.y)
          } else fx.dust(e.x, e.y, 6)
          break
        case 'land':
          sfx.land(e.speed)
          this.monkey.land(e.speed)
          fx.dust(e.x, e.y, 6)
          break
        case 'transform':
          sfx.transform()
          fx.transform(e.x, e.y)
          hud.say(this.world.enemies.some((n) => n.state !== 'dead' && n.kind !== 'dummy') ? '妖怪还没认出你，先下手就是偷袭' : `变成了${formDefs[e.kind].name}，J 抡拳，U 蛮冲`, '#d8f0a0', 130)
          break
        case 'formEnd':
          sfx.revert()
          if (e.reason === 'broken') sfx.shatter()
          fx.revert(e.x, e.y, e.reason === 'broken')
          if (e.reason === 'broken') hud.say('皮囊碎了，本体没事', '#ffd0b0')
          break
        case 'formDeny':
          sfx.deny()
          hud.say(DENY_LINES[e.reason], '#ffb9a0')
          if (e.reason === 'fury') hud.denyForm()
          break
        case 'reveal':
          if (e.ambush) hud.say('', undefined, 0)
          else hud.say('露馅了', '#ffb9a0')
          break
        case 'skinHit':
          sfx.stoneHit(e.heavy)
          fx.skinHit(e.x, e.y, e.dir, e.damage, e.heavy)
          this.skin?.hit(e.heavy, !e.heavy)
          break
        case 'stomp':
          if (e.reach > 150) sfx.slam()
          else sfx.tread(1.4)
          fx.stomp(e.x, e.y, e.reach)
          break
        case 'thrust': {
          // 与突刺姿势里的棍子对齐，棍子变长、身子变大时跟着变
          const { reach, bulk } = this.world
          fx.thrust(e.x, e.y - 46 * bulk, e.dir, (104 + 74 * reach) * bulk, e.speed, THRUST_DRAG, e.y)
          break
        }
        case 'slamLand':
          sfx.slam()
          break
        case 'shock':
          sfx.slam()
          fx.shock(e.x, true, e.y)
          break
        case 'enemyLand':
          sfx.land(e.speed)
          fx.dust(e.x, e.y, 8, 3)
          break
        case 'cast':
          sfx.cast(e.skill)
          if (e.skill === 'pillar') fx.burst(e.x, e.y - 90, 0xffc04d, 1.3)
          break
        case 'cloneSpawn':
          sfx.pop()
          fx.burst(e.x, e.y - 40, 0xffd75e, 0.7)
          break
        case 'pillarHit':
          sfx.pillar()
          fx.pillarHit(e.x, e.scale)
          break
        case 'bound':
          fx.bound(e.x, e.y)
          break
        case 'unbound':
          fx.unbound(e.x, e.y, e.power)
          break
        case 'kill':
          sfx.kill()
          fx.kill(e.x, e.y, e.kind)
          this.hooks.heroChanged()
          break
        case 'vanish':
          fx.vanish(e.x, e.y, e.kind)
          break
        case 'respawn':
          fx.puff(e.x, -10)
          for (const enemy of this.world.enemies) if (enemy.x === e.x && enemy.state === 'idle') this.rigs.get(enemy.id)?.respawn()
          break
        case 'levelUp':
          sfx.levelUp()
          fx.levelUp(this.world.player.x, this.world.player.y)
          hud.say(`升到 ${e.level} 级，获得 1 点技能点`)
          this.hooks.heroChanged()
          break
        case 'deny':
          sfx.deny()
          hud.deny(e.skill, e.reason)
          break
        case 'windup':
          sfx.windup(e.attack)
          break
        case 'shoot':
          sfx.shoot()
          break
        case 'shotPop':
          sfx.pop()
          fx.shotPop(e.x, e.y)
          break
        case 'reflect':
          sfx.reflect()
          fx.reflect(e.x, e.y, e.dir)
          break
        case 'erupt': {
          sfx.roots()
          fx.erupt(e.x)
          const root = this.roots.reduce((a, b) => (a.age > b.age ? a : b))
          root.age = 0
          root.image.setPosition(e.x, 4)
          break
        }
        case 'quake':
          sfx.slam()
          fx.shock(e.x, true)
          break
        case 'crash':
          sfx.slam()
          fx.crash(e.x, e.dir)
          break
        case 'dizzy':
          sfx.dizzy()
          break
        case 'poiseBreak':
          sfx.kill()
          fx.armorBreak(e.x, e.y)
          break
        case 'escape':
          sfx.pop()
          if (e.kind === 'vine') {
            fx.erupt(e.from)
            fx.erupt(e.to)
          } else if (e.kind === 'lotus') {
            fx.burst(e.from, -44, 0xff9fc0, 0.8)
            fx.burst(e.to, -44, 0xff9fc0, 0.8)
          } else {
            fx.burst(e.from, -44, 0x4de8d4, 0.8)
            fx.burst(e.to, -44, 0x4de8d4, 0.8)
          }
          this.rigs.get(e.enemy)?.respawn()
          break
        case 'dodge':
          sfx.dodge()
          if (this.world.player.grounded) fx.dust(e.x, e.y, 5, 3)
          break
        case 'perfect':
          sfx.perfect()
          fx.perfect(e.x, e.y)
          hud.say('看破', '#bfe4ff')
          break
        case 'playerHit':
          sfx.hurt(e.damage)
          fx.playerHit(e.x, e.y, e.dir, e.damage)
          break
        case 'rooted':
          hud.say('双脚被缠住，连按左右挣脱', '#e9b0ff')
          break
        case 'unrooted':
          sfx.pop()
          fx.erupt(e.x)
          break
        case 'playerDown':
          sfx.down()
          hud.say('石猴倒下了，稍后原地重整', '#ffb9a0')
          break
        case 'revive':
          sfx.levelUp()
          fx.revive(e.x)
          break
        case 'spawn':
          fx.burst(e.x, e.y - 40, 0xb9a0ff, 0.7)
          sfx.pop()
          for (const enemy of this.world.enemies) if (enemy.x === e.x && enemy.y === e.y) this.rigs.get(enemy.id)?.respawn()
          break
        case 'sectionStart':
          hud.banner(e.boss ? `Boss · ${enemyDefs[e.boss].name}` : e.title, e.tip)
          if (e.boss === 'clam') sfx.mirage()
          else if (e.boss) sfx.bell(0.7, 0.7)
          else sfx.windup('butt')
          break
        case 'sectionClear':
          sfx.levelUp()
          hud.say('此路已清，继续前进')
          break
        case 'heal':
          sfx.heal()
          fx.heal(e.x, e.y, e.amount)
          break
        case 'wave':
          sfx.bell(1, 0.45)
          fx.bellRing(e.x, -40, 320)
          break
        case 'summon':
          fx.bellRing(e.x, -80, 420, e.kind === 'clam' ? 0xc7b8ee : undefined)
          hud.say(BOSS_LINES[e.kind]?.summon ?? '', '#ffd0b0')
          break
        case 'rage':
          if (e.kind === 'clam') {
            sfx.thunder()
            this.background.lightning(1)
          } else sfx.bell(0.6, 0.7)
          fx.bellRing(e.x, e.y - 70, 620, e.kind === 'clam' ? 0xc7b8ee : undefined)
          hud.say(BOSS_LINES[e.kind]?.rage ?? '', '#ff9a7a')
          break
        case 'bossDown':
          sfx.pillar()
          sfx.bell(0.5, 0.8)
          fx.bossDown(e.x, e.y, e.kind)
          if (e.kind === 'clam') hud.say('满河灯火，重见天日', '#ffe0a0')
          break
        case 'dash':
          sfx.dodge()
          fx.dash(e.x, e.dir)
          break
        case 'stab':
          sfx.land(12)
          fx.stab(e.x)
          break
        case 'block':
          sfx.block()
          fx.block(e.x, e.y, e.dir)
          this.rigs.get(e.enemy)?.hit(false, true)
          hud.hit()
          break
        case 'guardBreak':
          sfx.shatter()
          fx.guardBreak(e.x, e.y)
          break
        case 'shield':
          sfx.heal()
          fx.shade(e.x, e.y - 50)
          break
        case 'shieldBreak':
          sfx.shatter()
          fx.shadeBreak(e.x, e.y - 50)
          break
        case 'blast':
          sfx.blast()
          fx.blast(e.x, e.y)
          break
        case 'hooked':
          sfx.hook()
          hud.say('被铁锚勾住了，落地就闪', '#ffd0b0')
          break
        case 'choke':
          fx.choke(e.x, e.y)
          hud.say('河灯在它肚里炸开了，趁现在', '#ffe14d')
          break
        case 'surge':
          sfx.tide()
          break
        case 'mirage':
          sfx.mirage()
          for (const x of e.xs) fx.mist(x, 0)
          fx.mist(this.world.player.x, 0, 5)
          hud.say('蜃景：脚下有影子的才是真身', '#e6dcff')
          break
        case 'dispel':
          sfx.pop()
          fx.mist(e.x, e.y, 7)
          break
        case 'veilBreak':
          sfx.shatter()
          fx.veilBreak(e.x, e.y)
          break
        case 'pry':
          sfx.shatter()
          fx.pry(e.x, e.y)
          break
        case 'boltWarn':
          if (e.rock) sfx.block()
          else sfx.charge()
          break
        case 'bolt':
          if (e.rock) {
            sfx.slam()
            fx.rockfall(e.x)
            break
          }
          sfx.thunder()
          fx.bolt(e.x)
          this.background.lightning(0.9)
          break
        case 'ward':
          sfx.heal()
          fx.shade(e.x, e.y - 44)
          break
        case 'wardBreak':
          sfx.shatter()
          fx.shadeBreak(e.x, e.y - 44)
          break
        case 'tug':
          sfx.hook()
          fx.tug(e.from, e.to, e.y)
          break
        case 'drop':
          sfx.drop(e.item.rarity)
          fx.drop(e.x, e.y, GRADES[e.item.rarity], e.item.rarity)
          break
        case 'loot': {
          sfx.loot()
          fx.loot(e.x, e.y, GRADES[e.item.rarity])
          const name = `${rarityNames[e.item.rarity]} · ${itemName(e.item)}`
          if (e.sand > 0) hud.say(`行囊已满，${name} 熔成 ${e.sand} 灵砂`, '#ffb9a0')
          else {
            hud.fresh++
            hud.say(`获得 ${name}`, GRADE_TEXT[e.item.rarity])
          }
          this.hooks.bagChanged()
          break
        }
        case 'sand': {
          const { x, y } = this.world.player
          fx.sand(e.x, e.y, e.amount, x, y - 44)
          sfx.sand()
          hud.gainSand()
          this.hooks.bagChanged()
          break
        }
        case 'snag':
          sfx.roots()
          fx.bound(e.x, e.y)
          break
        case 'chime':
          sfx.bell(1.2, 0.5)
          fx.bellRing(e.x, -50, 900)
          break
        case 'nova':
          sfx.gust(e.boon === 'leap' ? 0.5 : 1)
          if (e.boon === 'undying') sfx.boon(true)
          fx.nova(e.boon, e.x, e.y, e.reach)
          break
        case 'ignite':
          sfx.sizzle()
          fx.ignite(e.x, e.y)
          break
        case 'burn':
          fx.burnTick(e.x, e.y, e.damage)
          break
        case 'reap': {
          const { x, y } = this.world.player
          sfx.reap()
          fx.reap(e.x, e.y, x, y - 44)
          break
        }
        case 'feint':
          sfx.perfect()
          fx.feint(e.x, e.y)
          break
        case 'echo':
          sfx.pop()
          hud.say('念念不忘，再放一次', '#bfeccf')
          break
        case 'floorClear':
          sfx.levelUp()
          if (e.first) hud.banner(`打通第 ${e.depth} 层`, `头一回到这么深，另得彩头，共 ${e.sand} 灵砂`)
          else hud.say(`第 ${e.depth} 层已清，得 ${e.sand} 灵砂`)
          break
        case 'offer':
          sfx.offer()
          this.hooks.offer()
          break
        case 'exits':
          this.openPit()
          break
        case 'sink':
          sfx.descend()
          hud.say('', undefined, 0)
          break
        case 'climb':
          sfx.climb()
          hud.say('', undefined, 0)
          break
        case 'diveOver':
          if (e.safe) sfx.fanfare()
          this.hooks.diveOver()
          break
        case 'won':
          sfx.fanfare()
          this.hooks.won()
      }
    }
  }

  /** 把逻辑帧之外产生的事件交给特效和音效，比如在界面里挑完机缘 */
  flush() {
    this.syncRigs()
    this.handleEvents()
    this.world.events = []
  }

  /** 洞口塌开，垂绳落下 */
  private openPit() {
    const { dive, stage } = this.world
    const hole = stage.stations?.find((s) => s.id === 'hole')
    if (!dive || !hole) return
    this.sfx.collapse()
    this.hud.dismiss()
    this.effects.collapse(hole.x, moodAt(dive.next.depth).glow)
    this.hud.say('洞口开了：接着往下，还是攀绳回去？', '#ffe9a0', 150)
  }

  /** 新得一道机缘 */
  gainBoon(id: BoonId) {
    const { player: p } = this.world
    const { rare } = boonDefs[id]
    this.sfx.boon(!!rare)
    this.effects.burst(p.x, p.y - 44, rare ? 0xff8a5a : 0xffd75e, 1.5)
    this.hud.gainBoon(id)
  }

  /** 石头身子走一步震一下；蛮冲时刨土带风 */
  private emitFormEffects() {
    const p = this.world.player
    const gait = p.running ? 14 : 24
    if (p.grounded && !p.move && Math.abs(p.vx) > 1.2 && this.time0 % gait === 0) {
      this.sfx.tread(p.running ? 1 : 0.7)
      this.effects.dust(p.x - p.facing * 16, p.y, 3, 2)
      this.effects.shake(p.running ? 1.8 : 1)
    }
    if (p.move !== 'stoneRush' || p.hitstop > 0 || Math.abs(p.vx) < 5) return
    if (this.time0 % 2 === 0) this.effects.rushTrail(p.x, p.y, p.facing)
    if (this.time0 % 9 === 0) {
      this.sfx.tread(1.2)
      this.effects.shake(2.4)
    }
  }

  /** 招式进行中持续冒出的特效 */
  private emitMoveEffects() {
    const p = this.world.player
    const dashing = p.dodge > 0 || (p.move === 'cloud' && p.moveFrame > 3) || (p.move === 'thrust' && p.moveFrame > 5 && Math.abs(p.vx) > 4)
    if (dashing && p.hitstop === 0 && this.time0 % 4 === 0) this.ghosts.drop(this.monkey, p.x, p.y, p.facing)
    for (const s of this.world.shots) {
      if (s.wave) {
        if (this.time0 % 4 === 0) this.effects.dust(s.x, 0, 1, 1)
      } else if (this.time0 % 2 === 0) this.effects.shotTrail(s.x, s.y, s.reflected, shotLooks[s.act]?.trail)
    }
    for (const b of this.world.bolts) if (!b.rock && b.age < BOLT_WARN && this.time0 % 2 === 0) this.effects.boltCharge(b.x)
    for (const e of this.world.enemies) {
      if (e.act === 'gulp' && attackPhase(e)?.phase === 'active' && e.hitstop === 0) for (let i = 0; i < 2; i++) this.effects.inhale(e.x + e.facing * 52, -50, e.facing)
      if (e.burn > 0 && (this.time0 + e.id) % 4 === 0) this.effects.smoulder(e.x, e.y)
      if (e.kind === 'clam' && e.act === 'mirage' && this.time0 % 3 === 0) this.effects.mist(e.x, 0, 1)
    }
    if (this.world.form) this.emitFormEffects()
    // 回马枪蓄着的时候，棍尖有寒光
    if (this.world.feint > 0 && this.time0 % 5 === 0) {
      const tip = this.monkey.staffTip(p.x, p.y, p.facing)
      this.effects.glint(tip.x, tip.y)
    }
    if (p.running && p.grounded && !p.move && this.world.frame % 9 === 0) this.effects.dust(p.x - p.facing * 14, p.y, 2, 1)
    if (!p.move || p.hitstop > 0) return
    const def = this.world.moves[p.move]
    const active = p.moveFrame > def.startup && p.moveFrame <= def.startup + def.active
    const first = p.moveFrame === def.startup + 1
    if (p.move === 'whirl' && active) {
      this.effects.whirlTick(p.x, p.y, p.moveFrame)
      if (p.moveFrame % 7 === 0) this.sfx.whirl()
    } else if (p.move === 'cloud' && active) this.effects.cloudDash(p.x, p.y, p.facing)
    else if (p.move === 'bind' && first) this.effects.bindCast(p.x + p.facing * 20, p.y - 60)
    else if (p.move === 'thrust') {
      const speed = Math.abs(p.vx)
      if (p.moveFrame > def.startup && speed > 2.5) this.effects.thrustTrail(p.x, p.y, p.facing, clamp01(speed / 12))
    } else if (p.move === 'light4' && active && (p.moveFrame - def.startup) % def.hitGap === 1) {
      this.effects.add({
        tex: 'arc4_1', frames: [1, 2, 3, 4, 5, 6].map((i) => `arc4_${i}`), x: p.x + p.facing * 92, y: p.y - 50, from: 130, life: 8,
        // 素材朝右上 45 度，旋转后水平刺出
        rot: p.facing > 0 ? Math.PI / 4 : -Math.PI * 0.75,
      })
    }
  }

  private render(alpha: number) {
    const { world, effects } = this
    const p = world.player
    const o = this.prev
    // 重置等瞬移不做插值
    const near = (from: number, to: number) => (Math.abs(to - from) > 80 ? to : lerp(from, to, alpha))
    const px = near(o.x, p.x)
    const py = near(o.y, p.y)
    const camX = lerp(o.cx, this.camX, alpha)
    const camY = lerp(o.cy, this.camY, alpha)
    this.background.scroll(camX * ZOOM, this.time0)

    // 重击时镜头以画面中心瞬间推近
    const shake = this.view.paused ? { x: 0, y: 0 } : effects.shakeOffset()
    const zoom = 1 + effects.punch
    const scale = RENDER_SCALE * ZOOM * zoom
    const centerX = (VIEW_W / 2) * RENDER_SCALE
    const centerY = 320 * RENDER_SCALE
    this.stage.setScale(scale).setPosition(
      centerX + (-camX * ZOOM * RENDER_SCALE - centerX) * zoom + shake.x * RENDER_SCALE,
      centerY + ((HORIZON - camY * ZOOM) * RENDER_SCALE - centerY) * zoom + shake.y * RENDER_SCALE,
    )

    this.shadows.clear()
    this.overlay.clear()
    world.enemies.forEach((e, i) => {
      const from = o.enemies.get(e.id) ?? e
      const x = near(from.x, e.x)
      const y = near(from.y, e.y)
      // 幻身没有影子，这是分辨真假的线索
      if (e.state !== 'dead' && !e.phantom) this.shadow(x, y, enemyDefs[e.kind].body.w)
      if (e.veil > 0 && !e.phantom) this.shadow(x, y, enemyDefs[e.kind].body.w * 1.2)
      this.rigs.get(e.id)?.draw(e, x, y)
      this.drawRune(this.runes[i], e, x, y)
      this.healthBar(e, x, y)
    })
    for (let i = world.enemies.length; i < this.runes.length; i++) this.runes[i].setVisible(false)
    for (const n of world.entities) if (n.kind === 'clone' && n.age > 0) this.shadow(n.x, n.y, 40)
    this.shadow(px, py, world.form ? 84 : 46)
    this.drawWarnings()
    this.drawBolts()
    this.drawAnchors(o.enemies, near)
    this.drawBlessing()
    if (world.stage.id === 'ferry') drawSplashes(this.shadows, this.time0, this.camX, SPAN)
    this.drawShots(alpha)
    this.drawWaves(alpha)
    this.drawPeaches()
    this.drawLoot()
    this.drawRoots(px, py)

    this.drawPillars()
    this.clones.draw(world)
    this.monkey.reach = world.reach
    this.drawMonkey(px, py)
    // 受击后的无敌时间用闪烁表示
    this.monkey.puppet.root.setAlpha(p.invuln > 0 && p.hurt === 0 && p.dead === 0 && this.time0 % 8 < 4 ? 0.45 : 1)
    const leaving = world.dive?.phase === 'sink' || world.dive?.phase === 'climb'
    this.ward.setVisible(world.ward && !leaving).setPosition(px, py - 44).setScale((1 / 5) * 1.02).setRotation(this.time0 * 0.012).setAlpha(0.6 + Math.sin(this.time0 * 0.08) * 0.15)
    const riding = p.move === 'cloud' && p.moveFrame <= world.moves.cloud.startup + world.moves.cloud.active + 3
    this.rideCloud.setVisible(riding).setPosition(px, py + 2 + Math.sin(this.time0 * 0.5) * 1.5).setFlipX(p.facing < 0)

    this.trailG.clear()
    this.monkey.drawTrail(this.trailG)
    this.pit?.drawRocks(this.shadows)
    effects.draw(this.overlay)
    if (this.view.showBoxes) this.drawBoxes()
    this.drawNumbers()
    if (this.homestead) {
      this.signG.clear()
      this.homestead.draw(this.signG, camX)
    }
    if (this.pit) {
      this.signG.clear()
      this.pit.draw(this.shadows, this.signG, camX, px, py)
    }

    this.screen.clear()
    if (world.stage.id === 'ferry') drawRain(this.screen, this.time0, camX * ZOOM, RENDER_SCALE)
    if (effects.flash > 0) this.screen.fillStyle(effects.flashColor, effects.flash).fillRect(0, 0, VIEW_W * RENDER_SCALE, VIEW_H * RENDER_SCALE)
    this.drawScreenTint()
    this.drawPlunge()
    this.hud.draw(world, this.view)
  }

  /** 石猴本体。法天象地时以脚底为中心放大，跳洞时缩小旋转，攀绳时往上走 */
  private drawMonkey(px: number, py: number) {
    const { world, monkey, scarfG, trailG } = this
    const p = world.player
    const { dive } = world
    const t = dive && (dive.phase === 'sink' || dive.phase === 'climb') ? clamp01(dive.timer / SINK_FRAMES) : 0
    const y = dive?.phase === 'climb' ? py - t ** 1.7 * 460 : py
    monkey.draw(px, y, p.facing, p.vx, p.vy)
    const { root } = monkey.puppet
    const k = world.bulk * (dive?.phase === 'sink' ? 1 - t * 0.78 : 1)
    for (const g of [scarfG, trailG]) g.setScale(k).setPosition(px * (1 - k), y * (1 - k))
    if (this.skin) this.drawSkin(this.skin, px, y, dive?.phase === 'sink' ? 1 - t * 0.78 : 1, t)
    root.setPosition(px + (root.x - px) * k, y + (root.y - y) * k).setScale(root.scaleX * k, root.scaleY * k)
    if (dive?.phase === 'sink') root.setRotation(t * 5 * p.facing).setY(root.y + t * t * 34)
    scarfG.setAlpha(dive?.phase === 'sink' ? 1 - t * 1.6 : 1)
  }

  /** 变身后的妖怪身子。快到时间时忽隐忽现，提醒要变回来了 */
  private drawSkin(skin: EnemyRig, px: number, y: number, k: number, t: number) {
    const { form, player: p } = this.world
    skin.draw(this.actor, px, y)
    const { root } = skin
    root.setPosition(px + (root.x - px) * k, y + (root.y - y) * k).setScale(root.scaleX * k, root.scaleY * k)
    if (k < 1) root.setRotation(t * 5 * p.facing)
    if (!form) return
    const fading = form.left < 130 && form.left % 18 < 7
    const dodging = p.invuln > 0 && p.hurt === 0 && form.age > FORM_INTRO + 12 && this.time0 % 8 < 4
    root.setAlpha(fading ? 0.45 : dodging ? 0.72 : 1)
  }

  /** 上下楼层时画面渐黑渐亮 */
  private drawPlunge() {
    const { dive } = this.world
    if (!dive) return
    const t = clamp01(dive.timer / SINK_FRAMES)
    const dark =
      dive.phase === 'drop' ? clamp01(1 - (dive.timer - 4) / 22)
        : dive.phase === 'sink' ? clamp01((t - 0.35) / 0.6)
          : dive.phase === 'climb' ? clamp01((t - 0.5) / 0.5)
            : dive.phase === 'done' && dive.safe ? 1 : 0
    if (dark > 0) this.screen.fillStyle(0x05040a, dark).fillRect(0, 0, VIEW_W * RENDER_SCALE, VIEW_H * RENDER_SCALE)
  }

  /** 地面上的攻击预警。范围与真实判定一致，颜色越实表示越快出手 */
  private drawWarnings() {
    const g = this.shadows
    for (const e of this.world.enemies) {
      const phase = attackPhase(e)
      if (!phase || phase.phase !== 'windup') continue
      const { k } = phase
      if (e.act === 'slam') {
        g.fillStyle(0xff4a36, 0.12 + 0.12 * k).fillEllipse(e.x, 4, QUAKE_REACH * 2, 26)
        const box = placeBox(attacks.slam.box, e.x, e.y, e.facing)
        g.fillStyle(0xff4a36, 0.25 + 0.4 * k).fillEllipse(box.x + box.w / 2, 4, box.w * k, 20 * k)
      } else if (e.act === 'charge') {
        for (let i = 0; i < 6; i++) {
          const x = e.x + e.facing * (70 + i * 52)
          const lit = (this.time0 * 0.12 - i) % 6
          g.fillStyle(0xff4a36, lit >= 0 && lit < 2 ? 0.75 : 0.25)
          g.fillTriangle(x, -5, x, 13, x + e.facing * 30, 4)
        }
      } else if (e.act === 'snare') {
        const locked = e.actFrame >= e.windup - SNARE_LOCK
        const color = locked ? 0xff4a6a : 0xc74ee8
        g.fillStyle(color, locked ? 0.55 : 0.28).fillEllipse(e.aimX, 4, SNARE_RADIUS * 2 * (0.5 + k * 0.5), 20)
        g.lineStyle(3, color, 0.95).strokeEllipse(e.aimX, 4, SNARE_RADIUS * 2, 24)
      } else if (e.act === 'drop') {
        const locked = e.actFrame >= e.windup - DROP_LOCK
        g.fillStyle(0xff4a36, 0.14).fillEllipse(e.aimX, 4, DROP_REACH * 2, 30)
        g.fillStyle(0xff4a36, locked ? 0.7 : 0.35).fillEllipse(e.aimX, 4, 130 * (0.4 + k * 0.6), 22)
        if (locked) g.lineStyle(4, 0xffe14d, 0.95).strokeEllipse(e.aimX, 4, 136, 26)
      } else if (e.act === 'clap' || e.act === 'snap' || e.act === 'riposte') {
        const box = placeBox(attacks[e.act].box, e.x, e.y, e.facing)
        g.fillStyle(0xff4a36, 0.25 + 0.4 * k).fillEllipse(box.x + box.w / 2, 4, box.w * k, 20 * k)
      } else if (e.act === 'peck') {
        // 一道细长的剑路，指明会刺多远
        g.fillStyle(0xff4a36, 0.2 + 0.45 * k).fillTriangle(e.x + e.facing * 20, -3, e.x + e.facing * 20, 11, e.x + e.facing * (20 + 176 * k), 4)
      } else if (e.act === 'dive') {
        const locked = e.actFrame >= e.windup - DIVE_LOCK
        g.fillStyle(0xff4a36, locked ? 0.6 : 0.28).fillEllipse(e.aimX, 4, 84 * (0.4 + k * 0.6), 18)
        if (locked) g.lineStyle(3, 0xffe14d, 0.95).strokeEllipse(e.aimX, 4, 88, 21)
      } else if (e.act === 'burst') {
        g.fillStyle(0xff6a2c, 0.1 + 0.2 * k).fillEllipse(e.x, 4, BLAST_RADIUS * 2, 28)
        g.lineStyle(2 + k * 2, 0xff5a2c, 0.35 + 0.6 * k * (Math.sin(this.time0 * (0.3 + k)) * 0.5 + 0.5)).strokeEllipse(e.x, 4, BLAST_RADIUS * 2, 28)
      } else if (e.act === 'drip') {
        g.fillStyle(0xff6a2c, 0.2 + 0.4 * k).fillEllipse(e.x, 4, 40 * k, 12)
      } else if (e.act === 'hook') {
        // 锚要飞过的路线，画在它真正的高度上
        for (let i = 0; i < 9; i++) {
          const x = e.x + e.facing * (64 + (i * HOOK_RANGE) / 9)
          const lit = (this.time0 * 0.16 - i) % 9
          g.fillStyle(0xff4a36, lit >= 0 && lit < 3 ? 0.7 : 0.16 + 0.16 * k).fillRect(x - 13, e.y - HOOK_HEIGHT - 2, 26, 4)
        }
      } else if (e.act === 'gulp') {
        const mouth = e.x + e.facing * 52
        g.fillStyle(0xa88cff, 0.1 + 0.16 * k).fillTriangle(mouth, 4, mouth + e.facing * GULP_REACH * k, -9, mouth + e.facing * GULP_REACH * k, 17)
        for (let i = 0; i < 6; i++) {
          const x = mouth + e.facing * (60 + ((i * 76 - this.time0 * 3) % 456 + 456) % 456)
          g.fillStyle(0xd8ccff, 0.6 * k).fillTriangle(x + e.facing * 18, -4, x + e.facing * 18, 12, x, 4)
        }
      } else if (e.act === 'surge') {
        // 潮头会从两边来，在场地两端先泛起水光
        for (const [x, dir] of [[this.world.minX, 1], [this.world.maxX, -1]]) {
          for (let i = 0; i < 5; i++) g.fillStyle(0x7fe0ff, 0.2 + 0.5 * k).fillEllipse(x + dir * i * 40 * k, 4, 30, 11)
        }
      } else if (e.act === 'toll') {
        // 声纹从钟底向两侧推开，提示要跳
        for (const side of [-1, 1]) {
          for (let i = 0; i < 4; i++) g.fillStyle(0x6ff0d0, 0.2 + 0.5 * k).fillEllipse(e.x + side * (80 + i * 46 * k), 4, 26, 10)
        }
      }
    }
  }

  /** 落雷：预警时一道细光从天而降，锁定后变黄，随后劈下 */
  private drawBolts() {
    const g = this.shadows
    const top = this.overlay
    for (const b of this.world.bolts) {
      if (b.rock) continue
      const left = BOLT_WARN - b.age
      if (left > 0) {
        const k = b.age / BOLT_WARN
        const locked = left <= BOLT_LOCK
        const color = locked ? 0xffe14d : 0x9fd0ff
        g.fillStyle(color, 0.2 + 0.3 * k).fillEllipse(b.x, 4, BOLT_HALF * 2 * (0.5 + k * 0.5), 20)
        g.lineStyle(3, color, 0.95).strokeEllipse(b.x, 4, BOLT_HALF * 2, 24)
        g.fillStyle(color, (locked ? 0.2 : 0.09) * (0.6 + Math.sin(this.time0 * 0.9) * 0.4)).fillRect(b.x - BOLT_HALF * (1 - k * 0.7), -640, BOLT_HALF * 2 * (1 - k * 0.7), 644)
        continue
      }
      // 每帧重新抖出一条折线，主干之外带两根分叉
      const fade = 1 + left / 14
      for (const [width, color, alpha] of [[17, 0x6fa8ff, 0.35], [8, 0xbfdcff, 0.8], [3.4, 0xffffff, 1]] as const) {
        top.lineStyle(width * fade, color, alpha * fade)
        let x = b.x + Math.sin(b.id + this.time0) * 46
        let y = -640
        for (let i = 0; i < 11; i++) {
          const nx = i === 10 ? b.x : b.x + Math.sin(b.id * 3.7 + i * 2.3 + Math.floor(this.time0 / 3)) * 30
          const ny = y + 58.6
          top.lineBetween(x, y, nx, ny)
          if (i === 4 || i === 7) top.lineBetween(nx, ny, nx + (i === 4 ? 62 : -54), ny + 70)
          x = nx
          y = ny
        }
      }
    }
  }

  /** 抛出去的铁锚和绷直的铁链 */
  private drawAnchors(from: Map<number, { x: number; y: number }>, near: (a: number, b: number) => number) {
    const list = this.world.enemies.filter((e) => anchorAt(e))
    while (this.anchors.length < list.length) {
      const image = makePart(this, 'anchor')
      this.anchors.push(image)
      this.orbLayer.add(image)
    }
    const g = this.overlay
    this.anchors.forEach((image, i) => {
      const e = list[i]
      image.setVisible(!!e)
      if (!e) return
      const at = anchorAt(e)!
      const x = at.x + near(from.get(e.id)?.x ?? e.x, e.x) - e.x
      const hand = e.x + e.facing * 52
      const tail = x - e.facing * 40
      const links = Math.max(1, Math.floor(Math.abs(tail - hand) / 11))
      for (let n = 0; n <= links; n++) {
        const t = n / links
        const lx = lerp(hand, tail, t)
        const ly = lerp(e.y - 62, at.y, t) + Math.sin(t * Math.PI) * (e.reeling ? 2 : 12)
        g.lineStyle(4.4, 0x1c1728, 1).strokeEllipse(lx, ly, 10, n % 2 ? 4 : 8)
        g.lineStyle(2, 0xc98a5a, 1).strokeEllipse(lx, ly, 10, n % 2 ? 4 : 8)
      }
      image.setPosition(x, at.y).setScale((e.facing * 1) / 5, 1 / 5).setRotation(Math.sin(this.time0 * 0.5) * 0.08)
    })
  }

  /** 撑灯时从莲灯引向同伙的一缕光，看得出她在照应谁 */
  private drawBlessing() {
    const g = this.overlay
    for (const e of this.world.enemies) {
      if (e.act !== 'bless' || e.state !== 'idle') continue
      const phase = attackPhase(e)
      const ally = this.world.enemies.find((o) => o.id === e.ally && o.state !== 'dead')
      if (!ally || phase?.phase !== 'windup') continue
      const [x0, y0, x1, y1] = [e.x + e.facing * 34, e.y - 78, ally.x, ally.y - enemyDefs[ally.kind].body.h / 2]
      for (let i = 0; i < 14; i++) {
        const t = (i / 14 + this.time0 * 0.02) % 1
        if (t > phase.k) continue
        g.fillStyle(0xffb0d0, 0.85 * (1 - t * 0.4)).fillCircle(lerp(x0, x1, t), lerp(y0, y1, t) - Math.sin(t * Math.PI) * 46, 4.6 - t * 1.8)
      }
    }
  }

  /** 钟浪和潮头都是贴地推进的一道浪 */
  private drawWaves(alpha: number) {
    const list = this.world.shots.filter((s) => s.wave)
    while (this.waves.length < list.length) {
      const image = makePart(this, 'waveCrest')
      this.waves.push(image)
      this.orbLayer.add(image)
    }
    const base = 1 / 5
    this.waves.forEach((image, i) => {
      const s = list[i]
      image.setVisible(!!s)
      if (!s) return
      const grow = Math.min(1, s.age / 8) * base
      image.setTexture(s.act === 'surge' ? 'tideCrest' : 'waveCrest').setPosition(s.x - s.vx * (1 - alpha), 4).setScale(Math.sign(s.vx) * grow, grow * (1 + Math.sin(this.time0 * 0.5) * 0.08))
    })
  }

  /** 掉落的装备：图标浮在一道光柱里，品质越高光柱越亮 */
  private drawLoot() {
    const list = this.world.loot
    while (this.loot.length < list.length) {
      const beam = this.add.image(0, 0, 'light_03').setBlendMode(Phaser.BlendModes.ADD).setOrigin(0.5, 0.78)
      const icon = makePart(this, gearKey('weapon', 'shroom'))
      this.orbLayer.add([beam, icon])
      this.loot.push({ beam, icon })
    }
    this.loot.forEach(({ beam, icon }, i) => {
      const n = list[i]
      beam.setVisible(!!n)
      icon.setVisible(!!n)
      if (!n) return
      const item: Item = n.item
      const pulse = 1 + Math.sin(this.time0 * 0.09 + n.id) * 0.12
      icon.setTexture(gearKey(item.slot, item.theme)).setPosition(n.x, n.y - 14 + Math.sin(this.time0 * 0.07 + n.id) * 3).setScale((1 / 5) * 0.82)
      beam.setPosition(n.x, n.y + 10).setTint(GRADES[item.rarity]).setAlpha((0.16 + item.rarity * 0.09) * pulse).setScale(0.11, (0.42 + item.rarity * 0.16) * pulse)
    })
  }

  private drawPeaches() {
    const list = this.world.peaches
    while (this.peaches.length < list.length) {
      const image = makePart(this, 'peach')
      this.peaches.push(image)
      this.orbLayer.add(image)
    }
    this.peaches.forEach((image, i) => {
      const n = list[i]
      image.setVisible(!!n)
      if (n) image.setPosition(n.x, n.y - 22 + Math.sin(this.time0 * 0.08) * 4).setScale((1 / 5) * (1.3 + Math.sin(this.time0 * 0.1) * 0.06))
    })
  }

  private drawShots(alpha: number) {
    const shots = this.world.shots.filter((s) => !s.wave)
    while (this.orbs.length < shots.length) {
      const orb = makePart(this, 'orb')
      this.orbs.push(orb)
      this.orbLayer.add(orb)
    }
    const base = 1 / 5
    this.orbs.forEach((orb, i) => {
      const s = shots[i]
      orb.setVisible(!!s)
      if (!s) return
      // 按速度回推，得到与角色一致的插值位置
      const back = 1 - alpha
      const pulse = base * (1 + Math.sin(this.time0 * 0.4 + s.id) * 0.08)
      const look = s.reflected ? null : shotLooks[s.act]
      orb.setTexture(s.feather ? 'featherShot' : s.reflected ? 'orbGold' : (look?.key ?? 'orb'))
      orb.setPosition(s.x - s.vx * back, s.y - s.vy * back).setScale(s.vx < 0 ? -pulse : pulse, pulse).setRotation(0)
      // 花瓣和羽刃朝着飞行方向
      if (s.feather || look?.key === 'petalShot') orb.setScale(pulse).setRotation(Math.atan2(s.vy, s.vx))
    })
  }

  private drawRoots(px: number, py: number) {
    const base = 1 / 5
    for (const { image, age } of this.roots) {
      image.setVisible(age < ROOT_LIFE)
      if (age >= ROOT_LIFE) continue
      const rise = age < 6 ? age / 6 : clamp01((ROOT_LIFE - age) / 12)
      image.setScale(base * (0.8 + rise * 0.2), base * 1.1 * rise)
    }
    const { rooted } = this.world.player
    this.shackle.setVisible(rooted > 0)
    // 快挣脱时抖得更厉害
    if (rooted > 0) this.shackle.setPosition(px + Math.sin(this.time0 * 1.3) * (rooted < 35 ? 2.4 : 0.8), py + 5).setScale(base * 0.78, base * 0.62)
  }

  private drawScreenTint() {
    const { world } = this
    const [w, h] = [VIEW_W * RENDER_SCALE, VIEW_H * RENDER_SCALE]
    const g = this.screen
    if (world.slow > 0) g.fillStyle(0x3a5cff, 0.16 * clamp01(world.slow / 12)).fillRect(0, 0, w, h)
    if (world.player.dead > 0) g.fillStyle(0x0a0612, 0.5).fillRect(0, 0, w, h)
    const life = world.player.hp / world.maxHp
    if (life >= 0.3 || world.player.dead > 0) return
    // 体力过低：屏幕四周泛红
    const pulse = 0.1 + Math.sin(this.time0 * 0.12) * 0.05
    for (let i = 0; i < 5; i++) {
      const t = 26 * (i + 1)
      g.fillStyle(0xff2a1a, pulse * 0.6)
      g.fillRect(0, 0, w, t).fillRect(0, h - t, w, t).fillRect(0, t, t, h - t * 2).fillRect(w - t, t, t, h - t * 2)
    }
  }

  private shadow(x: number, y: number, width: number) {
    const floor = this.world.floorBelow(x, y)
    const t = clamp01(1 + (y - floor) / 340)
    this.shadows.fillStyle(0x0e0a18, 0.2 + 0.3 * t).fillEllipse(x, floor + 5, width * (0.7 + 0.8 * t), 5 + 6 * t)
  }

  /** 定身符阵：即将解除时闪烁提醒 */
  private drawRune(rune: Phaser.GameObjects.Image | undefined, e: Enemy, x: number, y: number) {
    if (!rune) return
    rune.setVisible(e.bound > 0)
    if (e.bound <= 0) return
    const { h } = enemyDefs[e.kind].body
    const blink = e.bound < 30 && e.bound % 8 < 4 ? 0.35 : 1
    rune.setPosition(x, y - h / 2).setRotation(this.time0 * 0.04).setScale((h * 1.7) / 256).setAlpha(0.42 * blink)
  }

  private healthBar(e: Enemy, x: number, y: number) {
    const def = enemyDefs[e.kind]
    // Boss 的血条画在屏幕顶部
    if (def.boss || e.state === 'dead' || !Number.isFinite(def.hp) || (e.hp >= e.maxHp && e.shield <= 0)) return
    const w = def.body.w * e.size + 8
    const top = y - def.body.h * e.size - (e.kind === 'heron' || e.kind === 'lotus' ? 42 : 20)
    const ratio = (v: number) => clamp01(v / e.maxHp) * w
    const g = this.overlay
    g.fillStyle(0x17101f, 0.85).fillRect(x - w / 2 - 2, top - 2, w + 4, 9)
    g.fillStyle(0xfff0c0, 1).fillRect(x - w / 2, top, ratio(this.rigs.get(e.id)?.lagHp ?? e.hp), 5)
    g.fillStyle(0xe8432f, 1).fillRect(x - w / 2, top, ratio(e.hp), 5)
    // 有霸体的小怪多一条韧性，打空就能破防
    if (def.poise > 0) g.fillStyle(e.dizzy > 0 ? 0xffe14d : 0xc9c2f0, 1).fillRect(x - w / 2, top + 8, clamp01(e.poise / def.poise) * w, 3)
  }

  private drawPillars() {
    const list = this.world.entities.filter((n) => n.kind === 'pillar')
    this.pillars.forEach((image, i) => {
      const n = list[i]
      image.setVisible(!!n && n.age >= 0)
      if (!n) return
      // 落点预警圈
      const warn = clamp01((n.age + 14) / 14)
      if (n.age < PILLAR_FALL) this.shadows.fillStyle(0xffb347, 0.4 * warn).fillEllipse(n.x, 3, 190 * n.scale * warn, 22 * warn)
      const fall = clamp01(n.age / PILLAR_FALL) ** 2.2
      const fade = clamp01((n.life - n.age) / 12)
      image.setPosition(n.x, lerp(-760, 6, fall)).setScale(0.2 * 1.45 * n.scale, 0.2).setAlpha(fade)
    })
  }

  private drawBoxes() {
    const g = this.overlay
    for (const e of this.world.enemies) {
      if (e.state === 'dead') continue
      const b = hurtbox(e)
      g.lineStyle(1.5, 0x57e08a, 1).strokeRect(b.x, b.y, b.w, b.h)
    }
    const own = this.world.playerHurtbox
    g.lineStyle(1.5, 0x5ab8ff, 1).strokeRect(own.x, own.y, own.w, own.h)
    for (const e of this.world.enemies) {
      const phase = attackPhase(e)
      if (!e.act || phase?.phase !== 'active' || !attacks[e.act].box.w) continue
      const b = placeBox(attacks[e.act].box, e.x, e.y, e.facing)
      g.lineStyle(2, 0xffb02e, 1).strokeRect(b.x, b.y, b.w, b.h)
    }
    const hit = this.world.playerHitbox
    if (!hit) return
    g.fillStyle(0xff3b3b, 0.28).fillRect(hit.x, hit.y, hit.w, hit.h)
    g.lineStyle(2, 0xff3b3b, 1).strokeRect(hit.x, hit.y, hit.w, hit.h)
  }

  private drawNumbers() {
    // 同屏数字过多时只显示最新的
    const list = this.effects.numbers.slice(-NUMBER_POOL)
    this.numbers.forEach((t, i) => {
      const n = list[i]
      t.setVisible(!!n)
      if (!n) return
      const pop = n.life > 38 ? 1 + (n.life - 38) * 0.12 : 1
      t.setText(n.text).setColor(n.color).setPosition(n.x, n.y).setAlpha(Math.min(1, n.life / 14)).setScale((n.size / 22) * pop)
    })
  }
}
