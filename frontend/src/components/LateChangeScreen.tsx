import { useMemo, useState } from 'react'
import { MAX_FAMILIES, MAX_GUESTS } from '../lib/csv'
import { CHECK_ICON_PATH, plural, sortTables, tableLabel } from '../lib/marigold'
import { movedGuests, partInfo, seatedGuests, tableOccupancy, totalGuests } from '../lib/parts'
import type { SolveErrorInfo } from '../lib/solve'
import { rateTables, type Warmth } from '../lib/warmth'
import type { Family, FloorPlan, Plan } from '../types'
import FloorPlanGrid from './FloorPlanGrid'
import MehndiFrame from './MehndiFrame'
import PlanIssues from './PlanIssues'
import TablePanel from './TablePanel'
import PlanningAction from './PlanningAction'
import { FreshComparison, type ChaosResult } from './PeaceVisuals'

type ChangeMode = 'add' | 'cancel' | 'resize'

export interface LateChangeRecord {
  id: string
  kind: ChangeMode
  familyName: string
  summary: string
}

interface QueuedChange {
  record: LateChangeRecord
  apply: (families: Family[]) => Family[] | null
}

interface Props {
  onWhatIf?: () => void
  plan: Plan
  floor: FloorPlan
  families: Family[]
  publishedPlan: Plan | null
  publishedFamilies: Family[] | null
  publishedFloor: FloorPlan | null
  isPublished: boolean
  publishing: boolean
  publishDisabled: boolean
  solving: boolean
  solveError: SolveErrorInfo | null
  hasReplanDiff: boolean
  appliedChanges: LateChangeRecord[]
  chaos?: ChaosResult | null
  onCompareFresh?: () => void
  onPublish: () => void
  onReplan: (nextFamilies: Family[], moveWeight: number, changes: LateChangeRecord[]) => void
  onKeepOldPlan: () => void
  onTogglePin: (familyOrigName: string, tableId: string) => void
}

const WARMTH_RANK: Record<Warmth, number> = { draughty: 0, ok: 1, warm: 2 }

function removeFamilyCleanly(list: Family[], targetName: string): Family[] {
  return list
    .filter((f) => f.name !== targetName)
    .map((f) => ({
      ...f,
      sit_with: f.sit_with.filter((n) => n !== targetName),
      keep_apart: f.keep_apart.filter((n) => n !== targetName),
    }))
}

