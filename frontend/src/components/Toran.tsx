import { useId } from 'react'

const TORAN_BLOOMS = [0, 15, 30, 45, 60, 75, 90, 105, 120]

export default function Toran({ className = 'toran-svg' }: { className?: string }) {
  const toranId = `toran-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
      <svg aria-hidden="true" className={className} width="100%" height="56">
        <defs>
          <pattern id={toranId} width="120" height="56" patternUnits="userSpaceOnUse">
            <g transform="translate(43 8) rotate(14)">
              <path d="M0 0C7.5 7.5 6.8 21.0 0 30C-6.8 21.0 -7.5 7.5 0 0Z" fill="#0F5132" />
              <path d="M0 2V24" stroke="#8FB9A5" strokeWidth="1" />
            </g>
            <g transform="translate(77 8) rotate(-14)">
              <path d="M0 0C7.5 7.5 6.8 21.0 0 30C-6.8 21.0 -7.5 7.5 0 0Z" fill="#0F5132" />
              <path d="M0 2V24" stroke="#8FB9A5" strokeWidth="1" />
            </g>
            <g transform="translate(60 8) rotate(0)">
              <path d="M0 0C8.5 9.2 7.7 25.9 0 37C-7.7 25.9 -8.5 9.2 0 0Z" fill="#1E6B4B" />
              <path d="M0 2V31" stroke="#A7C9B8" strokeWidth="1" />
            </g>
            {[0, 120].map((x) => (
              <g key={x}>
                <path d={`M${x} 6V46`} stroke="#C59B27" strokeWidth="1.5" />
                <g transform={`translate(${x} 39)`}>
                  <path d="M0 0C4.2 3.5 3.8 9.8 0 14C-3.8 9.8 -4.2 3.5 0 0Z" fill="#0F5132" />
                  <path d="M0 2V8" stroke="#8FB9A5" strokeWidth="1" />
                </g>
                <g transform={`translate(${x} 21)`}>
                  <path
                    d="M5.2 0.0Q7.0 2.3 4.2 3.1Q4.3 6.0 1.6 4.9Q0.0 7.4 -1.6 4.9Q-4.3 6.0 -4.2 3.1Q-7.0 2.3 -5.2 0.0Q-7.0 -2.3 -4.2 -3.1Q-4.3 -6.0 -1.6 -4.9Q-0.0 -7.4 1.6 -4.9Q4.3 -6.0 4.2 -3.1Q7.0 -2.3 5.2 -0.0Z"
                    fill="#C59B27"
                  />
                  <path
                    d="M2.7 0.0Q3.9 1.6 1.9 1.9Q1.6 3.9 0.0 2.7Q-1.6 3.9 -1.9 1.9Q-3.9 1.6 -2.7 0.0Q-3.9 -1.6 -1.9 -1.9Q-1.6 -3.9 -0.0 -2.7Q1.6 -3.9 1.9 -1.9Q3.9 -1.6 2.7 -0.0Z"
                    fill="#F0D992"
                  />
                </g>
                <g transform={`translate(${x} 32)`}>
                  <path
                    d="M5.2 0.0Q7.0 2.3 4.2 3.1Q4.3 6.0 1.6 4.9Q0.0 7.4 -1.6 4.9Q-4.3 6.0 -4.2 3.1Q-7.0 2.3 -5.2 0.0Q-7.0 -2.3 -4.2 -3.1Q-4.3 -6.0 -1.6 -4.9Q-0.0 -7.4 1.6 -4.9Q4.3 -6.0 4.2 -3.1Q7.0 -2.3 5.2 -0.0Z"
                    fill="#B08416"
                  />
                  <path
                    d="M2.7 0.0Q3.9 1.6 1.9 1.9Q1.6 3.9 0.0 2.7Q-1.6 3.9 -1.9 1.9Q-3.9 1.6 -2.7 0.0Q-3.9 -1.6 -1.9 -1.9Q-1.6 -3.9 -0.0 -2.7Q1.6 -3.9 1.9 -1.9Q3.9 -1.6 2.7 -0.0Z"
                    fill="#DFB94C"
                  />
                </g>
              </g>
            ))}
            {TORAN_BLOOMS.map((x, idx) => (
              <g key={x} transform={`translate(${x} 8)`}>
                <path
                  d="M6.6 0.0Q8.9 2.9 5.3 3.9Q5.5 7.6 2.0 6.3Q0.0 9.4 -2.0 6.3Q-5.5 7.6 -5.3 3.9Q-8.9 2.9 -6.6 0.0Q-8.9 -2.9 -5.3 -3.9Q-5.5 -7.6 -2.0 -6.3Q-0.0 -9.4 2.0 -6.3Q5.5 -7.6 5.3 -3.9Q8.9 -2.9 6.6 -0.0Z"
                  fill={idx % 2 === 0 ? '#C59B27' : '#B08416'}
                />
                <path
                  d="M3.4 0.0Q5.0 2.1 2.4 2.4Q2.1 5.0 0.0 3.4Q-2.1 5.0 -2.4 2.4Q-5.0 2.1 -3.4 0.0Q-5.0 -2.1 -2.4 -2.4Q-2.1 -5.0 -0.0 -3.4Q2.1 -5.0 2.4 -2.4Q5.0 -2.1 3.4 -0.0Z"
                  fill={idx % 2 === 0 ? '#F0D992' : '#DFB94C'}
                />
              </g>
            ))}
          </pattern>
        </defs>
        <rect width="100%" height="56" fill={`url(#${toranId})`} />
        <rect width="100%" height="3" fill="#0F5132" />
      </svg>
  )
}
