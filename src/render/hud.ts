import type Phaser from 'phaser'
import { totalFrames, type MoveId } from '../core/moves'
import { innerBlock, innerIds } from '../core/inner'
import { MAX_FURY, skillIds, skills, upgradeBlock, xpToNext, type SkillId } from '../core/skills'
import { affixDefs, omenDefs } from '../core/abyss'
import { isShut } from '../core/ai'
import { boonDefs, type BoonId } from '../core/boons'
import { FORM_FURY, formDefs, formKinds, knowsForm, type FormKind } from '../core/forms'
import { inkMood, PARCH_WAIT } from '../core/brush'
import { enemyDefs, type Enemy } from '../core/enemies'
import { quarry } from '../core/stunts'
import { pathOf, stepOf } from '../core/stage'
import type { DenyReason, World } from '../core/world'
import { makePart, PART_SCALE } from './art'
import { VIEW_H, VIEW_W } from './scenery/kit'
import type { G } from './draw'

export const FONT = '"Kaiti SC", STKaiti, KaiTi, "Songti SC", SimSun, serif'

/** 字外面那圈描边有多粗 */
const rim = (size: number) => (size > 20 ? 6 : 3)
const RIM = '#2a1f2c'

export function label(scene: Phaser.Scene, x: number, y: number, size: number, color: string, resolution: number) {
  return scene.add.text(x, y, '', {
    fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color, stroke: RIM, strokeThickness: rim(size),
  }).setResolution(resolution)
}

const denyText: Record<DenyReason, string> = { mp: '灵力不足，捡玉露能补', fury: '怒气未满', cooldown: '还在冷却', aloft: '先把敌人挑上半空，或者跳起来再用', locked: '尚未参悟，按 C 翻看本事' }

// 按键盘位置从左到右排列
const slots: SkillId[] = ['cleave', 'chase', 'launcher', 'whirl', 'clones', 'bind', 'cloud', 'pillar']
const SLOT = 46
const slotX = (i: number) => VIEW_W - 24 - (slots.length - i - 0.5) * (SLOT + 6)
const SLOT_Y = VIEW_H - 40
/** 变身的位置，与技能隔开一点 */
const FORM_X = slotX(0) - SLOT - 20

/** 变身后换上的头像：用哪个零件、画多大，束额戴在哪。位置相对圆心 */
const faces: Record<FormKind, { part: string; x: number; y: number; scale: number; band: { x: number; y: number; scale: number } }> = {
  brute: { part: 'bruteHead', x: 0, y: 0, scale: 0.94, band: { x: 0, y: 0, scale: 0.94 } },
  swallow: { part: 'swallowHead', x: -4, y: -4, scale: 1.3, band: { x: -1.4, y: -1.4, scale: 0.94 } },
}
/** 变身图标上头那一排小头像 */
const FACE_Y = SLOT_Y - SLOT / 2 - 22
const faceX = (kind: FormKind) => FORM_X + (formKinds.indexOf(kind) - (formKinds.length - 1) / 2) * 42

/** 断线鸢的线此刻是松是紧 */
function kiteMood({ act, away }: Enemy, { spool }: World) {
  if (away > 0) return '挣断了线'
  if (act === 'soar') return spool ? '拔河' : '脱手'
  return spool?.phase === 'stuck' ? '卡线' : '松线'
}

/** 横幅里那句提示的高度 */
const TIP_Y = 244

