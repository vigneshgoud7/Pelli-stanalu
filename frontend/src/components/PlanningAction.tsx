export default function PlanningAction({ children, onClick, className = 'btn btn--sm', disabled = false }: {
  children: string; onClick?: () => void; className?: string; disabled?: boolean
}) {
  const locked = !onClick
  return <span className="planning-action" title={locked ? 'Publish a seating plan to unlock this action' : undefined}
    tabIndex={locked ? 0 : undefined}>
    <button type="button" className={className} disabled={locked || disabled} onClick={onClick}>
      {locked && <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </svg>}{children}
    </button>
  </span>
}
