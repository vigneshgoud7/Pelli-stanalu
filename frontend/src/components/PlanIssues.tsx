import { useId } from 'react'
import { resolveCompromiseTarget } from '../lib/explain'
import { BANG_ICON_PATH, tableLabel } from '../lib/marigold'
import type { PartInfo } from '../lib/parts'
import type { Plan } from '../types'

interface Props {
  plan: Plan
  parts: Map<string, PartInfo>
  onSelectFamily: (tableId: string, partName: string) => void
}

export default function PlanIssues({ plan, parts, onSelectFamily }: Props) {
  const unseatedHeading = useId()
  const compromisesHeading = useId()
  const unseated = new Set(plan.unseated)
  const reasonForUnseated = new Map(
    plan.compromises.filter((c) => unseated.has(c.name)).map((c) => [c.name, c.reason]),
  )
  const seatedCompromises = plan.compromises.filter((c) => !unseated.has(c.name))

  return (
    <div className="issues-card">
      <section aria-labelledby={unseatedHeading}>
        <h2 id={unseatedHeading} className="issues-heading">
          Unseated
          <span className={`count-pill ${plan.unseated.length === 0 ? 'count-pill--ok' : ''}`}>
            {plan.unseated.length}
          </span>
          {plan.unseated.length === 0 && (
            <span className="issues-ok-note">Everyone has a seat.</span>
          )}
        </h2>
        {plan.unseated.length > 0 && (
          <ul className="issues-list">
            {plan.unseated.map((name) => {
              const info = parts.get(name)
              const reason = reasonForUnseated.get(name) ?? 'no table could fit this family'
              return (
                <li key={name} className="issue-row">
                  <span aria-hidden="true" className="issue-bang">
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d={BANG_ICON_PATH} />
                    </svg>
                  </span>
                  <span>
                    <strong>{name}</strong>
                    {info ? ` (${info.size})` : ''}: {reason}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby={compromisesHeading} className="issues-divider">
        <h2 id={compromisesHeading} className="issues-heading">
          Compromises
          <span
            className={`count-pill ${seatedCompromises.length === 0 ? 'count-pill--ok' : ''}`}
          >
            {seatedCompromises.length}
          </span>
          {seatedCompromises.length === 0 && (
            <span className="issues-ok-note">No compromises reported.</span>
          )}
        </h2>

        {seatedCompromises.length > 0 && (
          <ul className="issues-list">
            {seatedCompromises.map((c, idx) => {
              const target = resolveCompromiseTarget(c.name, plan)
              const content = (
                <>
                  <span aria-hidden="true" className="issue-bang">
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d={BANG_ICON_PATH} />
                    </svg>
                  </span>
                  <span>
                    <strong>{c.name}</strong>: {c.reason}
                    {target && (
                      <span className="muted"> ({target.tables.map(tableLabel).join(', ')})</span>
                    )}
                  </span>
                </>
              )
              return (
                <li key={`${c.name}-${idx}`}>
                  {target ? (
                    <button
                      type="button"
                      className="issue-row"
                      onClick={() => onSelectFamily(target.tableId, target.partName)}
                    >
                      {content}
                    </button>
                  ) : (
                    <div className="issue-row">{content}</div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