export class Hud {
  private g: G
  private over: G
  private icons = {} as Record<SkillId, Phaser.GameObjects.Image>
  private cooldowns = {} as Record<SkillId, Phaser.GameObjects.Text>
  private level: Phaser.GameObjects.Text
  private hint: Phaser.GameObjects.Text
  private message: Phaser.GameObjects.Text
  private combo: Phaser.GameObjects.Text
  private comboSub: Phaser.GameObjects.Text
  private moveText: Phaser.GameObjects.Text
  private paused: Phaser.GameObjects.Text
  private messageLife = 0
  /** 正在说的是要紧的话 */
  private weighty = false
  private comboPop = 0
  private flashes = {} as Record<SkillId, number>
  private lastMove: MoveId = 'light1'
  private lastFrame = 0
  private time = 0
  private lagHp = 0
  private title: Phaser.GameObjects.Text
  private tip: Phaser.GameObjects.Text
  private go: Phaser.GameObjects.Text
  private bossName: Phaser.GameObjects.Text
  private bannerLife = 0
  private bannerSpan = 200
  private brief = false
  /** 灵砂数目。刚得到时放大跳一下 */
  private sand: Phaser.GameObjects.Text
  private sandIcon: Phaser.GameObjects.Image
  private sandPop = 0
  /** 无底洞：层数，以及这一趟拿到的机缘 */
  private depth: Phaser.GameObjects.Text
  private chips: Phaser.GameObjects.Text[] = []
  /** 七十二变的图标，以及变身后换上的头像 */
  private formIcon: Phaser.GameObjects.Image
  private formTime: Phaser.GameObjects.Text
  private portrait: Phaser.GameObjects.Image
  private skinFaces = {} as Record<FormKind, Phaser.GameObjects.Image>
  private skinBand: Phaser.GameObjects.Image
  /** 能变的几种，怒气满时并排亮在变身图标上头；没学会的是剪影，写着还差几只 */
  private formFaces = {} as Record<FormKind, Phaser.GameObjects.Image>
  private formKeys = {} as Record<FormKind, Phaser.GameObjects.Text>
  private formFlash = 0
  private freshChip: { id: BoonId; life: number } | null = null
  /** 还没看过的新装备数量 */
  fresh = 0
  private bossLag = 0
  /** 小号字，浅色底上要加粗描边 */
  private small: { text: Phaser.GameObjects.Text; size: number }[] = []

