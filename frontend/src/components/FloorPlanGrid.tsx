import { useEffect, useMemo, useRef, useState } from 'react'
import { flaggedTables } from '../lib/explain'
import {
  badgeDisc,
  getPetals,
  HEAT_GLYPH_SMALL,
  HEAT_ICON_PATH,
  SCALLOP_CENTER_HALL,
  SINGLE_PETAL_PATH,
  tableLabel,
  tableShortId,
  WARMTH_LOOK,
  WHEELCHAIR_ICON_PATH,
  WIND_GLYPH_SMALL,
  WIND_ICON_PATH,
} from '../lib/marigold'
import { partInfo, tableOccupancy } from '../lib/parts'
import { rateTables } from '../lib/warmth'
import type { Family, FloorPlan, Plan } from '../types'

interface Props {
  plan: Plan
  families: Family[]
  floor: FloorPlan
  selectedTableId: string | null
  selectedPartName: string | null
  compareTableId: string | null
  movedTableIds?: Set<string>
  onSelectTable: (tableId: string, partName?: string) => void
}

const clampPct = (val: number) => `${Math.max(0, Math.min(100, val)).toFixed(3)}%`

export default function FloorPlanGrid({
  plan,
  families,
  floor,
  selectedTableId,
  selectedPartName,
  compareTableId,
  movedTableIds,
  onSelectTable,
}: Props) {
  const layout = useMemo(() => {
    const warmth = rateTables(floor)
    const parts = partInfo(families, floor)
    const occ = tableOccupancy(plan, parts, floor)
    const flagged = flaggedTables(plan)
    const pinnedByOrig = new Map(
      families.filter((f) => f.pinned_table).map((f) => [f.name, f.pinned_table!]),
    )

    const minRow = Math.min(...floor.tables.map((t) => t.row))
    const maxRow = Math.max(...floor.tables.map((t) => t.row))
    const minCol = Math.min(...floor.tables.map((t) => t.col))
    const maxCol = Math.max(...floor.tables.map((t) => t.col))
    const rows = Math.max(1, maxRow - minRow + 1)
    const cols = Math.max(1, maxCol - minCol + 1)

    const tables = floor.tables.map((t) => {
      const m = warmth.get(t.id) ?? 'ok'
      const look = WARMTH_LOOK[m]
      const tableOcc = occ.get(t.id)
      const seatedParts = tableOcc?.families ?? []
      const taken = tableOcc?.guests ?? 0
      const petals = getPetals(t.seats)

      let p = 0
      const seatPetals: {
        key: string
        d: string
        partName?: string
        isMine: boolean
        isEmpty: boolean
        tooltip: string
      }[] = []
      for (const part of seatedParts) {
        for (let j = 0; j < part.size && p < petals.length; j++, p++) {
          const seatType =
            j < part.wheelchairs
              ? 'wheelchair user'
              : j < part.wheelchairs + part.elders
                ? 'elder'
                : 'guest'
          const isMine = Boolean(selectedPartName && part.name === selectedPartName)
          seatPetals.push({
            key: `s-${p}`,
            d: petals[p],
            partName: part.name,
            isMine,
            isEmpty: false,
            tooltip: `${tableLabel(t.id)} · Seat ${p + 1}: ${part.name} (${seatType})`,
          })
        }
      }
      for (; p < petals.length; p++) {
        seatPetals.push({
          key: `e-${p}`,
          d: petals[p],
          isMine: false,
          isEmpty: true,
          tooltip: `${tableLabel(t.id)} · Seat ${p + 1}: Empty seat`,
        })
      }
      const isSelected = selectedTableId === t.id
      const isCompare = compareTableId === t.id && !isSelected
      const isMoved = Boolean(movedTableIds?.has(t.id))
      const hasFlag = flagged.has(t.id)
      const hasPin = seatedParts.some((sp) => pinnedByOrig.get(sp.orig) === t.id)

      const ringColor = isMoved ? '#B8324A' : isSelected || isCompare ? '#0F5132' : 'none'
      const ringDash = isCompare ? '7 6' : undefined

      const familySummary =
        seatedParts.length > 0
          ? seatedParts.map((sp) => `${sp.name} ${sp.size}`).join(', ')
          : 'empty'

      const ariaLabel = `${tableLabel(t.id)}, ${look.word.toLowerCase()}, ${taken} of ${t.seats} seats taken: ${familySummary}${
        hasFlag ? '. Has a compromise' : ''
      }${hasPin ? '. Has a pinned family' : ''}${isMoved ? '. Changed in re-plan' : ''}`

      return {
        id: t.id,
        shortId: tableShortId(t.id),
        gridCol: t.col - minCol + 1,
        gridRow: t.row - minRow + 1,
        warmth: m,
        look,
        isSelected,
        ringColor,
        ringDash,
        seatPetals,
        numY: m === 'ok' ? 7.6 : 0.6,
        warmthGlyph: m === 'warm' ? HEAT_GLYPH_SMALL : m === 'draughty' ? WIND_GLYPH_SMALL : '',
        hasFlag,
        hasPin,
        ariaLabel,
        isMoved,
        familySummary,
      }
    })

    const heaters = floor.heaters.map((h, i) => {
      const left =
        h.col < minCol
          ? '-16px'
          : h.col > maxCol
            ? 'calc(100% + 16px)'
            : clampPct(((h.col - minCol + 0.5) / cols) * 100)
      const top =
        h.row < minRow
          ? '-16px'
          : h.row > maxRow
            ? 'calc(100% + 16px)'
            : clampPct(((h.row - minRow + 0.5) / rows) * 100)
      return { key: `h-${h.row}-${h.col}-${i}`, left, top }
    })

    const doors = floor.doors.map((d, i) => {
      let side: 'bottom' | 'top' | 'right' | 'left' = 'bottom'
      if (d.row > maxRow) side = 'bottom'
      else if (d.row < minRow) side = 'top'
      else if (d.col > maxCol) side = 'right'
      else if (d.col < minCol) side = 'left'
      else {
        const dists = [
          { side: 'top' as const, dist: d.row - minRow },
          { side: 'bottom' as const, dist: maxRow - d.row },
          { side: 'left' as const, dist: d.col - minCol },
          { side: 'right' as const, dist: maxCol - d.col },
        ].sort((a, b) => a.dist - b.dist)
        side = dists[0].side
      }

      const posPct =
        side === 'bottom' || side === 'top'
          ? clampPct(((d.col - minCol + 0.5) / cols) * 100)
          : clampPct(((d.row - minRow + 0.5) / rows) * 100)

      const label =
        side === 'bottom' ? 'Main entrance' : side === 'right' ? 'Garden door' : side === 'top' ? 'North door' : 'Side door'

      return { key: `d-${d.row}-${d.col}-${i}`, side, posPct, label }
    })

    return { tables, rows, cols, heaters, doors }
  }, [plan, families, floor, selectedTableId, selectedPartName, compareTableId, movedTableIds])

  const verticalLines = Array.from({ length: Math.max(0, layout.cols - 1) }, (_, i) =>
    `${(((i + 1) / layout.cols) * 100).toFixed(3)}%`,
  )
  const horizontalLines = Array.from({ length: Math.max(0, layout.rows - 1) }, (_, i) =>
    `${(((i + 1) / layout.rows) * 100).toFixed(3)}%`,
  )

  // On narrow screens the hall is wider than the box and scrolls sideways; say so,
  // or the far tables look missing. Only shown while it actually overflows.
  const hallRef = useRef<HTMLDivElement>(null)
  const [hallOverflows, setHallOverflows] = useState(false)
  useEffect(() => {
    const el = hallRef.current
    if (!el) return
    const check = () => setHallOverflows(el.scrollWidth > el.clientWidth + 4)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [layout.cols])

  const hasTopDoor = layout.doors.some((d) => d.side === 'top')
  const showMovedLegend = Boolean(movedTableIds?.size)

  return (
    <>
      {hallOverflows && (
        <p className="hall-swipe-hint muted" aria-hidden="true">
          Swipe the hall sideways to see all {layout.tables.length} tables →
        </p>
      )}
      <div id="hall" className="hall-scroll" ref={hallRef}>
        <div className="hall-frame">
          <div
            className={`hall-stage${hasTopDoor ? ' hall-stage--offset' : ''}`}
            aria-label="Illustrative mandap stage"
          >
            <svg aria-hidden="true" viewBox="0 0 52 26" width="45" height="23">
              <path d="M2 11L26 1l24 10z" fill="#C59B27" stroke="#8C6A12" />
              <path d="M7 12v11m8-11v11m22-11v11m8-11v11M3 24h46" stroke="#8C6A12" strokeWidth="2.5" />
              <path d="M8 12q5 8 10 0m16 0q5 8 10 0" fill="none" stroke="#0F5132" strokeWidth="2" />
            </svg> Mandap / stage
          </div>
          <div className="hall-inner">
            <svg aria-hidden="true" className="hall-gridlines" stroke="#EDE6D6" strokeWidth="1">
              {verticalLines.map((x) => (
                <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="100%" />
              ))}
              {horizontalLines.map((y) => (
                <line key={`h-${y}`} x1="0" y1={y} x2="100%" y2={y} />
              ))}
            </svg>

            <div
              role="group"
              aria-label={`Hall seen from above, ${floor.tables.length} tables`}
              className="hall-tables"
              style={{
                gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
              }}
            >
              {layout.tables.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`tbl-btn${t.isMoved ? ' tbl-btn--moved' : ''}`}
                  aria-label={t.ariaLabel}
                  title={t.familySummary}
                  aria-pressed={t.isSelected}
                  onClick={() => onSelectTable(t.id)}
                  style={{ gridColumn: t.gridCol, gridRow: t.gridRow }}
                >
                  <svg aria-hidden="true" viewBox="-58 -58 116 116">
                    {t.ringColor !== 'none' && (
                      <circle
                        r="55.5"
                        fill="none"
                        stroke={t.ringColor}
                        strokeWidth="3.6"
                        strokeDasharray={t.ringDash}
                      />
                    )}
                    {t.seatPetals
                      .filter((sp) => !sp.isMine)
                      .map((sp) => (
                        <path
                          key={sp.key}
                          d={sp.d}
                          className={`hall-petal${sp.isEmpty ? ' hall-petal--empty' : ''}`}
                          fill={sp.isEmpty ? '#FFFEFC' : t.look.fill}
                          stroke={t.look.line}
                          strokeWidth={sp.isEmpty ? 1.8 : 1.5}
                          onClick={
                            sp.partName
                              ? (e) => {
                                  e.stopPropagation()
                                  onSelectTable(t.id, sp.partName)
                                }
                              : undefined
                          }
                        >
                          <title>{sp.tooltip}</title>
                        </path>
                      ))}
                    {t.seatPetals
                      .filter((sp) => sp.isMine)
                      .map((sp) => (
                        <path
                          key={sp.key}
                          d={sp.d}
                          className="hall-petal hall-petal--mine"
                          fill={t.look.fill}
                          stroke="#0F5132"
                          strokeWidth="3.4"
                          strokeLinejoin="round"
                          onClick={(e) => {
                            e.stopPropagation()
                            onSelectTable(t.id, sp.partName)
                          }}
                        >
                          <title>{sp.tooltip}</title>
                        </path>
                      ))}
                    <path d={SCALLOP_CENTER_HALL} fill={t.look.deep} />
                    <circle r="22.5" fill="#FFFEFC" />
                    <text
                      y={t.numY}
                      textAnchor="middle"
                      fontFamily="Mukta, sans-serif"
                      fontWeight="700"
                      fontSize={t.shortId.length > 2 ? 17 : 22}
                      fill="#17231E"
                    >
                      {t.shortId}
                    </text>
                    {t.warmthGlyph && (
                      <path
                        d={t.warmthGlyph}
                        fill="none"
                        stroke="#17231E"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                      />
                    )}
                    {t.hasFlag && (
                      <>
                        <path d={badgeDisc(46, -46)} fill="#B8324A" />
                        <path
                          d="M46 -51.5V-45M46 -40.6V-40.5"
                          fill="none"
                          stroke="#FBF9F4"
                          strokeWidth="2.6"
                          strokeLinecap="round"
                        />
                      </>
                    )}
                    {t.hasPin && (
                      <>
                        <path d={badgeDisc(-46, -46)} fill="#0F5132" />
                        <path
                          d="M-49 -52h6l-1 5 2.6 3h-9.2l2.6-3zM-46 -44v5"
                          fill="#FBF9F4"
                          stroke="#FBF9F4"
                          strokeWidth="1.4"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />
                      </>
                    )}
                  </svg>
                </button>
              ))}
            </div>

            {layout.heaters.map((h) => (
              <span
                key={h.key}
                role="img"
                aria-label="Heater"
                className="heater-marker"
                style={{ left: h.left, top: h.top }}
              >
                <span aria-hidden="true" className="heater-badge">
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
                    <path d={HEAT_ICON_PATH} />
                  </svg>
                </span>
              </span>
            ))}
          </div>

          {layout.doors.map((d) => {
            if (d.side === 'bottom' || d.side === 'top') {
              return (
                <div
                  key={d.key}
                  className={`door-marker door-marker--${d.side}`}
                  style={{ left: d.posPct }}
                >
                  <span className="door-label">{d.label}</span>
                  <svg
                    aria-hidden="true"
                    width="120"
                    height="36"
                    viewBox="0 0 120 50"
                    style={d.side === 'top' ? { transform: 'scaleY(-1)' } : undefined}
                  >
                    <rect x="8" y="44" width="104" height="6" fill="#FBF9F4" />
                    <path
                      d="M8 46V4A46 46 0 0 1 58 46M112 46V4A46 46 0 0 0 62 46"
                      fill="none"
                      stroke="#C5AD6D"
                      strokeWidth="1.2"
                      strokeDasharray="3 3"
                    />
                    <path d="M8 48V4M112 48V4" stroke="#8C6A12" strokeWidth="4" />
                  </svg>
                </div>
              )
            }
            return (
              <div
                key={d.key}
                className={`door-marker door-marker--${d.side}`}
                style={{ top: d.posPct }}
              >
                <span className="door-label door-label--vertical">{d.label}</span>
                <svg aria-hidden="true" width="8" height="84" viewBox="0 0 8 84">
                  <rect x={d.side === 'right' ? 2 : 0} width="6" height="84" fill="#FBF9F4" />
                  <path d="M0 2H8M0 82H8" stroke="#8C6A12" strokeWidth="4" />
                </svg>
              </div>
            )
          })}
        </div>
      </div>

      <div className="hall-legend" aria-label="Hall legend">
        <p className="hall-legend__tagline">Each flower is a table. Each petal is a seat.</p>
        <div className="hall-legend__items">
          <span className="legend-item">
            <svg aria-hidden="true" width="17" height="20" viewBox="-16 -54 32 36">
              <path d={SINGLE_PETAL_PATH} fill="#D99B1C" stroke="#9A6B0A" strokeWidth="2.6" />
            </svg>
            Guest
          </span>
          <span className="legend-item">
            <svg aria-hidden="true" width="17" height="20" viewBox="-16 -54 32 36">
              <path d={SINGLE_PETAL_PATH} fill="#FFFEFC" stroke="#7D7864" strokeWidth="2.6" />
            </svg>
            Empty seat
          </span>
          <span className="legend-item">
            <span className="legend-circle legend-circle--warm">
              <svg
                aria-hidden="true"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={HEAT_ICON_PATH} />
              </svg>
            </span>
            Warm table
          </span>
          <span className="legend-item">
            <span className="legend-circle legend-circle--ok" />
            OK table
          </span>
          <span className="legend-item">
            <span className="legend-circle legend-circle--draughty">
              <svg
                aria-hidden="true"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={WIND_ICON_PATH} />
              </svg>
            </span>
            Draughty table
          </span>
          <span className="legend-item">
            <span aria-hidden="true" className="heater-badge" style={{ width: 24, height: 24 }}>
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={HEAT_ICON_PATH} />
              </svg>
            </span>
            Heater
          </span>
          <span className="legend-item">
            <svg
              aria-hidden="true"
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={WHEELCHAIR_ICON_PATH} />
            </svg>
            Wheelchair spot
          </span>
          <span className="legend-item"><span className="legend-warning">!</span> Seating wish or rule compromise</span>
          {showMovedLegend && (
            <span className="legend-item">
              <span className="legend-circle legend-circle--moved" />
              Moved table
            </span>
          )}
        </div>
      </div>
    </>
  )
}
