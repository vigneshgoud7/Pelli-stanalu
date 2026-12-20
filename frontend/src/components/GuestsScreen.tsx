import { useMemo, useRef, useState } from 'react'
import { summarize, type ParsedCsv } from '../lib/csv'
import { SAMPLE_DATASETS, type SampleDataset } from '../lib/datasets'
import { summarizeFloor } from '../lib/floorEditor'
import { ELDER_ICON_PATH, SEARCH_ICON_PATH, WHEELCHAIR_ICON_PATH } from '../lib/marigold'
import type { Family, FloorPlan } from '../types'
import FamilyTable from './FamilyTable'
import FloorPlanEditor from './FloorPlanEditor'
import MehndiFrame from './MehndiFrame'
import PlanningAction from './PlanningAction'

interface Props {
  onDramaGraph?: () => void
  onRunDemo?: () => void
  demoRunning?: boolean
  demoStage?: 'seating' | 'replanning' | null
  onCompareRsvp?: () => void
  families: Family[]
  parseResult: ParsedCsv | null
  sourceLabel: string | null
  loading: boolean
  floor: FloorPlan | null
  defaultFloor: FloorPlan | null
  isCustomFloor: boolean
  onCsvText: (text: string, sourceName: string) => void
  onSample: () => void
  onLoadDataset: (dataset: SampleDataset) => void
  onFloorChange: (next: FloorPlan) => void
  onResetFloor: () => void
}