  constructor(private scene: Phaser.Scene, private root: Phaser.GameObjects.Container, private resolution: number) {
    const text = (x: number, y: number, size: number, color: string) => {
      const made = label(scene, x, y, size, color, resolution)
      if (rim(size) < 6) this.small.push({ text: made, size })
      return made
    }
    this.g = scene.add.graphics()
    this.over = scene.add.graphics()
    root.add(this.g)
    this.portrait = makePart(scene, 'head').setPosition(42, 64).setScale(PART_SCALE * 1.15)
    for (const kind of formKinds) {
      const { part, x, y, scale } = faces[kind]
      this.skinFaces[kind] = makePart(scene, part).setPosition(41 + x, 54 + y).setScale(PART_SCALE * scale).setVisible(false)
    }
    const band = makePart(scene, 'stoneBand').setPosition(41, 54).setScale(PART_SCALE * 0.94)
    this.skinBand = band.setVisible(false)
    this.formIcon = makePart(scene, 'icon-shift').setPosition(FORM_X, SLOT_Y).setScale((PART_SCALE * SLOT) / 40)
    root.add([this.portrait, ...Object.values(this.skinFaces), band, this.formIcon])
    slots.forEach((id, i) => {
      this.icons[id] = makePart(scene, `icon-${id}`).setPosition(slotX(i), SLOT_Y).setScale((PART_SCALE * SLOT) / 40)
      this.flashes[id] = 0
      root.add(this.icons[id])
    })
    root.add(this.over)
    slots.forEach((id, i) => {
      const key = text(slotX(i) - SLOT / 2 + 3, SLOT_Y + SLOT / 2 + 2, 12, '#ffe9b8').setOrigin(0, 1).setText(skills[id].key)
      this.cooldowns[id] = text(slotX(i), SLOT_Y, 16, '#ffffff').setOrigin(0.5)
      root.add([key, this.cooldowns[id]])
    })
    this.formTime = text(FORM_X, SLOT_Y, 16, '#ffffff').setOrigin(0.5)
    for (const kind of formKinds) {
      const { part, x, y, scale } = faces[kind]
      this.formFaces[kind] = makePart(scene, part).setPosition(faceX(kind) + x * 0.5, FACE_Y + y * 0.5).setScale(PART_SCALE * scale * 0.5)
      this.formKeys[kind] = text(faceX(kind), FACE_Y - 21, 12, '#ffe9b8').setOrigin(0.5, 1)
      root.add([this.formFaces[kind], this.formKeys[kind]])
    }
    root.add([text(FORM_X - SLOT / 2 + 3, SLOT_Y + SLOT / 2 + 2, 12, '#ffe9b8').setOrigin(0, 1).setText('Q'), this.formTime])
    this.level = text(80, 14, 14, '#ffe9b8')
    this.hint = text(VIEW_W - 24, SLOT_Y - 48, 14, '#ffe14d').setOrigin(1, 0.5)
    this.message = text(VIEW_W / 2, 290, 20, '#ffd0b0').setOrigin(0.5)
    this.combo = text(VIEW_W - 36, 70, 46, '#ffd66b').setOrigin(1, 0.5)
    this.comboSub = text(VIEW_W - 36, 106, 16, '#fff2d8').setOrigin(1, 0.5)
    this.moveText = text(24, VIEW_H - 62, 14, '#f4ead8')
    this.paused = text(VIEW_W / 2, 66, 18, '#ffffff').setOrigin(0.5).setText('已暂停，按 3 前进一帧')
    this.title = text(VIEW_W / 2, 200, 44, '#ffe9b8').setOrigin(0.5)
    this.tip = text(VIEW_W / 2, TIP_Y, 17, '#fff6e2').setOrigin(0.5)
    this.go = text(VIEW_W - 40, 240, 26, '#ffe14d').setOrigin(1, 0.5).setText('前进  ▶')
    this.depth = text(VIEW_W / 2, 24, 21, '#ffe9b8').setOrigin(0.5)
    this.bossName = text(VIEW_W / 2, 112, 18, '#ffe9b8').setOrigin(0.5)
    this.sandIcon = makePart(scene, 'sandPile').setPosition(92, 107)
    this.sand = text(112, 107, 16, '#ecd0ff').setOrigin(0, 0.5)
    root.add([this.sandIcon, this.sand])
    root.add([this.depth, this.title, this.tip, this.go, this.bossName, this.level, this.hint, this.message, this.combo, this.comboSub, this.moveText, this.paused])
  }

  hit() {
    this.comboPop = 8
  }

  /** 画壁那一关整体是亮的，小号字加粗描边才看得清。颜色不变 */
  onBright(bright: boolean) {
    for (const { text, size } of this.small) text.setStroke(RIM, bright ? 6 : rim(size)).setShadow(0, 1, RIM, bright ? 3 : 0, bright, false)
  }

  gainSand() {
    this.sandPop = 14
  }

  /** 进入新段落时的横幅：段名加一句打法提示 */
  /** brief 是急着赶路，横幅不能挡住前面 */
  banner(title: string, tip: string, brief = false) {
    this.brief = brief
    this.title.setText(brief ? '' : title)
    // 急着赶路时缩成顶上窄窄的一条
    this.tip.setText(brief ? `${title}　${tip}` : tip).setY(brief ? 92 : TIP_Y)
    this.bannerLife = brief ? 150 : 200
    this.bannerSpan = this.bannerLife
  }

  /** 提前收起横幅，给别的提示让位 */
  dismiss() {
    this.bannerLife = Math.min(this.bannerLife, 12)
  }

  denyForm() {
    this.formFlash = 14
  }

  deny(skill: SkillId, reason: DenyReason) {
    this.flashes[skill] = 14
    this.say(denyText[reason], '#ffb9a0')
  }

  say(text: string, color = '#ffe9a0', life = 70) {
    // 要紧的话还没说完，捡到装备、灵力不足这些先不插嘴
    if (this.messageLife > 30 && this.weighty) return
    this.weighty = false
    this.message.setText(text).setColor(color)
    this.messageLife = life
  }

