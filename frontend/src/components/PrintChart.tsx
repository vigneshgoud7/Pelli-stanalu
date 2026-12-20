import { useState } from 'react'
import { flushSync } from 'react-dom'
import { partInfo, tableOccupancy, totalGuests } from '../lib/parts'
import { rateTables } from '../lib/warmth'
import { sortTables, tableLabel } from '../lib/marigold'
import type { Family, FloorPlan, Plan } from '../types'
import Toran from './Toran'

export default function PrintChart({ plan, families, floor, onClose }: {
  plan: Plan; families: Family[]; floor: FloorPlan; onClose: () => void
}) {
  const occupancy = tableOccupancy(plan, partInfo(families, floor), floor)
  const warmth = rateTables(floor)
  const [couple, setCouple] = useState('')
  const [date, setDate] = useState('')
  const [output, setOutput] = useState<'chart' | 'tents'>('chart')
  const print = (kind: 'chart' | 'tents') => {
    flushSync(() => setOutput(kind))
    window.print()
  }
  return (
    <div className="feature-overlay" onClick={onClose}>
      <section className="feature-dialog print-sheet" role="dialog" aria-modal="true" aria-labelledby="print-title"
        onClick={(e) => e.stopPropagation()}>
        <Toran className="feature-toran no-print" />
        <div className="feature-heading">
          <div><p className="feature-kicker">Published plan · Staff copy</p>
            <h2 id="print-title">Printable seating chart</h2></div>
          <div className="feature-actions no-print">
            <button className="btn" onClick={onClose}>Close</button>
            <button className="btn btn--maroon" onClick={() => print('chart')}>Print / Save as PDF</button>
            <button className="btn" onClick={() => print('tents')}>Table tent cards</button>
          </div>
        </div>
        <div className="feature-fields no-print">
          <label className="feature-field">Couple’s names<input value={couple} onChange={(e) => setCouple(e.target.value)} placeholder="e.g. Asha & Ravi" /></label>
          <label className="feature-field">Event date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        </div>
        {(couple || date) && <p className="print-event-title">{couple}{couple && date ? ' · ' : ''}{date}</p>}
        {output === 'chart' ? <><p>{totalGuests(families)} expected guests</p>
        <div className="print-table-grid">
          {sortTables(floor.tables).map((t) => {
            const table = occupancy.get(t.id)
            return <article className="print-table-card" key={t.id}>
              <h3>{tableLabel(t.id)}</h3>
              <p className="muted">{warmth.get(t.id)} · {table?.guests ?? 0}/{t.seats} seats · {t.wheelchair_spots} wheelchair spots</p>
              {table?.families.length ? <ul>{table.families.map((f) =>
                <li key={f.name}>{f.name} · {f.size} guests</li>)}</ul> : <p>Empty table</p>}
            </article>
          })}
        </div>
        {!!plan.unseated.length && <p><strong>Unseated</strong> · {plan.unseated.join(', ')}</p>}</> :
          <div className="tent-grid">{sortTables(floor.tables).map((t) => <article className="tent-card" key={t.id}>
            <p>{couple || 'Shaadi'}</p><h3>{tableLabel(t.id)}</h3>{date && <p>{date}</p>}
          </article>)}</div>}
      </section>
    </div>
  )
}
