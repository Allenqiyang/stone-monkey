import { useState, useSyncExternalStore, type CSSProperties } from 'react'
import type { Volumes } from '../render/scene'
import { Scroll } from './Scroll'
import type { UiStore } from './store'
import './settings-panel.css'

interface SettingsProps {
  store: UiStore
  /** 直接改这个对象，画面每帧都会读 */
  volumes: Volumes
  onChange: () => void
  /** 调完音效响一声，好知道现在多大 */
  onTry: () => void
}

const rows: [key: keyof Volumes, name: string][] = [['music', '音乐'], ['sound', '音效']]

/** 设置：音乐和音效的音量。从暂歇或出行翻过来的，收卷后回到原处 */
export function SettingsPanel({ store, volumes, onChange, onTry }: SettingsProps) {
  useSyncExternalStore(store.subscribe, store.version)
  const [, redraw] = useState(0)
  if (store.screen !== 'settings') return null

  const change = (key: keyof Volumes, percent: number) => {
    volumes[key] = percent / 100
    onChange()
    redraw((n) => n + 1)
  }

  return (
    <Scroll title="设置" size="small" onClose={() => store.show(store.from)}>
      <div className="settings">
        {rows.map(([key, name], i) => {
          const percent = Math.round(volumes[key] * 100)
          return (
            <label key={key}>
              <span>{name}</span>
              <input
                type="range" min={0} max={100} step={5} value={percent} autoFocus={i === 0} aria-label={`${name}音量`}
                style={{ '--fill': `${percent}%` } as CSSProperties}
                onChange={(e) => change(key, Number(e.target.value))}
                onPointerUp={key === 'sound' ? onTry : undefined}
                onKeyUp={key === 'sound' ? (e) => e.key.startsWith('Arrow') && onTry() : undefined}
              />
              <output>{percent === 0 ? '静音' : percent}</output>
            </label>
          )
        })}
        <p>音量记在这个浏览器里，下次打开还是这样。</p>
      </div>
    </Scroll>
  )
}