  /** 难得一回的事：立功、换来技能点。说完之前不会被别的提示盖掉 */
  proclaim(text: string) {
    this.weighty = false
    this.say(text, '#ffe14d', 170)
    this.weighty = true
  }

  /** 新得一道机缘，对应的小符亮一下 */
  gainBoon(id: BoonId) {
    this.freshChip = { id, life: 50 }
  }

  tick(world: World) {
    this.time++
    const { hp } = world.player
    this.lagHp = hp >= this.lagHp ? hp : Math.max(hp, this.lagHp - Math.max(0.5, (this.lagHp - hp) * 0.06))
    if (this.comboPop > 0) this.comboPop--
    if (this.formFlash > 0) this.formFlash--
    if (this.sandPop > 0) this.sandPop--
    if (this.messageLife > 0) this.messageLife--
    if (this.bannerLife > 0) this.bannerLife--
    if (this.freshChip && --this.freshChip.life <= 0) this.freshChip = null
    // 登场时血条从空涨满，之后延迟扣血
    const { boss } = world
    const life = boss ? Math.max(0, boss.hp) : 0
    if (!boss) this.bossLag = 0
    else if (this.bossLag < life) this.bossLag = Math.min(life, this.bossLag + boss.maxHp / 70)
    else this.bossLag = Math.max(life, this.bossLag - Math.max(2, (this.bossLag - life) * 0.05))
    for (const id of skillIds) if (this.flashes[id] > 0) this.flashes[id]--
    const p = world.player
    if (p.move) {
      this.lastMove = p.move
      this.lastFrame = p.moveFrame
    }
  }

  draw(world: World, view: { showFrames: boolean; paused: boolean }) {
    const g = this.g
    const { hero, combo } = world
    g.clear()
    this.over.clear()

    // 头像与资源条
    g.fillStyle(0x1b1526, 0.8).fillCircle(42, 42, 31)
    g.lineStyle(3, 0xf3cf7a, 1).strokeCircle(42, 42, 31)
    const life = world.maxHp
    const low = world.player.hp / life < 0.3
    this.bar(80, 35, 220, 14, this.lagHp / life, 0xffe2b0, 0xffe2b0)
    g.fillStyle(low && this.time % 24 < 12 ? 0xff7a5a : 0xe23b2e, 1).fillRect(80, 35, 220 * Math.max(0, world.player.hp / life), 14)
    g.fillStyle(0xffb09a, 0.5).fillRect(80, 35, 220 * Math.max(0, world.player.hp / life), 4)
    this.bar(80, 55, 180, 10, hero.mp / world.maxMp, 0x3fa9f5, 0x9fe0ff)
    const full = hero.fury >= MAX_FURY
    this.bar(80, 70, 160, 8, hero.fury / MAX_FURY, full && this.time % 20 < 10 ? 0xffe14d : 0xf0622d, 0xffc27a)
    this.bar(80, 83, 140, 4, hero.xp / xpToNext(hero.level), 0x7be08a, 0xd0ffd8)
    this.level.setText(`石猴  ${hero.level} 级　　体力 ${Math.ceil(world.player.hp)} / ${life}　　灵力 ${Math.floor(hero.mp)} / ${world.maxMp}`)
    this.drawForm(world)

    this.sand.setText(world.dive ? `此行 ${world.dive.haul}` : `灵砂 ${world.bag.sand}`).setScale(1 + this.sandPop * 0.02)
    this.sandIcon.setScale(PART_SCALE * (0.62 + this.sandPop * 0.018))

    slots.forEach((id, i) => this.slot(world, id, slotX(i)))
    const upgradable = skillIds.some((id) => !upgradeBlock(hero, id)) || innerIds.some((id) => !innerBlock(hero, id))
    const news = [upgradable && `余 ${hero.points} 点未悟，按 C`, this.fresh > 0 && `新得 ${this.fresh} 件装备，按 B`].filter(Boolean)
    this.hint.setVisible(news.length > 0).setText(news.join('　')).setAlpha(0.7 + Math.sin(this.time * 0.1) * 0.3)
    // 石魈个头高，墙上有龙时又要看清龙眼，提示往上挪一截，免得压在上面
    this.message.setY(world.wyrm ? 178 : world.form ? 226 : 290).setVisible(this.messageLife > 0).setAlpha(Math.min(1, this.messageLife / 20))

    const show = combo.hits > 1
    this.combo.setVisible(show)
    this.comboSub.setVisible(show)
    if (show) {
      const alpha = Math.min(1, combo.linger / 20)
      this.combo.setText(`${combo.hits} 连击`).setScale(1 + this.comboPop * 0.05).setAlpha(alpha)
      this.combo.setColor(combo.hits >= 30 ? '#ff7a4a' : combo.hits >= 15 ? '#ffa64d' : '#ffd66b')
      this.comboSub.setText(`累计伤害 ${combo.damage}`).setAlpha(alpha)
    }

    this.drawRun(world)
    this.paused.setVisible(view.paused)
    this.moveText.setVisible(view.showFrames)
    if (view.showFrames) this.frameBar(world)
  }

