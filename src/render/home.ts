import Phaser from 'phaser'
import { ascendCost, canAscend, enhanceCost, plusCap } from '../core/gear'
import { skillIds, upgradeBlock } from '../core/skills'
import type { LevelId, StationId } from '../core/stage'
import type { World } from '../core/world'
import { gearKey, makePart, PART_SCALE } from './art'
import type { Effects } from './effects'
import { clamp01, easeOut, lerp, type G } from './draw'
import { FONT } from './hud'
import { Plates } from './plates'

/** 每处地方的名牌挂多高 */
const plateY: Partial<Record<StationId, number>> = { cave: -196, chest: -200, stone: -232, forge: -234, bell: -238, pond: -118, easel: -232, gate: -238 }
const WENG_X = 1228
const ANVIL_X = 1312
/** 瓮爷一轮锤打的帧数，以及锤头落下的那一帧 */
const SWING = 104
const STRIKE = 62
const PETALS = 26
/** 画案和站在案后的秃笔翁。求一幅字：先写多久、举起来多久、一共多久收走 */
const EASEL_X = 2090
const SAGE_X = 2140
const SAGE_SIZE = 0.66
const WRITING = 54
const RAISED = 20
const SHOWN = 300
/** 斗方上写什么 */
const scrawls = ['见好就收', '墨还没干', '今日宜打妖', '此猴最俊', '再来一趟', '龙眼是意外', '少挨几下', '灵砂管够', '写歪了别看', '笔秃心不秃', '借灯一用', '下回还点歪']

type Prop = [key: string, x: number, scale: number, tint?: number, flip?: boolean]
const CAVE_X = 132
const props: Prop[] = [
  ['caveMouth', CAVE_X, 1],
  ['peachTree', 500, 1.02, 0xe4d6e6], ['peachTree', 1130, 0.86, 0xd6c8dc, true], ['stoneLamp', 846, 0.9], ['gearRack', 700, 0.95],
  ['spiritStone', 960, 0.92], ['smithy', 1386, 0.98], ['stoneLamp', 1536, 0.9], ['bellFrame', 1650, 0.92], ['pondBasin', 1870, 0.95],
  ['peachTree', 2230, 1.06, 0xe4d6e6, true], ['moonGate', 2350, 1], ['signpost', 2230, 0.92],
]

export interface HomeCues {
  cleared: (id: LevelId) => boolean
  /** 新得的、还没看过的装备件数 */
  fresh: () => number
  clink: (gain: number) => void
  /** 无底洞打通过的最深一层 */
  depth: () => number
}

/** 主页里的活物与陈设：瓮爷打铁、三位 Boss 做客、名牌提示和飘落的桃花 */
export class Homestead {
  private weng: Phaser.GameObjects.Container
  private hammer: Phaser.GameObjects.Image
  private hat: Phaser.GameObjects.Image
  private armor: Phaser.GameObjects.Image
  private bell: Phaser.GameObjects.Container | null = null
  private clam: { root: Phaser.GameObjects.Container; lid: Phaser.GameObjects.Image; pearl: Phaser.GameObjects.Image } | null = null
  private sage: { root: Phaser.GameObjects.Container; arm: Phaser.GameObjects.Image; tuft: Phaser.GameObjects.Image; paper: Phaser.GameObjects.Container; text: Phaser.GameObjects.Text } | null = null
  /** 斗方上写到第几句，以及这一幅写了多少帧 */
  private scrawl = -1
  private inkAge = SHOWN
  private plates: Plates
  /** 遮住洞口的水帘，每帧重画 */
  private curtain: G
  private speech: Phaser.GameObjects.Text
  private words = ''
  /** 整句话排好版之后的大小，逐字显示时气泡不会跟着变 */
  private wordsBox = { w: 0, h: 0 }
  private time = 0
  private wordsAge = 0
  private sawStone = false
  private turn = 0
  private ring = 0
  private yawn = 0

