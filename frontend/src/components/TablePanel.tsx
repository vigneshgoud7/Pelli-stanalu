import { useId, useMemo, useState } from 'react'
import { explainWhyHere, explainWhyNot } from '../lib/explain'
import {
  ELDER_ICON_PATH,
  getPetals,
  PIN_ICON_PATH,
  plural,
  SCALLOP_CENTER_DETAIL,
  SINGLE_PETAL_PATH,
  sortTables,
  tableLabel,
  tableShortId,
  WARMTH_LOOK,
  WARMTH_TAG,
  WHEELCHAIR_ICON_PATH,
} from '../lib/marigold'
import { partInfo, tableOccupancy, type PartInfo } from '../lib/parts'
import { rateTables } from '../lib/warmth'
import type { Family, FloorPlan, Plan } from '../types'
import MehndiFrame from './MehndiFrame'

interface Props {
  plan: Plan
  families: Family[]
  floor: FloorPlan
  tableId: string | null
  selectedPartName: string | null
  compareTableId: string
  onSelectPart: (partName: string) => void
  onChangeCompare: (tableId: string) => void
  onTogglePin: (familyOrigName: string, tableId: string) => void
}

export default function TablePanel({
  plan,
  families,
  floor,
  tableId,
  selectedPartName,
  compareTableId,
  onSelectPart,
  onChangeCompare,
  onTogglePin,
}: Props) {
  const selectId = useId()
  const [clickedSeat, setClickedSeat] = useState<{ tableId: string; seatIndex: number } | null>(null)

  const data = useMemo(() => {
    const warmthMap = rateTables(floor)
    const parts = partInfo(families, floor)
    const occMap = tableOccupancy(plan, parts, floor)
    const sorted = sortTables(floor.tables)
    return { warmthMap, parts, occMap, sorted }
  }, [plan, families, floor])

  const table = floor.tables.find((t) => t.id === tableId)

  if (!tableId || !table) {
    return (
      <MehndiFrame className="table-details-card">
        <p className="muted" style={{ margin: 0 }}>
          Click any marigold table on the hall map to inspect who sits there, pin a family, or check why they are seated
          there.
        </p>
      </MehndiFrame>
    )
  }

  const warmth = data.warmthMap.get(tableId) ?? 'ok'
  const look = WARMTH_LOOK[warmth]
  const tag = WARMTH_TAG[warmth]
  const occ = data.occMap.get(tableId)
  const seatedParts: PartInfo[] = occ?.families ?? []
  const taken = occ?.guests ?? 0
  const freeSeats = Math.max(0, table.seats - taken)

  const activePart =
    seatedParts.find((p) => p.name === selectedPartName) ?? seatedParts[0] ?? null
  const activeFamily = activePart
    ? families.find((f) => f.name === activePart.orig) ?? null
    : null
  const isPinned = Boolean(activeFamily && activeFamily.pinned_table === tableId)

  const petals = getPetals(table.seats)
  interface DetailPetal {
    seatIndex: number
    key: string
    path: string
    color: string
    part: PartInfo | null
    seatType: 'wheelchair user' | 'elder' | 'guest' | 'empty'
    tooltip: string
  }
  const detailPetals: DetailPetal[] = []
  const seatMarks: { key: string; path: string; x: string; y: string }[] = []

  let p = 0
  seatedParts.forEach((part, idx) => {
    const color = look.tones[idx % look.tones.length]
    for (let j = 0; j < part.size && p < petals.length; j++, p++) {
      const seatType =
        j < part.wheelchairs
          ? 'wheelchair user'
          : j < part.wheelchairs + part.elders
            ? 'elder'
            : 'guest'
      detailPetals.push({
        seatIndex: p,
        key: `${part.name}-${j}`,
        path: petals[p],
        color,
        part,
        seatType,
        tooltip: `Seat ${p + 1}: ${part.name} (${seatType})`,
      })
      const iconPath =
        j < part.wheelchairs
          ? WHEELCHAIR_ICON_PATH
          : j < part.wheelchairs + part.elders
            ? ELDER_ICON_PATH
            : ''
      if (iconPath) {
        const angle = (p * (360 / table.seats) * Math.PI) / 180
        seatMarks.push({
          key: `${part.name}-${j}`,
          path: iconPath,
          x: `${(63 + Math.sin(angle) * 44 - 8).toFixed(1)}px`,
          y: `${(63 - Math.cos(angle) * 44 - 8).toFixed(1)}px`,
        })
      }
    }
  })
  for (; p < petals.length; p++) {
    detailPetals.push({
      seatIndex: p,
      key: `empty-${p}`,
      path: petals[p],
      color: '#FFFEFC',
      part: null,
      seatType: 'empty',
      tooltip: `Seat ${p + 1}: Empty seat`,
    })
  }

  const activeSeat =
    clickedSeat && clickedSeat.tableId === tableId
      ? detailPetals.find((dp) => dp.seatIndex === clickedSeat.seatIndex) ?? null
      : null

  const whyHereText = activePart
    ? explainWhyHere(activePart, tableId, plan, families, floor, data.parts, data.warmthMap)
    : ''
  const whyNotText = activePart
    ? explainWhyNot(
        activePart,
        tableId,
        compareTableId,
        plan,
        families,
        floor,
        data.parts,
        data.occMap,
        data.warmthMap,
      )
    : ''

  const flowerAlt =
    seatedParts.length > 0
      ? seatedParts
          .map(
            (sp) =>
              `${sp.name}: ${[
                plural(sp.size, 'guest'),
                sp.elders ? plural(sp.elders, 'elder') : '',
                sp.wheelchairs ? plural(sp.wheelchairs, 'wheelchair') : '',
              ]
                .filter(Boolean)
                .join(', ')}`,
          )
          .join('. ')
      : `${tableLabel(tableId)}: empty`

  return (
    <MehndiFrame className="table-details-card">
      <div className="table-hero">
        <div className="table-flower-wrap">
          <svg role="group" aria-label={flowerAlt} width="126" height="126" viewBox="-54 -54 108 108">
            {detailPetals
              .filter((dp) => !dp.part || dp.part.name !== activePart?.name)
              .map((dp) => {
                const isPicked = activeSeat?.seatIndex === dp.seatIndex
                const handlePick = () => {
                  setClickedSeat({ tableId, seatIndex: dp.seatIndex })
                  if (dp.part) onSelectPart(dp.part.name)
                }
                return (
                  <path
                    key={dp.key}
                    d={dp.path}
                    className={`detail-petal${!dp.part ? ' detail-petal--empty' : ''}${isPicked ? ' detail-petal--picked' : ''}`}
                    fill={dp.color}
                    stroke={isPicked ? '#0F5132' : look.line}
                    strokeWidth={isPicked ? 2.8 : 1.3}
                    strokeLinejoin="round"
                    role="button"
                    tabIndex={0}
                    aria-label={dp.tooltip}
                    aria-pressed={isPicked}
                    onClick={handlePick}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        handlePick()
                      }
                    }}
                  >
                    <title>{dp.tooltip}</title>
                  </path>
                )
              })}
            {detailPetals
              .filter((dp) => dp.part && dp.part.name === activePart?.name)
              .map((dp) => {
                const isPicked = activeSeat?.seatIndex === dp.seatIndex
                const handlePick = () => {
                  setClickedSeat({ tableId, seatIndex: dp.seatIndex })
                  if (dp.part) onSelectPart(dp.part.name)
                }
                return (
                  <path
                    key={dp.key}
                    d={dp.path}
                    className={`detail-petal detail-petal--active${isPicked ? ' detail-petal--picked' : ''}`}
                    fill={dp.color}
                    stroke="#0F5132"
                    strokeWidth={isPicked ? 3.2 : 2.1}
                    strokeLinejoin="round"
                    role="button"
                    tabIndex={0}
                    aria-label={dp.tooltip}
                    aria-pressed={isPicked}
                    onClick={handlePick}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        handlePick()
                      }
                    }}
                  >
                    <title>{dp.tooltip}</title>
                  </path>
                )
              })}
            <path d={SCALLOP_CENTER_DETAIL} fill={look.deep} />
            <circle r="19.5" fill="#FFFEFC" />
            <text
              y="7.6"
              textAnchor="middle"
              fontFamily="Mukta, sans-serif"
              fontWeight="700"
              fontSize={tableShortId(tableId).length > 2 ? 17 : 22}
              fill="#17231E"
            >
              {tableShortId(tableId)}
            </text>
          </svg>
          {seatMarks.map((m) => (
            <svg
              key={m.key}
              aria-hidden="true"
              className="table-seat-mark"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#17231E"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ left: m.x, top: m.y }}
            >
              <path d={m.path} />
            </svg>
          ))}
        </div>

        <div className="table-hero__meta">
          <h2 className="table-hero__title">{tableLabel(tableId)}</h2>
          <span className={`warmth-tag warmth-tag--${warmth}`}>
            <svg
              aria-hidden="true"
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={tag.icon} />
            </svg>
            {tag.word}
          </span>
          <span className="table-hero__seats">
            {freeSeats === 0
              ? `Full, all ${table.seats} seats taken`
              : `${plural(taken, 'seat')} taken, ${freeSeats} free`}
          </span>
          {table.wheelchair_spots > 0 && (
            <span className="table-hero__wc">
              {occ?.wheelchairs ?? 0}/{table.wheelchair_spots} wheelchair spots used
            </span>
          )}
        </div>
      </div>

      {activeSeat ? (
        <div className={`seat-readout${activeSeat.part ? '' : ' seat-readout--empty'}`} role="status" aria-live="polite">
          <span>
            <strong>Seat {activeSeat.seatIndex + 1}</strong> ·{' '}
            {activeSeat.part ? (
              <>
                <strong>{activeSeat.part.name}</strong> ({activeSeat.seatType}
                {activeSeat.part.isPart ? `, part of ${activeSeat.part.orig}` : ''})
              </>
            ) : (
              <>Empty seat ({plural(freeSeats, 'free seat')} at {tableLabel(tableId)})</>
            )}
          </span>
          <button
            type="button"
            className="seat-readout__close"
            aria-label="Clear selected seat"
            onClick={() => setClickedSeat(null)}
          >
            ×
          </button>
        </div>
      ) : (
        <p className="seat-tip muted">Tip: Click any petal on a table to see who sits in that seat.</p>
      )}

      {seatedParts.length > 0 ? (
        <div role="group" aria-label="Families at this table" className="panel-families">
          {seatedParts.map((sp, idx) => {
            const isActive = activePart?.name === sp.name
            const tone = look.tones[idx % look.tones.length]
            const famPinned = families.find((f) => f.name === sp.orig)?.pinned_table === tableId
            return (
              <button
                key={sp.name}
                type="button"
                className={`panel-family-btn ${isActive ? 'panel-family-btn--active' : ''}`}
                aria-pressed={isActive}
                onClick={() => onSelectPart(sp.name)}
              >
                <svg aria-hidden="true" width="18" height="22" viewBox="-16 -54 32 36" style={{ flex: 'none' }}>
                  <path d={SINGLE_PETAL_PATH} fill={tone} stroke={look.line} strokeWidth="2.4" />
                </svg>
                <span className="panel-family-name">
                  {sp.name}
                  {sp.isPart && <span className="panel-family-sub"> (part of {sp.orig})</span>}
                  {famPinned && <span className="panel-family-sub"> · pinned</span>}
                </span>
                <span className="panel-family-counts">
                  {sp.wheelchairs > 0 && (
                    <span className="icon-count" title={plural(sp.wheelchairs, 'wheelchair')}>
                      <svg
                        aria-hidden="true"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d={WHEELCHAIR_ICON_PATH} />
                      </svg>
                      {sp.wheelchairs}
                    </span>
                  )}
                  {sp.elders > 0 && (
                    <span className="icon-count" title={plural(sp.elders, 'elder')}>
                      <svg
                        aria-hidden="true"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d={ELDER_ICON_PATH} />
                      </svg>
                      {sp.elders}
                    </span>
                  )}
                  <span className="guest-count">{plural(sp.size, 'guest')}</span>
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <p className="muted" style={{ margin: 0 }}>
          No families seated at this table yet.
        </p>
      )}

      {activePart && (
        <>
          <button
            type="button"
            aria-pressed={isPinned}
            className={`pin-btn ${isPinned ? 'pin-btn--pinned' : ''}`}
            onClick={() => onTogglePin(activePart.orig, tableId)}
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={PIN_ICON_PATH} />
            </svg>
            {isPinned
              ? `Unpin ${activePart.orig} from ${tableLabel(tableId)}`
              : `Pin ${activePart.orig} to ${tableLabel(tableId)}`}
          </button>

          <div className="explain-section">
            <div>
              <h3 className="explain-heading">Why here?</h3>
              <p aria-live="polite" className="explain-text">
                {whyHereText}
              </p>
            </div>

            <div>
              <div className="why-not-head">
                <label htmlFor={selectId}>Why not</label>
                <select
                  id={selectId}
                  className="why-not-select"
                  value={compareTableId}
                  onChange={(e) => onChangeCompare(e.target.value)}
                >
                  {data.sorted.map((t) => (
                    <option key={t.id} value={t.id}>
                      {tableLabel(t.id)}
                    </option>
                  ))}
                </select>
                <span aria-hidden="true">?</span>
              </div>
              <p aria-live="polite" className="explain-text">
                {whyNotText}
              </p>
            </div>
          </div>
        </>
      )}
    </MehndiFrame>
  )
}
