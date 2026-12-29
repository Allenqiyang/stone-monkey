import type { CSSProperties } from 'react'
import { itemName, rarityNames, type Item } from '../core/gear'
import { gearUrl } from '../render/art'
import './gear-cell.css'

const inks = ['#6b5843', '#2c7048', '#6d3aa6', '#b0561a']
export const gradeStyle = (rarity: number) => ({ '--grade': inks[rarity] }) as CSSProperties

interface Props {
  item?: Item
  /** 空格子的说明，比如“头冠” */
  hint?: string
  on: boolean
  /** 熔炼时勾选的标记 */
  marked?: boolean
  dim?: boolean
  onPick: (id: number) => void
  onTwice?: (item: Item) => void
}

/** 一格装备：格底是品质颜色，右下角是锻打次数，左上角是锁 */
export function GearCell({ item, hint, on, marked, dim, onPick, onTwice }: Props) {
  if (!item) return <span className="cell cell-empty" aria-label={hint ? `${hint}，空` : undefined} title={hint} />
  const classes = ['cell', `cell-${item.rarity}`, on && 'cell-on', marked && 'cell-marked', dim && 'cell-dim'].filter(Boolean).join(' ')
  return (
    <button
      type="button"
      className={classes}
      style={gradeStyle(item.rarity)}
      title={`${rarityNames[item.rarity]} ${itemName(item)}${onTwice ? '，双击穿脱' : ''}${item.locked ? '，已上锁' : ''}`}
      aria-pressed={on || marked}
      onClick={() => onPick(item.id)}
      onDoubleClick={() => onTwice?.(item)}
    >
      <img src={gearUrl(item.slot, item.theme)} alt={itemName(item)} />
      {item.plus > 0 && <b>+{item.plus}</b>}
      {item.locked && <i className="cell-lock" aria-hidden />}
    </button>
  )
}
