import type { Hitbox } from './moves'

export type AttackId =
  | 'butt' | 'orb' | 'volley' | 'snare' | 'whip' | 'slam' | 'charge' | 'drop' | 'toll' | 'clap' | 'summon'
  | 'peck' | 'dive' | 'riposte' | 'drip' | 'burst' | 'hook' | 'bless' | 'petal' | 'snap' | 'gulp' | 'pearls' | 'surge' | 'mirage'
  | 'lurk' | 'pilfer' | 'burrow' | 'shut' | 'swat' | 'repaint' | 'copy'
  | 'swab' | 'splash' | 'glyph' | 'dip' | 'dragon' | 'dot'
  | 'skim' | 'bellow' | 'nip' | 'stoop' | 'stake' | 'fold'
  | 'glide' | 'rattle' | 'weave' | 'lash' | 'soar'

export interface AttackDef {
  name: string
  /** 前摇越长越好躲，威力大的招式必须给足预警 */
  windup: number
  active: number
  recovery: number
  cooldown: number
  damage: number
  stun: number
  knockX: number
  knockY: number
  /** 近身攻击占用名额，避免一群小怪同时扑上来 */
  token: boolean
  box: Hitbox
}

const none: Hitbox = { x: 0, y: 0, w: 0, h: 0 }

