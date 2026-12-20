import { useMemo, useState } from 'react'
import { parseFamiliesCsv } from '../lib/csv'
import { startDraftSolve } from '../lib/api'
import { awaitRun, describeSolveError } from '../lib/solve'
import { compareRsvps, scenarioDraft, type RsvpChange, type Scenario } from '../lib/rsvp'
import { movedGuests, partInfo, totalGuests } from '../lib/parts'
import { tableLabel } from '../lib/marigold'
import { rateTables } from '../lib/warmth'
import Toran from './Toran'
import type { Family, FloorPlan, Plan } from '../types'

export interface PreviewResult {
  run: string
  plan: Plan
  families: Family[]
  floor: FloorPlan
}

function PreviewHall({ floor, plan }: { floor: FloorPlan; plan: Plan }) {
  const warmth = rateTables(floor)
  const touched = new Set(plan.moved.flatMap((move) => [move.from, move.to]))
  const tables = [...floor.tables].sort((a, b) => a.row - b.row || a.col - b.col)
  const rows = [...new Set(tables.map((table) => table.row))].sort((a, b) => a - b)
  const cols = [...new Set(tables.map((table) => table.col))].sort((a, b) => a - b)
  return <div className="preview-hall">
    <strong>Tables affected by moves</strong>
    <p className="muted">Outlined tables are a move origin or destination.</p>
    <div className="preview-hall-grid" aria-label="Tables in hall order"
      style={{ gridTemplateColumns: `repeat(${Math.max(cols.length, 1)}, minmax(48px, 1fr))` }}>
      {tables.map((table) => <span key={table.id}
        style={{ gridRow: rows.indexOf(table.row) + 1, gridColumn: cols.indexOf(table.col) + 1 }}
        className={`preview-table preview-table--${warmth.get(table.id)}${touched.has(table.id) ? ' preview-table--moved' : ''}`}
        title={`${tableLabel(table.id)} · ${warmth.get(table.id)}${touched.has(table.id) ? ' · affected by move' : ''}`}>
        {table.id}{touched.has(table.id) && <span aria-label="affected"> ●</span>}
      </span>)}
    </div>
  </div>
}

interface Props {
  mode: 'rsvp' | 'scenario'
  eventId: string
  families: Family[]
  floor: FloorPlan
  onClose: () => void
  onApprove: (result: PreviewResult) => Promise<void>
}