  private drawRun(world: World) {
    const g = this.g
    const { run, stage } = world
    const show = this.bannerLife > 0
    const fade = Math.min(1, this.bannerLife / 24, (this.bannerSpan - this.bannerLife) / 12 + 0.05)
    this.title.setVisible(show).setAlpha(fade)
    this.tip.setVisible(show).setAlpha(fade)
    const [band, tall] = this.brief ? [74, 36] : [166, 100]
    if (show) g.fillStyle(0x120d1c, 0.6 * fade).fillRect(0, band, VIEW_W, tall).fillStyle(0xf3cf7a, 0.8 * fade).fillRect(0, band, VIEW_W, 2).fillRect(0, band + tall - 2, VIEW_W, 2)

    // 清完一段后提示往前走，开场也提示一次
    this.go.setVisible(!!run && run.phase === 'travel' && !world.fork && !show && this.time % 50 < 34).setX(VIEW_W - 40 + Math.sin(this.time * 0.16) * 6)

    this.drawDive(world)
    // 关卡进度：每段一个菱形，当前段闪烁
    if (run && !world.dive) {
      // 有岔路的关，只数实际走的那一条
      const path = pathOf(stage, run.route)
      const step = stepOf(stage, run)
      path.forEach((s, i) => {
        const x = VIEW_W / 2 + (i - (path.length - 1) / 2) * 34
        const done = i < step || run.phase === 'won'
        const current = i === step && run.phase !== 'won'
        const r = s.boss ? 10 : 7
        g.fillStyle(0x1b1526, 0.85).fillTriangle(x - r - 3, 26, x + r + 3, 26, x, 26 - r - 3).fillTriangle(x - r - 3, 26, x + r + 3, 26, x, 26 + r + 3)
        const color = done ? 0xffc04d : current ? (this.time % 40 < 24 ? 0xfff0c0 : 0xb98a3a) : 0x5a5070
        g.fillStyle(color, 1).fillTriangle(x - r, 26, x + r, 26, x, 26 - r).fillTriangle(x - r, 26, x + r, 26, x, 26 + r)
      })
    }

    const { boss } = world
    this.bossName.setVisible(!!boss)
    if (!boss) return
    const def = { ...enemyDefs[boss.kind], hp: boss.maxHp }
    const life = Math.max(0, boss.hp)
    // 老蜃的壳开着还是合着、秃笔翁还剩多少墨、断线鸢的线轴卡住没有，直接写在名字后面
    const state = boss.kind === 'clam' ? (isShut(boss) ? '合壳' : '张口') : boss.act === 'dot' ? '点睛' : boss.kind === 'brush' ? inkMood(boss) : boss.kind === 'kite' ? kiteMood(boss, world) : ''
    const mood = [boss.elite && `「${affixDefs[boss.elite].glyph}」`, boss.dizzy > 0 ? (boss.thirst >= PARCH_WAIT ? '断墨' : world.wyrm?.phase === 'crossed' ? '点歪了' : world.spool?.phase === 'caught' ? '拽住了' : '破防') : state, boss.rage && '怒'].filter(Boolean).join('　')
    this.bossName.setText(mood ? `${def.name}　${mood}` : def.name)
    this.bossName.setColor(boss.dizzy > 0 || state === '张口' || state === '枯笔' || state === '点睛' || state === '卡线' || state === '拔河' ? '#ffe14d' : state ? '#c9c2f0' : boss.rage ? '#ff9a7a' : '#ffe9b8')
    const [w, x, y] = [460, VIEW_W / 2 - 230, 126]
    g.fillStyle(0x1b1526, 0.9).fillRect(x - 3, y - 3, w + 6, 24)
    g.fillStyle(0xffe2b0, 1).fillRect(x, y, w * (this.bossLag / def.hp), 11)
    g.fillStyle(boss.rage ? 0xff5a2e : 0xe23b2e, 1).fillRect(x, y, w * Math.min(life, this.bossLag) / def.hp, 11)
    g.fillStyle(0xffffff, 0.25).fillRect(x, y, w * Math.min(life, this.bossLag) / def.hp, 3)
    g.fillStyle(boss.dizzy > 0 ? 0xffe14d : 0xc9c2f0, 1).fillRect(x, y + 14, w * Math.max(0, Math.min(1, boss.poise / def.poise)), 4)
    g.fillStyle(0x1b1526, 1).fillRect(x + w / 2 - 1, y, 2, 11)
  }