  constructor(
    scene: Phaser.Scene,
    back: Phaser.GameObjects.Container,
    front: Phaser.GameObjects.Container,
    private world: World,
    private fx: Effects,
    private cues: HomeCues,
    resolution: number,
  ) {
    for (const [key, x, scale, tint = 0xffffff, flip] of props) {
      const image = makePart(scene, key)
      back.add(image.setPosition(x, 5).setScale(image.scaleX * scale * (flip ? -1 : 1), image.scaleY * scale).setTint(tint))
    }
    this.curtain = scene.add.graphics()
    back.add(this.curtain)
    this.armor = makePart(scene, gearKey('armor', 'shroom')).setPosition(700 + 65, -98).setScale(PART_SCALE * 1.55).setVisible(false)
    back.add(this.armor)

    // 瓮爷：身子、草帽和抡锤的手
    const smoke = makePart(scene, 'jarHand').setPosition(-42, -38).setFlipX(true).setScale(PART_SCALE)
    this.hat = makePart(scene, 'wengHat').setPosition(0, -82)
    this.hammer = makePart(scene, 'wengHammer').setPosition(40, -44)
    this.weng = scene.add.container(WENG_X, 2, [smoke, makePart(scene, 'wengBody'), this.hat, this.hammer])
    back.add([this.weng, makePart(scene, 'anvil').setPosition(ANVIL_X, 8).setScale(PART_SCALE * 1.12)])

    if (cues.cleared('cloud')) {
      const parts = [makePart(scene, 'bellClapper').setPosition(0, 78), makePart(scene, 'bellBody').setPosition(0, 92), makePart(scene, 'bellCrown').setPosition(0, 12)]
      for (const part of parts) part.setScale(PART_SCALE * 0.64)
      this.bell = scene.add.container(1650, -146, parts)
      back.add(this.bell)
    }
    if (cues.cleared('ferry')) {
      const [flesh, pearl, lid, base] = [makePart(scene, 'clamFlesh').setPosition(0, -4), makePart(scene, 'clamPearl').setPosition(24, -40), makePart(scene, 'clamLid').setPosition(-62, -36), makePart(scene, 'clamBase').setPosition(0, -4)]
      const root = scene.add.container(1870, -8, [flesh, pearl, lid, base]).setScale(0.52)
      this.clam = { root, lid, pearl }
      back.add(root)
    }

    if (cues.cleared('mural')) back.add(this.seatSage(scene, resolution))
    const table = makePart(scene, 'paintTable')
    back.add(table.setPosition(EASEL_X - 34, 5).setScale(table.scaleX * 0.66, table.scaleY * 0.62))

    this.plates = new Plates(scene, front, (world.stage.stations ?? []).map((station) => ({ station, y: plateY[station.id]!, vacant: !!station.needs && !cues.cleared(station.needs) })), resolution)
    this.speech = scene.add
      .text(WENG_X, 0, '', { fontFamily: FONT, fontSize: '15px', color: '#2b2018', lineSpacing: 3, wordWrap: { width: 236, useAdvancedWrap: true } })
      .setOrigin(0, 0).setResolution(resolution).setVisible(false)
    front.add(this.speech)
    this.dress()
  }

  /** 衣架上挂着当前穿的那件 */
  dress() {
    const { armor } = this.world.bag.worn
    this.armor.setVisible(!!armor)
    if (armor) this.armor.setTexture(gearKey('armor', armor.theme))
  }

  /** 敲钟：钟身晃起来，慢慢停下 */
  ringBell() {
    if (!this.bell) return false
    this.ring = 1
    this.fx.bellRing(1650, -96, 380)
    return true
  }

  /** 逗老蜃：张口吐出几盏河灯 */
  tickle() {
    if (!this.clam) return false
    this.yawn = 1
    this.fx.mist(1870, -10, 5)
    this.fx.release(1870, -50, 12)
    return true
  }

