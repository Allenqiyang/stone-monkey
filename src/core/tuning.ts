// 手感参数。时间单位：逻辑帧（60Hz）；距离单位：像素；速度单位：像素/帧。
// 这里的数值都是调试起点，运行时可以在调参面板里直接改。
export const defaultTuning = {
  move: {
    walkSpeed: 4,
    runSpeed: 7.3,
    groundAccel: 1.3,
    groundFriction: 0.9,
    airAccel: 0.55,
    doubleTapWindow: 14,
  },
  jump: {
    height: 138,
    apexFrames: 21,
    airJumpHeight: 104,
    airJumps: 1,
    fallMultiplier: 1.3,
    maxFall: 15,
    shortHopCut: 0.45, // 上升途中松开跳跃键时，保留多少上升速度
    coyote: 5, // 走出平台边缘后仍可起跳的帧数
  },
  combat: {
    bufferFrames: 10,
    hitstopScale: 1,
    hitstunScale: 1,
    knockbackScale: 1,
    shakeScale: 1,
    juggleGravityStep: 0.05, // 每多一次浮空追击，小怪重力增加的比例
    comboWindow: 100, // 多久没打中就断连击
  },
  skill: {
    mpRegen: 0, // 闯关时每帧自己回多少灵力。默认不回，靠捡玉露；主页和练武场另算
    mpOnHit: 0, // 普攻每打中一下回多少灵力
    furyOnHit: 4,
    boundBonus: 1.5, // 对被定身目标的伤害倍率
    costScale: 1,
    cooldownScale: 1,
  },
  foe: {
    damageScale: 1, // 小怪伤害倍率
    windupScale: 1, // 前摇倍率，越大越好躲
    cooldownScale: 1, // 出招间隔倍率，越小越凶
    sight: 400, // 多远会发现玩家
  },
  dodge: {
    frames: 20,
    speed: 9.5,
    invincible: 14, // 闪身开始后多少帧内无敌
    perfect: 9, // 多少帧内躲开攻击算“看破”
    cooldown: 34,
  },
  enemy: {
    gravity: 0.5,
    maxFall: 14,
    friction: 0.45,
    bounce: 0.38,
    bounceMinSpeed: 6,
    downFrames: 34,
  },
}

export type Tuning = typeof defaultTuning

export const cloneTuning = (): Tuning => structuredClone(defaultTuning)

/** 由跳跃高度和到顶帧数反推重力与起跳速度 */
export function jumpPhysics(height: number, apexFrames: number) {
  return {
    gravity: (2 * height) / (apexFrames * apexFrames),
    velocity: (2 * height) / apexFrames,
  }
}
