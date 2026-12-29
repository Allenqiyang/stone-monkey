import { useEffect, type ReactNode } from 'react'
import './scroll.css'

interface ScrollProps {
  title: string
  /** 不传则不能关闭，比如结算界面 */
  onClose?: () => void
  size?: 'small' | 'medium' | 'wide'
  children: ReactNode
}

/** 通用卷轴：两根木轴从中间向两侧展开，左上角挂红色题签 */
export function Scroll({ title, onClose, size = 'wide', children }: ScrollProps) {
  useEffect(() => {
    if (!onClose) return
    const close = (e: KeyboardEvent) => e.code === 'Escape' && onClose()
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onClose])

  return (
    <div className="veil" onClick={onClose}>
      <section className={`scroll scroll-${size}`} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <span className="roller roller-left" aria-hidden />
        <div className="sheet">
          <h2 className="slip">{title}</h2>
          {onClose && (
            <button type="button" className="ink-btn sheet-close" onClick={onClose}>
              收卷
            </button>
          )}
          {children}
        </div>
        <span className="roller roller-right" aria-hidden />
      </section>
    </div>
  )
}
