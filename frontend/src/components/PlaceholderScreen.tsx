import type { ReactNode } from 'react'
import MehndiFrame from './MehndiFrame'

interface Props {
  title: string
  actionLabel?: string
  onAction?: () => void
  children?: ReactNode
}

export default function PlaceholderScreen({ title, actionLabel, onAction, children }: Props) {
  return (
    <main className="guests-main">
      <MehndiFrame className="empty-card">
        <h1 className="display-h1">{title}</h1>
        <p>{children}</p>
        {actionLabel && onAction && (
          <button type="button" className="btn btn--maroon" onClick={onAction}>
            {actionLabel}
          </button>
        )}
      </MehndiFrame>
    </main>
  )
}