  /** 无底洞的层数、这一层还有几波，以及一排小符 */
  private drawDive(world: World) {
    const g = this.g
    const { dive, run, stage } = world
    this.depth.setVisible(!!dive)
    const owned = dive ? (Object.entries(dive.boons) as [BoonId, number][]).filter(([, n]) => n > 0) : []
    while (this.chips.length < owned.length) {
      const text = this.scene.add.text(0, 0, '', { fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: '#a3261a' }).setOrigin(0.5).setResolution(this.resolution)
      this.chips.push(text)
      this.root.add(text)
    }
    this.chips.forEach((text, i) => {
      const [id, n] = owned[i] ?? []
      text.setVisible(!!id)
      if (!id) return
      const { rare, glyph } = boonDefs[id]
      const [x, y] = [94 + (i % 10) * 26, 137 + Math.floor(i / 10) * 32]
      const pop = this.freshChip?.id === id ? this.freshChip.life / 50 : 0
      const r = 11 + pop * 7
      if (pop > 0) g.fillStyle(0xffd75e, pop * 0.6).fillCircle(x, y, r * 1.9)
      g.fillStyle(0x2a1420, 0.9).fillRect(x - r - 1.6, y - r - 1.6, r * 2 + 3.2, r * 2 + 3.2)
      g.fillStyle(rare ? 0xa92a1c : 0xeec25a, 1).fillRect(x - r, y - r, r * 2, r * 2)
      text.setText(glyph).setColor(rare ? '#ffe7a8' : '#8f1f14').setPosition(x, y).setScale(1 + pop * 0.6)
      for (let k = 0; k < (n ?? 0); k++) g.fillStyle(0xffd777, 1).fillRect(x - (n ?? 0) * 2.8 + k * 5.6 + 0.6, y + 14, 4.4, 3.4)
    })
    if (!dive || !run) return
    const { floor } = dive
    this.depth.setText(floor.omen === 'boss' ? `第 ${floor.depth} 层` : `第 ${floor.depth} 层　${omenDefs[floor.omen].name}${floor.affix ? `「${affixDefs[floor.affix].glyph}」` : ''}`)
    const { waves, boss } = stage.sections[0]
    if (boss) return
    waves.forEach((_, i) => {
      const x = VIEW_W / 2 + (i - (waves.length - 1) / 2) * 22
      const done = i < run.wave || !['drop', 'pick', 'fight'].includes(dive.phase) || (dive.phase === 'pick' && run.phase === 'ending')
      const current = i === run.wave && dive.phase === 'fight'
      g.fillStyle(0x1b1526, 0.85).fillTriangle(x - 8, 47, x + 8, 47, x, 39).fillTriangle(x - 8, 47, x + 8, 47, x, 55)
      g.fillStyle(done ? 0xffc04d : current ? (this.time % 40 < 24 ? 0xfff0c0 : 0xb98a3a) : 0x5a5070, 1).fillTriangle(x - 5, 47, x + 5, 47, x, 42).fillTriangle(x - 5, 47, x + 5, 47, x, 52)
    })
  }

