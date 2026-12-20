import { useId, useMemo, useState } from 'react'
import { summarize } from '../lib/csv'
import { SEARCH_ICON_PATH, sortTables, tableLabel } from '../lib/marigold'
import { partInfo, tableOccupancy } from '../lib/parts'
import type { SolveErrorInfo } from '../lib/solve'
import type { Family, FloorPlan, Plan } from '../types'
import FloorPlanEditor from './FloorPlanEditor'
import FloorPlanGrid from './FloorPlanGrid'
import PlanIssues from './PlanIssues'
import TablePanel from './TablePanel'
import PlanningAction from './PlanningAction'

interface Props {
  onDramaGraph?: () => void
  onPrintChart?: () => void
  movedTableIds?: Set<string>
  plan: Plan
  families: Family[]
  floor: FloorPlan
  defaultFloor: FloorPlan | null
  pinsDirty: boolean
  floorDirty: boolean
  isCached: boolean
  solving: boolean
  solveError: SolveErrorInfo | null
  onTogglePin: (familyOrigName: string, tableId: string) => void
  onResolveWithPins: () => void
  onFloorChange: (next: FloorPlan) => void
  onResetFloor: () => void
  onResolveFloor: () => void
  onSolveFresh: () => void
}

export default function FloorPlanScreen({
  onDramaGraph,
  onPrintChart,
  movedTableIds,
  plan,
  families,
  floor,
  defaultFloor,
  pinsDirty,
  floorDirty,
  isCached,
  solving,
  solveError,
  onTogglePin,
  onResolveWithPins,
  onFloorChange,
  onResetFloor,
  onResolveFloor,
  onSolveFresh,
}: Props) {
  const searchId = useId()
  const hintId = useId()
  const [editingHall, setEditingHall] = useState(false)

  const guestStats = useMemo(() => summarize(families), [families])

  const derived = useMemo(() => {
    const parts = partInfo(families, floor)
    const occ = tableOccupancy(plan, parts, floor)
    const sorted = sortTables(floor.tables)

    // Pick a sensible initial table (first occupied table, preferring one with families).
    const firstOccupied = sorted.find((t) => (occ.get(t.id)?.families.length ?? 0) > 0) ?? sorted[0]
    const defaultTableId = firstOccupied?.id ?? null
    const defaultPartName = defaultTableId ? occ.get(defaultTableId)?.families[0]?.name ?? null : null
    const defaultCompare =
      sorted.find((t) => t.id !== defaultTableId)?.id ?? defaultTableId ?? ''

    const seatedEntries = Object.entries(plan.seats)
      .map(([partName, tableId]) => ({
        partName,
        orig: parts.get(partName)?.orig ?? partName,
        tableId,
      }))
      .sort((a, b) => a.partName.localeCompare(b.partName))

    return {
      parts,
      occ,
      sorted,
      defaultTableId,
      defaultPartName,
      defaultCompare,
      seatedEntries,
    }
  }, [plan, families, floor])

  const [selectedTableId, setSelectedTableId] = useState<string | null>(derived.defaultTableId)
  const [selectedPartName, setSelectedPartName] = useState<string | null>(derived.defaultPartName)
  const [compareTableId, setCompareTableId] = useState<string>(derived.defaultCompare)
  const [query, setQuery] = useState('')

  // Keep selections valid whenever a new plan loads.
  const activeTableId =
    selectedTableId && floor.tables.some((t) => t.id === selectedTableId)
      ? selectedTableId
      : derived.defaultTableId

  const activeTableParts = activeTableId ? derived.occ.get(activeTableId)?.families ?? [] : []
  const activePartName =
    selectedPartName && activeTableParts.some((p) => p.name === selectedPartName)
      ? selectedPartName
      : activeTableParts[0]?.name ?? null

  const activeCompareId =
    compareTableId && floor.tables.some((t) => t.id === compareTableId)
      ? compareTableId
      : derived.defaultCompare

  const pickTableAndFamily = (tableId: string, partName?: string) => {
    setSelectedTableId(tableId)
    const partsAt = derived.occ.get(tableId)?.families ?? []
    setSelectedPartName(partName ?? partsAt[0]?.name ?? null)
    if (activeCompareId === tableId) {
      const alt = derived.sorted.find((t) => t.id !== tableId)
      if (alt) setCompareTableId(alt.id)
    }
  }

  const trimmed = query.trim().toLowerCase()
  const matches = useMemo(() => {
    if (!trimmed) return []
    const starts = derived.seatedEntries.filter(
      (e) => e.partName.toLowerCase().startsWith(trimmed) || e.orig.toLowerCase().startsWith(trimmed),
    )
    if (starts.length > 0) return starts
    return derived.seatedEntries.filter(
      (e) => e.partName.toLowerCase().includes(trimmed) || e.orig.toLowerCase().includes(trimmed),
    )
  }, [derived.seatedEntries, trimmed])

  const shownMatches = matches.length > 4 ? matches.slice(0, 3) : matches
  const searchHint = !trimmed
    ? 'Type a surname to see their table.'
    : matches.length === 0
      ? `No seated family matches “${query.trim()}”. Check the spelling.`
      : matches.length > 4
        ? `and ${matches.length - 3} more. Keep typing.`
        : ''

  if (editingHall) {
    return (
      <main className="editor-screen-main">
        <div className="pins-bar" role="region" aria-label="Hall editor actions">
          <span>
            <strong>Editing hall floor plan.</strong> Drag tables, heaters, or doors — warmth updates live.
          </span>
          <div className="hall-setup-actions">
            {floorDirty && (
              <button
                type="button"
                className="btn btn--maroon btn--sm"
                disabled={solving}
                onClick={() => {
                  setEditingHall(false)
                  onResolveFloor()
                }}
              >
                {solving ? 'Re-solving (~10s)…' : 'Apply & Re-solve'}
              </button>
            )}
            <button type="button" className="btn btn--sm" onClick={() => setEditingHall(false)}>
              Back to seating plan
            </button>
          </div>
        </div>

        {solveError && (
          <div className="banner banner--error banner-row" role="alert">
            <span>
              <strong>Could not re-solve:</strong> {solveError.message}
            </span>
            <button type="button" className="btn btn--outline-maroon btn--sm" onClick={onResolveFloor}>
              Retry
            </button>
          </div>
        )}

        <FloorPlanEditor
          floor={floor}
          defaultFloor={defaultFloor}
          guestCount={guestStats.guests}
          wheelchairCount={guestStats.wheelchairs}
          onChange={onFloorChange}
          onResetToSample={onResetFloor}
        />
      </main>
    )
  }

  return (
    <main className="plan-main">
      <section aria-label="Hall" className="hall-column">
        <div className="hall-top-row">
          <div role="search" className="find-bar">
            <label htmlFor={searchId} className="find-label">
              Find a family
            </label>
            <div className="search-box">
              <span className="search-box__icon">
                <svg
                  aria-hidden="true"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={SEARCH_ICON_PATH} />
                </svg>
              </span>
              <input
                id={searchId}
                type="search"
                className="search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && matches.length > 0) {
                    pickTableAndFamily(matches[0].tableId, matches[0].partName)
                  }
                  if (e.key === 'Escape') setQuery('')
                }}
                placeholder="Type a surname"
                autoComplete="off"
                aria-describedby={hintId}
              />
            </div>

            <div role="group" aria-label="Matching families" className="search-hits">
              {shownMatches.map((m) => {
                const isOn = m.partName === activePartName
                return (
                  <button
                    key={m.partName}
                    type="button"
                    aria-pressed={isOn}
                    className={`hit-pill ${isOn ? 'hit-pill--active' : ''}`}
                    onClick={() => pickTableAndFamily(m.tableId, m.partName)}
                  >
                    <strong>{m.partName}</strong>
                    <span>{tableLabel(m.tableId)}</span>
                  </button>
                )
              })}
              {searchHint && (
                <span id={hintId} aria-live="polite" className="search-hint">
                  {searchHint}
                </span>
              )}
            </div>
          </div>

          <div className="hall-setup-actions hall-top-actions">
            {onDramaGraph && <button type="button" className="btn btn--sm" onClick={onDramaGraph}>Drama Graph</button>}
            <PlanningAction onClick={onPrintChart}>Print / Export chart</PlanningAction>
            <button
              type="button"
              className="btn btn--outline-maroon btn--sm hall-edit-btn"
              onClick={() => setEditingHall(true)}
            >
              Edit hall layout
            </button>
          </div>
        </div>

        {floorDirty && (
          <div className="pins-bar" role="status">
            <span>
              <strong>Hall layout updated.</strong> Re-solve to seat guests on your updated floor plan.
            </span>
            <button
              type="button"
              className="btn btn--maroon btn--sm"
              disabled={solving}
              onClick={onResolveFloor}
            >
              {solving ? 'Re-solving (~10s)…' : 'Re-solve for new hall'}
            </button>
          </div>
        )}

        {pinsDirty && (
          <div className="pins-bar" role="status">
            <span>
              <strong>Pins updated.</strong> Pinned families stay locked at their tables on your next solve or late
              change.
            </span>
            <button
              type="button"
              className="btn btn--maroon btn--sm"
              disabled={solving}
              onClick={onResolveWithPins}
            >
              {solving ? 'Re-solving (~10s)…' : 'Re-solve with pins'}
            </button>
          </div>
        )}

        {isCached && !floorDirty && !pinsDirty && (
          <div className="cache-bar" role="status">
            <span>
              <strong>Loaded from DynamoDB cache.</strong> Identical guest list and floor plan was already solved on
              AWS.
            </span>
            <button
              type="button"
              className="btn btn--sm"
              disabled={solving}
              onClick={onSolveFresh}
            >
              {solving ? 'Solving live (~10s)…' : 'Re-solve live on AWS'}
            </button>
          </div>
        )}

        {solveError && (
          <div className="banner banner--error banner-row" role="alert">
            <span>
              <strong>Could not re-solve:</strong> {solveError.message}
            </span>
            <button
              type="button"
              className="btn btn--outline-maroon btn--sm"
              onClick={floorDirty ? onResolveFloor : onResolveWithPins}
            >
              Retry
            </button>
          </div>
        )}

        <FloorPlanGrid
          plan={plan}
          families={families}
          floor={floor}
          selectedTableId={activeTableId}
          selectedPartName={activePartName}
          compareTableId={activeCompareId}
          movedTableIds={movedTableIds}
          onSelectTable={(tid, partName) => pickTableAndFamily(tid, partName)}
        />
      </section>

      <aside aria-label="Table details" className="details-column">
        <TablePanel
          plan={plan}
          families={families}
          floor={floor}
          tableId={activeTableId}
          selectedPartName={activePartName}
          compareTableId={activeCompareId}
          onSelectPart={(name) => setSelectedPartName(name)}
          onChangeCompare={(tid) => setCompareTableId(tid)}
          onTogglePin={onTogglePin}
        />

        <PlanIssues plan={plan} parts={derived.parts} onSelectFamily={pickTableAndFamily} />
      </aside>
    </main>
  )
}
