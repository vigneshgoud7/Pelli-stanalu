import { useEffect, useMemo, useState } from 'react'
import FloorPlanScreen from './components/FloorPlanScreen'
import GuestsScreen from './components/GuestsScreen'
import Header, { type ScreenStep } from './components/Header'
import LateChangeScreen, { type LateChangeRecord } from './components/LateChangeScreen'
import PlaceholderScreen from './components/PlaceholderScreen'
import PlanningPreview, { type PreviewResult } from './components/PlanningPreview'
import PrintChart from './components/PrintChart'
import DramaGraph from './components/DramaGraph'
import { ChaosReveal, PeaceScore, type ChaosResult } from './components/PeaceVisuals'
import { ApiError, getEvent, getRun, publishRun, saveEvent } from './lib/api'
import { parseFamiliesCsv, type ParsedCsv } from './lib/csv'
import { SAMPLE_DATASETS, type SampleDataset } from './lib/datasets'
import { floorsEqual } from './lib/floorEditor'
import { partInfo, seatedGuests, totalGuests } from './lib/parts'
import { placementCounts } from './lib/peace'
import { existingRadar } from './lib/drama'
import { clearSession, loadBaseline, loadSession, saveBaseline, saveSession } from './lib/session'
import { awaitRun, describeSolveError, seatEveryone, type SolveErrorInfo } from './lib/solve'
import type { Family, FloorPlan, Plan } from './types'

async function loadSampleFloor(): Promise<FloorPlan> {
  const res = await fetch('/sample-floor.json')
  if (!res.ok) throw new Error('Could not load the floor plan. Please try again.')
  return res.json()
}

