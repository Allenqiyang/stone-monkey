import Phaser from 'phaser'
import { attackPhase } from '../core/ai'
import { attacks, BELLOW_REACH, BOLT_WARN } from '../core/attacks'
import { mimicAt } from '../core/copying'
import { boonDefs, type BoonId } from '../core/boons'
import { FixedClock } from '../core/clock'
import { isSecond } from '../core/guards'
import { isActive, type FormMove } from '../core/moves'
import { enemyDefs, spawnEnemy, type Enemy } from '../core/enemies'
import { FORM_INTRO, type FormKind } from '../core/forms'
import { emptyInput } from '../core/input'
import type { LevelId, StageDef, Station, StationId } from '../core/stage'
import { blowing, GUST_WARN } from '../core/wind'
import { hurtbox, isBrewing, isFlat, isSoaring, isSunk, SINK_FRAMES, DAWN_FRAMES, placeBox, type World } from '../core/world'
import { makePart, registerArt } from './art'
import { Sfx } from './audio'
import { Background, buildProps, drawGround, drawPlatform } from './background'
import { playCue } from './cues'
import { clamp01, lerp, type G } from './draw'
import { GoldenDragon, InkDragon } from './dragon'
import { HawkKites } from './hawk'
import { KiteTails } from './kite'
import { Effects, preloadEffects, prepareEffects } from './effects'
import { MOON } from './spectacle'
import { EnemyRig, type Guise } from './enemy'
import { Floaters } from './floaters'
import { Homestead } from './home'
import { Hud, label } from './hud'
import { drawGlyphs } from './calligraphy'
import { drawInk } from './ink'
import { Keyboard } from './keyboard'
import { enemyLooks, shotLooks } from './looks'
import { ClonePool, GhostTrail, MonkeyRig, ShadeRig, type Disguise } from './monkey'
import { moodAt } from './scenery/abyss'
import { HORIZON, VIEW_H, VIEW_W } from './scenery/kit'
import { calmAt } from './scenery/ridge'
import { Pit } from './pit'
import { Music, reachedPart, tuneFor } from './music'
import { drawRain, drawSplashes } from './rain'
import { drawOutlines } from './sketch'
import { finales, tunes, type FinaleId } from './tunes'
import { drawBlessing, drawBolts, drawWarnings } from './warnings'
import { drawBraced, StakeRow } from './stakes'
import { Trek } from './trek'
import { draught, drawVents, Gale } from './wind'

/** 画布按 2 倍分辨率渲染，高清屏上不发虚 */
export const RENDER_SCALE = 2
/** 战斗镜头的放大倍数 */
const ZOOM = 1.25
/** 一屏能看到的世界宽度 */
const SPAN = VIEW_W / ZOOM
const NUMBER_POOL = 24
/** 七个分身，加上蜃楼套装的两个分身和一道蜃影；满把毫毛还会再多几个 */
const MAX_CLONES = 18

/** 变身后的招式各用妖怪的哪套动作 */
const guiseActs: Record<FormMove, Guise['act']> = { stone1: 'punch', stone2: 'chop', stone3: 'slam', stoneDrop: 'slam', stoneRush: 'charge', wing1: 'peck1', wing2: 'snip', wingSnip: 'snip', wingSkim: 'skim', wingGale: 'gale' }
/** 变身后围巾系的位置和尾巴根，以脚底为原点、面朝右。heart 是身子绕着转的那一点，shadow 是影子多宽 */
const disguises: Record<FormKind, Disguise & { heart: number; shadow: number }> = {
  brute: { neck: { x: -14, y: -82 }, hip: { x: -26, y: -30 }, heart: -58, shadow: 84 },
  swallow: { neck: { x: 6, y: -27 }, hip: { x: -16, y: -14 }, heart: -20, shadow: 50 },
}


export interface ViewOptions {
  speed: number
  showBoxes: boolean
  showFrames: boolean
  paused: boolean
}

