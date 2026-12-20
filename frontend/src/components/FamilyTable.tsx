import { tableLabel } from '../lib/marigold'
import type { Family } from '../types'

export default function FamilyTable({ families }: { families: Family[] }) {
  const names = (list: string[]) => (list.length === 0 ? '—' : list.join('; '))
  if (families.length === 0) {
    return <p className="muted" style={{ padding: '18px 16px', margin: 0 }}>No matching families.</p>
  }

  return (
    <div className="table-wrap">
      <table className="family-table">
        <thead>
          <tr>
            <th>Family</th>
            <th>Size</th>
            <th>Elders</th>
            <th>Wheelchairs</th>
            <th>Sit with</th>
            <th>Keep apart</th>
          </tr>
        </thead>
        <tbody>
          {families.map((f) => (
            <tr key={f.name}>
              <td>
                <strong>{f.name}</strong>
                {f.pinned_table && <span className="pin-pill">Pinned: {tableLabel(f.pinned_table)}</span>}
              </td>
              <td>{f.size}</td>
              <td>{f.elders || '—'}</td>
              <td>{f.wheelchairs || '—'}</td>
              <td className="names" title={f.sit_with.join('; ')}>
                {names(f.sit_with)}
              </td>
              <td className="names" title={f.keep_apart.join('; ')}>
                {names(f.keep_apart)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
