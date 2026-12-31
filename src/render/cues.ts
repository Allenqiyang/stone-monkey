import { itemName, rarityNames, setPower } from '../core/gear'
import { enemyDefs, type Booty } from '../core/enemies'
import { formDefs, type FormKind } from '../core/forms'
import { THRUST_DRAG } from '../core/moves'
import { SPLASH_REACH } from '../core/puddles'
import type { GameEvent } from '../core/world'
import { PASS_WARN } from '../core/wyrm'
import { enemyLooks, gradeGlow, gradeText } from './looks'
import type { GameScene } from './scene'

/** 反馈一件事要用到的人手 */
type Stagehands = Pick<GameScene, 'world' | 'sfx' | 'effects' | 'hud' | 'monkey' | 'skin' | 'rigs' | 'floaters' | 'background' | 'hooks' | 'openPit' | 'finish' | 'gale' | 'hawks' | 'snapCamera'>

const DENY_LINES = { skill: '变身时只会 J 和 U，按 Q 变回来', fury: '怒气攒满才能变身' }
/** 各种变身自己的话：怎么打、闪不动、看家本事没歇好 */
const FORM_LINES: Record<FormKind, { how: string; dodge: string; cooldown: string }> = {
  brute: { how: 'J 抡拳，U 蛮冲', dodge: '石头身子，闪不动', cooldown: '还在喘气，等等再冲' },
  swallow: { how: 'K 连拍能飞，空中按住下再按 J 掠地，U 剪风', dodge: '翅膀收不住，闪不了，飞起来躲', cooldown: '风还没攒够，等等再剪' },
}

/** 头一回碰上时提点一句 */
const HINTS = { string: '纸鹰打不死。跳起来一棍打在线上，线就断了', bag: '风囊鼬鼓风的时候，绕到背后打破它的皮囊', frame: '篾骨将站着又硬又稳，挑山一挑就散架，半空里最怕打', spool: '跳过甩线就回头，线轴卡在地上，打中它就能把断线鸢拽下来' }

const BOOTY: Record<Booty, { name: string; tint: number }> = { fury: { name: '怒气', tint: 0xffa03c }, mp: { name: '灵力', tint: 0x6fc4ff } }

