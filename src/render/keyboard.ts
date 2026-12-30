import type { Button, InputFrame } from '../core/input'

const bindings: Record<string, Button> = {
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyS: 'down', ArrowDown: 'down',
  KeyK: 'jump', KeyW: 'jump', ArrowUp: 'jump',
  Space: 'dodge',
  KeyJ: 'attack',
  KeyQ: 'shift',
  KeyU: 'launcher', KeyY: 'chase', KeyF: 'cleave', KeyI: 'whirl', KeyO: 'clones', KeyP: 'pillar', KeyL: 'cloud', KeyH: 'bind',
}

/** 直接监听原生键盘事件，按键在下一个逻辑帧立刻生效 */
export class Keyboard {
  private down = new Set<string>()
  private queue: Button[] = []
  /** 打开技能面板时停用战斗按键 */
  enabled = true
  onKey: (code: string) => void = () => {}

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return
      const button = bindings[e.code]
      if (button) e.preventDefault()
      if (e.repeat) return
      this.onKey(e.code)
      if (!button || !this.enabled) return
      this.down.add(e.code)
      this.queue.push(button)
    })
    window.addEventListener('keyup', (e) => this.down.delete(e.code))
    // 切走窗口收不到 keyup，不清空会一直往前跑
    window.addEventListener('blur', () => this.down.clear())
  }

  clear() {
    this.down.clear()
    this.queue = []
  }

  read(): InputFrame {
    const held = new Set<Button>()
    for (const code of this.down) held.add(bindings[code])
    const pressed = this.queue
    this.queue = []
    return { held, pressed }
  }
}

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
}