export const attacks: Record<AttackId, AttackDef> = {
  butt: {
    name: '飞扑头槌', windup: 20, active: 60, recovery: 38, cooldown: 85, damage: 9, stun: 20, knockX: 4.5, knockY: -3,
    token: true, box: { x: -24, y: -62, w: 58, h: 60 },
  },
  orb: {
    name: '鬼火', windup: 36, active: 2, recovery: 26, cooldown: 105, damage: 8, stun: 16, knockX: 3, knockY: 0,
    token: false, box: none,
  },
  volley: {
    name: '三连抛火', windup: 46, active: 18, recovery: 36, cooldown: 150, damage: 7, stun: 16, knockX: 3, knockY: -2,
    token: false, box: none,
  },
  snare: {
    name: '缠根', windup: 46, active: 14, recovery: 40, cooldown: 190, damage: 5, stun: 8, knockX: 0, knockY: 0,
    token: false, box: none,
  },
  whip: {
    name: '藤鞭', windup: 22, active: 5, recovery: 30, cooldown: 80, damage: 8, stun: 22, knockX: 8, knockY: -4,
    token: true, box: { x: 6, y: -64, w: 126, h: 60 },
  },
  slam: {
    name: '砸地', windup: 56, active: 6, recovery: 54, cooldown: 100, damage: 22, stun: 30, knockX: 7, knockY: -9,
    token: true, box: { x: -20, y: -124, w: 152, h: 126 },
  },
  charge: {
    name: '蛮冲', windup: 46, active: 74, recovery: 8, cooldown: 150, damage: 18, stun: 30, knockX: 9, knockY: -8,
    token: true, box: { x: -30, y: -110, w: 92, h: 108 },
  },
  // ---- Boss 哑钟 ----
  drop: {
    name: '坠钟', windup: 50, active: 60, recovery: 82, cooldown: 60, damage: 20, stun: 30, knockX: 7, knockY: -8,
    token: false, box: { x: -64, y: -70, w: 128, h: 72 },
  },
  toll: {
    name: '钟浪', windup: 48, active: 44, recovery: 40, cooldown: 70, damage: 12, stun: 20, knockX: 5, knockY: -4,
    token: false, box: none,
  },
  clap: {
    name: '合掌', windup: 30, active: 5, recovery: 40, cooldown: 46, damage: 15, stun: 26, knockX: 9, knockY: -5,
    token: false, box: { x: 0, y: -126, w: 168, h: 126 },
  },
  summon: {
    name: '唤众', windup: 56, active: 2, recovery: 30, cooldown: 80, damage: 0, stun: 0, knockX: 0, knockY: 0,
    token: false, box: none,
  },
  // ---- 蓑衣鹭：架招反击 ----
  peck: {
    name: '点水刺', windup: 26, active: 9, recovery: 36, cooldown: 70, damage: 12, stun: 22, knockX: 6, knockY: -3,
    token: true, box: { x: 0, y: -86, w: 92, h: 50 },
  },
  dive: {
    name: '凌空啄', windup: 40, active: 24, recovery: 62, cooldown: 90, damage: 16, stun: 28, knockX: 5, knockY: -7,
    token: true, box: { x: -30, y: -70, w: 60, h: 74 },
  },
  riposte: {
    name: '反啄', windup: 14, active: 6, recovery: 26, cooldown: 40, damage: 13, stun: 26, knockX: 8, knockY: -5,
    token: false, box: { x: -10, y: -96, w: 128, h: 92 },
  },
  // ---- 鼓灯鲀：悬空、自爆 ----
  drip: {
    name: '滴灯油', windup: 28, active: 2, recovery: 22, cooldown: 84, damage: 9, stun: 16, knockX: 2, knockY: -3,
    token: false, box: none,
  },
  burst: {
    name: '鼓气自爆', windup: 88, active: 2, recovery: 2, cooldown: 60, damage: 20, stun: 28, knockX: 8, knockY: -8,
    token: false, box: none,
  },
  // ---- 拖锚鲶：远处钩人，砸地与苔石魈共用 ----
  hook: {
    name: '抛锚', windup: 44, active: 54, recovery: 34, cooldown: 110, damage: 7, stun: 46, knockX: 0, knockY: 0,
    token: false, box: none,
  },
  // ---- 莲灯婆：给同伙撑灯罩 ----
  bless: {
    name: '撑灯', windup: 54, active: 2, recovery: 26, cooldown: 130, damage: 0, stun: 0, knockX: 0, knockY: 0,
    token: false, box: none,
  },
  petal: {
    name: '散莲', windup: 36, active: 2, recovery: 28, cooldown: 120, damage: 7, stun: 14, knockX: 3, knockY: 0,
    token: false, box: none,
  },
  // ---- Boss 吞灯老蜃 ----
  snap: {
    name: '合夹', windup: 32, active: 5, recovery: 46, cooldown: 44, damage: 15, stun: 26, knockX: 9, knockY: -6,
    token: false, box: { x: -20, y: -118, w: 176, h: 120 },
  },
  gulp: {
    name: '鲸吞', windup: 48, active: 100, recovery: 58, cooldown: 60, damage: 22, stun: 32, knockX: 12, knockY: -9,
    token: false, box: { x: 20, y: -104, w: 78, h: 106 },
  },
  pearls: {
    name: '吐珠', windup: 42, active: 36, recovery: 56, cooldown: 60, damage: 9, stun: 18, knockX: 3, knockY: -3,
    token: false, box: none,
  },
  surge: {
    name: '唤潮', windup: 52, active: 50, recovery: 52, cooldown: 60, damage: 12, stun: 20, knockX: 5, knockY: -5,
    token: false, box: none,
  },
  mirage: {
    name: '蜃景', windup: 44, active: 2, recovery: 6, cooldown: 26, damage: 0, stun: 0, knockX: 0, knockY: 0,
    token: false, box: none,
  },
  // ---- 墨蝌蚪：潜在地下追人 ----
  lurk: {
    // 潜行、停住、蹿出三段都算在判定里，见下面的 LURK_*
    name: '潜墨', windup: 34, active: 120, recovery: 44, cooldown: 90, damage: 11, stun: 24, knockX: 3, knockY: -9,
    token: true, box: { x: -34, y: -98, w: 68, h: 98 },
  },
  // ---- 偷油鼠：偷了就跑 ----
  pilfer: {
    name: '偷油', windup: 26, active: 18, recovery: 30, cooldown: 70, damage: 5, stun: 12, knockX: 2, knockY: -2,
    token: false, box: { x: -22, y: -56, w: 48, h: 54 },
  },
  burrow: {
    name: '钻洞', windup: 40, active: 2, recovery: 0, cooldown: 0, damage: 0, stun: 0, knockX: 0, knockY: 0,
    token: false, box: none,
  },
  // ---- 双门神：两边夹过来 ----
  shut: {
    // 判定比身子矮，跳起来躲得过
    name: '关门', windup: 46, active: 22, recovery: 40, cooldown: 140, damage: 16, stun: 28, knockX: 3, knockY: -9,
    token: true, box: { x: -20, y: -80, w: 60, h: 80 },
  },
  swat: {
    name: '劈锏', windup: 34, active: 5, recovery: 38, cooldown: 90, damage: 13, stun: 24, knockX: 8, knockY: -4,
    token: true, box: { x: 0, y: -104, w: 118, h: 102 },
  },
  repaint: {
    name: '补画', windup: 96, active: 2, recovery: 20, cooldown: 60, damage: 0, stun: 0, knockX: 0, knockY: 0,
    token: false, box: none,
  },
  // ---- 临摹生：抄玩家刚使的一招，判定和收招另算，见 copying.ts ----
  copy: {
    name: '抄招', windup: 40, active: 12, recovery: 30, cooldown: 110, damage: 7, stun: 22, knockX: 4, knockY: -5,
    token: true, box: none,
  },
  // ---- Boss 秃笔翁 ----
  swab: {
    name: '扫须', windup: 30, active: 6, recovery: 40, cooldown: 50, damage: 15, stun: 26, knockX: 9, knockY: -5,
    token: false, box: { x: 0, y: -120, w: 170, h: 120 },
  },
  splash: {
    name: '泼墨', windup: 40, active: 20, recovery: 44, cooldown: 60, damage: 9, stun: 18, knockX: 3, knockY: -3,
    token: false, box: none,
  },
  glyph: {
    // 判定多长随字变，横和竖的伤害也不一样，见 brush.ts
    name: '写字', windup: 54, active: 6, recovery: 50, cooldown: 70, damage: 12, stun: 22, knockX: 4, knockY: -6,
    token: false, box: none,
  },
  dip: {
    name: '蘸墨', windup: 50, active: 2, recovery: 30, cooldown: 30, damage: 0, stun: 0, knockX: 0, knockY: 0,
    token: false, box: none,
  },
  // 画出来的龙和它活过来之后怎么飞，见 wyrm.ts
  dragon: {
    name: '画龙', windup: 90, active: 2, recovery: 10, cooldown: 30, damage: 0, stun: 0, knockX: 0, knockY: 0,
    token: false, box: none,
  },
  dot: {
    name: '点睛', windup: 110, active: 2, recovery: 40, cooldown: 60, damage: 0, stun: 0, knockX: 0, knockY: 0,
    token: false, box: none,
  },
  // ---- 沙燕：沿弯弧掠过地面，见 swallow.ts ----
  skim: {
    // 判定多长随风向变，顺风滑得快
    name: '掠地', windup: 30, active: 44, recovery: 40, cooldown: 100, damage: 10, stun: 20, knockX: 4, knockY: -4,
    token: true, box: { x: -30, y: -42, w: 64, h: 44 },
  },
  // ---- 风囊鼬：吹风赶人，见 weasel.ts ----
  bellow: {
    name: '鼓风', windup: 42, active: 50, recovery: 44, cooldown: 130, damage: 0, stun: 0, knockX: 0, knockY: 0,
    token: false, box: none,
  },
  nip: {
    name: '咬', windup: 24, active: 5, recovery: 34, cooldown: 80, damage: 11, stun: 20, knockX: 5, knockY: -3,
    token: true, box: { x: 0, y: -60, w: 86, h: 58 },
  },
  // ---- 牵线童：纸鹰从头顶扑下来，见 flyer.ts ----
  stoop: {
    name: '扑食', windup: 48, active: 10, recovery: 46, cooldown: 110, damage: 13, stun: 24, knockX: 3, knockY: -6,
    token: false, box: none,
  },
  // ---- 篾骨将：地上硬，天上脆，见 bamboo.ts ----
  stake: {
    name: '竹刺', windup: 50, active: 34, recovery: 46, cooldown: 120, damage: 12, stun: 24, knockX: 3, knockY: -8,
    token: true, box: none,
  },
  fold: {
    name: '合骨', windup: 36, active: 6, recovery: 50, cooldown: 90, damage: 20, stun: 28, knockX: 8, knockY: -7,
    token: true, box: { x: 0, y: -130, w: 140, h: 130 },
  },
  // ---- Boss 断线鸢，见 kite.ts ----
  glide: {
    // 判定多长看冲多远，风向也算在内。判定比龙头小一圈，跳得过去
    name: '俯冲', windup: 44, active: 46, recovery: 30, cooldown: 50, damage: 17, stun: 26, knockX: 7, knockY: -7,
    token: false, box: { x: -44, y: -88, w: 92, h: 84 },
  },
  rattle: {
    name: '抖节', windup: 40, active: 40, recovery: 36, cooldown: 60, damage: 10, stun: 18, knockX: 3, knockY: -3,
    token: false, box: none,
  },
  weave: {
    // 判定多长看路线多长，靠近场边时路线短一截
    name: '穿拱', windup: 54, active: 110, recovery: 30, cooldown: 60, damage: 14, stun: 24, knockX: 5, knockY: -8,
    token: false, box: none,
  },
  lash: {
    // 收招就是线轴卡在地上的那一阵，发怒后短一些
    name: '甩线', windup: 36, active: 26, recovery: 150, cooldown: 40, damage: 12, stun: 22, knockX: 5, knockY: -5,
    token: false, box: none,
  },
  soar: {
    // 判定到拔河分出胜负为止，见 soar.ts。伤害是脱手之后小纸鸢扎的
    name: '冲天', windup: 40, active: 216, recovery: 30, cooldown: 60, damage: 16, stun: 24, knockX: 4, knockY: -6,
    token: false, box: none,
  },
}

