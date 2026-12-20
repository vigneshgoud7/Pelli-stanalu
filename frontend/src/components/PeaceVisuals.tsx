import { useEffect, useState } from 'react'
import { peaceScore, type PlacementCounts } from '../lib/peace'
import type { Family, FloorPlan, Plan } from '../types'

function Count({ value }: { value: number }) {
  const [shown, setShown] = useState(value)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    let start = 0
    const tick = (time: number) => {
      if (!start) start = time
      const progress = Math.min(1, (time - start) / 700)
      setShown(Math.round(value * (1 - (1 - progress) ** 3)))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <span aria-label={String(value)}><span aria-hidden="true">{shown}</span></span>
}

export function PeaceScore({ plan, families, floor }: { plan: Plan; families: Family[]; floor: FloorPlan }) {
  const score = peaceScore(plan, families, floor)
  const tone = score >= 80 ? 'green' : score >= 50 ? 'amber' : 'red'
  return <section className={`peace-score peace-score--${tone}`} aria-label={`Wedding Peace Score ${score} out of 100`}>
    <div className="peace-dial" aria-hidden="true">
      <svg viewBox="0 0 120 68"><path d="M 10 60 A 50 50 0 0 1 110 60" className="dial-track" />
        <path d="M 10 60 A 50 50 0 0 1 110 60" className="dial-fill" pathLength="100" strokeDasharray={`${score} 100`} />
      </svg><strong>{score}<small>/100</small></strong>
    </div>
    <div><h2>Wedding Peace Score</h2><p>Seating stability and compromises at a glance.</p>
      <details><summary>How is this scored?</summary><p>Starts at 100. Unseated guests cost up to 70 points, moved guests up to 20, and families with compromises up to 10, proportionally.</p></details>
    </div>
  </section>
}

export interface ChaosResult extends PlacementCounts {
  run: string
  naive?: number | 'pending' | 'unavailable'
  naiveUnseated?: number
}

export function FreshComparison({ result, onCompareFresh, disabled }: {
  result: ChaosResult
  onCompareFresh?: () => void
  disabled?: boolean
}) {
  if (typeof result.naive === 'number') {
    return (
      <>
        <span>A fresh re-plan moved <strong><Count value={result.naive} /> guests</strong> in a separate solve.</span>
        <small>Fresh solve ignores the published seating assignments. Results can vary.</small>
        {!!result.naiveUnseated && <small>{result.naiveUnseated} family groups were unseated in the fresh solve.</small>}
      </>
    )
  }
  if (result.naive === 'pending') return <span>Comparing with a fresh re-plan…</span>
  if (result.naive === 'unavailable') {
    return (
      <>
        <span>Fresh re-plan comparison unavailable.</span>
        {onCompareFresh && (
          <button type="button" className="btn btn--sm" disabled={disabled} onClick={onCompareFresh}>
            Try again
          </button>
        )}
      </>
    )
  }
  if (!onCompareFresh) return null
  return (
    <>
      <button type="button" className="btn btn--sm btn--outline-maroon" disabled={disabled} onClick={onCompareFresh}>
        Compare with a fresh solve
      </button>
      <small>Runs one separate solve without the published baseline.</small>
    </>
  )
}

export function ChaosReveal({ result, onCompareFresh, disabled }: {
  result: ChaosResult
  onCompareFresh?: () => void
  disabled?: boolean
}) {
  return <section className="chaos-reveal" aria-label="Re-planning results" aria-live="polite">
    <div><p className="feature-kicker">Re-plan complete</p>
      <h2><Count value={result.moved} /> guests moved, <Count value={result.stayed} /> stayed put.</h2>
      {result.left > 0 && <p>{result.left} previously seated guests were removed or became unseated.</p>}
    </div>
    <div className="chaos-comparison">
      <FreshComparison result={result} onCompareFresh={onCompareFresh} disabled={disabled} />
    </div>
  </section>
}