  /** 秃笔翁站在画案后面，手里的斗方平时收着 */
  private seatSage(scene: Phaser.Scene, resolution: number) {
    const at = (key: string, x: number, y: number) => makePart(scene, key).setPosition(x, y)
    const [arm, tuft] = [at('brushArm', 37, -76), at('brushTuft', 0, -88)]
    const text = scene.add.text(0, 0, '', { fontFamily: FONT, fontSize: '27px', fontStyle: 'bold', color: '#241a30', align: 'center', lineSpacing: -2 }).setOrigin(0.5).setResolution(resolution)
    const sheet = scene.add.graphics()
    sheet.fillStyle(0x7c2622, 1).fillRect(-43, -43, 86, 86).fillStyle(0xe3bd62, 1).fillRect(-40, -40, 80, 80).fillStyle(0xfbf0d6, 1).fillRect(-36, -36, 72, 72)
    const paper = scene.add.container(0, -190, [sheet, text]).setVisible(false)
    const back = at('brushArm', -31, -78).setFlipX(true)
    const root = scene.add.container(SAGE_X, 2, [back, at('brushSlab', 0, 0), tuft, at('brushInk', 2, -13), at('brushPole', 0, -124), at('brushFace', 0, -96), arm, paper]).setScale(-SAGE_SIZE, SAGE_SIZE)
    // 整个人朝左站着，字要翻回来
    paper.setScale(-1, 1)
    this.sage = { root, arm, tuft, paper, text }
    return root
  }

  /** 求一幅字：挥几笔，举起一张斗方。不和上一张重样 */
  scribble() {
    if (!this.sage) return false
    const step = 1 + Math.floor(Math.random() * (scrawls.length - 1))
    this.scrawl = this.scrawl < 0 ? Math.floor(Math.random() * scrawls.length) : (this.scrawl + step) % scrawls.length
    this.inkAge = 0
    const words = scrawls[this.scrawl]
    // 四个字两行，五个字上二下三
    this.sage.text.setText(`${words.slice(0, 2)}\n${words.slice(2)}`).setFontSize(words.length > 4 ? 23 : 29)
    return true
  }

  private drawSage() {
    const { sage, time, inkAge } = this
    if (!sage) return
    const writing = inkAge < WRITING
    const up = clamp01((inkAge - WRITING) / RAISED) * clamp01((SHOWN - inkAge) / 16)
    sage.arm.setRotation(writing ? -0.7 + Math.sin(time * 0.5) * 0.45 : lerp(-0.16 + Math.sin(time * 0.05) * 0.05, -2.6, easeOut(up)))
    sage.tuft.setRotation(Math.sin(time * 0.05) * 0.04 + (writing ? Math.sin(time * 0.5) * 0.12 : 0))
    sage.root.setRotation(writing ? Math.sin(time * 0.25) * 0.03 : 0)
    const k = easeOut(up)
    sage.paper.setVisible(up > 0.02).setPosition(62, lerp(-110, -176, k)).setScale(-k, k).setRotation(Math.sin(time * 0.06) * 0.03)
  }

  /** 各处有没有值得过去一趟的事 */
  private badge(id: StationId): string {
    const { hero, bag } = this.world
    if (id === 'cave') return this.cues.depth() > 0 ? `最深 ${this.cues.depth()} 层` : '新去处'
    if (id === 'stone') return skillIds.some((s) => !upgradeBlock(hero, s)) ? '可参悟' : ''
    if (id === 'chest') return this.cues.fresh() > 0 ? '有新货' : ''
    if (id !== 'forge') return ''
    const worn = Object.values(bag.worn)
    if (worn.some((i) => i && canAscend(i) && bag.sand >= ascendCost(i))) return '可升品'
    return worn.some((i) => i && i.plus < plusCap(i) && bag.sand >= enhanceCost(i)) ? '可锻打' : ''
  }