/** 关门：两扇各离玩家多远才起手，平时守在多远的地方，每帧最快冲多远，合上时各自离门缝多远，撞晕多久 */
export const SHUT_NEAR = 90
export const SHUT_FAR = 230
export const SHUT_POST = 150
export const SHUT_SPEED = 11
export const SHUT_GAP = 32
export const SHUT_DAZE = 130

/** 潜墨：最多潜行多久、墨包停住多久、蹿出来的判定，以及每帧能追多远、多近就停 */
export const LURK_CREEP = 90
export const LURK_LOCK = 22
export const LURK_BURST = 8
export const LURK_SPEED = 5.2
export const LURK_NEAR = 20
/** 蹿出来之后，多少帧落回地上趴着，最高蹿多高 */
export const LURK_FALL = 12
export const LURK_LEAP = 58
/** 偷油时每帧窜多远。要比后撤步快出一截，不然往后闪会被一路跟着 */
export const PILFER_SPEED = 14
/** 没有墨洼可钻时，原地掏洞要多久 */
export const DIG_FRAMES = 150

/** 掠地：弯弧从最低处往两边各跨多宽，锁定最低处的提前量，前后两只起飞隔多久 */
export const SKIM_SPAN = 200
export const SKIM_LOCK = 10
export const SKIM_GAP = 18

