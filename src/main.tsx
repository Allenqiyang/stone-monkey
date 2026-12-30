import Phaser from 'phaser'
import { createRoot } from 'react-dom/client'
import { credit } from './core/feats'
import { MAX_INNER } from './core/inner'
import { MAX_RANK } from './core/skills'
import { gradeRun, stages, type LevelId, type StageId, type StationId } from './core/stage'
import { World } from './core/world'
import { rasterizeArt } from './render/art'
import { VIEW_H, VIEW_W } from './render/scenery/kit'
import { GameScene, RENDER_SCALE, type ViewOptions } from './render/scene'
import { BoonPanel, CavePanel, DiveResult } from './ui/AbyssScreens'
import { BagPanel } from './ui/BagPanel'
import { ForgePanel } from './ui/ForgePanel'
import { createPanel } from './ui/panel'
import { SettingsPanel } from './ui/SettingsPanel'
import { SkillPanel } from './ui/SkillPanel'
import { PauseMenu, ResultScreen, StageMenu } from './ui/StageScreens'
import { loadAbyss, loadBag, loadBest, loadFeats, loadFeel, loadHero, loadVolumes, onSaveFail, saveAbyss, saveBag, saveBest, saveDive, saveHero, saveHunts, saveVolumes, takeLostDive } from './ui/storage'
import { UiStore, type Screen } from './ui/store'
import './style.css'

const world = new World()
loadFeel(world)
loadHero(world.hero)
world.useBag(loadBag())
// 每次打开游戏的掉落都不一样
world.luck = Date.now() >>> 0
// 上次下无底洞没走完就关了页面，按当时离开来结算
const lost = takeLostDive()
if (lost) {
  world.bag.sand += lost.sand
  saveBag(world.bag)
  saveAbyss(lost.cleared)
}
// 以前的战绩还没换过技能点的，一次补齐
world.feats = loadFeats()
const owed = credit(world)
if (owed > 0) saveHero(world.hero)
// 从主页开始；进场时会按读到的等级和装备重新计算体力上限
world.enterStage(stages.home)

const view: ViewOptions = { speed: 1, showBoxes: false, showFrames: false, paused: false }
const volumes = loadVolumes()
const store = new UiStore()
const pane = createPanel(document.querySelector<HTMLElement>('#panel')!, world, view, store.notify)

let record = false
/** 展开或收起一卷界面；别的界面开着时不响应 */
const toggle = (screen: Screen) => {
  if (store.screen === screen) store.show('none')
  else if (!store.open) store.show(screen)
}

const enter = (id: StageId) => {
  world.enterStage(stages[id])
  store.show('none')
}

/** 打道回府：从山门那头走回来 */
const goHome = () => {
  enter('home')
  const gate = stages.home.stations!.find((s) => s.id === 'gate')!
  Object.assign(world.player, { x: gate.x - 130, facing: -1 })
}

let lastEntrance = 1
/** 从第 from 层下无底洞 */
const plunge = (from: number) => {
  lastEntrance = from
  world.startDive(from, Math.floor(Math.random() * 2 ** 31), loadAbyss().best)
  keepDive()
  store.show('none')
}

/** 走出瀑布后面的洞口 */
const surface = () => {
  enter('home')
  const cave = stages.home.stations!.find((s) => s.id === 'cave')!
  Object.assign(world.player, { x: cave.x + 70, facing: 1 })
}

/** 随时记下此刻离开能带走多少，页面突然关掉也不会全丢 */
const keepDive = () => {
  const { dive } = world
  if (dive && dive.phase !== 'done') saveDive({ sand: world.takeHome, cleared: dive.cleared })
}

/** 在界面里推进无底洞。逻辑帧之外产生的事件要当场交给画面，否则下一帧就丢了 */
const outside = (act: () => void) => {
  world.events = []
  act()
  scene.flush()
  keepDive()
  store.notify()
}

/** 主页里的东西各自打开哪一卷 */
const doors: Partial<Record<StationId, Screen>> = { cave: 'cave', chest: 'bag', stone: 'skills', forge: 'forge', gate: 'menu' }