  private chat(): string {
    const { bag } = this.world
    if (this.world.form) return this.turn % 2 ? '尾巴！尾巴还露在外头呢。' : '哪来的石头精！……哦，围着红围巾，是你啊。'
    const worn = Object.values(bag.worn)
    const tips = ['用不上的装备别扔，投进炉里就是灵砂。', '副属性不合意？淬一回看看，不满意还能留着原来的。', '通关评价拿甲，灵砂给得最多。', '好东西记得上锁，省得手滑熔了。', '锻到顶还嫌不够？升一品，又能接着锻。', '瀑布后头那个洞深不见底，我扔过一块石头，到现在还没听见响。', '下洞记得见好就收，倒在里头，灵砂可要撒掉一半。']
    if (this.cues.cleared('mural')) tips.push('那老头天天要我给他打支新笔，我说你先把头发长出来。', '崖上那条龙怎么看怎么别扭……哦，是眼睛。')
    if (bag.items.length + worn.length === 0) return '空着手来的？出山门走一趟，打来的装备都能拿给我。'
    if (this.turn === 0) {
      if (worn.some((i) => i && canAscend(i) && bag.sand >= ascendCost(i))) return '哟，这件锻到顶了！灵砂也够，要不要升它一品？'
      if (worn.some((i) => i && i.plus < plusCap(i) && bag.sand >= enhanceCost(i))) return `攒下${bag.sand}灵砂了？挑件称手的，咱们锻它几锤。`
      if (bag.items.length > 0 && bag.sand < 12) return '灵砂不多了，把用不上的装备熔几件？'
    }
    return tips[(this.turn + Math.floor(this.time / 997)) % tips.length]
  }

  tick() {
    this.time++
    const { player: p } = this.world
    const near = Math.abs(p.x - ANVIL_X) < 150
    const beat = this.time % SWING
    if (beat === STRIKE && !near) {
      const far = Math.abs(p.x - ANVIL_X)
      this.fx.forgeSpark(ANVIL_X, -58, 5)
      if (far < 640) this.cues.clink(0.5 * (1 - far / 640))
    }
    // 走近了就停下手里的活说话
    if (near) {
      // 当着面变身，话也得跟着改
      const stone = !!this.world.form
      if (stone !== this.sawStone) this.wordsAge = 0
      this.sawStone = stone
      if (this.wordsAge === 0) {
        this.words = this.chat()
        this.speech.setText(this.words)
        this.wordsBox = { w: this.speech.width, h: this.speech.height }
      }
      if (++this.wordsAge > 300) {
        this.wordsAge = 0
        this.turn++
      }
    } else {
      this.wordsAge = 0
      this.turn = 0
    }
    if (this.inkAge < SHOWN) this.inkAge++
    this.plates.tick(this.world.station)
    this.ring *= 0.985
    this.yawn *= 0.975
  }

  /** g 画在角色前面，和名牌同层。left 是画面左缘的世界坐标 */
  draw(g: G, left: number) {
    const { time } = this
    const near = this.wordsAge > 0
    const beat = time % SWING
    // 先慢慢举起，再猛地落下
    const lift = near ? 0.2 : beat < STRIKE - 8 ? easeOut(beat / (STRIKE - 8)) : clamp01((STRIKE - beat) / 8)
    this.hammer.setRotation(lerp(1.15, -0.75, lift)).setPosition(40 + (near ? 4 : 0), -44 - lift * 8)
    this.weng.setScale(1, 1 + Math.sin(time * 0.06) * 0.012).setRotation(near ? 0 : (1 - lift) * 0.05)
    this.hat.setPosition(0, -82 - Math.sin(time * 0.06) * 1.2).setRotation(Math.sin(time * 0.05) * 0.04)
    this.bell?.setRotation(Math.sin(time * 0.02) * 0.02 + Math.sin(time * 0.16) * 0.34 * this.ring)
    if (this.clam) {
      const open = 0.08 + Math.sin(time * 0.03) * 0.06 + this.yawn * 0.8
      this.clam.lid.setRotation(-open * 0.62)
      this.clam.pearl.setScale(PART_SCALE * (0.5 + open * 0.6)).setPosition(24, -40 - open * 12)
    }

    this.drawSage()
    this.drawCurtain()
    this.plates.draw(g, left, (station) => this.badge(station.id))
    this.drawSpeech(g)
    this.drawPetals(g)
  }