/** 鼓风直接吹得到的范围 */
export const BELLOW_REACH = 340
export const BELLOW_HIGH = 110
/** 扑食：影子锁死的提前量、左右各扑多宽、从多高扑下来 */
export const STOOP_LOCK = 16
export const STOOP_HALF = 40
export const HAWK_HEIGHT = 210

/** 篾骨将：多近就用合骨，竹刺最远用到多远 */
export const FOLD_NEAR = 130
export const STAKE_FAR = 340

/** 砸地的余波：只波及站在地上的目标 */
export const QUAKE_REACH = 175
/** 缠根的生效半径，以及开始锁定位置的提前量 */
export const SNARE_RADIUS = 44
export const SNARE_LOCK = 18
export const ROOT_FRAMES = 95
/** 坠钟的悬停高度、锁定落点的提前量和余波半径 */
export const DROP_HEIGHT = 380
export const DROP_LOCK = 16
export const DROP_REACH = 220
/** 凌空啄的腾空高度与锁定落点的提前量 */
export const DIVE_HEIGHT = 230
export const DIVE_LOCK = 12
/** 自爆的波及半径 */
export const BLAST_RADIUS = 112
/** 铁锚最远飞多远，以及飞行高度 */
export const HOOK_RANGE = 430
export const HOOK_HEIGHT = 46
/** 鲸吞的吸力范围 */
export const GULP_REACH = 540
/** 莲灯罩的耐久 */
export const SHIELD_HP = 85
/** 蜃景最多维持多久 */
export const VEIL_FRAMES = 290
/** 落雷：预警总帧数、锁定落点的提前量、劈中的半宽 */
export const BOLT_WARN = 62
export const BOLT_LOCK = 26
export const BOLT_HALF = 44