/** 把逻辑层发生的事变成音效、特效和提示 */
export function playCue(s: Stagehands, e: GameEvent) {
  const { sfx, effects: fx, hud, world } = s
  switch (e.type) {
    case 'swing':
      sfx.swing(e.move)
      break
    case 'hit':
      sfx.hit(e.armored ? 1 : e.shake)
      s.rigs.get(e.enemy)?.hit(e.final, e.armored)
      fx.hit({ ...e, power: e.armored ? Math.min(2, e.shake) : e.shake })
      if (!e.foe) hud.hit()
      // 赶月最后一棍打在站着的敌人身上，它没处可落，当场就砸出坑来
      if (e.move === 'chase' && e.final && !e.foe) {
        const target = world.enemies.find((n) => n.id === e.enemy)
        if (target?.grounded) {
          sfx.crater()
          fx.crater(target.x, target.y)
        }
      }
      if (e.ambush) fx.shout(e.x, e.y - 96, '偷袭', '#ffe14d')
      break
    case 'jump':
      sfx.jump(e.air)
      if (e.air) {
        s.monkey.airJump()
        fx.puff(e.x, e.y)
      } else fx.dust(e.x, e.y, 6)
      break
    case 'land':
      sfx.land(e.speed)
      s.monkey.land(e.speed)
      fx.dust(e.x, e.y, 6)
      break
    case 'transform':
      sfx.transform(e.kind === 'swallow')
      fx.transform(e.x, e.y)
      hud.say(world.enemies.some((n) => n.state !== 'dead' && n.kind !== 'dummy') ? '妖怪还没认出你，先下手就是偷袭' : `变成了${formDefs[e.kind].name}，${FORM_LINES[e.kind].how}`, '#d8f0a0', 130)
      break
    case 'formEnd':
      sfx.revert()
      if (e.reason === 'broken' && e.kind === 'swallow') sfx.paperHit(true)
      else if (e.reason === 'broken') sfx.shatter()
      fx.revert(e.x, e.y, e.reason === 'broken', e.kind)
      if (e.reason === 'broken') hud.say('皮囊碎了，本体没事', '#ffd0b0')
      break
    case 'formDeny':
      sfx.deny()
      hud.say(e.reason === 'dodge' || e.reason === 'cooldown' ? FORM_LINES[world.form?.kind ?? 'brute'][e.reason] : DENY_LINES[e.reason], '#ffb9a0')
      if (e.reason === 'fury') hud.denyForm()
      break
    case 'formLocked': {
      const { name, learn } = formDefs[e.kind]
      sfx.deny()
      hud.say(`收服满 ${learn!.count} 只${enemyDefs[learn!.from].name}才学得会变${name}，现在 ${world.feats.hunts[learn!.from]} 只`, '#ffb9a0', 110)
      hud.denyForm()
      break
    }
    case 'formLearn':
      sfx.insight(true)
      fx.levelUp(world.player.x, world.player.y)
      hud.proclaim(`学会变${formDefs[e.kind].name}了！按住下再按 Q`)
      break
    case 'flap':
      sfx.flap()
      fx.flap(e.x, e.y)
      s.skin?.flap()
      break
    case 'reveal':
      if (e.ambush) hud.say('', undefined, 0)
      else hud.say('露馅了', '#ffb9a0')
      break
    case 'skinHit':
      if (world.form?.kind === 'swallow') sfx.paperHit(e.heavy)
      else sfx.stoneHit(e.heavy)
      fx.skinHit(e.x, e.y, e.dir, e.damage, e.heavy, world.form?.kind ?? 'brute')
      s.skin?.hit(e.heavy, !e.heavy)
      break
    case 'stomp':
      if (e.reach > 150) sfx.slam()
      else sfx.tread(1.4)
      fx.stomp(e.x, e.y, e.reach)
      break
    case 'thrust': {
      // 与突刺姿势里的棍子对齐，棍子变长、身子变大时跟着变
      const { reach, bulk } = world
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
    case 'crater':
      sfx.crater()
      fx.crater(e.x, e.y)
      break
    case 'cleave':
      sfx.pillar()
      fx.cleave(e.x, e.y, e.dir)
      break
    case 'fumble':
      hud.say('蓄力被打断，灵力退回来了', '#ffd0b0')
      break
    case 'enemyLand':
      sfx.land(e.speed)
      fx.dust(e.x, e.y, 8, 3)
      break
    case 'cast':
      sfx.cast(e.skill)
      if (e.skill === 'pillar') fx.burst(e.x, e.y - 90, 0xffc04d, 1.3)
      if (e.skill === 'chase') fx.chaseRise(e.x, e.y, world.player.facing)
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
      s.hooks.heroChanged()
      break
    case 'vanish':
      fx.vanish(e.x, e.y, e.kind)
      break
    case 'respawn':
      fx.puff(e.x, -10)
      for (const enemy of world.enemies) if (enemy.x === e.x && enemy.state === 'idle') s.rigs.get(enemy.id)?.respawn()
      break
    case 'levelUp':
      sfx.levelUp()
      fx.levelUp(world.player.x, world.player.y)
      hud.say(`升到 ${e.level} 级，获得 1 点技能点`)
      s.hooks.heroChanged()
      break
    case 'deny':
      sfx.deny()
      hud.deny(e.skill, e.reason)
      break
    case 'windup':
      sfx.windup(e.attack)
      break
    case 'foeSwing':
      if (e.attack === 'skim') sfx.glide(world.enemies.filter((n) => n.act === 'skim' && n.id !== e.enemy && n.actFrame > n.windup).length)
      else if (e.attack === 'bellow') sfx.bellow()
      else if (e.attack === 'fold') sfx.clack()
      else if (e.attack === 'glide') sfx.plummet()
      else if (e.attack === 'weave') sfx.plummet(0.7)
      else if (e.attack === 'lash') sfx.lash()
      break
    case 'stake':
      sfx.stake()
      fx.stake(e.x)
      break
    case 'splay':
      sfx.splay()
      fx.splay(e.x, e.y)
      break
    case 'planted':
      sfx.clack()
      fx.shout(e.x, e.y - 150, '扎稳了', '#ffd98f')
      break
    case 'bagBurst':
      sfx.bagBurst()
      fx.bagBurst(e.x, e.y, e.dir)
      break
    case 'bowled':
      sfx.lend()
      fx.bowled(e.x, e.y, e.dir)
      break
    case 'cut':
      sfx.cut()
      fx.cut(e.x, e.y)
      break
    case 'hawkLost':
      s.hawks.loose(e.x, e.y, e.dir)
      break
    case 'hawkMade':
      sfx.pop()
      fx.puff(e.x, e.y - 60)
      break
    case 'hawkLand':
      sfx.hawkLand()
      fx.dust(e.x, e.y, 7, 3)
      break
    case 'shed':
      sfx.flutter()
      fx.puff(e.x, e.y)
      break
    case 'scrape':
      sfx.scrape()
      fx.scrape(e.x, e.dir)
      break
    case 'spoolStuck':
      sfx.spoolStuck()
      fx.spoolStuck(e.x, e.dir)
      break
    case 'spoolBack':
      sfx.spoolBack()
      fx.dust(e.x, 0, 6, 3)
      break
    case 'caught':
      sfx.caught()
      fx.caught(e.x, e.y)
      hud.say('线攥住了，趁它躺着狠狠地打', '#ffe14d', 110)
      break
    case 'soaring':
      sfx.whoosh()
      fx.soaring(e.x)
      hud.say('别让它飞走！跳起来把线轴打下来', '#ffe14d', 170)
      break
    case 'heaved':
      sfx.heave(e.k)
      fx.heaved(e.x, e.y)
      break
    case 'reeled':
      sfx.caught()
      fx.reeled(e.x, e.damage)
      hud.say('线在我手里！', '#ffe14d', 130)
      break
    case 'slipped':
      sfx.snap()
      fx.slipped(e.x, e.y)
      hud.say('脱手了！小纸鸢要扎下来，往亮着的空当里站', '#ffb9a0', 190)
      break
    case 'rowWarn':
      sfx.flutter()
      break
    case 'rowDive':
      sfx.plummet(1.5)
      fx.rowDive(e.x, world.minX, world.maxX)
      break
    case 'fled':
      sfx.snap()
      sfx.whoosh()
      fx.cut(e.x, e.y - 40)
      hud.say('它往岭上跑了', '#ffe9b8', 150)
      break
    case 'graze':
      sfx.graze()
      fx.graze(e.x, e.y, e.dir)
      break
    case 'squall':
      sfx.bellow()
      sfx.whirl()
      fx.squall(e.x, e.y, e.dir, setPower.weasel.reach)
      break
    case 'spikes':
      sfx.stake()
      sfx.splay()
      fx.spikes(e.x, e.reach)
      break
    case 'petDive':
      sfx.glide(1)
      break
    case 'petHit':
      fx.petHit(e.x, e.y)
      break
    case 'whirlUp':
      sfx.whoosh()
      sfx.ride()
      fx.whirlUp(e.x, e.y, e.reach)
      break
    case 'felled':
      sfx.slam()
      fx.felled(e.x)
      break
    case 'hint':
      hud.say(HINTS[e.what], '#ffe9b8', 190)
      break
    case 'gust':
      if (!e.sudden) sfx.gustComing()
      s.gale.rise(e.dir)
      if (e.first) hud.say('起风了，离了地就会被吹走。把妖怪挑起来，让风送它去撞同伙', '#d6f7ea', 210)
      break
    case 'gustBlow':
      sfx.gustBlow()
      break
    case 'lend':
      sfx.lend()
      fx.lend(e.x, e.y, e.dir)
      break
    case 'ventNear':
      hud.say('这里有风往上吹，按住跳就能乘着上去', '#d6f7ea', 170)
      break
    case 'ride':
      sfx.ride()
      fx.updraft(e.x, e.y)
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
      s.floaters.erupt(e.x)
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
      for (const x of [e.from, e.to]) {
        const { escape } = enemyLooks[e.kind]
        if (escape === 'roots') fx.erupt(x)
        else fx.burst(x, -44, escape ?? 0x4de8d4, 0.8)
      }
      s.rigs.get(e.enemy)?.respawn()
      break
    case 'dodge':
      sfx.dodge()
      if (world.player.grounded) fx.dust(e.x, e.y, 5, 3)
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
      s.finish('fall')
      hud.say('石猴倒下了，稍后原地重整', '#ffb9a0')
      break
    case 'retry':
      fx.revive(world.player.x)
      hud.say(e.counted ? '这一段重来，记一次倒下' : '回到路口', '#ffd0b0', 110)
      break
    case 'revive':
      sfx.levelUp()
      fx.revive(e.x)
      break
    case 'spawn':
      fx.burst(e.x, e.y - 40, 0xb9a0ff, 0.7)
      sfx.pop()
      for (const enemy of world.enemies) if (enemy.x === e.x && enemy.y === e.y) s.rigs.get(enemy.id)?.respawn()
      break
    case 'sectionStart':
      hud.banner(e.boss ? `Boss · ${enemyDefs[e.boss].name}` : e.title, e.tip, !!world.section?.chase)
      if (e.boss && enemyLooks[e.boss].misty) sfx.mirage()
      else if (e.boss) sfx.bell(0.7, 0.7)
      else sfx.windup('butt')
      break
    case 'sectionClear':
      sfx.levelUp()
      hud.say('此路已清，继续前进')
      break
    case 'fork':
      sfx.chime(1.2)
      hud.say('前面两条路，走到路牌跟前按 E 选一条', '#ffe9a0', 220)
      break
    case 'route':
      sfx.page()
      sfx.whoosh()
      hud.say('', undefined, 0)
      break
    case 'crossed':
      s.snapCamera()
      break
    case 'chaseStart':
      sfx.roar()
      sfx.gustBlow()
      fx.shake(7)
      break
    case 'fenceBreak':
      sfx.splay()
      fx.dust(e.x, 0, 8, 4)
      fx.shake(3)
      break
    case 'trip':
      sfx.land(12)
      hud.say('绊了一跤！竹篱要跳过去', '#ffd0b0', 70)
      break
    case 'flock':
      sfx.flutter()
      break
    case 'flockHit':
      sfx.flutter()
      fx.puff(e.x, e.y)
      break
    case 'windBell':
      sfx.chime(1 + (12 - e.left) * 0.05)
      if (e.left === 0) hud.say('十二只风铃一只不落', '#ffe9a0', 120)
      break
    case 'engulfed':
      sfx.gust(1)
      hud.say('黑风追上来了，快跑！', '#ffb9a0', 60)
      break
    case 'chaseOver':
      sfx.whoosh()
      break
    case 'dew':
      sfx.dew()
      fx.dew(e.x, e.y, e.amount)
      break
    case 'feat':
      sfx.insight(false)
      fx.levelUp(world.player.x, world.player.y)
      hud.proclaim(`${e.why}，得 ${e.points} 点技能点`)
      s.hooks.heroChanged()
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
      fx.bellRing(e.x, -80, 420, enemyLooks[e.kind].ring)
      hud.say(enemyLooks[e.kind].lines?.summon ?? '', '#ffd0b0')
      break
    case 'rage':
      if (enemyLooks[e.kind].misty) {
        sfx.thunder()
        s.background.lightning(1)
      } else sfx.bell(0.6, 0.7)
      fx.bellRing(e.x, e.y - 70, 620, enemyLooks[e.kind].ring)
      hud.say(enemyLooks[e.kind].lines?.rage ?? '', '#ff9a7a')
      break
    case 'bossDown':
      sfx.pillar()
      sfx.bell(0.5, 0.8)
      fx.bossDown(e.x, e.y, e.kind)
      if (enemyLooks[e.kind].lines?.down) hud.say(enemyLooks[e.kind].lines!.down!, '#ffe0a0')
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
      s.rigs.get(e.enemy)?.hit(false, true)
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
      fx.mist(world.player.x, 0, 5)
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
      s.background.lightning(0.9)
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
      fx.drop(e.x, e.y, gradeGlow[e.item.rarity], e.item.rarity)
      break
    case 'loot': {
      sfx.loot()
      fx.loot(e.x, e.y, gradeGlow[e.item.rarity])
      const name = `${rarityNames[e.item.rarity]} · ${itemName(e.item)}`
      if (e.sand > 0) hud.say(`行囊已满，${name} 熔成 ${e.sand} 灵砂`, '#ffb9a0')
      else {
        hud.fresh++
        hud.say(`获得 ${name}`, gradeText[e.item.rarity])
      }
      s.hooks.bagChanged()
      break
    }
    case 'sand': {
      const { x, y } = world.player
      fx.sand(e.x, e.y, e.amount, x, y - 44)
      sfx.sand()
      hud.gainSand()
      s.hooks.bagChanged()
      break
    }
    case 'puddle':
      sfx.inkDrop()
      fx.inkDrop(e.x)
      break
    case 'mire':
      sfx.inkStep()
      fx.inkStep(e.x)
      if (e.first) hud.say('墨里走不快，跳起来往下砸，能把它溅干净', '#d8d2ee', 170)
      break
    case 'splash':
      sfx.inkSplash()
      fx.inkSplash(e.x, SPLASH_REACH)
      break
    case 'leak':
      sfx.drip()
      break
    case 'surface':
      sfx.surface()
      fx.inkBurst(e.x)
      break
    case 'swatted':
      sfx.inkSplash()
      fx.swatted(e.x)
      break
    case 'pinch': {
      const { x, y } = world.player
      sfx.pinch()
      fx.pinch(e.x, e.y, x, y - 44, BOOTY[e.what].tint, `${BOOTY[e.what].name}被偷了`)
      break
    }
    case 'refund': {
      const { x, y } = world.player
      sfx.refund()
      fx.refund(e.x, e.y, x, y - 44, BOOTY[e.what].tint, '连本带利')
      break
    }
    case 'slip':
      sfx.pop()
      fx.puff(e.x, e.y - 8)
      hud.say('偷油鼠溜了', '#ffb9a0')
      break
    case 'doorSlam':
      sfx.gate()
      fx.doorSlam(e.x)
      break
    case 'drift':
      sfx.paper()
      fx.dust(e.x, 0, 4, 2)
      break
    case 'outline':
      sfx.paper()
      fx.outline(e.x, e.y)
      if (e.first) hud.say('两扇要一起放倒，不然会补画', '#ffe9b8', 170)
      break
    case 'mended':
      sfx.mended()
      fx.mended(e.x)
      s.rigs.get(e.enemy)?.respawn()
      break
    case 'mimic':
      sfx.swing(e.move)
      if (e.move === 'cloud' || e.move === 'thrust') fx.dash(e.x, e.dir)
      break
    case 'mimicLand':
      sfx.slam()
      fx.shock(e.x, false, e.y)
      break
    case 'baffled':
      sfx.baffled()
      fx.shout(e.x, e.y - 118, '这怎么画', '#d8d2ee')
      break
    case 'stroke':
      sfx.stroke(e.kind === 'heng')
      fx.stroke(e.kind, e.x, e.to)
      break
    case 'dip':
      sfx.dip()
      fx.inkBurst(e.x)
      break
    case 'parched':
      sfx.parched()
      fx.shout(e.x, e.y - 186, '断墨', '#ffe14d')
      fx.parched(e.x, e.y - 60)
      hud.say('没墨可蘸，笔毛都炸开了，趁现在', '#ffe14d', 110)
      break
    case 'spit':
      sfx.spit()
      fx.shout(e.x, e.y - 186, '呸', '#d8d2ee')
      break
    case 'sketch':
      sfx.sketch()
      break
    case 'sketched':
      hud.say('龙还差一双眼睛，别让他点上', '#ffe9b8', 170)
      break
    case 'ring':
      sfx.chime()
      fx.glint(e.x, e.y)
      hud.say('金环亮了，跳起来打', '#ffe14d', 60)
      break
    case 'crosseyed':
      sfx.askew()
      fx.crosseyed(e.x, e.y, e.damage)
      hud.say('墨龙瞪成了斗鸡眼，掉头咬了他一口', '#ffe14d', 130)
      break
    case 'awaken':
      sfx.roar()
      fx.awaken(e.x, e.y)
      hud.say('墨龙活了！贴地飞来就跳，高处飞过别跳', '#ffb9a0', 150)
      break
    case 'swoop':
      sfx.swoop(PASS_WARN / 60)
      break
    case 'gild':
      sfx.gild()
      fx.gild(e.x)
      break
    case 'doorEcho':
      sfx.gate()
      fx.doorEcho(e.x, e.dir)
      break
    case 'shade':
      sfx.swing(e.move)
      fx.inkDrop(e.x)
      break
    case 'wyrm':
      sfx.roar()
      sfx.swoop()
      fx.shout(e.x, world.player.y - 120, '墨龙', '#ffe14d')
      fx.shake(9)
      break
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
      const { x, y } = world.player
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
      s.hooks.offer()
      break
    case 'exits':
      s.openPit()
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
      if (e.safe) s.finish('victory')
      s.hooks.diveOver()
      break
    case 'won':
      s.finish('victory')
      s.hooks.won()
  }
}