export default function GuestsScreen({
  onDramaGraph,
  onRunDemo,
  demoRunning,
  demoStage,
  onCompareRsvp,
  families,
  parseResult,
  sourceLabel,
  loading,
  floor,
  defaultFloor,
  isCustomFloor,
  onCsvText,
  onSample,
  onLoadDataset,
  onFloorChange,
  onResetFloor,
}: Props) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [filter, setFilter] = useState('')
  const [hallEditorOpen, setHallEditorOpen] = useState(false)

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    onCsvText(await file.text(), file.name)
  }

  const stats = useMemo(() => summarize(families), [families])
  const floorSummary = useMemo(() => (floor ? summarizeFloor(floor) : null), [floor])
  const filteredFamilies = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return families
    return families.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.sit_with.some((n) => n.toLowerCase().includes(q)) ||
        f.keep_apart.some((n) => n.toLowerCase().includes(q)),
    )
  }, [families, filter])

  const errors = parseResult?.errors ?? []
  const fileError = parseResult?.fileError ?? null

  return (
    <main className="guests-main">
      <div className="guests-hero">
        <div>
          <h1 className="display-h1">Who is coming?</h1>
          <p className="guests-subtitle">
            Upload your guest list CSV or try a ready-made wedding dataset, customise your hall layout, and seat
            everyone in seconds.
          </p>
        </div>

        <div className="guests-actions">
          {onRunDemo && <button type="button" className="btn btn--maroon" onClick={onRunDemo} disabled={loading}>
            {demoRunning ? (demoStage === 'replanning' ? 'Step 2/2: Re-planning…' : 'Step 1/2: Seating…') : 'Run the demo'}
          </button>}
          <button
            type="button"
            className={`btn ${onRunDemo ? 'btn--outline-maroon' : 'btn--maroon'}`}
            onClick={onSample}
            disabled={loading}
          >
            {loading && !demoRunning ? 'Loading…' : 'Use a sample wedding'}
          </button>
          <button type="button" className="btn" onClick={() => fileInput.current?.click()} disabled={loading}>
            Upload a CSV
          </button>
          <PlanningAction className="btn" onClick={onCompareRsvp} disabled={loading}>Compare RSVP CSV</PlanningAction>
          {onDramaGraph && <button type="button" className="btn" onClick={onDramaGraph}>Drama Graph</button>}
          <input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={(e) => {
              void handleFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>
        {demoRunning && (
          <p className="muted" role="status">
            {demoStage === 'replanning'
              ? 'Step 2 of 2: Re-planning a late arrival of 6 guests against the published baseline…'
              : 'Step 1 of 2: Seating 405 guests and publishing the baseline plan…'}
          </p>
        )}
      </div>

      <div
        className={`dropzone ${dragOver ? 'dropzone--over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          void handleFile(e.dataTransfer.files?.[0])
        }}
      >
        Drop a CSV file here — columns: <code>family, size, elders, wheelchairs, sit_with, keep_apart</code> (separate
        multiple names with <code>;</code>)
      </div>

      <section className="presets-bar" aria-label="Test datasets">
        <span className="presets-bar__label">Test datasets:</span>
        <div className="presets-bar__pills">
          {SAMPLE_DATASETS.map((ds) => {
            const active = sourceLabel === ds.filename
            return (
              <button
                key={ds.id}
                type="button"
                className={`preset-pill ${active ? 'preset-pill--active' : ''}`}
                disabled={loading}
                aria-pressed={active}
                title={ds.meta}
                onClick={() => onLoadDataset(ds)}
              >
                <span>{ds.label}</span>
              </button>
            )
          })}
        </div>
      </section>

      {floor && floorSummary && (
        <section className="hall-setup-card" aria-label="Hall floor plan setup">
          <div className="hall-setup-head">
            <div className="hall-setup-meta">
              <h2 className="section-heading">
                Hall floor plan
                {isCustomFloor && <span className="custom-badge">Custom</span>}
              </h2>
              <p className="hall-setup-stats muted">
                {floorSummary.tables} tables · {floorSummary.seats} seats · {floorSummary.wheelchairSpots} wheelchair
                spots · {floorSummary.warm} warm / {floorSummary.ok} OK / {floorSummary.draughty} draughty
              </p>
            </div>
            <div className="hall-setup-actions">
              {isCustomFloor && (
                <button type="button" className="btn btn--sm" onClick={onResetFloor}>
                  Reset to sample hall
                </button>
              )}
              <button
                type="button"
                className={`btn btn--sm ${hallEditorOpen ? 'btn--maroon' : 'btn--outline-maroon'}`}
                aria-expanded={hallEditorOpen}
                onClick={() => setHallEditorOpen((prev) => !prev)}
              >
                {hallEditorOpen ? 'Hide hall editor' : 'Customise hall (drag & drop)'}
              </button>
            </div>
          </div>

          {hallEditorOpen && (
            <div className="hall-setup-body">
              <FloorPlanEditor
                floor={floor}
                defaultFloor={defaultFloor}
                guestCount={stats.guests}
                wheelchairCount={stats.wheelchairs}
                onChange={onFloorChange}
                onResetToSample={onResetFloor}
              />
            </div>
          )}
        </section>
      )}

      {fileError && (
        <div className="banner banner--error" role="alert">
          <strong>Could not read guest list:</strong> {fileError}
        </div>
      )}

      {families.length > 0 ? (
        <>
          <div className="stats-strip" aria-label="Guest summary">
            <span className="stat-chip">
              <strong>{stats.guests}</strong> guests
            </span>
            <span className="stat-chip">
              <strong>{stats.families}</strong> families
            </span>
            <span className="stat-chip">
              <svg
                aria-hidden="true"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={ELDER_ICON_PATH} />
              </svg>
              <strong>{stats.elders}</strong> elders
            </span>
            <span className="stat-chip">
              <svg
                aria-hidden="true"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={WHEELCHAIR_ICON_PATH} />
              </svg>
              <strong>{stats.wheelchairs}</strong> wheelchairs
            </span>
            {sourceLabel && <span className="muted">Source: {sourceLabel}</span>}
            {errors.length > 0 && (
              <span className="muted">
                · {errors.length} row{errors.length === 1 ? '' : 's'} skipped
              </span>
            )}
          </div>

          {errors.length > 0 && (
            <ul className="row-errors" aria-label="Skipped rows">
              {errors.map((e) => (
                <li key={e.row}>
                  <strong>Row {e.row}:</strong> {e.message}
                </li>
              ))}
            </ul>
          )}

          <div className="table-card">
            <div className="table-toolbar">
              <h2 className="section-heading">
                Guest list{' '}
                <span className="muted" style={{ fontWeight: 400 }}>
                  ({filteredFamilies.length === families.length
                    ? `${families.length} families`
                    : `${filteredFamilies.length} of ${families.length} families`})
                </span>
              </h2>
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
                  type="search"
                  className="search-input"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Filter families"
                  aria-label="Filter families"
                />
              </div>
            </div>
            <FamilyTable families={filteredFamilies} />
          </div>
        </>
      ) : (
        !fileError &&
        !loading && (
          <MehndiFrame className="empty-card">
            <h2 className="display-h2">Start your winter shaadi plan</h2>
            <p>
              Load the 400-guest sample wedding to explore how elders stay near heaters, wheelchairs get accessible
              tables, and feuding relatives stay apart — or drop your own CSV above.
            </p>
            <button type="button" className="btn btn--maroon" onClick={onSample}>
              Load sample wedding
            </button>
          </MehndiFrame>
        )
      )}
    </main>
  )
}
