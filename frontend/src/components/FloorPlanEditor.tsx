import { useMemo, useState, type DragEvent } from 'react'
import {
  addDoorAt,
  addHeaterAt,
  addTableAt,
  createIntimateHall,
  createStarterHall,
  describeCell,
  findFirstEmptyInteriorCell,
  findFirstEmptyWallCell,
  getEditorBounds,
  isInteriorCell,
  isWallCell,
  MAX_COLS,
  MAX_ROWS,
  MAX_SEATS,
  MAX_TABLES,
  MIN_COLS,
  MIN_ROWS,
  MIN_SEATS,
  moveDoorTo,
  moveHeaterTo,
  moveTableTo,
  removeDoor,
  removeHeater,
  removeTable,
  resizeFloorGrid,
  summarizeFloor,
  updateTable,
} from '../lib/floorEditor'
import {
  getPetals,
  HEAT_GLYPH_SMALL,
  HEAT_ICON_PATH,
  SCALLOP_CENTER_HALL,
  SINGLE_PETAL_PATH,
  tableLabel,
  tableShortId,
  WARMTH_LOOK,
  WARMTH_TAG,
  WHEELCHAIR_ICON_PATH,
  WIND_GLYPH_SMALL,
  WIND_ICON_PATH,
} from '../lib/marigold'
import { rateTables } from '../lib/warmth'
import type { FloorPlan, Table } from '../types'
import MehndiFrame from './MehndiFrame'

type SelectedItem =
  | { kind: 'table'; id: string }
  | { kind: 'heater'; index: number }
  | { kind: 'door'; index: number }
  | null

type DragPayload =
  | { kind: 'table'; id: string }
  | { kind: 'heater'; index: number }
  | { kind: 'door'; index: number }
  | { kind: 'new-table' }
  | { kind: 'new-heater' }
  | { kind: 'new-door' }

interface Props {
  floor: FloorPlan
  defaultFloor: FloorPlan | null
  guestCount?: number
  wheelchairCount?: number
  onChange: (next: FloorPlan) => void
  onResetToSample?: () => void
}

const DOOR_ICON_PATH = 'M5 21V4a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v17M3 21h18M14 12.5h.01'

