import { useId, type ReactNode } from 'react'

interface Props {
  className?: string
  children: ReactNode
}

const CORNER_ROSETTE =
  'M4.6 0.0Q7.4 3.1 3.3 3.3Q3.1 7.4 0.0 4.6Q-3.1 7.4 -3.3 3.3Q-7.4 3.1 -4.6 0.0Q-7.4 -3.1 -3.3 -3.3Q-3.1 -7.4 -0.0 -4.6Q3.1 -7.4 3.3 -3.3Q7.4 -3.1 4.6 -0.0Z'

function CornerMedallion() {
  return (
    <>
      <rect x="-1" y="-1" width="23" height="23" fill="#FFFEFC" />
      <path transform="translate(11 11)" d={CORNER_ROSETTE} fill="none" stroke="#1F6B53" strokeWidth="1.1" />
      <circle cx="11" cy="11" r="2" fill="#C59B27" />
    </>
  )
}

/** Card wrapped in the decorative Mehndi vine & gold dot border SVG. */
export default function MehndiFrame({ className = '', children }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const hId = `mh-${uid}`
  const vId = `mv-${uid}`

  return (
    <div className={`mehndi-card ${className}`.trim()}>
      <svg aria-hidden="true" className="mehndi-frame-svg" width="100%" height="100%">
        <defs>
          <pattern id={hId} width="24" height="12" patternUnits="userSpaceOnUse" y="5">
            <path d="M0 6Q6 1 12 6T24 6" fill="none" stroke="#1F6B53" strokeWidth="1" />
            <path d="M6 3.6q-1.2-2.4 1.6-3.2q1 2-1.6 3.2ZM18 8.4q1.2 2.4-1.6 3.2q-1-2 1.6-3.2Z" fill="#1F6B53" />
            <circle cx="6" cy="8.6" r="1" fill="#C59B27" />
            <circle cx="18" cy="3.4" r="1" fill="#C59B27" />
          </pattern>
          <pattern id={vId} width="12" height="24" patternUnits="userSpaceOnUse" x="5">
            <g transform="translate(12 0) rotate(90)">
              <path d="M0 6Q6 1 12 6T24 6" fill="none" stroke="#1F6B53" strokeWidth="1" />
              <path d="M6 3.6q-1.2-2.4 1.6-3.2q1 2-1.6 3.2ZM18 8.4q1.2 2.4-1.6 3.2q-1-2 1.6-3.2Z" fill="#1F6B53" />
              <circle cx="6" cy="8.6" r="1" fill="#C59B27" />
              <circle cx="18" cy="3.4" r="1" fill="#C59B27" />
            </g>
          </pattern>
        </defs>
        <rect x="0" y="5" width="100%" height="12" fill={`url(#${hId})`} />
        <rect x="5" y="0" width="12" height="100%" fill={`url(#${vId})`} />
        <svg y="100%" overflow="visible">
          <g transform="translate(0 -22)">
            <rect y="5" width="4000" height="12" fill={`url(#${hId})`} />
          </g>
        </svg>
        <svg x="100%" overflow="visible">
          <g transform="translate(-22 0)">
            <rect x="5" width="12" height="4000" fill={`url(#${vId})`} />
          </g>
        </svg>
        <CornerMedallion />
        <svg x="100%" overflow="visible">
          <g transform="translate(-22 0)">
            <CornerMedallion />
          </g>
        </svg>
        <svg y="100%" overflow="visible">
          <g transform="translate(0 -22)">
            <CornerMedallion />
          </g>
        </svg>
        <svg x="100%" y="100%" overflow="visible">
          <g transform="translate(-22 -22)">
            <CornerMedallion />
          </g>
        </svg>
      </svg>
      {children}
    </div>
  )
}