createRoot(document.querySelector('#skills')!).render(
  <>
    <SkillPanel
      world={world}
      store={store}
      onUpgrade={(id) => {
        if (!world.upgradeSkill(id)) return false
        const rank = world.hero.ranks[id]
        scene.playUi(rank === 3 || rank === MAX_RANK ? 'realm' : 'insight')
        saveHero(world.hero)
        store.notify()
        return true
      }}
      onPractise={(id) => {
        if (!world.upgradeInner(id)) return false
        scene.playUi(world.hero.inner[id] === MAX_INNER ? 'realm' : 'insight')
        saveHero(world.hero)
        store.notify()
        return true
      }}
      onReset={() => {
        world.resetSkills()
        scene.playUi('scatter')
        saveHero(world.hero)
        store.notify()
      }}
    />
    <BagPanel
      world={world}
      store={store}
      onChange={(sound) => {
        scene.playUi(sound)
        scene.refit()
        saveBag(world.bag)
        store.notify()
      }}
    />
    <ForgePanel
      world={world}
      store={store}
      onChange={(sound) => {
        scene.playUi(sound)
        scene.refit()
        saveBag(world.bag)
        store.notify()
      }}
    />
    <CavePanel world={world} store={store} record={loadAbyss} onDive={plunge} />
    <BoonPanel
      world={world}
      store={store}
      onTake={(id) =>
        outside(() => {
          if (id === 'breath') world.takeBreath()
          else if (world.takeBoon(id)) scene.gainBoon(id)
          // 直接下到深处时要连挑几道，挑完才收起来
          if (world.dive?.phase !== 'pick') store.show('none')
        })
      }
      onReroll={() => {
        let done = false
        outside(() => (done = world.reroll()))
        if (!done) scene.playUi('deny')
        return done
      }}
      onMove={() => scene.playUi('lock')}
    />
    <DiveResult world={world} store={store} newRecord={() => record} onAgain={() => plunge(lastEntrance)} onHome={surface} />
    <StageMenu world={world} store={store} best={loadBest} depth={() => loadAbyss().best} onEnter={enter} />
    <PauseMenu
      world={world}
      store={store}
      onRetry={() => {
        outside(() => world.retry())
        store.show('none')
      }}
      onHome={goHome}
      onSurface={() => outside(() => world.endDive())}
    />
    <ResultScreen world={world} store={store} newRecord={() => record} onEnter={enter} onHome={goHome} />
    <SettingsPanel
      store={store}
      volumes={volumes}
      onChange={() => saveVolumes(volumes)}
      onTry={() => scene.playUi('equip')}
    />
  </>,
)

const scene = new GameScene(world, view, volumes, await rasterizeArt(), {
  viewChanged: () => pane.refresh(),
  heroChanged: () => {
    saveHero(world.hero)
    saveHunts(world.feats)
    store.notify()
  },
  won: () => {
    record = saveBest(world.stage.id as LevelId, { frames: world.run!.frames, grade: gradeRun(world.run!, world.stage.par) })
    store.show('result')
  },
  escape: () => store.show(world.stage.id === 'home' ? 'menu' : 'pause'),
  visit: (id) => {
    const door = doors[id]
    if (door) store.show(door)
  },
  cleared: (id) => loadBest(id) !== null,
  depth: () => loadAbyss().best,
  offer: () => {
    keepDive()
    store.show('boon')
  },
  diveOver: () => {
    record = saveAbyss(world.dive!.cleared)
    saveDive(null)
    saveBag(world.bag)
    store.show('dive')
    store.notify()
  },
  togglePanel: () => toggle('skills'),
  toggleBag: () => toggle('bag'),
  toggleTuning: () => {
    document.body.classList.toggle('tuning')
    // refresh 按上次量到的容器大小来缩放，要先重新量，不然画面会一直被裁掉两边
    game.scale.getParentBounds()
    game.scale.refresh()
  },
  toggleSettings: () => toggle('settings'),
  bagChanged: () => {
    saveBag(world.bag)
    keepDive()
  },
  panelOpen: () => store.open,
  mixing: () => store.screen === 'settings',
})

const news = [owed > 0 && `以往的战绩换来 ${owed} 点技能点，按 C 参悟`, lost && lost.sand > 0 && `上回没走完无底洞，带回来 ${lost.sand} 灵砂`].filter(Boolean)
if (news.length > 0) scene.announce(news.join('；'))
onSaveFail(() => scene.announce('浏览器存不进东西了，这次的进度关掉页面就会丢'))

// 展开任何一卷时翻页声；看过行囊后清掉新装备提示
let shown: Screen = store.screen
store.subscribe(() => {
  if (store.screen === shown) return
  shown = store.screen
  if (shown === 'none' || shown === 'boon') return
  scene.playUi('page')
  if (shown === 'bag') scene.seenLoot()
})

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W * RENDER_SCALE,
  height: VIEW_H * RENDER_SCALE,
  backgroundColor: '#232a5c',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  // 键盘和音效都是自己处理的，关掉引擎自带的避免重复监听
  input: { keyboard: false },
  audio: { noAudio: true },
  banner: false,
  scene,
})

if (import.meta.env.DEV) Object.assign(window, { __sm: { world, scene, game, view, store } })