export default function FloorPlanEditor({
  floor,
  defaultFloor,
  guestCount = 0,
  wheelchairCount = 0,
  onChange,
  onResetToSample,
}: Props) {
  const initialBounds = getEditorBounds(floor, 6, 7)
  const [gridRows, setGridRows] = useState(initialBounds.rows)
  const [gridCols, setGridCols] = useState(initialBounds.cols)
  const [selected, setSelected] = useState<SelectedItem>(
    floor.tables[0] ? { kind: 'table', id: floor.tables[0].id } : null,
  )
  const [dragging, setDragging] = useState<DragPayload | null>(null)
  const [placing, setPlacing] = useState<DragPayload | null>(null)
  const [hoverCell, setHoverCell] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Always keep visible bounds big enough to hold every item on the floor.
  const bounds = useMemo(
    () => getEditorBounds(floor, gridRows, gridCols),
    [floor, gridRows, gridCols],
  )
  const rows = bounds.rows
  const cols = bounds.cols

  const warmth = useMemo(() => rateTables(floor), [floor])
  const summary = useMemo(() => summarizeFloor(floor), [floor])

  const cellMaps = useMemo(() => {
    const tablesByCell = new Map<string, Table>()
    for (const t of floor.tables) tablesByCell.set(`${t.row},${t.col}`, t)

    const heatersByCell = new Map<string, number>()
    floor.heaters.forEach((h, i) => heatersByCell.set(`${h.row},${h.col}`, i))

    const doorsByCell = new Map<string, number>()
    floor.doors.forEach((d, i) => doorsByCell.set(`${d.row},${d.col}`, i))

    return { tablesByCell, heatersByCell, doorsByCell }
  }, [floor])

  // Keep selection valid after removals or preset resets.
  const activeSelection: SelectedItem = useMemo(() => {
    if (!selected) return null
    if (selected.kind === 'table') {
      return floor.tables.some((t) => t.id === selected.id) ? selected : null
    }
    if (selected.kind === 'heater') {
      return selected.index < floor.heaters.length ? selected : null
    }
    return selected.index < floor.doors.length ? selected : null
  }, [selected, floor])

  const activeItem = dragging ?? placing

  const canDropAt = (payload: DragPayload | null, r: number, c: number): boolean => {
    if (!payload) return false
    const key = `${r},${c}`
    const hasTable = cellMaps.tablesByCell.has(key)
    const hasHeater = cellMaps.heatersByCell.has(key)
    const hasDoor = cellMaps.doorsByCell.has(key)
    const interior = isInteriorCell(r, c, rows, cols)
    const wall = isWallCell(r, c, rows, cols)

    switch (payload.kind) {
      case 'table':
        return interior
      case 'new-table':
        return interior && !hasTable && !hasHeater && !hasDoor && floor.tables.length < MAX_TABLES
      case 'heater':
        return (wall || interior) && !hasTable && !hasDoor && !hasHeater
      case 'new-heater':
        return (wall || interior) && !hasTable && !hasDoor && !hasHeater
      case 'door':
      case 'new-door':
        return wall && !hasHeater && !hasDoor
    }
  }

  const commitDrop = (payload: DragPayload, r: number, c: number) => {
    setNotice(null)
    if (payload.kind === 'table') {
      if (!isInteriorCell(r, c, rows, cols)) return
      onChange(moveTableTo(floor, payload.id, r, c))
      setSelected({ kind: 'table', id: payload.id })
      return
    }
    if (payload.kind === 'new-table') {
      const res = addTableAt(floor, r, c, 10, 0)
      if (!res) {
        setNotice(
          floor.tables.length >= MAX_TABLES
            ? `Limit reached: at most ${MAX_TABLES} tables allowed.`
            : 'Drop new tables onto an empty floor cell.',
        )
        return
      }
      onChange(res.floor)
      setSelected({ kind: 'table', id: res.tableId })
      return
    }
    if (payload.kind === 'heater') {
      if (!canDropAt(payload, r, c)) return
      onChange(moveHeaterTo(floor, payload.index, r, c))
      setSelected({ kind: 'heater', index: payload.index })
      return
    }
    if (payload.kind === 'new-heater') {
      const res = addHeaterAt(floor, r, c)
      if (!res) return
      onChange(res.floor)
      setSelected({ kind: 'heater', index: res.index })
      return
    }
    if (payload.kind === 'door') {
      if (!canDropAt(payload, r, c)) return
      onChange(moveDoorTo(floor, payload.index, r, c, rows, cols))
      setSelected({ kind: 'door', index: payload.index })
      return
    }
    if (payload.kind === 'new-door') {
      const res = addDoorAt(floor, r, c, rows, cols)
      if (!res) return
      onChange(res.floor)
      setSelected({ kind: 'door', index: res.index })
    }
  }

  const startDrag = (e: DragEvent, payload: DragPayload) => {
    setDragging(payload)
    setPlacing(null)
    setNotice(null)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', JSON.stringify(payload))
  }

  const endDrag = () => {
    setDragging(null)
    setHoverCell(null)
  }

  const handleCellDrop = (e: DragEvent, r: number, c: number) => {
    e.preventDefault()
    let payload = dragging
    if (!payload) {
      try {
        payload = JSON.parse(e.dataTransfer.getData('text/plain')) as DragPayload
      } catch {
        payload = null
      }
    }
    if (payload && canDropAt(payload, r, c)) {
      commitDrop(payload, r, c)
    }
    setDragging(null)
    setHoverCell(null)
  }

  const handleQuickAddTable = () => {
    setNotice(null)
    if (floor.tables.length >= MAX_TABLES) {
      setNotice(`Limit reached: at most ${MAX_TABLES} tables allowed.`)
      return
    }
    const empty = findFirstEmptyInteriorCell(floor, rows, cols)
    if (!empty) {
      setNotice('Hall grid is full — increase rows or columns first to add more tables.')
      return
    }
    const res = addTableAt(floor, empty.row, empty.col, 10, 0)
    if (res) {
      onChange(res.floor)
      setSelected({ kind: 'table', id: res.tableId })
      setPlacing(null)
    }
  }

  const handleQuickAddHeater = () => {
    setNotice(null)
    const wallSpot = findFirstEmptyWallCell(floor, rows, cols, 'top-left')
    const spot = wallSpot ?? findFirstEmptyInteriorCell(floor, rows, cols)
    if (!spot) {
      setNotice('No open wall or floor cell available for another heater.')
      return
    }
    const res = addHeaterAt(floor, spot.row, spot.col)
    if (res) {
      onChange(res.floor)
      setSelected({ kind: 'heater', index: res.index })
      setPlacing(null)
    }
  }

  const handleQuickAddDoor = () => {
    setNotice(null)
    const wallSpot = findFirstEmptyWallCell(floor, rows, cols, 'bottom-right')
    if (!wallSpot) {
      setNotice('No open wall slot available for another door.')
      return
    }
    const res = addDoorAt(floor, wallSpot.row, wallSpot.col, rows, cols)
    if (res) {
      onChange(res.floor)
      setSelected({ kind: 'door', index: res.index })
      setPlacing(null)
    }
  }

  const handleResize = (nextRows: number, nextCols: number) => {
    setNotice(null)
    const res = resizeFloorGrid(floor, rows, cols, nextRows, nextCols)
    if (!res.ok) {
      setNotice(res.reason)
      return
    }
    setGridRows(res.rows)
    setGridCols(res.cols)
    onChange(res.floor)
  }

  const applyPreset = (next: FloorPlan, presetRows: number, presetCols: number) => {
    setNotice(null)
    setPlacing(null)
    setGridRows(presetRows)
    setGridCols(presetCols)
    onChange(next)
    setSelected(next.tables[0] ? { kind: 'table', id: next.tables[0].id } : null)
  }

  const selectedTable =
    activeSelection?.kind === 'table'
      ? floor.tables.find((t) => t.id === activeSelection.id) ?? null
      : null
  const selectedHeater =
    activeSelection?.kind === 'heater' ? floor.heaters[activeSelection.index] ?? null : null
  const selectedDoor =
    activeSelection?.kind === 'door' ? floor.doors[activeSelection.index] ?? null : null

  const seatsShort = guestCount > 0 && summary.seats < guestCount ? guestCount - summary.seats : 0
  const wcShort =
    wheelchairCount > 0 && summary.wheelchairSpots < wheelchairCount
      ? wheelchairCount - summary.wheelchairSpots
      : 0

  const totalGridRows = rows + 2
  const totalGridCols = cols + 2

  return (
    <div className="floor-editor">
      <div className="editor-toolbar">
        <div className="editor-palette" role="group" aria-label="Drag or click to add items">
          <button
            type="button"
            className="palette-chip palette-chip--table"
            draggable={floor.tables.length < MAX_TABLES}
            disabled={floor.tables.length >= MAX_TABLES}
            onDragStart={(e) => startDrag(e, { kind: 'new-table' })}
            onDragEnd={endDrag}
            onClick={handleQuickAddTable}
            title="Drag onto an empty hall cell, or click to add a table"
          >
            <svg aria-hidden="true" width="16" height="19" viewBox="-16 -54 32 36">
              <path d={SINGLE_PETAL_PATH} fill="#D99B1C" stroke="#9A6B0A" strokeWidth="2.8" />
            </svg>
            + Table
          </button>

          <button
            type="button"
            className="palette-chip palette-chip--heater"
            draggable
            onDragStart={(e) => startDrag(e, { kind: 'new-heater' })}
            onDragEnd={endDrag}
            onClick={handleQuickAddHeater}
            title="Drag onto any wall or empty hall cell, or click to add a heater"
          >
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
            + Heater
          </button>

          <button
            type="button"
            className="palette-chip palette-chip--door"
            draggable
            onDragStart={(e) => startDrag(e, { kind: 'new-door' })}
            onDragEnd={endDrag}
            onClick={handleQuickAddDoor}
            title="Drag onto any wall cell, or click to add a door"
          >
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
              <path d={DOOR_ICON_PATH} />
            </svg>
            + Door
          </button>
        </div>

        <div className="editor-size-group" aria-label="Hall grid size">
          <div className="stepper">
            <span className="stepper__label">Rows</span>
            <button
              type="button"
              className="stepper__btn"
              aria-label="Remove one row"
              disabled={rows <= MIN_ROWS}
              onClick={() => handleResize(rows - 1, cols)}
            >
              −
            </button>
            <span className="stepper__val">{rows}</span>
            <button
              type="button"
              className="stepper__btn"
              aria-label="Add one row"
              disabled={rows >= MAX_ROWS}
              onClick={() => handleResize(rows + 1, cols)}
            >
              +
            </button>
          </div>
          <div className="stepper">
            <span className="stepper__label">Cols</span>
            <button
              type="button"
              className="stepper__btn"
              aria-label="Remove one column"
              disabled={cols <= MIN_COLS}
              onClick={() => handleResize(rows, cols - 1)}
            >
              −
            </button>
            <span className="stepper__val">{cols}</span>
            <button
              type="button"
              className="stepper__btn"
              aria-label="Add one column"
              disabled={cols >= MAX_COLS}
              onClick={() => handleResize(rows, cols + 1)}
            >
              +
            </button>
          </div>
        </div>

        <div className="editor-presets" role="group" aria-label="Hall layout presets">
          {defaultFloor && (
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => {
                if (onResetToSample) {
                  onResetToSample()
                  const b = getEditorBounds(defaultFloor, 6, 7)
                  setGridRows(b.rows)
                  setGridCols(b.cols)
                  setPlacing(null)
                  setNotice(null)
                } else {
                  const b = getEditorBounds(defaultFloor, 6, 7)
                  applyPreset(defaultFloor, b.rows, b.cols)
                }
              }}
            >
              Sample hall (42)
            </button>
          )}
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => applyPreset(createIntimateHall(), 3, 4)}
          >
            Intimate (12)
          </button>
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => applyPreset(createStarterHall(), 4, 5)}
          >
            Starter (6)
          </button>
        </div>
      </div>

      <div className="editor-summary-strip" aria-live="polite">
        <span className="stat-chip">
          <strong>
            {summary.tables}/{MAX_TABLES}
          </strong>{' '}
          tables
        </span>
        <span className={`stat-chip ${seatsShort > 0 ? 'stat-chip--warn' : ''}`}>
          <strong>{summary.seats}</strong> seats
          {guestCount > 0 && (
            <span className="muted">
              {seatsShort > 0 ? `(${seatsShort} short for ${guestCount} guests)` : `(fits ${guestCount} guests)`}
            </span>
          )}
        </span>
        <span className={`stat-chip ${wcShort > 0 ? 'stat-chip--warn' : ''}`}>
          <strong>{summary.wheelchairSpots}</strong> wheelchair spots
          {wcShort > 0 && <span className="muted">({wcShort} short)</span>}
        </span>
        <span className="editor-warmth-pills">
          <span className="warmth-tag warmth-tag--warm">{summary.warm} warm</span>
          <span className="warmth-tag warmth-tag--ok">{summary.ok} OK</span>
          <span className="warmth-tag warmth-tag--draughty">{summary.draughty} draughty</span>
        </span>
      </div>

      {placing && (
        <div className="banner banner--info banner-row" role="status">
          <span>
            <strong>Move mode:</strong> Tap any highlighted cell to place{' '}
            {placing.kind === 'table'
              ? tableLabel(placing.id)
              : placing.kind === 'heater'
                ? 'this heater'
                : 'this door'}
            .
          </span>
          <button type="button" className="btn btn--sm" onClick={() => setPlacing(null)}>
            Cancel
          </button>
        </div>
      )}

      {notice && (
        <div className="banner banner--error banner-row" role="alert">
          <span>{notice}</span>
          <button type="button" className="btn btn--sm" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="editor-workspace">
        <div className="editor-canvas-col">
          <p className="editor-hint muted">
            Drag tables, heaters, or doors directly on the hall blueprint (warmth updates live). Drop a table onto
            another table to swap them.
          </p>

          <div className="editor-scroll">
            <div
              className="editor-grid"
              role="grid"
              aria-label="Editable wedding hall blueprint"
              style={{
                gridTemplateColumns: `54px repeat(${cols}, minmax(66px, 1fr)) 54px`,
                gridTemplateRows: `46px repeat(${rows}, minmax(66px, 1fr)) 46px`,
              }}
            >
              {Array.from({ length: totalGridRows }, (_, r) =>
                Array.from({ length: totalGridCols }, (_, c) => {
                  const key = `${r},${c}`
                  const wall = isWallCell(r, c, rows, cols)
                  const interior = isInteriorCell(r, c, rows, cols)

                  if (!wall && !interior) {
                    return <div key={key} className="editor-corner" aria-hidden="true" />
                  }

                  const table = cellMaps.tablesByCell.get(key)
                  const heaterIdx = cellMaps.heatersByCell.get(key)
                  const doorIdx = cellMaps.doorsByCell.get(key)
                  const dropReady = canDropAt(activeItem, r, c)
                  const isOver = hoverCell === key && dropReady

                  const cellClasses = [
                    'editor-cell',
                    wall ? 'editor-cell--wall' : 'editor-cell--floor',
                    r === 0 ? 'editor-cell--wall-top' : '',
                    r === rows + 1 ? 'editor-cell--wall-bottom' : '',
                    c === 0 ? 'editor-cell--wall-left' : '',
                    c === cols + 1 ? 'editor-cell--wall-right' : '',
                    dropReady ? 'editor-cell--drop-ready' : '',
                    isOver ? 'editor-cell--drop-over' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')

                  const handleClickEmpty = () => {
                    if (placing && canDropAt(placing, r, c)) {
                      commitDrop(placing, r, c)
                      setPlacing(null)
                    }
                  }

                  return (
                    <div
                      key={key}
                      className={cellClasses}
                      onDragOver={(e) => {
                        if (canDropAt(dragging, r, c)) {
                          e.preventDefault()
                          e.dataTransfer.dropEffect = 'move'
                          if (hoverCell !== key) setHoverCell(key)
                        }
                      }}
                      onDragLeave={() => {
                        if (hoverCell === key) setHoverCell(null)
                      }}
                      onDrop={(e) => handleCellDrop(e, r, c)}
                      onClick={!table && heaterIdx === undefined && doorIdx === undefined ? handleClickEmpty : undefined}
                    >
                      {table &&
                        (() => {
                          const w = warmth.get(table.id) ?? 'ok'
                          const look = WARMTH_LOOK[w]
                          const petals = getPetals(table.seats).join('')
                          const short = tableShortId(table.id)
                          const isSel = activeSelection?.kind === 'table' && activeSelection.id === table.id
                          const glyph = w === 'warm' ? HEAT_GLYPH_SMALL : w === 'draughty' ? WIND_GLYPH_SMALL : ''
                          return (
                            <button
                              type="button"
                              draggable
                              className={`editor-table-btn ${isSel ? 'editor-table-btn--selected' : ''}`}
                              aria-label={`${tableLabel(table.id)}, ${look.word.toLowerCase()}, ${table.seats} seats, ${table.wheelchair_spots} wheelchair spots, row ${table.row} column ${table.col}`}
                              aria-pressed={isSel}
                              onDragStart={(e) => startDrag(e, { kind: 'table', id: table.id })}
                              onDragEnd={endDrag}
                              onClick={(e) => {
                                e.stopPropagation()
                                if (placing?.kind === 'table' && placing.id !== table.id) {
                                  commitDrop(placing, r, c)
                                  setPlacing(null)
                                  return
                                }
                                setPlacing(null)
                                setSelected({ kind: 'table', id: table.id })
                              }}
                            >
                              <svg aria-hidden="true" viewBox="-58 -58 116 116">
                                {isSel && (
                                  <circle r="55.5" fill="none" stroke="#0F5132" strokeWidth="4" />
                                )}
                                <path d={petals} fill={look.fill} stroke={look.line} strokeWidth="1.6" />
                                <path d={SCALLOP_CENTER_HALL} fill={look.deep} />
                                <circle r="22.5" fill="#FFFEFC" />
                                <text
                                  y={w === 'ok' ? 7.6 : 0.6}
                                  textAnchor="middle"
                                  fontFamily="Mukta, sans-serif"
                                  fontWeight="700"
                                  fontSize={short.length > 2 ? 17 : 22}
                                  fill="#17231E"
                                >
                                  {short}
                                </text>
                                {glyph && (
                                  <path
                                    d={glyph}
                                    fill="none"
                                    stroke="#17231E"
                                    strokeWidth="1.9"
                                    strokeLinecap="round"
                                  />
                                )}
                                {table.wheelchair_spots > 0 && (
                                  <g transform="translate(38 38)">
                                    <circle r="13" fill="#1F6B53" stroke="#FFFEFC" strokeWidth="2.2" />
                                    <text
                                      y="4.5"
                                      textAnchor="middle"
                                      fontFamily="Mukta, sans-serif"
                                      fontWeight="700"
                                      fontSize="12"
                                      fill="#FBF9F4"
                                    >
                                      W{table.wheelchair_spots}
                                    </text>
                                  </g>
                                )}
                              </svg>
                            </button>
                          )
                        })()}

                      {heaterIdx !== undefined && (
                        <button
                          type="button"
                          draggable
                          className={`editor-fixture editor-fixture--heater ${
                            activeSelection?.kind === 'heater' && activeSelection.index === heaterIdx
                              ? 'editor-fixture--selected'
                              : ''
                          }`}
                          aria-label={`Heater at ${describeCell(r, c, rows, cols)}`}
                          onDragStart={(e) => startDrag(e, { kind: 'heater', index: heaterIdx })}
                          onDragEnd={endDrag}
                          onClick={(e) => {
                            e.stopPropagation()
                            setPlacing(null)
                            setSelected({ kind: 'heater', index: heaterIdx })
                          }}
                          title="Drag to move heater"
                        >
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
                            <path d={HEAT_ICON_PATH} />
                          </svg>
                        </button>
                      )}

                      {doorIdx !== undefined && (
                        <button
                          type="button"
                          draggable
                          className={`editor-fixture editor-fixture--door ${
                            activeSelection?.kind === 'door' && activeSelection.index === doorIdx
                              ? 'editor-fixture--selected'
                              : ''
                          }`}
                          aria-label={`Door at ${describeCell(r, c, rows, cols)}`}
                          onDragStart={(e) => startDrag(e, { kind: 'door', index: doorIdx })}
                          onDragEnd={endDrag}
                          onClick={(e) => {
                            e.stopPropagation()
                            setPlacing(null)
                            setSelected({ kind: 'door', index: doorIdx })
                          }}
                          title="Drag along any wall to move door"
                        >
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
                            <path d={DOOR_ICON_PATH} />
                          </svg>
                          <span className="editor-fixture__txt">Door</span>
                        </button>
                      )}

                      {!table && heaterIdx === undefined && doorIdx === undefined && (
                        <span className="editor-empty-hint" aria-hidden="true">
                          {dropReady ? 'Drop' : wall ? '' : ''}
                        </span>
                      )}
                    </div>
                  )
                }),
              )}
            </div>
          </div>

          <div className="hall-legend" aria-label="Editor legend">
            <div className="hall-legend__items">
              <span className="legend-item">
                <span className="legend-circle legend-circle--warm">
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path d={HEAT_ICON_PATH} />
                  </svg>
                </span>
                Warm (heater ≤ 2 cells)
              </span>
              <span className="legend-item">
                <span className="legend-circle legend-circle--ok" />
                OK
              </span>
              <span className="legend-item">
                <span className="legend-circle legend-circle--draughty">
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path d={WIND_ICON_PATH} />
                  </svg>
                </span>
                Draughty (door ≤ 2 cells)
              </span>
              <span className="legend-item">
                <span className="editor-wc-dot">W2</span>
                Wheelchair spots
              </span>
            </div>
          </div>
        </div>

        <aside className="editor-inspector-col" aria-label="Selected hall item">
          <MehndiFrame className="editor-inspector-card">
            {selectedTable &&
              (() => {
                const w = warmth.get(selectedTable.id) ?? 'ok'
                const tag = WARMTH_TAG[w]
                const isMovingThis = placing?.kind === 'table' && placing.id === selectedTable.id
                return (
                  <div className="inspector-body">
                    <div className="inspector-head">
                      <h3 className="display-h2">{tableLabel(selectedTable.id)}</h3>
                      <span className={`warmth-tag warmth-tag--${w}`}>
                        <svg
                          aria-hidden="true"
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d={tag.icon} />
                        </svg>
                        {tag.word}
                      </span>
                    </div>

                    <p className="muted inspector-pos">
                      Position: Row {selectedTable.row}, Col {selectedTable.col}
                    </p>

                    <div className="inspector-control">
                      <label htmlFor="editor-seats">Seats at this table</label>
                      <div className="stepper stepper--lg">
                        <button
                          type="button"
                          className="stepper__btn"
                          disabled={selectedTable.seats <= MIN_SEATS}
                          onClick={() =>
                            onChange(updateTable(floor, selectedTable.id, { seats: selectedTable.seats - 1 }))
                          }
                        >
                          −
                        </button>
                        <input
                          id="editor-seats"
                          type="number"
                          min={MIN_SEATS}
                          max={MAX_SEATS}
                          value={selectedTable.seats}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10)
                            if (!Number.isNaN(val)) {
                              onChange(updateTable(floor, selectedTable.id, { seats: val }))
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="stepper__btn"
                          disabled={selectedTable.seats >= MAX_SEATS}
                          onClick={() =>
                            onChange(updateTable(floor, selectedTable.id, { seats: selectedTable.seats + 1 }))
                          }
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="inspector-control">
                      <label htmlFor="editor-wc" className="inspector-label-icon">
                        <svg
                          aria-hidden="true"
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d={WHEELCHAIR_ICON_PATH} />
                        </svg>
                        Wheelchair spots
                      </label>
                      <div className="stepper stepper--lg">
                        <button
                          type="button"
                          className="stepper__btn"
                          disabled={selectedTable.wheelchair_spots <= 0}
                          onClick={() =>
                            onChange(
                              updateTable(floor, selectedTable.id, {
                                wheelchair_spots: selectedTable.wheelchair_spots - 1,
                              }),
                            )
                          }
                        >
                          −
                        </button>
                        <input
                          id="editor-wc"
                          type="number"
                          min={0}
                          max={selectedTable.seats}
                          value={selectedTable.wheelchair_spots}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10)
                            if (!Number.isNaN(val)) {
                              onChange(updateTable(floor, selectedTable.id, { wheelchair_spots: val }))
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="stepper__btn"
                          disabled={selectedTable.wheelchair_spots >= selectedTable.seats}
                          onClick={() =>
                            onChange(
                              updateTable(floor, selectedTable.id, {
                                wheelchair_spots: selectedTable.wheelchair_spots + 1,
                              }),
                            )
                          }
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="inspector-actions">
                      <button
                        type="button"
                        className={`btn btn--sm ${isMovingThis ? 'btn--maroon' : 'btn--outline-maroon'}`}
                        onClick={() =>
                          setPlacing(isMovingThis ? null : { kind: 'table', id: selectedTable.id })
                        }
                      >
                        {isMovingThis ? 'Tap a cell to move…' : 'Move (tap cell)'}
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm"
                        disabled={floor.tables.length <= 1}
                        onClick={() => {
                          const next = removeTable(floor, selectedTable.id)
                          onChange(next)
                          setSelected(next.tables[0] ? { kind: 'table', id: next.tables[0].id } : null)
                          setPlacing(null)
                        }}
                      >
                        Remove table
                      </button>
                    </div>
                  </div>
                )
              })()}

            {selectedHeater && activeSelection?.kind === 'heater' && (
              <div className="inspector-body">
                <h3 className="display-h2">Heater</h3>
                <p className="muted inspector-pos">
                  {describeCell(selectedHeater.row, selectedHeater.col, rows, cols)}
                </p>
                <p className="explain-text">
                  Makes every table within 2 cells <strong>Warm</strong> (unless a door is also within 2 cells). Drag
                  it onto any wall or empty floor spot.
                </p>
                <div className="inspector-actions">
                  <button
                    type="button"
                    className={`btn btn--sm ${
                      placing?.kind === 'heater' && placing.index === activeSelection.index
                        ? 'btn--maroon'
                        : 'btn--outline-maroon'
                    }`}
                    onClick={() =>
                      setPlacing(
                        placing?.kind === 'heater' && placing.index === activeSelection.index
                          ? null
                          : { kind: 'heater', index: activeSelection.index },
                      )
                    }
                  >
                    Move (tap cell)
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => {
                      onChange(removeHeater(floor, activeSelection.index))
                      setSelected(null)
                      setPlacing(null)
                    }}
                  >
                    Remove heater
                  </button>
                </div>
              </div>
            )}

            {selectedDoor && activeSelection?.kind === 'door' && (
              <div className="inspector-body">
                <h3 className="display-h2">Door</h3>
                <p className="muted inspector-pos">
                  {describeCell(selectedDoor.row, selectedDoor.col, rows, cols)}
                </p>
                <p className="explain-text">
                  Makes every table within 2 cells <strong>Draughty</strong> unless a heater offsets it. Drag doors
                  anywhere along the four walls.
                </p>
                <div className="inspector-actions">
                  <button
                    type="button"
                    className={`btn btn--sm ${
                      placing?.kind === 'door' && placing.index === activeSelection.index
                        ? 'btn--maroon'
                        : 'btn--outline-maroon'
                    }`}
                    onClick={() =>
                      setPlacing(
                        placing?.kind === 'door' && placing.index === activeSelection.index
                          ? null
                          : { kind: 'door', index: activeSelection.index },
                      )
                    }
                  >
                    Move (tap wall)
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => {
                      onChange(removeDoor(floor, activeSelection.index))
                      setSelected(null)
                      setPlacing(null)
                    }}
                  >
                    Remove door
                  </button>
                </div>
              </div>
            )}

            {!selectedTable && !selectedHeater && !selectedDoor && (
              <div className="inspector-body">
                <h3 className="display-h2">Customise hall</h3>
                <p className="explain-text">
                  Click any marigold table, heater, or door to edit seats, wheelchair spots, or remove it.
                </p>
                <p className="explain-text muted">
                  Drag items around the blueprint — warmth colours recalculate immediately using the exact same rules
                  as the solver.
                </p>
              </div>
            )}
          </MehndiFrame>
        </aside>
      </div>
    </div>
  )
}