export default function PlanningPreview({ mode, eventId, families, floor, onClose, onApprove }: Props) {
  const [changes, setChanges] = useState<RsvpChange[] | null>(null)
  const [incoming, setIncoming] = useState<Family[] | null>(null)
  const [fileName, setFileName] = useState('')
  const [scenario, setScenario] = useState<Scenario>('arrival')
  const [name, setName] = useState('Kapoor family')
  const [size, setSize] = useState(6)
  const [target, setTarget] = useState('')
  const [weight, setWeight] = useState(100)
  const [result, setResult] = useState<PreviewResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const sorted = useMemo(() => [...families].sort((a, b) => a.name.localeCompare(b.name)), [families])
  const invalidate = () => { setResult(null); setError('') }

  async function readFile(file?: File) {
    if (!file) return
    invalidate()
    setChanges(null)
    setIncoming(null)
    try {
      const parsed = parseFamiliesCsv(await file.text())
      if (parsed.fileError || parsed.errors.length || !parsed.families.length) {
        throw new Error(parsed.fileError ?? parsed.errors.map((e) => `Row ${e.row}: ${e.message}`).join('; '))
      }
      const comparison = compareRsvps(families, parsed.families, floor)
      setChanges(comparison.changes)
      setIncoming(comparison.families)
      setFileName(file.name)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read the CSV.')
    }
  }

  async function preview() {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const draft = mode === 'rsvp'
        ? incoming && { families: incoming, floor }
        : scenarioDraft(families, floor, scenario, target, size, name)
      if (!draft) throw new Error('Choose a valid updated CSV first.')
      const started = await startDraftSolve(eventId, draft.families, draft.floor, weight)
      const { plan } = await awaitRun(eventId, started.run)
      setResult({ ...draft, run: started.run, plan })
    } catch (e) {
      const info = describeSolveError(e)
      setError([info.message, ...info.details].join(' '))
    } finally { setBusy(false) }
  }

  async function approve() {
    if (!result) return
    setBusy(true)
    setError('')
    try { await onApprove(result) }
    catch (e) { setError(describeSolveError(e).message) }
    finally { setBusy(false) }
  }

  const moved = result ? movedGuests(result.plan, partInfo(result.families, result.floor)) : 0
  return (
    <div className="feature-overlay" onClick={() => { if (!busy) onClose() }}>
      <section className="feature-dialog" role="dialog" aria-modal="true" aria-labelledby="preview-title"
        onClick={(e) => e.stopPropagation()}>
        <Toran className="feature-toran" />
        <div className="feature-heading">
          <div><p className="feature-kicker">Published baseline</p>
            <h2 id="preview-title">{mode === 'rsvp' ? 'Compare RSVP lists' : 'What-if simulator'}</h2></div>
          <button className="btn btn--sm" disabled={busy} onClick={onClose}>Close</button>
        </div>
        <p className="muted">Preview changes against the published plan. Your baseline stays in place until you approve.</p>
        {mode === 'rsvp' ? (
          <>
            <label className="feature-field">Updated family CSV
              <input type="file" accept=".csv,text/csv" disabled={busy} onChange={(e) => {
                void readFile(e.target.files?.[0]); e.target.value = ''
              }} />
            </label>
            <p className="muted">Use family, size, elders, wheelchairs, sit_with and keep_apart columns. Family names identify matches.</p>
            {changes && <div className="feature-list">
              <strong>{fileName} · {changes.length} changes</strong>
              {changes.length === 0 ? <p>No changes found.</p> : changes.map((c) =>
                <div className={`feature-row rsvp-row rsvp-row--${c.kind}`} key={c.name}><span className="feature-pill">{c.kind}</span>
                  <span>{c.name}</span><span className="muted">{c.detail}</span>
                  {c.delta !== 0 && <strong className="rsvp-delta">{c.delta > 0 ? '+' : '−'}{Math.abs(c.delta)}</strong>}
                </div>)}
            </div>}
          </>
        ) : (
          <div className="feature-fields">
            <label className="feature-field">Scenario
              <select value={scenario} disabled={busy} onChange={(e) => {
                setScenario(e.target.value as Scenario); setTarget(''); invalidate()
              }}>
                <option value="arrival">Unexpected family</option><option value="cancellation">Family cancellation</option>
                <option value="resize">Family size change</option><option value="heater">Heater failure</option>
                <option value="table">Table unavailable</option>
              </select>
            </label>
            {scenario === 'arrival' && <label className="feature-field">New family name
              <input value={name} disabled={busy} onChange={(e) => { setName(e.target.value); invalidate() }} /></label>}
            {(scenario === 'arrival' || scenario === 'resize') && <label className="feature-field">Guest count
              <input type="number" min={1} max={1000} value={size} disabled={busy}
                onChange={(e) => { setSize(Number(e.target.value)); invalidate() }} /></label>}
            {scenario !== 'arrival' && <label className="feature-field">Choose {scenario === 'heater' ? 'heater' : scenario === 'table' ? 'table' : 'family'}
              <select value={target} disabled={busy} onChange={(e) => {
                setTarget(e.target.value); invalidate()
                if (scenario === 'resize') setSize(families.find((f) => f.name === e.target.value)?.size ?? 1)
              }}>
                <option value="">Select…</option>
                {(scenario === 'heater' ? floor.heaters.map((h, i) => [String(i), `Heater ${i + 1} · row ${h.row}, col ${h.col}`])
                  : scenario === 'table' ? floor.tables.map((t) => [t.id, tableLabel(t.id)])
                    : sorted.map((f) => [f.name, f.name])).map(([value, label]) =>
                  <option key={value} value={value}>{label}</option>)}
              </select>
            </label>}
          </div>
        )}
        <label className="feature-field">Protect existing seats · {weight}
          <input type="range" min={0} max={500} step={10} value={weight} disabled={busy}
            onChange={(e) => { setWeight(Number(e.target.value)); invalidate() }} />
        </label>
        {error && <p className="banner banner--error" role="alert">{error}</p>}
        {result && <div className="feature-result" role="status">
          <h3>Recovery preview</h3>
          <p><strong>{moved} guests moved</strong> · {totalGuests(result.families)} expected guests · {result.plan.status === 'optimal' ? 'Optimal' : 'Best found'}</p>
          <PreviewHall floor={result.floor} plan={result.plan} />
          {result.plan.moved.length ? <div className="feature-list">{result.plan.moved.map((m) =>
            <div className="feature-row" key={m.name}><span>{m.name}</span><strong>{tableLabel(m.from)} → {tableLabel(m.to)}</strong></div>)}</div>
            : <p>No existing family changed tables.</p>}
          {!!result.plan.unseated.length && <p className="banner banner--error">Unseated: {result.plan.unseated.join(', ')}</p>}
          {!!result.plan.compromises.length && <p>{result.plan.compromises.length} compromises. Review them on the seating plan.</p>}
        </div>}
        <div className="feature-actions">
          <button className="btn btn--maroon" disabled={busy || (mode === 'rsvp' && !incoming)} onClick={() => void preview()}>
            {busy ? 'Working…' : 'Run preview'}
          </button>
          {result && <button className="btn btn--maroon" disabled={busy} onClick={() => void approve()}>Approve and publish</button>}
          <button className="btn" disabled={busy} onClick={onClose}>Discard preview</button>
        </div>
      </section>
    </div>
  )
}
