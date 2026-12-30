import type { FolderApi } from '@tweakpane/core'
import { Pane } from 'tweakpane'
import type { MoveId } from '../core/moves'
import type { World } from '../core/world'
import { credit } from '../core/feats'
import { innerIds, MAX_INNER } from '../core/inner'
import { refit } from '../core/equipment'
import { MAX_RANK, newHero, skillIds } from '../core/skills'
import type { ViewOptions } from '../render/scene'
import { resetFeel, saveFeel, saveHero, type Feel } from './storage'

type Range = [label: string, min: number, max: number, step: number]

function bindAll<T extends object>(folder: FolderApi, target: T, fields: Partial<Record<keyof T, Range>>) {
  for (const key of Object.keys(fields) as (keyof T)[]) {
    const [label, min, max, step] = fields[key]!
    folder.addBinding(target, key, { label, min, max, step })
  }
}

export function createPanel(container: HTMLElement, world: World, view: ViewOptions, onHeroChange: () => void) {
  const feel: Feel = world
  const pane = new Pane({ container, title: '手感调参' }) as Pane & FolderApi

  const viewFolder = pane.addFolder({ title: '观察' })
  viewFolder.addBinding(view, 'speed', { label: '播放速度', options: { '正常': 1, '1/2 慢放': 0.5, '1/4 慢放': 0.25, '1/10 慢放': 0.1 } })
  viewFolder.addBinding(view, 'showBoxes', { label: '判定框 1' })
  viewFolder.addBinding(view, 'showFrames', { label: '帧条' })
  viewFolder.addBinding(view, 'paused', { label: '暂停 2' })

  const practice = pane.addFolder({ title: '练习' })
  practice.addBinding(world, 'aggro', { label: '小怪会还击' })
  practice.addBinding(world, 'immortal', { label: '不掉体力' })
  practice.addBinding(world, 'freeCast', { label: '技能无消耗' })
  practice.addButton({ title: '本事内功全满' }).on('click', () => {
    for (const id of skillIds) world.hero.ranks[id] = MAX_RANK
    for (const id of innerIds) world.hero.inner[id] = MAX_INNER
    saveHero(world.hero)
    onHeroChange()
  })
  practice.addButton({ title: '重置等级和技能' }).on('click', () => {
    world.hero = newHero()
    // 战绩还在，换来的技能点照给
    credit(world)
    // 装备的数值跟着等级走，顺带把超出上限的体力压回来
    refit(world)
    saveHero(world.hero)
    onHeroChange()
  })

  const { move, jump, combat, skill, enemy, foe, dodge } = world.tuning
  bindAll(pane.addFolder({ title: '难度' }), foe, {
    damageScale: ['小怪伤害', 0, 4, 0.1],
    windupScale: ['出手前摇', 0.4, 2.5, 0.05],
    cooldownScale: ['出手间隔', 0.2, 3, 0.05],
    sight: ['警觉距离', 100, 900, 10],
  })
  bindAll(pane.addFolder({ title: '闪身', expanded: false }), dodge, {
    frames: ['持续帧', 8, 40, 1],
    speed: ['速度', 3, 20, 0.5],
    invincible: ['无敌帧', 0, 40, 1],
    perfect: ['看破帧', 0, 30, 1],
    cooldown: ['冷却帧', 0, 120, 1],
  })
  bindAll(pane.addFolder({ title: '移动', expanded: false }), move, {
    walkSpeed: ['行走速度', 1, 10, 0.1],
    runSpeed: ['奔跑速度', 2, 14, 0.1],
    groundAccel: ['地面加速', 0.1, 4, 0.05],
    groundFriction: ['地面刹车', 0.1, 4, 0.05],
    airAccel: ['空中操控', 0, 2, 0.05],
    doubleTapWindow: ['双击判定帧', 4, 30, 1],
  })
  bindAll(pane.addFolder({ title: '跳跃', expanded: false }), jump, {
    height: ['跳跃高度', 40, 300, 1],
    apexFrames: ['到顶帧数', 8, 45, 1],
    airJumpHeight: ['二段跳高度', 20, 260, 1],
    airJumps: ['空中跳次数', 0, 3, 1],
    fallMultiplier: ['下落加重', 0.6, 3, 0.05],
    maxFall: ['最大落速', 5, 30, 0.5],
    shortHopCut: ['短跳保留', 0, 1, 0.05],
  })
  bindAll(pane.addFolder({ title: '打击' }), combat, {
    bufferFrames: ['输入缓冲帧', 0, 24, 1],
    hitstopScale: ['命中停顿', 0, 3, 0.05],
    hitstunScale: ['受击硬直', 0.2, 3, 0.05],
    knockbackScale: ['击退力度', 0, 3, 0.05],
    shakeScale: ['震屏', 0, 3, 0.05],
    juggleGravityStep: ['浮空递增重力', 0, 0.4, 0.01],
    comboWindow: ['连击保持帧', 20, 300, 5],
  })
  bindAll(pane.addFolder({ title: '技能资源', expanded: false }), skill, {
    mpRegen: ['灵力恢复', 0, 1, 0.01],
    mpOnHit: ['命中回灵', 0, 15, 0.5],
    furyOnHit: ['命中攒怒', 0, 25, 0.5],
    boundBonus: ['定身增伤', 1, 4, 0.1],
    costScale: ['灵力消耗', 0, 2, 0.05],
    cooldownScale: ['冷却时间', 0, 2, 0.05],
  })
  bindAll(pane.addFolder({ title: '小怪', expanded: false }), enemy, {
    gravity: ['重力', 0.1, 1.5, 0.02],
    friction: ['地面摩擦', 0.05, 2, 0.05],
    bounce: ['落地反弹', 0, 0.9, 0.02],
    downFrames: ['倒地帧数', 0, 120, 1],
  })

  const moveFolder = pane.addFolder({ title: '招式帧数据' })
  const selected: { id: MoveId } = { id: 'light1' }
  const ids = Object.keys(world.moves) as MoveId[]
  let detail: FolderApi | null = null

  const showMove = () => {
    detail?.dispose()
    const def = world.moves[selected.id]
    detail = moveFolder.addFolder({ title: def.name }) as FolderApi
    bindAll(detail, def, {
      startup: ['前摇', 1, 40, 1],
      active: ['判定', 1, selected.id === 'slam' ? 120 : 30, 1],
      recovery: ['后摇', 0, 60, 1],
      ...(selected.id === 'slam' ? {} : { cancelFrom: ['可取消起始帧', 1, 80, 1] as Range }),
      damage: ['伤害', 0, 100, 1],
      hits: ['命中段数', 0, 12, 1],
      hitGap: ['段间隔帧', 1, 20, 1],
      tickDamage: ['中间段伤害', 0, 60, 1],
      hitstop: ['命中停顿', 0, 30, 1],
      hitstun: ['受击硬直', 0, 90, 1],
      knockX: ['击退 X', -10, 24, 0.1],
      knockY: ['击退 Y', -24, 10, 0.1],
      airKnockX: ['浮空击退 X', -10, 24, 0.1],
      airKnockY: ['浮空击退 Y', -24, 20, 0.1],
      lunge: ['前冲', 0, 16, 0.1],
      selfLift: ['命中滞空', 0, 12, 0.1],
      shake: ['震屏', 0, 16, 0.5],
    })
    const box = detail.addFolder({ title: '判定框' }) as FolderApi
    bindAll(box, def.hitbox, {
      x: ['前后位置', -120, 160, 1],
      y: ['上下位置', -200, 40, 1],
      w: ['宽', 4, 300, 1],
      h: ['高', 4, 240, 1],
    })
  }
  moveFolder
    .addBinding(selected, 'id', { label: '招式', options: Object.fromEntries(ids.map((id) => [world.moves[id].name, id])) })
    .on('change', showMove)
  showMove()

  const exportButton = pane.addButton({ title: '复制当前参数' })
  exportButton.on('click', async () => {
    const text = JSON.stringify({ tuning: feel.tuning, moves: feel.moves }, null, 2)
    let ok = true
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      ok = false
      console.info(text)
    }
    exportButton.title = ok ? '已复制到剪贴板' : '复制失败，已输出到控制台'
    setTimeout(() => (exportButton.title = '复制当前参数'), 1600)
  })
  pane.addButton({ title: '恢复默认参数' }).on('click', () => {
    resetFeel(feel)
    pane.refresh()
    // refresh 会触发 change 事件，把默认值又存一遍，所以这里再清一次
    resetFeel(feel)
  })

  pane.on('change', () => saveFeel({ tuning: feel.tuning, moves: feel.moves }))
  // 改完参数后交还焦点，按键才会回到游戏
  container.addEventListener('pointerup', () => {
    const el = document.activeElement
    if (el instanceof HTMLButtonElement) el.blur()
  })
  container.addEventListener('change', () => (document.activeElement as HTMLElement | null)?.blur())
  return pane
}
