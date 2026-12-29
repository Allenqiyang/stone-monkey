/** 游戏循环与 React 面板之间的最小桥梁：只传递“需要重绘”的信号 */
export type Screen = 'none' | 'menu' | 'skills' | 'bag' | 'forge' | 'pause' | 'result' | 'cave' | 'boon' | 'dive' | 'settings'

export class UiStore {
  screen: Screen = 'none'
  /** 从行囊去炉边时，带上选中的那件装备 */
  focus: number | null = null
  /** 从哪一卷翻过来的，设置收起后回到那里 */
  from: Screen = 'none'
  private count = 0
  private listeners = new Set<() => void>()

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  version = () => this.count

  notify = () => {
    this.count++
    for (const listener of this.listeners) listener()
  }

  /** 任何界面打开时，游戏都会暂停 */
  get open() {
    return this.screen !== 'none'
  }

  show(screen: Screen, focus: number | null = null) {
    if (this.screen === screen) return
    this.from = this.screen
    this.screen = screen
    this.focus = focus
    this.notify()
  }
}