export default function App() {
  const [step, setStep] = useState<ScreenStep>(1)
  const [families, setFamilies] = useState<Family[]>([])
  const [parseResult, setParseResult] = useState<ParsedCsv | null>(null)
  const [sourceLabel, setSourceLabel] = useState<string | null>(null)
  const [loadingSample, setLoadingSample] = useState(false)

  const [eventId, setEventId] = useState<string | undefined>()
  const [runId, setRunId] = useState<string | undefined>()
  const [defaultFloor, setDefaultFloor] = useState<FloorPlan | null>(null)
  const [floor, setFloor] = useState<FloorPlan | null>(null)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [lastRunCached, setLastRunCached] = useState(false)

  const [publishedRun, setPublishedRun] = useState<string | null>(null)
  const [publishedPlan, setPublishedPlan] = useState<Plan | null>(null)
  const [publishedFamilies, setPublishedFamilies] = useState<Family[] | null>(null)
  const [publishedFloor, setPublishedFloor] = useState<FloorPlan | null>(null)

  const [pinsDirty, setPinsDirty] = useState(false)
  const [floorDirty, setFloorDirty] = useState(false)
  const [seating, setSeating] = useState(false)
  const [restoring, setRestoring] = useState(true)
  const [solveError, setSolveError] = useState<SolveErrorInfo | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [publishError, setPublishError] = useState<{ action: 'publish' | 'restore'; message: string } | null>(null)
  const [hasReplanDiff, setHasReplanDiff] = useState(false)
  const [appliedChanges, setAppliedChanges] = useState<LateChangeRecord[]>([])
  const [feature, setFeature] = useState<'rsvp' | 'scenario' | 'print' | 'drama' | null>(null)
  const radar = useMemo(() => floor && feature === 'drama' ? existingRadar(families, floor, plan) : null,
    [families, floor, plan, feature])
  const [chaos, setChaos] = useState<ChaosResult | null>(null)
  const [proof, setProof] = useState<{ seconds: number; cached: boolean } | null>(null)
  const [demoRunning, setDemoRunning] = useState(false)
  const [demoStage, setDemoStage] = useState<'seating' | 'replanning' | null>(null)

  const recordChanges = (before: Plan, oldFamilies: Family[], oldFloor: FloorPlan,
    after: Plan, nextFamilies: Family[], nextFloor: FloorPlan) => {
    const counts = placementCounts(before, oldFamilies, oldFloor, after, nextFamilies, nextFloor)
    setChaos({ ...counts, run: after.id })
  }

  // Run the separate fresh solve only on demand so routine re-plans do not eat
  // into the account's limited concurrent solve slots.
  const compareFresh = () => {
    if (!chaos || !publishedPlan || !publishedFamilies || !publishedFloor || !plan || !floor) return
    if (chaos.run !== plan.id || chaos.naive === 'pending') return
    const targetRun = chaos.run
    const before = publishedPlan
    const oldFamilies = publishedFamilies
    const oldFloor = publishedFloor
    const nextFamilies = families
    const nextFloor = floor
    setChaos((current) => current?.run === targetRun ? { ...current, naive: 'pending' } : current)
    void seatEveryone(nextFamilies, nextFloor, undefined, 0, false).then((fresh) => {
      const naive = placementCounts(before, oldFamilies, oldFloor, fresh.plan, nextFamilies, nextFloor).moved
      setChaos((current) => current?.run === targetRun ? { ...current, naive, naiveUnseated: fresh.plan.unseated.length } : current)
    }).catch(() => setChaos((current) => current?.run === targetRun ? { ...current, naive: 'unavailable' } : current))
  }

  // Preload the sample hall so planners can customise it via drag-and-drop even before solving.
  useEffect(() => {
    let active = true
    loadSampleFloor()
      .then((hall) => {
        if (!active) return
        setDefaultFloor(hall)
        setFloor((prev) => prev ?? hall)
      })
      .catch(() => {
        // Fallback: runSolve will retry loading /sample-floor.json if needed.
      })
    return () => {
      active = false
    }
  }, [])

  // After a refresh, restore the saved event: the server keeps the families,
  // floor plan, published baseline and every run's plan (see AGENTS.md).
  useEffect(() => {
    let active = true
    const restore = async () => {
      if (!import.meta.env.VITE_API_URL) return
      const session = loadSession()
      if (!session) return
      try {
        const event = await getEvent(session.eventId)
        if (!active) return
        setFamilies(event.families)
        setFloor(event.floor)
        setEventId(event.event_id)
        setPublishedRun(event.published_run)
        setSourceLabel('Saved event')
        let restoredPlan = false
        if (session.runId) {
          try {
            const result = await awaitRun(event.event_id, session.runId)
            if (!active) return
            setRunId(session.runId)
            setPlan(result.plan)
            setLastRunCached(result.cached)
            setHasReplanDiff(Boolean(event.published_run && session.runId !== event.published_run))
            setStep(2)
            restoredPlan = true
          } catch {
            // The stored run failed or is gone; keep the event itself.
            saveSession(event.event_id)
          }
        }
        if (event.published_run) {
          try {
            const pub = await getRun(event.event_id, event.published_run)
            if (active && pub.status === 'done' && pub.plan) {
              const publishedPlan: Plan = { ...pub.plan, published: true }
              const input = loadBaseline(event.event_id, event.published_run)
              setPublishedPlan(publishedPlan)
              setPublishedFamilies(input?.families ?? event.families)
              setPublishedFloor(input?.floor ?? event.floor)
              // No local run (e.g. solved on another device): show the published plan.
              if (!restoredPlan) {
                setRunId(event.published_run)
                setPlan(publishedPlan)
                setStep(2)
              }
            }
          } catch {
            // Without the published plan, step 3 still works from the current plan.
          }
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) {
          clearSession() // the event is gone (e.g. the stack was redeployed): start fresh
        }
        // Other errors (offline, wrong URL): keep the session and start fresh.
      }
    }
    void restore().finally(() => {
      if (active) setRestoring(false)
    })
    return () => {
      active = false
    }
  }, [])

  const applyCsv = (text: string, sourceName: string) => {
    setChaos(null)
    setProof(null)
    const result = parseFamiliesCsv(text)
    setParseResult(result)
    setSourceLabel(sourceName)
    setFamilies(result.families)
    setEventId(undefined)
    setRunId(undefined)
    setPlan(null)
    setLastRunCached(false)
    setPublishedRun(null)
    setPublishedPlan(null)
    setPublishedFamilies(null)
    setPublishedFloor(null)
    setPinsDirty(false)
    setFloorDirty(false)
    setHasReplanDiff(false)
    setAppliedChanges([])
    setSolveError(null)
    setPublishError(null)
    clearSession() // a new guest list means a new event on the next solve
    if (result.families.length > 0) setStep(1)
  }

  const loadDataset = async (dataset: SampleDataset) => {
    setLoadingSample(true)
    try {
      const res = await fetch(dataset.url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      applyCsv(await res.text(), dataset.filename)
    } catch {
      setParseResult({
        families: [],
        errors: [],
        fileError: `Could not load ${dataset.label}. Try uploading a CSV instead.`,
      })
      setFamilies([])
    } finally {
      setLoadingSample(false)
    }
  }

  const loadSample = () => loadDataset(SAMPLE_DATASETS[0])

  const runDemo = async () => {
    if (seating || publishing) return
    setDemoRunning(true)
    setDemoStage('seating')
    setSeating(true)
    setSolveError(null)
    try {
      const response = await fetch(SAMPLE_DATASETS[0].url)
      if (!response.ok) throw new Error('Could not load the sample wedding.')
      const csv = await response.text()
      const parsed = parseFamiliesCsv(csv)
      if (!parsed.families.length || parsed.errors.length || parsed.fileError) throw new Error('Invalid sample wedding.')
      const hall = await loadSampleFloor()
      const initial = await seatEveryone(parsed.families, hall)
      const published = await publishRun(initial.eventId, initial.run)
      const baseline = { ...initial.plan, published: true }
      setEventId(initial.eventId)
      setPublishedRun(published.published_run)
      setPublishedPlan(baseline)
      setPublishedFamilies(parsed.families)
      setPublishedFloor(hall)
      setFloor(hall)
      setFamilies(parsed.families)
      setPlan(baseline)
      setRunId(initial.run)
      setParseResult(parsed)
      setSourceLabel('Sample wedding')
      saveBaseline({ eventId: initial.eventId, runId: initial.run, families: parsed.families, floor: hall })
      saveSession(initial.eventId, initial.run)
      let lateName = 'Demo late arrivals'
      while (parsed.families.some((f) => f.name === lateName)) lateName += ' 2'
      const next = [...parsed.families, { name: lateName, size: 6, elders: 0, wheelchairs: 0, sit_with: [], keep_apart: [] }]
      setDemoStage('replanning')
      const started = performance.now()
      const replanned = await seatEveryone(next, hall, initial.eventId, 100, false)
      setFamilies(next)
      setPlan(replanned.plan)
      setRunId(replanned.run)
      setProof({ seconds: (performance.now() - started) / 1000, cached: replanned.cached })
      setLastRunCached(replanned.cached)
      setHasReplanDiff(true)
      setAppliedChanges([{ id: 'demo-arrival', kind: 'add', familyName: lateName, summary: 'Demo arrival of 6 guests' }])
      saveSession(initial.eventId, replanned.run)
      recordChanges(baseline, parsed.families, hall, replanned.plan, next, hall)
      setStep(3)
      window.scrollTo(0, 0)
    } catch (e) { setSolveError(describeSolveError(e)) }
    finally { setSeating(false); setDemoRunning(false); setDemoStage(null) }
  }

  const handleFloorChange = (nextFloor: FloorPlan) => {
    setFloor(nextFloor)
    // Clear any family pins referencing tables that were removed in the editor.
    const validIds = new Set(nextFloor.tables.map((t) => t.id))
    setFamilies((prev) =>
      prev.some((f) => f.pinned_table && !validIds.has(f.pinned_table))
        ? prev.map((f) => (f.pinned_table && !validIds.has(f.pinned_table) ? { ...f, pinned_table: undefined } : f))
        : prev,
    )
    if (plan) setFloorDirty(true)
  }

  const handleResetFloor = () => {
    if (!defaultFloor) return
    handleFloorChange(defaultFloor)
  }

  const runSolve = async (
    targetFamilies: Family[],
    opts?: { moveWeight?: number; targetStep?: ScreenStep; lateChanges?: LateChangeRecord[]; useCache?: boolean },
  ) => {
    if (seating || publishing) return
    setSeating(true)
    setSolveError(null)
    setPublishError(null)
    const startedAt = performance.now()
    try {
      const hall = floor ?? (await loadSampleFloor())
      const result = await seatEveryone(targetFamilies, hall, eventId, opts?.moveWeight, opts?.useCache)
      setEventId(result.eventId)
      setRunId(result.run)
      saveSession(result.eventId, result.run)
      setFloor(hall)
      setFamilies(targetFamilies)
      setPlan(result.plan)
      setLastRunCached(result.cached)
      setProof({ seconds: (performance.now() - startedAt) / 1000, cached: result.cached })
      if (opts?.lateChanges && publishedPlan && publishedFamilies && publishedFloor) {
        recordChanges(publishedPlan, publishedFamilies, publishedFloor, result.plan, targetFamilies, hall)
      } else setChaos(null)
      setPinsDirty(false)
      setFloorDirty(false)
      setHasReplanDiff(Boolean(opts?.lateChanges))
      setAppliedChanges(opts?.lateChanges ?? [])
      if (opts?.targetStep) {
        setStep(opts.targetStep)
        window.scrollTo(0, 0)
      }
    } catch (e) {
      setSolveError(describeSolveError(e))
    } finally {
      setSeating(false)
    }
  }

  const handlePublish = async () => {
    if (!eventId || !runId || !plan || !floor || seating || publishing || floorDirty) return
    setPublishing(true)
    setPublishError(null)
    try {
      const res = await publishRun(eventId, runId)
      setPublishedRun(res.published_run)
      const nextPlan: Plan = { ...plan, published: true }
      setPlan(nextPlan)
      setPublishedPlan(nextPlan)
      setPublishedFamilies(families)
      setPublishedFloor(floor)
      saveBaseline({ eventId, runId: res.published_run, families, floor })
    } catch (e) {
      setPublishError({ action: 'publish', message: describeSolveError(e).message })
    } finally {
      setPublishing(false)
    }
  }

  const handleTogglePin = (familyOrigName: string, tableId: string) => {
    setFamilies((prev) =>
      prev.map((f) => {
        if (f.name !== familyOrigName) return f
        const nextPin = f.pinned_table === tableId ? undefined : tableId
        return { ...f, pinned_table: nextPin }
      }),
    )
    setPinsDirty(true)
  }

  const resetEvent = () => {
    setChaos(null)
    setProof(null)
    setFeature(null)
    setStep(1)
    setFamilies([])
    setParseResult(null)
    setSourceLabel(null)
    setEventId(undefined)
    setRunId(undefined)
    setPlan(null)
    setLastRunCached(false)
    setPublishedRun(null)
    setPublishedPlan(null)
    setPublishedFamilies(null)
    setPublishedFloor(null)
    setPinsDirty(false)
    setFloorDirty(false)
    setHasReplanDiff(false)
    setAppliedChanges([])
    setSolveError(null)
    setPublishError(null)
    setFloor(defaultFloor)
    clearSession()
    window.scrollTo(0, 0)
  }

  const approvePreview = async (preview: PreviewResult) => {
    if (!eventId) throw new Error('The event is no longer available.')
    const res = await publishRun(eventId, preview.run)
    setProof(null)
    if (publishedPlan && publishedFamilies && publishedFloor) {
      recordChanges(publishedPlan, publishedFamilies, publishedFloor, preview.plan, preview.families, preview.floor)
    }
    const nextPlan: Plan = { ...preview.plan, published: true }
    setFamilies(preview.families)
    setFloor(preview.floor)
    setPlan(nextPlan)
    setRunId(preview.run)
    setPublishedRun(res.published_run)
    setPublishedPlan(nextPlan)
    setPublishedFamilies(preview.families)
    setPublishedFloor(preview.floor)
    setPinsDirty(false)
    setFloorDirty(false)
    setHasReplanDiff(preview.plan.moved.length > 0)
    setAppliedChanges([])
    setLastRunCached(false)
    saveSession(eventId, preview.run)
    saveBaseline({ eventId, runId: res.published_run, families: preview.families, floor: preview.floor })
    setFeature(null)
    setStep(2)
    window.scrollTo(0, 0)
  }

  const handleKeepOldPlan = async () => {
    if (!eventId || !publishedPlan || !publishedFamilies || !publishedRun || !publishedFloor) return
    setPublishing(true)
    setSolveError(null)
    setPublishError(null)
    try {
      await saveEvent(eventId, publishedFamilies, publishedFloor)
      saveSession(eventId, publishedRun)
      setPlan(publishedPlan)
      setFamilies(publishedFamilies)
      setFloor(publishedFloor)
      setRunId(publishedRun)
      setLastRunCached(false)
      setHasReplanDiff(false)
      setAppliedChanges([])
      setPinsDirty(false)
      setFloorDirty(false)
    } catch (e) {
      setPublishError({ action: 'restore', message: describeSolveError(e).message })
    } finally {
      setPublishing(false)
    }
  }

  const headerCounts = useMemo(() => {
    if (!plan || !floor) return { seated: 0, total: totalGuests(families) }
    const parts = partInfo(families, floor)
    return {
      seated: seatedGuests(plan, parts),
      total: totalGuests(families),
    }
  }, [plan, floor, families])

  const isCurrentPublished = Boolean(runId && publishedRun && runId === publishedRun)
  const isCustomFloor = Boolean(floor && defaultFloor && !floorsEqual(floor, defaultFloor))

  if (restoring) {
    return (
      <div className="app-shell">
        <p style={{ padding: '2rem' }}>Loading your saved plan…</p>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <Header
        step={step}
        onSelectStep={(next) => {
          setStep(next)
          setSolveError(null)
          setPublishError(null)
        }}
        plan={plan}
        seatedCount={headerCounts.seated}
        totalCount={headerCounts.total}
        isPublished={isCurrentPublished}
        isCached={lastRunCached}
        proof={proof}
        publishing={publishing}
        publishDisabled={seating || floorDirty}
        hasMoved={hasReplanDiff && (plan?.moved.length ?? 0) > 0}
        onPublish={() => void handlePublish()}
        onNewEvent={resetEvent}
      />

      {(feature === 'rsvp' || feature === 'scenario') && eventId && publishedFamilies && publishedFloor && (
        <PlanningPreview mode={feature} eventId={eventId} families={publishedFamilies} floor={publishedFloor}
          onClose={() => setFeature(null)} onApprove={approvePreview} />
      )}
      {feature === 'drama' && radar && <DramaGraph nodes={radar.nodes} edges={radar.edges} onClose={() => setFeature(null)} />}
      {step === 2 && plan && floor && (
        <div className="status-banner-wrap">
          <PeaceScore plan={plan} families={families} floor={floor} />
          {chaos && plan.id === chaos.run && (
            <ChaosReveal result={chaos} onCompareFresh={compareFresh} disabled={seating || publishing} />
          )}
        </div>
      )}
      {feature === 'print' && publishedPlan && publishedFamilies && publishedFloor && (
        <PrintChart plan={publishedPlan} families={publishedFamilies} floor={publishedFloor}
          onClose={() => setFeature(null)} />
      )}

      {publishError && (
        <div className="header-alert-wrap">
          <div className="banner banner--error banner-row" role="alert">
            <span>
              <strong>{publishError.action === 'restore' ? 'Could not restore the published plan:' : 'Could not publish plan:'}</strong>{' '}
              {publishError.message}
            </span>
            <button
              type="button"
              className="btn btn--outline-maroon btn--sm"
              onClick={() => void (publishError.action === 'restore' ? handleKeepOldPlan() : handlePublish())}
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {step === 1 && (
        <>
          {solveError && families.length === 0 && <p className="banner banner--error" role="alert">{solveError.message}</p>}
          <GuestsScreen
            onDramaGraph={families.length && floor ? () => setFeature('drama') : undefined}
            onRunDemo={!publishedRun && families.length === 0 ? () => void runDemo() : undefined}
            demoRunning={demoRunning}
            demoStage={demoStage}
            onCompareRsvp={publishedRun ? () => setFeature('rsvp') : undefined}
            families={families}
            parseResult={parseResult}
            sourceLabel={sourceLabel}
            loading={loadingSample || seating}
            floor={floor}
            defaultFloor={defaultFloor}
            isCustomFloor={isCustomFloor}
            onCsvText={applyCsv}
            onSample={() => void loadSample()}
            onLoadDataset={(ds) => void loadDataset(ds)}
            onFloorChange={handleFloorChange}
            onResetFloor={handleResetFloor}
          />

          {families.length > 0 && (
            <div className="footer-cta">
              {solveError && (
                <div className="solve-error" role="alert">
                  <div className="solve-error__head">
                    <p>{solveError.message}</p>
                    <button
                      type="button"
                      className="btn btn--outline-maroon btn--sm"
                      onClick={() => void runSolve(families, { targetStep: 2 })}
                    >
                      Retry
                    </button>
                  </div>
                  {solveError.details.length > 0 && (
                    <ul>
                      {solveError.details.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <button
                type="button"
                className="btn btn--maroon btn--big"
                onClick={() => void runSolve(families, { targetStep: 2 })}
                disabled={seating}
              >
                {seating ? 'Seating everyone…' : 'Seat everyone →'}
              </button>
              {seating && (
                <p className="footer-cta__hint">Instant if cached in DynamoDB, otherwise about 10 seconds.</p>
              )}
            </div>
          )}
        </>
      )}

      {step === 2 &&
        (plan && floor ? (
          <FloorPlanScreen
            onDramaGraph={() => setFeature('drama')}
            movedTableIds={chaos && plan.id === chaos.run ? new Set(plan.moved.flatMap((m) => [m.from, m.to])) : undefined}
            onPrintChart={publishedRun ? () => setFeature('print') : undefined}
            plan={plan}
            families={families}
            floor={floor}
            defaultFloor={defaultFloor}
            pinsDirty={pinsDirty}
            floorDirty={floorDirty}
            isCached={lastRunCached}
            solving={seating}
            solveError={solveError}
            onTogglePin={handleTogglePin}
            onResolveWithPins={() => void runSolve(families)}
            onFloorChange={handleFloorChange}
            onResetFloor={handleResetFloor}
            onResolveFloor={() => void runSolve(families)}
            onSolveFresh={() => void runSolve(families, { useCache: false })}
          />
        ) : (
          <PlaceholderScreen
            title="Seating plan"
            actionLabel="Go to Guests"
            onAction={() => setStep(1)}
          >
            Load your guest list and press “Seat everyone” on the Guests screen to generate the hall map.
          </PlaceholderScreen>
        ))}

      {step === 3 &&
        (plan && floor ? (
          <LateChangeScreen
            onWhatIf={publishedRun ? () => setFeature('scenario') : undefined}
            plan={plan}
            floor={floor}
            families={families}
            publishedPlan={publishedPlan}
            publishedFamilies={publishedFamilies}
            publishedFloor={publishedFloor}
            isPublished={isCurrentPublished}
            publishing={publishing}
            publishDisabled={seating || floorDirty}
            solving={seating}
            solveError={solveError}
            hasReplanDiff={hasReplanDiff}
            appliedChanges={appliedChanges}
            chaos={chaos && plan.id === chaos.run ? chaos : null}
            onCompareFresh={compareFresh}
            onPublish={() => void handlePublish()}
            onReplan={(nextFamilies, moveWeight, changes) =>
              void runSolve(nextFamilies, { moveWeight, lateChanges: changes })
            }
            onKeepOldPlan={() => void handleKeepOldPlan()}
            onTogglePin={handleTogglePin}
          />
        ) : (
          <PlaceholderScreen
            title="Late change"
            actionLabel="Go to Guests"
            onAction={() => setStep(1)}
          >
            Generate and publish a seating plan first, then return here to handle last-minute arrivals, cancellations,
            or size changes with minimal moves.
          </PlaceholderScreen>
        ))}
    </div>
  )
}
