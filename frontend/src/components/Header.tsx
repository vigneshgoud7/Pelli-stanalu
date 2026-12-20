import Toran from './Toran'
import { CHECK_ICON_PATH, SINGLE_PETAL_PATH } from '../lib/marigold'
import type { Plan } from '../types'

export type ScreenStep = 1 | 2 | 3

interface Props {
  step: ScreenStep
  onSelectStep: (step: ScreenStep) => void
  plan: Plan | null
  seatedCount: number
  totalCount: number
  isPublished: boolean
  isCached?: boolean
  proof?: { seconds: number; cached: boolean } | null
  publishing: boolean
  publishDisabled: boolean
  hasMoved: boolean
  onPublish: () => void
  onNewEvent?: () => void
}

const PETAL_ANGLES = [0, 36, 72, 108, 144, 180, 216, 252, 288, 324]

export default function Header({
  step,
  onSelectStep,
  plan,
  seatedCount,
  totalCount,
  isPublished,
  isCached,
  proof,
  publishing,
  publishDisabled,
  hasMoved,
  onPublish,
  onNewEvent,
}: Props) {
  const awsEndpoint = /^https:\/\/[^/]+\.amazonaws\.com(?:\/|$)/i.test(import.meta.env.VITE_API_URL ?? '')

  const tabs: { id: ScreenStep; label: string; dot?: boolean }[] = [
    { id: 1, label: 'Guests' },
    { id: 2, label: 'Seating plan' },
    { id: 3, label: 'Late change', dot: hasMoved },
  ]

  return (
    <header className="site-header">
      <Toran />

      <div className="header-bar">
        <div className="brand-lockup">
          <svg aria-hidden="true" className="brand-mark" width="38" height="38" viewBox="-54 -54 108 108">
            <g fill="#C59B27" stroke="#8C6A12" strokeWidth="3">
              {PETAL_ANGLES.map((deg) => (
                <path key={deg} d={SINGLE_PETAL_PATH} transform={`rotate(${deg})`} />
              ))}
            </g>
            <path
              d="M22.0 0.0Q28.0 7.5 19.1 11.0Q20.5 20.5 11.0 19.1Q7.5 28.0 0.0 22.0Q-7.5 28.0 -11.0 19.1Q-20.5 20.5 -19.1 11.0Q-28.0 7.5 -22.0 0.0Q-28.0 -7.5 -19.1 -11.0Q-20.5 -20.5 -11.0 -19.1Q-7.5 -28.0 -0.0 -22.0Q7.5 -28.0 11.0 -19.1Q20.5 -20.5 19.1 -11.0Q28.0 -7.5 22.0 -0.0Z"
              fill="#0F5132"
            />
            <path
              d="M10.0 0.0Q13.9 5.7 7.1 7.1Q5.7 13.9 0.0 10.0Q-5.7 13.9 -7.1 7.1Q-13.9 5.7 -10.0 0.0Q-13.9 -5.7 -7.1 -7.1Q-5.7 -13.9 -0.0 -10.0Q5.7 -13.9 7.1 -7.1Q13.9 -5.7 10.0 -0.0Z"
              fill="#EBD286"
            />
          </svg>
          <span className="brand-title">Shaadi Seating Solver</span>
          <span lang="hi" className="brand-hindi" title="Every guest, the right place">
            हर मेहमान, सही स्थान
          </span>
        </div>

        <nav aria-label="Screens" className="screen-nav">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`nav-tab ${step === tab.id ? 'nav-tab--active' : ''}`}
              aria-current={step === tab.id ? 'page' : undefined}
              onClick={() => onSelectStep(tab.id)}
            >
              {tab.label}
              {tab.dot && <span className="nav-tab__dot" aria-label="has moves" />}
            </button>
          ))}
        </nav>

        {onNewEvent && (
          <button
            type="button"
            className="btn btn--outline-maroon btn--sm"
            onClick={() => {
              if (window.confirm('Start a new event? This page will forget the current plan.')) onNewEvent()
            }}
          >
            New event
          </button>
        )}

        {plan && (
          <div className="header-status">
            <h1 className="header-seated">
              {seatedCount} of {totalCount} seated
            </h1>
            <span className="status-pill">
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={CHECK_ICON_PATH} />
              </svg>
              {plan.status === 'optimal' ? 'Optimal plan' : 'Best plan found'}
            </span>
            {proof && <span className="aws-proof" title="Elapsed time from starting the request to receiving the plan">
              {awsEndpoint ? 'AWS' : 'API'} · {proof.seconds.toFixed(1)}s{proof.cached ? (awsEndpoint ? ' · DynamoDB cache' : ' · cache') : ' · live solve'}
            </span>}
            {isCached && !proof && (
              <span className="status-pill status-pill--cached" title="Served instantly from DynamoDB solve cache">
                Cached
              </span>
            )}
            {isPublished ? (
              <span className="status-pill status-pill--published">
                <svg
                  aria-hidden="true"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={CHECK_ICON_PATH} />
                </svg>
                Published
              </span>
            ) : (
              <button
                type="button"
                className="btn btn--maroon"
                disabled={publishing || publishDisabled}
                onClick={onPublish}
              >
                {publishing ? 'Publishing…' : 'Publish plan'}
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  )
}