  /** 瀑布的一支从洞口上方落下来，人站到跟前就往两边分开 */
  private drawCurtain() {
    const g = this.curtain
    const { time } = this
    g.clear()
    const part = clamp01(1 - (Math.abs(this.world.player.x - CAVE_X) - 30) / 90)
    for (let i = 0; i < 22; i++) {
      const u = (i / 21) * 2 - 1
      // 每道水线往外让，中间露出黑洞洞的洞口
      const x = CAVE_X + u * 58 + Math.sign(u) * part * (1 - Math.abs(u)) * 46
      const top = -146 + u * u * 30
      const speed = 4.4 + (i % 4) * 0.9
      g.fillStyle(0x9fd6ea, 0.3).fillRect(x - 2.6, top, 5.2, -top)
      for (let k = 0; k < 2; k++) {
        const t = ((i * 53.7 + time * speed + k * 70) % 150) / 150
        g.fillStyle(i % 3 ? 0xffffff : 0xd4f2fb, 0.72).fillRect(x - 1.2, top + t * -top * 0.86, 2 + (i % 2), Math.min(24, -top * (1 - t)))
      }
    }
    for (let i = 0; i < 8; i++) {
      const puff = Math.sin(time * 0.07 + i * 2.1)
      g.fillStyle(0xeefaff, 0.4).fillEllipse(CAVE_X + (i - 3.5) * 19, 2 - Math.abs(puff) * 4, 30 + puff * 8, 11)
    }
  }

  private drawSpeech(g: G) {
    const show = this.wordsAge > 8
    this.speech.setVisible(show)
    if (!show) return
    this.speech.setText(this.words.slice(0, Math.floor((this.wordsAge - 8) / 1.6)))
    const [w, h] = [this.wordsBox.w + 24, this.wordsBox.h + 18]
    const [x, bottom] = [WENG_X - 74, -122]
    this.speech.setPosition(x - w / 2 + 12, bottom - h + 9)
    g.fillStyle(0x2b2018, 0.95).fillRect(x - w / 2 - 2.4, bottom - h - 2.4, w + 4.8, h + 4.8).fillTriangle(x + 26, bottom + 1, x + 52, bottom + 1, x + 58, bottom + 19)
    g.fillStyle(0xf0e2bf, 1).fillRect(x - w / 2, bottom - h, w, h).fillTriangle(x + 29, bottom - 1, x + 49, bottom - 1, x + 55, bottom + 14)
    g.lineStyle(1.2, 0xc79a4b, 1).strokeRect(x - w / 2 + 4, bottom - h + 4, w - 8, h - 8)
  }

  private drawPetals(g: G) {
    const { width } = this.world.stage
    for (let i = 0; i < PETALS; i++) {
      const t = this.time * (0.55 + (i % 5) * 0.09) + i * 133
      const y = -330 + (t % 345)
      const lap = Math.floor(t / 345)
      const x = ((i * 397 + lap * 211 + this.time * 0.35 + Math.sin(t * 0.03) * 34) % (width + 160)) - 80
      const turn = t * 0.06 + i
      const [c, s] = [Math.cos(turn) * 5, Math.sin(turn) * 5]
      g.fillStyle(i % 3 ? 0xffc2d6 : 0xffe6ee, 0.92).fillTriangle(x + c, y + s * 0.7, x - s * 0.7, y + c * 0.5, x - c, y - s * 0.7)
    }
  }
}
