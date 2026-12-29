import { skillIds, type SkillId } from './skills'

export type Action = 'attack' | 'jump' | 'dodge' | 'shift' | SkillId
export type Button = 'left' | 'right' | 'down' | Action

export interface InputFrame {
  held: ReadonlySet<Button>
  /** 自上一逻辑帧以来按下过的键。快速点按即使已经松开也会保留 */
  pressed: readonly Button[]
}

export const emptyInput: InputFrame = { held: new Set(), pressed: [] }

const actions: readonly string[] = ['attack', 'jump', 'dodge', 'shift', ...skillIds]

/** 输入缓冲：提前按下的动作会保留若干帧，等角色能行动时立刻执行 */
export class InputBuffer {
  private age = new Map<Action, number>()

  push(input: InputFrame) {
    for (const b of input.pressed) if (actions.includes(b)) this.age.set(b as Action, 0)
  }

  /** 命中停顿期间不要调用，否则停顿会吃掉缓冲时间 */
  tick() {
    for (const [action, age] of this.age) this.age.set(action, age + 1)
  }

  has(action: Action, window: number) {
    return (this.age.get(action) ?? Infinity) <= window
  }

  consume(action: Action) {
    this.age.delete(action)
  }

  clear() {
    this.age.clear()
  }
}