/** 音乐和音效各自的音量，0 到 1 */
export interface Volumes {
  music: number
  sound: number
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
  toggleSettings: () => void
  bagChanged: () => void
  panelOpen: () => boolean
  /** 正在调音量，这时要照原样放，压低了就听不准 */
  mixing: () => boolean
}

export type UiSound = 'page' | 'insight' | 'realm' | 'scatter' | 'equip' | 'enhance' | 'smelt' | 'deny' | 'quench' | 'ascend' | 'lock'

export class GameScene extends Phaser.Scene {
  private clock = new FixedClock()
  private lastTime = 0
  private keyboard!: Keyboard
  readonly sfx = new Sfx()
  private music = new Music()
  monkey!: MonkeyRig
  private clones!: ClonePool
  readonly rigs = new Map<number, EnemyRig>()
  private runes: Phaser.GameObjects.Image[] = []
  private rideCloud!: Phaser.GameObjects.Image
  private ghosts!: GhostTrail
  private orbLayer!: Phaser.GameObjects.Container
  floaters!: Floaters
  effects!: Effects
  hud!: Hud
  background!: Background
  private skyRoot!: Phaser.GameObjects.Container
  /** 比角色更近的一层景，压在关卡上面、界面下面 */
  private nearRoot!: Phaser.GameObjects.Container
  private ground!: G
  private props!: Phaser.GameObjects.Container
  /** 变身后代替石猴出场的妖怪骨骼 */
  skin: EnemyRig | null = null
  private skinLayer!: Phaser.GameObjects.Container
  private actor: Enemy = spawnEnemy(0, { kind: 'brute', x: 0 })
  /** 变成沙燕时上一帧飞在多高 */
  private wingY = 0
  private dragon!: InkDragon
  /** 第三关套装的墨影和墨龙 */
  private inkShade!: ShadeRig
  private golden!: GoldenDragon
  readonly gale = new Gale()
  hawks!: HawkKites
  private stakes!: StakeRow
  private tails!: KiteTails
  private homestead: Homestead | null = null
  private pit: Pit | null = null
  private trek: Trek | null = null
  /** 灯灭时的暗幕，盖在角色上、特效下 */
  private shade!: Phaser.GameObjects.Container
  private scarfG!: G
  /** 进游戏时要说的一句话 */
  private greeting = ''
  /** 主页的名牌和气泡，盖在角色上面 */
  private signs!: Phaser.GameObjects.Container
  private signG!: G
  /** 当前画面对应的场地，换场地时重建布景 */
  private built: StageDef | null = null
  /** 石猴身上的灯罩 */
  private ward!: Phaser.GameObjects.Image
  private stage!: Phaser.GameObjects.Container
  private enemyLayer!: Phaser.GameObjects.Container
  private shadows!: G
  /** 垫在角色身后的大块特效：明月、夜色、地裂 */
  private backdrop!: G
  private trailG!: G
  private overlay!: G
  private screen!: G
  private numbers: Phaser.GameObjects.Text[] = []
  private camX = 0
  private camY = 0
  private time0 = 0
  private prev = { x: 0, y: 0, cx: 0, cy: 0, enemies: new Map<number, { x: number; y: number }>() }