export default function LateChangeScreen({
  onWhatIf,
  plan,
  floor,
  families,
  publishedPlan,
  publishedFamilies,
  publishedFloor,
  isPublished,
  publishing,
  publishDisabled,
  solving,
  solveError,
  hasReplanDiff,
  appliedChanges,
  chaos,
  onCompareFresh,
  onPublish,
  onReplan,
  onKeepOldPlan,
  onTogglePin,
}: Props) {
  const [mode, setMode] = useState<ChangeMode>('add')
  const [workingFamilies, setWorkingFamilies] = useState<Family[]>(families)
  const [queuedChanges, setQueuedChanges] = useState<QueuedChange[]>([])
  const [existingChangePending, setExistingChangePending] = useState(false)
  const [moveWeight, setMoveWeight] = useState<number>(100)
  const [formError, setFormError] = useState<string | null>(null)

  // Track which families prop we initialized from so Reset/Keep-old syncs cleanly.
  const [syncedFrom, setSyncedFrom] = useState<Family[]>(families)
  if (families !== syncedFrom) {
    setSyncedFrom(families)
    setWorkingFamilies(families)
    setQueuedChanges([])
    setExistingChangePending(false)
    setFormError(null)
  }

  // Add family inputs
  const [newName, setNewName] = useState('')
  const [newSize, setNewSize] = useState(4)
  const [newElders, setNewElders] = useState(0)
  const [newWheelchairs, setNewWheelchairs] = useState(0)
  const [newSitWith, setNewSitWith] = useState('')
  const [newKeepApart, setNewKeepApart] = useState('')

  // Cancel / resize target
  const sortedWorking = useMemo(
    () => [...workingFamilies].sort((a, b) => a.name.localeCompare(b.name)),
    [workingFamilies],
  )
  const [selectedExisting, setSelectedExisting] = useState<string>(sortedWorking[0]?.name ?? '')
  const activeExistingName = workingFamilies.some((f) => f.name === selectedExisting)
    ? selectedExisting
    : (sortedWorking[0]?.name ?? '')
  const activeExisting = workingFamilies.find((f) => f.name === activeExistingName) ?? null

  const [resizeSize, setResizeSize] = useState<number>(activeExisting?.size ?? 4)
  const [resizeElders, setResizeElders] = useState<number>(activeExisting?.elders ?? 0)
  const [resizeWheelchairs, setResizeWheelchairs] = useState<number>(activeExisting?.wheelchairs ?? 0)

  const handleSelectExisting = (name: string, markPending = false) => {
    setSelectedExisting(name)
    const found = workingFamilies.find((f) => f.name === name)
    if (found) {
      setResizeSize(found.size)
      setResizeElders(found.elders)
      setResizeWheelchairs(found.wheelchairs)
    }
    setExistingChangePending(markPending)
    setFormError(null)
  }

  const hasResizeDiff = Boolean(
    activeExisting && (
      resizeSize !== activeExisting.size ||
      resizeElders !== activeExisting.elders ||
      resizeWheelchairs !== activeExisting.wheelchairs
    ),
  )

  // Try applying the currently filled form to produce an updated family list & change record.
  const applyCurrentForm = (
    baseList: Family[],
  ): { ok: true; next: Family[]; change: QueuedChange } | { ok: false; error: string } => {
    if (mode === 'add') {
      const name = newName.trim()
      if (!name) return { ok: false, error: 'Enter a family name to add.' }
      if (baseList.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
        return { ok: false, error: `A family named "${name}" is already on the list.` }
      }
      if (newSize < 1) return { ok: false, error: 'Family size must be at least 1.' }
      if (newElders < 0 || newWheelchairs < 0) {
        return { ok: false, error: 'Elders and wheelchairs cannot be negative.' }
      }
      if (newElders > newSize || newWheelchairs > newSize) {
        return { ok: false, error: `Elders or wheelchair users cannot exceed family size (${newSize}).` }
      }
      if (baseList.length + 1 > MAX_FAMILIES) {
        return { ok: false, error: `Cannot exceed ${MAX_FAMILIES} families.` }
      }
      const total = baseList.reduce((s, f) => s + f.size, 0) + newSize
      if (total > MAX_GUESTS) {
        return { ok: false, error: `Total guests would be ${total}, above the ${MAX_GUESTS} guest limit.` }
      }
      const added: Family = {
        name,
        size: newSize,
        elders: newElders,
        wheelchairs: newWheelchairs,
        sit_with: newSitWith ? [newSitWith] : [],
        keep_apart: newKeepApart ? [newKeepApart] : [],
      }
      const bits = [
        plural(newSize, 'guest'),
        newElders > 0 ? plural(newElders, 'elder') : '',
        newWheelchairs > 0 ? plural(newWheelchairs, 'wheelchair') : '',
      ]
        .filter(Boolean)
        .join(', ')
      return {
        ok: true,
        next: [...baseList, added],
        change: {
          record: { id: crypto.randomUUID(), kind: 'add', familyName: name, summary: `Added ${name} (${bits})` },
          apply: (list) => {
            const duplicate = list.some((f) => f.name.toLowerCase() === name.toLowerCase())
            const missingPartner = [...added.sit_with, ...added.keep_apart].some(
              (partner) => !list.some((f) => f.name === partner),
            )
            return duplicate || missingPartner ? null : [...list, added]
          },
        },
      }
    }

    if (mode === 'cancel') {
      if (!activeExisting) return { ok: false, error: 'Choose a family to cancel.' }
      if (baseList.length <= 1) return { ok: false, error: 'At least one family must remain on the guest list.' }
      return {
        ok: true,
        next: removeFamilyCleanly(baseList, activeExisting.name),
        change: {
          record: {
            id: crypto.randomUUID(),
            kind: 'cancel',
            familyName: activeExisting.name,
            summary: `Cancelled ${activeExisting.name} (${plural(activeExisting.size, 'guest')})`,
          },
          apply: (list) => list.some((f) => f.name === activeExisting.name)
            ? removeFamilyCleanly(list, activeExisting.name)
            : null,
        },
      }
    }

    // resize
    if (!activeExisting) return { ok: false, error: 'Choose a family whose size changed.' }
    if (resizeSize < 1) return { ok: false, error: 'Family size must be at least 1.' }
    if (resizeElders < 0 || resizeWheelchairs < 0) {
      return { ok: false, error: 'Elders and wheelchairs cannot be negative.' }
    }
    if (resizeElders > resizeSize || resizeWheelchairs > resizeSize) {
      return { ok: false, error: `Elders or wheelchair users cannot exceed family size (${resizeSize}).` }
    }
    const nextTotal = baseList.reduce((s, f) => s + (f.name === activeExisting.name ? resizeSize : f.size), 0)
    if (nextTotal > MAX_GUESTS) {
      return { ok: false, error: `Total guests would be ${nextTotal}, above the ${MAX_GUESTS} guest limit.` }
    }
    const applyResize = (list: Family[]) => list.map((f) =>
      f.name === activeExisting.name
        ? { ...f, size: resizeSize, elders: resizeElders, wheelchairs: resizeWheelchairs }
        : f,
    )
    return {
      ok: true,
      next: applyResize(baseList),
      change: {
        record: {
          id: crypto.randomUUID(),
          kind: 'resize',
          familyName: activeExisting.name,
          summary: `${activeExisting.name}: ${activeExisting.size} → ${resizeSize} guests`,
        },
        apply: (list) => list.some((f) => f.name === activeExisting.name) ? applyResize(list) : null,
      },
    }
  }

  const queueFormChange = () => {
    const res = applyCurrentForm(workingFamilies)
    if (!res.ok) {
      setFormError(res.error)
      return
    }
    setWorkingFamilies(res.next)
    setQueuedChanges((prev) => [...prev, res.change])
    setExistingChangePending(false)
    setFormError(null)
    if (mode === 'add') {
      setNewName('')
      setNewSitWith('')
      setNewKeepApart('')
    }
  }

  const resetQueue = () => {
    setWorkingFamilies(families)
    setQueuedChanges([])
    setFormError(null)
  }

  const removeQueuedChange = (id: string) => {
    const remaining = queuedChanges.filter(({ record }) => record.id !== id)
    let next = families
    for (const change of remaining) {
      const updated = change.apply(next)
      if (!updated) {
        setFormError(`Remove “${change.record.summary}” first. It depends on this change.`)
        return
      }
      next = updated
    }
    if (next.length < 1 || next.length > MAX_FAMILIES || totalGuests(next) > MAX_GUESTS) {
      setFormError('Removing this change would put the guest list outside its limits.')
      return
    }
    if (!next.some((f) => f.name === newSitWith)) setNewSitWith('')
    if (!next.some((f) => f.name === newKeepApart)) setNewKeepApart('')
    setWorkingFamilies(next)
    setQueuedChanges(remaining)
    setFormError(null)
  }

  const triggerReplan = () => {
    if (!publishedPlan || solving || publishing) return
    setFormError(null)
    let nextFamilies = workingFamilies
    let nextChanges = queuedChanges

    const hasPendingFormInput =
      mode === 'add'
        ? queuedChanges.length === 0 || newName.trim().length > 0
        : mode === 'resize'
          ? queuedChanges.length === 0 || hasResizeDiff
          : queuedChanges.length === 0 || existingChangePending
    if (mode === 'resize' && queuedChanges.length === 0 && !hasResizeDiff) {
      setFormError('Change size, elders, or wheelchairs before re-planning.')
      return
    }
    if (hasPendingFormInput) {
      const res = applyCurrentForm(workingFamilies)
      if (!res.ok) {
        setFormError(res.error)
        return
      } else {
        nextFamilies = res.next
        nextChanges = [...queuedChanges, res.change]
        setWorkingFamilies(nextFamilies)
        setQueuedChanges(nextChanges)
        setExistingChangePending(false)
        if (mode === 'add') {
          setNewName('')
          setNewSitWith('')
          setNewKeepApart('')
        }
      }
    }

    onReplan(nextFamilies, moveWeight, nextChanges.map(({ record }) => record))
  }

  // Floor plan + diff calculations
  const diff = useMemo(() => {
    const parts = partInfo(families, floor)
    const occ = tableOccupancy(plan, parts, floor)
    const warmth = rateTables(floor)
    const sorted = sortTables(floor.tables)

    const movedGuestTotal = movedGuests(plan, parts)
    const baselineParts = publishedFamilies && publishedFloor
      ? partInfo(publishedFamilies, publishedFloor)
      : parts
    const baselineSeated = publishedPlan
      ? seatedGuests(publishedPlan, baselineParts)
      : seatedGuests(plan, parts)
    // Same total as the header's "N of M seated", so the two numbers agree after a late change.
    const guestTotal = totalGuests(families)

    const movedTables = new Set<string>()
    for (const m of plan.moved) {
      movedTables.add(m.from)
      movedTables.add(m.to)
    }
    // Also highlight newly added families' tables!
    for (const ch of appliedChanges) {
      if (ch.kind === 'add') {
        for (const [partName, tid] of Object.entries(plan.seats)) {
          if (parts.get(partName)?.orig === ch.familyName) {
            movedTables.add(tid)
          }
        }
      }
    }

    const firstHighlight =
      plan.moved[0]?.to ??
      [...movedTables][0] ??
      sorted.find((t) => (occ.get(t.id)?.families.length ?? 0) > 0)?.id ??
      sorted[0]?.id ??
      null

    const defaultCompare = sorted.find((t) => t.id !== firstHighlight)?.id ?? firstHighlight ?? ''

    return {
      parts,
      occ,
      warmth,
      sorted,
      movedGuestTotal,
      baselineSeated,
      guestTotal,
      movedTables,
      firstHighlight,
      defaultCompare,
    }
  }, [families, floor, plan, publishedPlan, publishedFamilies, publishedFloor, appliedChanges])

  const [selectedTableId, setSelectedTableId] = useState<string | null>(diff.firstHighlight)
  const [selectedPartName, setSelectedPartName] = useState<string | null>(null)
  const [compareTableId, setCompareTableId] = useState<string>(diff.defaultCompare)

  const activeTableId =
    selectedTableId && floor.tables.some((t) => t.id === selectedTableId)
      ? selectedTableId
      : diff.firstHighlight
  const activeTableParts = activeTableId ? diff.occ.get(activeTableId)?.families ?? [] : []
  const activePartName =
    selectedPartName && activeTableParts.some((p) => p.name === selectedPartName)
      ? selectedPartName
      : (activeTableParts[0]?.name ?? null)
  const activeCompareId =
    compareTableId && floor.tables.some((t) => t.id === compareTableId)
      ? compareTableId
      : diff.defaultCompare

  const selectTable = (tableId: string, partName?: string) => {
    setSelectedTableId(tableId)
    const partsAt = diff.occ.get(tableId)?.families ?? []
    setSelectedPartName(partName ?? partsAt[0]?.name ?? null)
    if (activeCompareId === tableId) {
      const alt = diff.sorted.find((t) => t.id !== tableId)
      if (alt) setCompareTableId(alt.id)
    }
  }

  // Summarize where newly added families landed
  const addedOutcomes = useMemo(() => {
    return appliedChanges
      .filter((c) => c.kind === 'add')
      .map((c) => {
        const seatedTables = Object.entries(plan.seats)
          .filter(([partName]) => diff.parts.get(partName)?.orig === c.familyName)
          .map(([, tid]) => tableLabel(tid))
        if (seatedTables.length > 0) {
          return `${c.familyName} seated at ${[...new Set(seatedTables)].join(', ')}.`
        }
        const unseatedHit = plan.unseated.find((n) => diff.parts.get(n)?.orig === c.familyName || n === c.familyName)
        if (unseatedHit) {
          const reason = plan.compromises.find((x) => x.name === unseatedHit)?.reason
          return `${c.familyName} could not be seated${reason ? ` (${reason})` : ''}.`
        }
        return null
      })
      .filter((s): s is string => Boolean(s))
  }, [appliedChanges, plan, diff.parts])

  return (
    <main className="late-main">
      {!publishedPlan && (
        <div className="banner banner--info banner-row" role="status">
          <span>
            <strong>Publish your plan first:</strong> Late-change re-planning minimizes how many seated guests move
            compared to your published baseline.
          </span>
          <button type="button" className="btn btn--maroon btn--sm" disabled={publishing || publishDisabled} onClick={onPublish}>
            {publishing ? 'Publishing…' : 'Publish current plan as baseline'}
          </button>
        </div>
      )}

      <div className="late-top-grid">
        <MehndiFrame>
          <h2 className="display-h2" style={{ marginBottom: 12 }}>
            What changed?
          </h2>

          <div className="mode-pills" role="tablist" aria-label="Change type">
            {(
              [
                ['add', 'Family added'],
                ['cancel', 'Family cancelled'],
                ['resize', 'Size changed'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={mode === k}
                className={`mode-pill ${mode === k ? 'mode-pill--active' : ''}`}
                onClick={() => {
                  setMode(k)
                  if (k !== mode && k !== 'add') handleSelectExisting(activeExistingName, false)
                  setFormError(null)
                }}
              >
                <span className="mode-icon" aria-hidden="true">{k === 'add' ? '+' : k === 'cancel' ? '−' : '↔'}</span>
                {label}
              </button>
            ))}
          </div>

          {mode === 'add' && (
            <div className="form-grid">
              <div className="field field--wide">
                <label htmlFor="lc-name">Family name</label>
                <input
                  id="lc-name"
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Kapoor Uncle"
                />
              </div>
              <div className="field">
                <label htmlFor="lc-size">Size</label>
                <input
                  id="lc-size"
                  type="number"
                  min={1}
                  max={50}
                  value={newSize}
                  onChange={(e) => setNewSize(Math.max(1, Number(e.target.value) || 1))}
                />
              </div>
              <div className="field">
                <label htmlFor="lc-elders">Elders</label>
                <input
                  id="lc-elders"
                  type="number"
                  min={0}
                  max={newSize}
                  value={newElders}
                  onChange={(e) => setNewElders(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
              <div className="field">
                <label htmlFor="lc-wc">Wheelchairs</label>
                <input
                  id="lc-wc"
                  type="number"
                  min={0}
                  max={newSize}
                  value={newWheelchairs}
                  onChange={(e) => setNewWheelchairs(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
              <div className="field">
                <label htmlFor="lc-with">Sit with (optional)</label>
                <select id="lc-with" value={newSitWith} onChange={(e) => setNewSitWith(e.target.value)}>
                  <option value="">None</option>
                  {sortedWorking.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="lc-apart">Keep apart (optional)</label>
                <select id="lc-apart" value={newKeepApart} onChange={(e) => setNewKeepApart(e.target.value)}>
                  <option value="">None</option>
                  {sortedWorking.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {mode === 'cancel' && (
            <div className="form-grid">
              <div className="field field--wide">
                <label htmlFor="lc-cancel">Family who cancelled</label>
                <select
                  id="lc-cancel"
                  value={activeExistingName}
                  onChange={(e) => handleSelectExisting(e.target.value, true)}
                >
                  {sortedWorking.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name} ({plural(f.size, 'guest')})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {mode === 'resize' && (
            <div className="form-grid">
              <div className="field field--wide">
                <label htmlFor="lc-resize-fam">Family</label>
                <select
                  id="lc-resize-fam"
                  value={activeExistingName}
                  onChange={(e) => handleSelectExisting(e.target.value, false)}
                >
                  {sortedWorking.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name} (currently {f.size})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="lc-resize-size">New size</label>
                <input
                  id="lc-resize-size"
                  type="number"
                  min={1}
                  max={50}
                  value={resizeSize}
                  onChange={(e) => setResizeSize(Math.max(1, Number(e.target.value) || 1))}
                />
              </div>
              <div className="field">
                <label htmlFor="lc-resize-elders">Elders</label>
                <input
                  id="lc-resize-elders"
                  type="number"
                  min={0}
                  max={resizeSize}
                  value={resizeElders}
                  onChange={(e) => setResizeElders(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
              <div className="field">
                <label htmlFor="lc-resize-wc">Wheelchairs</label>
                <input
                  id="lc-resize-wc"
                  type="number"
                  min={0}
                  max={resizeSize}
                  value={resizeWheelchairs}
                  onChange={(e) => setResizeWheelchairs(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
            </div>
          )}

          {formError && (
            <div className="banner banner--error" role="alert" style={{ marginBottom: 12 }}>
              {formError}
            </div>
          )}

          <div className="guests-actions" style={{ marginBottom: 8 }}>
            <button type="button" className="btn btn--sm" onClick={queueFormChange} disabled={solving}>
              + Queue another change
            </button>
            {queuedChanges.length > 0 && (
              <button type="button" className="btn btn--sm" onClick={resetQueue} disabled={solving}>
                Reset queued ({queuedChanges.length})
              </button>
            )}
          </div>

          {queuedChanges.length > 0 && (
            <div className="pending-changes" aria-label="Queued changes">
              {queuedChanges.map(({ record: ch }) => (
                <span key={ch.id} className="change-chip">
                  {ch.summary}
                  <button
                    type="button"
                    className="change-chip__remove"
                    aria-label={`Remove queued change: ${ch.summary}`}
                    disabled={solving}
                    onClick={() => removeQueuedChange(ch.id)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="slider-box">
            <div className="slider-box__head">
              <label htmlFor="lc-move-weight">Stability</label>
              <strong>{moveWeight}{moveWeight === 100 ? ' (balanced)' : ''}</strong>
            </div>
            <input
              id="lc-move-weight"
              type="range"
              min={0}
              max={500}
              step={25}
              value={moveWeight}
              onChange={(e) => setMoveWeight(Number(e.target.value))}
            />
            <div className="slider-box__scale">
              <span>0 · Allow more moves</span>
              <span>100 · Balanced (default)</span>
              <span>500 · Almost never move</span>
            </div>
          </div>

          {solveError && (
            <div className="banner banner--error banner-row" role="alert" style={{ marginBottom: 12 }}>
              <div>
                <strong>Re-plan failed:</strong> {solveError.message}
                {solveError.details.length > 0 && (
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    {solveError.details.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                )}
              </div>
              <button type="button" className="btn btn--outline-maroon btn--sm" disabled={solving} onClick={triggerReplan}>
                Retry
              </button>
            </div>
          )}

          <div className="guests-actions">
            <button type="button" className="btn btn--maroon btn--big" disabled={!publishedPlan || solving || publishing} onClick={triggerReplan}>
              {solving ? 'Re-planning…' : 'Re-plan with minimal moves →'}
            </button>
            {solving && (
              <span className="muted" style={{ fontSize: 14 }}>
                About 10 seconds, a little longer the first time.
              </span>
            )}
          </div>
        </MehndiFrame>

        <div className="gold-card moves-hero-card">
          {hasReplanDiff ? (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <span className="status-pill">
                  <svg
                    aria-hidden="true"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={CHECK_ICON_PATH} />
                  </svg>
                  {plan.status === 'optimal' ? 'Optimal re-plan' : 'Best re-plan found'}
                </span>
                {isPublished && (
                  <span className="status-pill status-pill--published">Published baseline</span>
                )}
              </div>

              <h2 className="moves-hero-number">
                {diff.movedGuestTotal} of {diff.guestTotal} guests move
              </h2>

              {addedOutcomes.length > 0 && (
                <p className="moves-hero-sub">{addedOutcomes.join(' ')}</p>
              )}

              {appliedChanges.length > 0 && (
                <div className="pending-changes" style={{ margin: 0 }}>
                  {appliedChanges.map((ch) => (
                    <span key={ch.id} className="change-chip">
                      {ch.summary}
                    </span>
                  ))}
                </div>
              )}

              {chaos && (
                <div className="chaos-inline" aria-live="polite">
                  {chaos.left > 0 && <span>{chaos.left} previously seated guests were removed or became unseated.</span>}
                  <FreshComparison result={chaos} onCompareFresh={onCompareFresh} disabled={solving || publishing} />
                </div>
              )}

              {plan.moved.length > 0 ? (
                <div className="moved-list" role="group" aria-label="Moved families">
                  {plan.moved.map((m) => {
                    const pInfo = diff.parts.get(m.name)
                    const fromW = diff.warmth.get(m.from) ?? 'ok'
                    const toW = diff.warmth.get(m.to) ?? 'ok'
                    const warmer = pInfo && pInfo.elders > 0 && WARMTH_RANK[toW] > WARMTH_RANK[fromW]
                    const isActive = activeTableId === m.to && activePartName === m.name
                    return (
                      <button
                        key={`${m.name}-${m.from}-${m.to}`}
                        type="button"
                        className={`moved-row ${isActive ? 'moved-row--active' : ''}`}
                        onClick={() => selectTable(m.to, m.name)}
                      >
                        <span>
                          <strong>{m.name}</strong>
                          {pInfo ? ` · ${plural(pInfo.size, 'guest')}` : ''}
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span className="move-arrow-pill">
                            {tableLabel(m.from)} → {tableLabel(m.to)}
                          </span>
                          {warmer && <span className="muted" style={{ fontSize: 14 }}>Warmer table</span>}
                        </span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="banner banner--success">
                  Nobody from the published plan had to change tables.
                </div>
              )}

              {!isPublished && publishedPlan && (
                <div className="late-decision-bar">
                  <button type="button" className="btn" onClick={onKeepOldPlan} disabled={publishing || solving}>
                    Keep the old plan
                  </button>
                  <button
                    type="button"
                    className="btn btn--maroon"
                    onClick={onPublish}
                    disabled={publishing || publishDisabled}
                  >
                    {publishing ? 'Publishing…' : 'Publish new plan'}
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <h2 className="display-h2">Minimal-move re-planning</h2>
              <p className="moves-hero-sub">
                When a relative arrives unannounced, cancels, or brings extra guests, the solver starts from your
                published plan and moves as few seated guests as possible.
              </p>
              <p className="muted" style={{ margin: 0 }}>
                {publishedPlan
                  ? `Your published baseline seats ${diff.baselineSeated} guests. Enter a change on the left and press Re-plan to see exactly who moves.`
                  : 'Publish your current plan above, then add, cancel, or resize a family on the left.'}
              </p>
            </>
          )}
          {!publishedPlan && <div className="ghost-hall" aria-label="Hall layout preview">
            <span>Hall preview · {floor.tables.length} tables</span>
            <div aria-hidden="true">{floor.tables.map((t) => <i key={t.id} />)}</div>
          </div>}
          <div className="moves-hero-actions">
            <PlanningAction onClick={onWhatIf} disabled={solving || publishing}>What-if simulator</PlanningAction>
          </div>
        </div>
      </div>

      <section aria-label="Updated hall map" className="plan-main" style={{ padding: 0 }}>
        <div className="hall-column">
          <FloorPlanGrid
            plan={plan}
            families={families}
            floor={floor}
            selectedTableId={activeTableId}
            selectedPartName={activePartName}
            compareTableId={activeCompareId}
            movedTableIds={hasReplanDiff ? diff.movedTables : undefined}
            onSelectTable={(tid, partName) => selectTable(tid, partName)}
          />
        </div>
        <aside aria-label="Selected table details" className="details-column">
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
          <PlanIssues plan={plan} parts={diff.parts} onSelectFamily={selectTable} />
        </aside>
      </section>
    </main>
  )
}
