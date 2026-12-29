export const TICK_MS = 1000 / 60

/** 固定步长时钟：无论屏幕刷新率多少，逻辑都以 60Hz 推进 */
export class FixedClock {
  private acc = 0
  private average = 0
  private locked = false

  /** 返回本次渲染需要推进的逻辑帧数 */
  advance(deltaMs: number): number {
    // 切后台回来时不追帧，避免一瞬间快进
    const dt = Math.min(deltaMs, 100)
    this.average = this.average === 0 ? dt : this.average * 0.9 + dt * 0.1

    // 60Hz 屏幕直接一帧对一帧，帧间隔的抖动不会造成忽快忽慢
    this.locked = Math.abs(this.average - TICK_MS) < 1.2
    if (this.locked) {
      this.acc = 0
      return Math.max(1, Math.round(dt / TICK_MS))
    }

    this.acc += dt
    const steps = Math.floor(this.acc / TICK_MS + 1e-6)
    this.acc = Math.max(0, this.acc - steps * TICK_MS)
    return steps
  }

  /** 渲染插值进度。锁定 60Hz 时恒为 1，直接画最新状态，不额外增加一帧延迟 */
  get alpha() {
    return this.locked ? 1 : Math.min(1, this.acc / TICK_MS)
  }
}