  private bar(x: number, y: number, w: number, h: number, value: number, color: number, light: number) {
    const g = this.g
    const v = Math.max(0, Math.min(1, value))
    // 青铜边框，右端收成箭形
    const mid = y + h / 2
    for (const [pad, tone] of [[4, 0xb98a3f], [2, 0x1b1016]] as const) {
      g.fillStyle(tone, 1).fillRect(x - pad, y - pad, w + pad, h + pad * 2)
      g.fillTriangle(x + w, y - pad, x + w, y + h + pad, x + w + h / 2 + pad, mid)
    }
    g.fillStyle(color, 1).fillRect(x, y, w * v, h)
    g.fillStyle(light, 0.55).fillRect(x, y, w * v, Math.max(1, h * 0.3))
  }

  /** 变身：换头像，皮囊体力盖在体力条上，灵力条改走倒计时 */
  private drawForm(world: World) {
    const { form, hero } = world
    const o = this.over
    for (const kind of formKinds) this.skinFaces[kind].setVisible(form?.kind === kind)
    this.skinBand.setVisible(!!form)
    this.portrait.setVisible(!form)
    this.formTime.setVisible(!!form)
    const ready = !form && (world.freeForm || hero.fury >= FORM_FURY)
    this.formIcon.setTint(form || ready ? 0xffffff : 0x8a86a8)
    for (const kind of formKinds) {
      const { learn } = formDefs[kind]
      const known = knowsForm(world, kind) || world.stage.id === 'dojo'
      this.formFaces[kind].setVisible(ready).setTint(known ? 0xffffff : 0x2b2636)
      this.formKeys[kind].setVisible(ready).setText(known ? (kind === 'brute' ? 'Q' : 'S+Q') : `${world.feats.hunts[learn!.from]}/${learn!.count}`)
      if (ready) this.g.fillStyle(0x17141f, 0.72).fillCircle(faceX(kind), FACE_Y, 17).lineStyle(2, known ? 0xb98a3f : 0x5a5468, 1).strokeCircle(faceX(kind), FACE_Y, 17)
    }
    if (this.formFlash > 0) o.lineStyle(3, 0xff5a4a, this.formFlash / 14).strokeCircle(FORM_X, SLOT_Y, SLOT / 2)
    else if (ready && !world.freeForm) o.lineStyle(3, 0xc6f06a, 0.6 + Math.sin(this.time * 0.2) * 0.4).strokeCircle(FORM_X, SLOT_Y, SLOT / 2 + 2)
    if (!form) return
    const { band } = faces[form.kind]
    this.skinBand.setPosition(41 + band.x, 54 + band.y).setScale(PART_SCALE * band.scale)
    const def = formDefs[form.kind]
    const left = Math.max(0, form.left / def.frames)
    this.level.setText(`${def.name}　　皮囊 ${form.hp} / ${form.maxHp}　本体 ${Math.ceil(world.player.hp)}`)
    this.bar(80, 35, 220, 14, form.hp / form.maxHp, 0x9a94b4, 0xe6e0f5)
    this.bar(80, 55, 180, 10, left, left < 0.2 && this.time % 16 < 8 ? 0xffffff : 0xc6e05a, 0xf0ffb0)
    this.formTime.setText(String(Math.ceil(Math.max(0, form.left) / 60)))
    o.fillStyle(0x120e1c, 0.62).slice(FORM_X, SLOT_Y, SLOT / 2 - 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - left), false).fillPath()
  }

  /** 变身后只剩 U 能用，换成看家本事的图标 */
  private formSlot(world: World, id: SkillId, x: number) {
    const { form } = world
    const mine = id === 'launcher'
    this.icons[id].setTexture(mine ? (form?.kind === 'swallow' ? 'icon-gale' : 'icon-rush') : `icon-${id}`).setTint(mine ? 0xffffff : 0x3a3548)
    const wait = mine && form ? form.art : 0
    this.cooldowns[id].setVisible(wait > 0).setText((wait / 60).toFixed(1))
    if (wait > 0) this.over.fillStyle(0x120e1c, 0.74).slice(x, SLOT_Y, SLOT / 2 - 3, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * wait) / formDefs[form!.kind].artCooldown, false).fillPath()
  }

  private slot(world: World, id: SkillId, x: number) {
    if (world.form) {
      this.formSlot(world, id, x)
      return
    }
    this.icons[id].setTexture(`icon-${id}`)

    const { hero } = world
    const g = this.over
    const block = world.castBlock(id)
    this.icons[id].setTint(block === 'locked' ? 0x4a4458 : block === 'mp' || block === 'fury' ? 0x8a86a8 : 0xffffff)

    const left_ = world.freeCast ? 0 : hero.cooldowns[id]
    this.cooldowns[id].setVisible(left_ > 0).setText(left_ >= 60 ? String(Math.ceil(left_ / 60)) : (left_ / 60).toFixed(1))
    if (left_ > 0) {
      const ratio = Math.min(1, left_ / Math.max(1, world.cooldownOf(id)))
      // 冷却像日晷一样转过去
      g.fillStyle(0x120e1c, 0.74).slice(x, SLOT_Y, SLOT / 2 - 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio, false).fillPath()
    }
    if (this.flashes[id] > 0) g.lineStyle(3, 0xff5a4a, this.flashes[id] / 14).strokeCircle(x, SLOT_Y, SLOT / 2)
    else if (id === 'pillar' && block === null) g.lineStyle(3, 0xffe14d, 0.6 + Math.sin(this.time * 0.2) * 0.4).strokeCircle(x, SLOT_Y, SLOT / 2 + 2)
    // 有敌人在半空，正好赶月
    else if (id === 'chase' && block === null && quarry(world)) g.lineStyle(3, 0x9fe0ff, 0.6 + Math.sin(this.time * 0.3) * 0.4).strokeCircle(x, SLOT_Y, SLOT / 2 + 2)
  }

  /** 帧条：黄色前摇、红色判定、蓝色后摇，白线是可取消的位置 */
  private frameBar(world: World) {
    const g = this.g
    const def = world.moves[this.lastMove]
    const total = totalFrames(def)
    const cell = Math.min(9, 330 / total)
    const x0 = 24
    const y = VIEW_H - 38
    g.fillStyle(0x17141f, 0.72).fillRoundedRect(x0 - 10, y - 32, Math.max(330, total * cell + 20), 58, 7)
    for (let f = 1; f <= total; f++) {
      const color = f <= def.startup ? 0xf4c542 : f <= def.startup + def.active ? 0xf0504a : 0x4d8fe0
      g.fillStyle(color, f <= this.lastFrame ? 1 : 0.3).fillRect(x0 + (f - 1) * cell, y, Math.max(1, cell - 1), 15)
    }
    if (def.cancelFrom <= total) g.fillStyle(0xffffff, 1).fillRect(x0 + (def.cancelFrom - 1) * cell - 1, y - 4, 2, 23)
    this.moveText.setText(`${def.name}　前摇 ${def.startup}，判定 ${def.active}，后摇 ${def.recovery}`)
  }
}