  constructor(
    readonly world: World,
    private view: ViewOptions,
    private volumes: Volumes,
    private art: Map<string, HTMLCanvasElement>,
    readonly hooks: SceneHooks,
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
    this.backdrop = graphics()
    this.enemyLayer = layer()
    this.trailG = graphics().setBlendMode(Phaser.BlendModes.ADD)
    this.overlay = graphics()
    const scarfG = graphics()
    this.scarfG = scarfG
    const wall = layer()
    this.dragon = new InkDragon(this, wall)
    const [back, pillarLayer, cloneLayer, front, props, ghostLayer, rootLayer] = [layer(), layer(), layer(), layer(), layer(), layer(), layer()]
    this.orbLayer = layer()
    this.shade = layer()
    this.skinLayer = layer()
    this.props = props
    this.ghosts = new GhostTrail(this, ghostLayer)
    this.floaters = new Floaters(this, this.world, this.orbLayer, { roots: rootLayer, pillars: pillarLayer })
    this.ward = makePart(this, 'lampShade').setVisible(false)
    this.monkey = new MonkeyRig(this, scarfG)
    this.clones = new ClonePool(this, cloneLayer, MAX_CLONES)
    this.inkShade = new ShadeRig(this, cloneLayer)
    this.golden = new GoldenDragon(this, front)
    this.hawks = new HawkKites(this, this.orbLayer)
    this.stakes = new StakeRow(this, pillarLayer)
    this.tails = new KiteTails(this, pillarLayer)
    this.rideCloud = makePart(this, 'cloud').setVisible(false)
    this.stage.add([
      props, this.ground, back, this.backdrop, wall, this.shadows, pillarLayer, this.enemyLayer, cloneLayer, ghostLayer, scarfG, this.monkey.puppet.root, this.skinLayer,
      this.floaters.shackle, rootLayer, this.rideCloud, this.shade, this.ward, this.orbLayer, this.trailG, front, this.overlay,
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

    this.nearRoot = this.add.container(0, 0).setScale(RENDER_SCALE)
    this.screen = graphics()
    const hud = this.add.container(0, 0).setScale(RENDER_SCALE)
    this.hud = new Hud(this, hud, RENDER_SCALE)

    this.keyboard = new Keyboard()
    this.keyboard.onKey = (code) => this.handleKey(code)
    this.input.on('pointerdown', (at: Phaser.Input.Pointer) => {
      this.wake()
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
    if (this.hooks.panelOpen() || !(this.homestead || this.world.dive?.phase === 'rest' || this.world.fork)) return null
    const x = this.camX + at.x / RENDER_SCALE / ZOOM
    const y = (at.y / RENDER_SCALE - HORIZON) / ZOOM + this.camY
    if (y < -270 || y > 12) return null
    return this.world.stage.stations?.find((s) => Math.abs(s.x - x) < 78) ?? null
  }

  /** 有了用户操作，声音就可以响了 */
  private wake() {
    this.music.join(this.sfx.unlock())
  }

  /** 通关或倒下的一小段收尾。音乐关掉时，通关还是用音效响一声 */
  finish(id: FinaleId) {
    if (this.volumes.music > 0) this.music.finish(finales[id])
    else if (id === 'victory') this.sfx.fanfare()
  }

  /** 与主页里的东西打交道；在无底洞里则是跳下去或攀绳回去 */
  private visit(station: Station) {
    const { sfx, hud, homestead } = this
    if (station.id === 'low' || station.id === 'high') this.world.takeRoute(station.id)
    if (station.id === 'hole') this.world.sink()
    else if (station.id === 'rope') this.world.climb()
    if (!homestead) return
    this.wake()
    if (station.needs && !this.hooks.cleared(station.needs)) {
      // 名牌底下已经写着要先打赢谁，再说一遍会叠在一起
      sfx.deny()
    } else if (station.id === 'bell') {
      if (homestead.ringBell()) sfx.bell(1, 0.6)
      hud.say('铛——钟声绕着山崖转了三圈', '#bfeccf')
    } else if (station.id === 'pond') {
      if (homestead.tickle()) sfx.mirage()
      hud.say('老蜃打了个嗝，吐出几盏河灯', '#e6dcff')
    } else if (station.id === 'easel') {
      if (homestead.scribble()) sfx.sketch()
      hud.say('秃笔翁蘸饱了墨，刷刷几笔', '#ffe9b8')
    } else if (station.id === 'kite') {
      if (!homestead.letOut()) return
      sfx.spoolBack()
      sfx.flutter()
      sfx.whoosh()
    } else this.hooks.visit(station.id)
  }

  /** 说一句话。画面还没搭好的话，留到进游戏时再说 */
  announce(text: string) {
    if (this.hud) this.hud.say(text, '#ecd0ff', 260)
    else this.greeting = text
  }

  /** 供界面播放音效 */
  playUi(name: UiSound) {
    const { sfx } = this
    this.wake()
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
    this.background = new Background(this, this.skyRoot, stage, this.nearRoot)
    this.background.lanterns = this.hooks.cleared('ferry')
    if (this.hooks.cleared('mural')) this.background.hangDragon(this)
    drawGround(this.ground, stage)
    for (const f of stage.platforms) drawPlatform(this.ground, f, stage)
    buildProps(this, this.props, stage)
    this.signs.removeAll(true)
    this.signG.clear()
    this.game.canvas.style.cursor = ''
    this.hud.onBright(stage.id === 'mural' || stage.id === 'ridge')
    this.homestead = stage.id !== 'home' ? null : new Homestead(this, this.props, this.signs, this.world, this.effects, {
      cleared: this.hooks.cleared, fresh: () => this.hud.fresh, clink: (gain) => this.sfx.clink(gain), depth: this.hooks.depth,
    }, RENDER_SCALE * ZOOM)
    this.pit?.destroy()
    this.shade.removeAll(true)
    this.hawks.clear()
    this.tails.clear()
    this.pit = stage.id === 'abyss' ? new Pit(this, this.shade, this.orbLayer, this.signs, this.world, RENDER_SCALE * ZOOM) : null
    this.trek = stage.id === 'ridge' ? new Trek(this, this.props, this.orbLayer, this.signs, this.world, RENDER_SCALE * ZOOM) : null
    this.gale.bright = stage.id === 'ridge'
    this.sfx.ambience(stage.id === 'ferry' ? 'rain' : stage.id === 'home' ? 'falls' : stage.id === 'abyss' ? 'cave' : stage.id === 'ridge' ? 'wind' : null)
    if (this.homestead) this.hud.banner(stage.name, this.hooks.cleared('cloud') ? '歇歇脚，再出发' : '四处走走，按 E 打交道；山门在右手边')
    this.camX = this.cameraTarget().x
    this.camY = this.pit ? this.cameraTarget().y : 0
    this.syncRigs()
    this.savePrevious()
  }

  private handleKey(code: string) {
    this.wake()
    const global: Record<string, () => void> = { KeyC: this.hooks.togglePanel, KeyB: this.hooks.toggleBag, KeyT: this.hooks.toggleTuning, KeyM: this.hooks.toggleSettings }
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
    } else if (code === 'KeyR' && !this.homestead && !this.pit) {
      this.world.events = []
      this.world.retry()
      this.flush()
    } else return
    this.hooks.viewChanged()
  }

  update() {
    const now = performance.now()
    const delta = now - this.lastTime
    this.lastTime = now
    this.sfx.volume = this.volumes.sound
    this.music.volume = this.volumes.music
    const panel = this.hooks.panelOpen()
    if (this.keyboard.enabled === panel) {
      this.keyboard.enabled = !panel
      this.keyboard.clear()
    }
    this.buildStage()
    const stopped = this.view.paused || panel
    const quiet = stopped && !this.hooks.mixing()
    this.sfx.hush(quiet, this.trek ? draught(calmAt(this.world.player.x), this.breeze, this.time0) : 0)
    this.music.reached = reachedPart(this.world)
    const tune = tuneFor(this.world)
    this.music.play(tune && tunes[tune])
    // 倒下时背景曲也退远，把位置让给收尾
    this.music.tick(quiet || this.world.player.dead > 0)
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
    for (const e of this.world.events) playCue(this, e)
    this.emitMoveEffects()
    this.tickForm()
    this.monkey.tick(this.world)
    this.inkShade.tick(this.world)
    for (const e of this.world.enemies) this.rigs.get(e.id)?.tick(e, this.world.slow > 0, this.world.moves)
    this.ghosts.tick()
    this.floaters.tick()
    this.effects.tick()
    this.gale.tick(this.world)
    this.hawks.tick()
    this.tails.tick(this.world, this.time0)
    this.homestead?.tick()
    this.pit?.tick()
    this.trek?.tick()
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
      if (this.skin) this.stage.moveBelow<Phaser.GameObjects.GameObject>(this.scarfG, monkey.puppet.root)
      this.skin?.root.destroy()
      this.skin = null
      monkey.disguise = null
      return
    }
    if (!this.skin) {
      this.skin = new EnemyRig(this, form.kind, true)
      this.skinLayer.add(this.skin.root)
      this.skin.respawn()
      // 沙燕身子小，围巾和尾巴压在它前头才看得见，和真沙燕才分得清
      if (form.kind === 'swallow') this.stage.moveAbove<Phaser.GameObjects.GameObject>(this.scarfG, this.skinLayer)
    }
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
    } else if (form.kind === 'swallow' && !p.grounded) guise.act = 'float'
    this.skin.guise = guise
    Object.assign(this.actor, { x: p.x, y: p.y, facing: p.facing, grounded: p.grounded, hitstop: p.hitstop, walk: !p.move && Math.abs(p.vx) > 0.6 ? p.facing : 0, size: world.bulk, hp: form.hp })
    this.skin.tick(this.actor, false)
    // 沙燕会翻身，围巾和尾巴跟着身子转
    const { neck, hip, heart } = disguises[form.kind]
    const tilt = form.kind === 'swallow' ? this.skin.lean : 0
    const turn = ({ x, y }: { x: number; y: number }) => ({ x: x * Math.cos(tilt) - (y - heart) * Math.sin(tilt), y: heart + x * Math.sin(tilt) + (y - heart) * Math.cos(tilt) })
    monkey.disguise = { neck: turn(neck), hip: turn(hip) }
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
      const rig = new EnemyRig(this, e.kind, false, isSecond(e))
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
    this.hawks.remember(this.world)
  }

  private cameraTarget() {
    const { player: p } = this.world
    let focus = p.x + p.facing * 50
    // Boss 战把镜头往 Boss 那边带，登场时居中亮相
    const { boss } = this.world
    // 蜃景期间不能偏向真身，否则镜头就泄了底
    if (boss && boss.veil === 0) focus = p.x + Math.max(-420, Math.min(420, boss.x - p.x)) * (boss.safe > 20 ? 0.55 : 0.36)
    // 线轴甩到身后去了，镜头跟着往那边让；穿拱要看得全三个低谷，纸鸢雨要看得见空当，就不偏了
    const { spool } = this.world
    if (spool && spool.phase !== 'caught') focus = p.x + Math.max(-420, Math.min(420, spool.x - p.x)) * 0.36
    else if (boss?.act === 'weave' || boss?.act === 'soar') focus = p.x
    // 逃命的时候镜头往前让，看得见前面有什么，也留得出身后的黑风
    if (this.world.chase && !this.world.chase.over) focus = p.x + 96
    const { left, right } = this.world.bounds
    // 秃笔翁腾到半空时镜头抬一点，免得只看见半截。断线鸢只能抬一点点，不然地上的预警会被技能图标盖住
    const lift = !boss || boss.grounded ? 0 : boss.act === 'dragon' || boss.act === 'dot' ? -46 : boss.kind === 'kite' ? -16 : 0
    return { x: Math.max(left, Math.min(right - SPAN, focus - SPAN / 2)), y: Math.min(lift, (p.y + 130) * 0.6) }
  }

  /** 换了地界，镜头直接跳过去 */
  snapCamera() {
    this.camX = this.cameraTarget().x
    this.camY = 0
    this.savePrevious()
  }

  /** 此刻的风，给布景看。预告时先动一点，吹起来才吹满 */
  private get breeze() {
    const { wind } = this.world
    return !wind ? 0 : wind.age > GUST_WARN ? wind.dir : wind.dir * 0.42 * (wind.age / GUST_WARN)
  }

  /** 把逻辑帧之外产生的事件交给特效和音效，比如在界面里挑完机缘 */
  flush() {
    this.syncRigs()
    for (const e of this.world.events) playCue(this, e)
    this.world.events = []
  }

  /** 洞口塌开，垂绳落下 */
  openPit() {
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

  /** 沙燕：掠地拖一道白线，贴着地时带起土；剪风一路卷着草叶 */
  private emitWingEffects() {
    const { player: p, moves } = this.world
    const dropped = p.y - this.wingY
    this.wingY = p.y
    if (!p.move || p.hitstop > 0 || !isActive(moves[p.move], p.moveFrame)) return
    if (p.move === 'wingSkim') {
      this.effects.skimTrail(p.x, p.y - 20, p.facing, dropped)
      if (p.y > this.world.floorBelow(p.x, p.y) - 30) this.effects.dust(p.x - p.facing * 20, p.y + 6, 2, 3)
    } else if (p.move === 'wingGale') this.effects.galeTrail(p.x, p.y - 24, p.facing)
  }

  /** 石头身子走一步震一下；蛮冲时刨土带风 */
  private emitFormEffects() {
    if (this.world.form?.kind === 'swallow') {
      this.emitWingEffects()
      return
    }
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

  /** 起风时，离了地的身后都拖着风丝；乘着气流往上时脚下有旋风托着 */
  private emitWindEffects() {
    const { world, effects, time0 } = this
    const p = world.player
    if (world.rideFrame === world.frame && time0 % 3 === 0) effects.updraft(p.x, p.y)
    const dir = blowing(world)
    if (!dir || time0 % 3 !== 0) return
    if (!p.grounded && p.dead === 0) effects.windTrail(p.x, p.y - 40, dir)
    for (const e of world.enemies) if (!e.grounded && e.state !== 'dead' && e.hitstop === 0 && !enemyDefs[e.kind].boss) effects.windTrail(e.x, e.y - 24, dir)
  }

  /** 招式进行中持续冒出的特效 */
  private emitMoveEffects() {
    this.emitWindEffects()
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
      if (e.act === 'mirage' && this.time0 % 3 === 0) this.effects.mist(e.x, 0, 1)
      if (e.state === 'dead') continue
      if (isSunk(e)) {
        const close = clamp01(1 - Math.abs(e.x - p.x) / 420)
        if (this.time0 % 11 === 0) this.sfx.gurgle(close)
        if (this.time0 % (isBrewing(e) ? 2 : 5) === 0) this.effects.bubble(e.x, isBrewing(e))
      }
      // 挑山挑起来的，往上飞的那一段有旋风托着
      if (p.move === 'launcher' && e.state === 'stun' && !e.grounded && e.vy < -4 && e.hitstop === 0 && this.time0 % 2 === 0) this.effects.updraft(e.x, e.y)
      if (e.act === 'bellow' && attackPhase(e)?.phase === 'active' && e.hitstop === 0) for (let i = 0; i < 2; i++) this.effects.bellow(e.x + e.facing * 46, e.y - 42, e.facing, BELLOW_REACH)
      if (e.loose && this.time0 % 2 === 0) this.effects.bagTrail(e.x, e.y - 34, e.facing)
      if (e.kind === 'flyer' && e.dizzy > 0 && e.state === 'idle' && this.time0 % 5 === 0) this.effects.weep(e.x + e.facing * 6, e.y - 40)
      if (e.loot && e.hitstop === 0 && this.time0 % 3 === 0) this.effects.lampTrail(e.x + e.facing * 20, e.y - 38)
      if (e.act === 'burrow' && this.time0 % 4 === 0) this.effects.dig(e.x + e.facing * 16, !!e.hole)
    }
    if (this.world.form) this.emitFormEffects()
    // 回马枪、沙燕的头一击、龙鸢的第二轮蓄着的时候，棍尖有寒光
    const { craft, sets } = this.world
    const primed = this.world.feint > 0 || (craft.hop === 'ready' && sets.swallow >= 2) || craft.ready || craft.encore
    if (primed && this.time0 % 5 === 0) {
      const tip = this.monkey.staffTip(p.x, p.y, p.facing)
      this.effects.glint(tip.x, tip.y)
    }
    if (p.running && p.grounded && !p.move && this.world.frame % 9 === 0) this.effects.dust(p.x - p.facing * 14, p.y, 2, 1)
    // 被砸下来的敌人拖着流星尾巴
    for (const e of this.world.enemies) if (e.plunge && !e.grounded && e.hitstop === 0) this.effects.show.comet(e.id, e.x, e.y - 32, MOON)
    if (p.move === 'chase') this.effects.show.moonFollow(p.x + p.facing * 44, p.y - 66)
    else this.effects.show.moonset()
    if (!p.move || p.hitstop > 0) return
    const def = this.world.moves[p.move]
    const active = p.moveFrame > def.startup && p.moveFrame <= def.startup + def.active
    const first = p.moveFrame === def.startup + 1
    // 打中会定格，刀光要早一帧出手，定格的时候才正好扫过去
    const beat = p.moveFrame - def.startup
    if (p.move === 'whirl' && active) {
      this.effects.whirlTick(p.x, p.y, p.moveFrame)
      if (p.moveFrame % 7 === 0) this.sfx.whirl()
      if (beat === (def.hits - 1) * def.hitGap) this.effects.whirlEnd(p.x, p.y)
    } else if (p.move === 'launcher') {
      if (beat === 0) this.effects.launch(p.x, p.y, p.facing)
    } else if (p.move === 'chase') {
      if (this.time0 % 3 === 0) this.ghosts.drop(this.monkey, p.x, p.y, p.facing)
      if (p.moveFrame === def.finishAt - 1) {
        this.effects.chaseFinish(p.x, p.y, p.facing)
        this.sfx.moonCut()
      } else if (beat >= 0 && beat < (def.hits - 1) * def.hitGap && beat % def.hitGap === 0) {
        const step = beat / def.hitGap
        this.effects.chaseHit(p.x, p.y, p.facing, step)
        this.sfx.moonHit(step)
        // 对面也闪出一个影子，像是前后夹着打
        this.ghosts.drop(this.monkey, p.x + p.facing * 124, p.y, -p.facing)
      } else if (p.moveFrame === def.finishAt - 5) {
        const tip = this.monkey.staffTip(p.x, p.y, p.facing)
        this.effects.chaseCharge(tip.x, tip.y)
      }
    } else if (p.move === 'cleave' && !active && p.moveFrame <= def.startup) {
      const tip = this.monkey.staffTip(p.x, p.y, p.facing)
      this.effects.gather(tip.x, tip.y, p.moveFrame / def.startup)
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
    this.background.scroll(camX * ZOOM, this.time0, this.breeze)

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
    // 墨在最底下，影子和预警都盖在它上面
    drawInk(this.shadows, world, this.time0, (id, x) => near(o.enemies.get(id)?.x ?? x, x))
    drawOutlines(this.shadows, this.overlay, world, this.time0)
    this.dragon.draw(world, this.shadows, this.overlay, this.time0, alpha)
    drawGlyphs(this.shadows, this.overlay, world, this.time0)
    world.enemies.forEach((e, i) => {
      const from = o.enemies.get(e.id) ?? e
      const x = near(from.x, e.x)
      const y = near(from.y, e.y)
      // 幻身没有影子，这是分辨真假的线索
      if (e.state !== 'dead' && !e.phantom && !isSunk(e) && !isFlat(e) && !isSoaring(e)) this.shadow(x, y, enemyDefs[e.kind].body.w)
      if (e.veil > 0 && !e.phantom) this.shadow(x, y, enemyDefs[e.kind].body.w * 1.2)
      const rig = this.rigs.get(e.id)
      rig?.draw(e, x, y)
      rig?.drawTrail(this.overlay)
      this.drawRune(this.runes[i], e, x, y)
      this.healthBar(e, x, y)
    })
    for (let i = world.enemies.length; i < this.runes.length; i++) this.runes[i].setVisible(false)
    for (const n of world.entities) if (n.kind === 'clone' && n.age > 0) this.shadow(n.x, n.y, 40)
    this.shadow(px, py, world.form ? disguises[world.form.kind].shadow : 46)
    drawVents(this.shadows, world, this.time0, !!this.trek)
    drawBraced(this.shadows, world)
    drawWarnings(this.shadows, world, this.time0)
    drawBolts(this.shadows, this.overlay, world, this.time0)
    drawBlessing(this.overlay, world, this.time0)
    if (world.stage.id === 'ferry') drawSplashes(this.shadows, this.time0, this.camX, SPAN)
    this.floaters.draw({ time: this.time0, alpha, px, py, enemies: o.enemies, near, shadows: this.shadows, overlay: this.overlay })

    this.clones.draw(world)
    this.inkShade.draw(world, this.overlay)
    this.golden.draw(world, this.time0)
    this.hawks.draw(this.overlay, world, this.time0, alpha)
    this.stakes.draw(world)
    this.tails.draw(this.shadows, this.overlay, world, this.time0, alpha, (e) => {
      const from = o.enemies.get(e.id) ?? e
      return { x: near(from.x, e.x), y: near(from.y, e.y) }
    })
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
    this.backdrop.clear()
    effects.drawBack(this.backdrop)
    effects.draw(this.overlay)
    this.gale.draw(this.overlay, camX, camY, SPAN)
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

    if (this.trek) {
      this.signG.clear()
      this.trek.draw(this.shadows, this.backdrop, this.overlay, this.signG, camX, SPAN)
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

  /** 上下楼层、换地界时画面渐黑渐亮 */
  private drawPlunge() {
    const { dive, crossing } = this.world
    if (crossing) {
      const dark = crossing.t < SINK_FRAMES ? clamp01((crossing.t / SINK_FRAMES - 0.3) / 0.66) : 1 - clamp01((crossing.t - SINK_FRAMES) / DAWN_FRAMES)
      this.screen.fillStyle(0x05040a, dark).fillRect(0, 0, VIEW_W * RENDER_SCALE, VIEW_H * RENDER_SCALE)
    }
    if (!dive) return
    const t = clamp01(dive.timer / SINK_FRAMES)
    const dark =
      dive.phase === 'drop' ? clamp01(1 - (dive.timer - 4) / 22)
        : dive.phase === 'sink' ? clamp01((t - 0.35) / 0.6)
          : dive.phase === 'climb' ? clamp01((t - 0.5) / 0.5)
            : dive.phase === 'done' && dive.safe ? 1 : 0
    if (dark > 0) this.screen.fillStyle(0x05040a, dark).fillRect(0, 0, VIEW_W * RENDER_SCALE, VIEW_H * RENDER_SCALE)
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
    if (def.boss || e.state === 'dead' || isSunk(e) || isFlat(e) || !Number.isFinite(def.hp) || (e.hp >= e.maxHp && e.shield <= 0)) return
    const w = def.body.w * e.size + 8
    const top = y - def.body.h * e.size - 20 - (enemyLooks[e.kind].crest ?? 0)
    const ratio = (v: number) => clamp01(v / e.maxHp) * w
    const g = this.overlay
    g.fillStyle(0x17101f, 0.85).fillRect(x - w / 2 - 2, top - 2, w + 4, 9)
    g.fillStyle(0xfff0c0, 1).fillRect(x - w / 2, top, ratio(this.rigs.get(e.id)?.lagHp ?? e.hp), 5)
    g.fillStyle(0xe8432f, 1).fillRect(x - w / 2, top, ratio(e.hp), 5)
    // 有霸体的小怪多一条韧性，打空就能破防
    if (def.poise > 0) g.fillStyle(e.dizzy > 0 ? 0xffe14d : 0xc9c2f0, 1).fillRect(x - w / 2, top + 8, clamp01(e.poise / def.poise) * w, 3)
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
      if (!e.act || phase?.phase !== 'active') continue
      // 临摹生的判定范围跟着抄来的招走
      const at = mimicAt(e, this.world.moves)
      const def = at && this.world.moves[at.move]
      const box = def ? (isActive(def, at.frame) ? def.hitbox : null) : attacks[e.act].box
      if (!box?.w) continue
      const b = placeBox(box, e.x, e.y, e.facing)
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
