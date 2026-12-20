import { useEffect, useId, useMemo, useRef, useState } from 'react'
import Toran from './Toran'
import './dramaGraph.css'

export interface RadarNode { id: string; label: string; group: string; table?: string }
export interface RadarEdge {
  id: string
  source: string
  target: string
  kind: 'feud' | 'friend' | 'family'
  severity: number
}

const COLORS = ['#a84d65', '#a77b20', '#467ba1', '#8062a0', '#23785c']
const CENTERS = [[265, 260], [590, 150], [925, 260], [415, 505], [785, 505]]
const clampZoom = (n: number) => Math.min(2.5, Math.max(.55, n))

function hash(value: string) {
  let h = 2166136261
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619)
  return h >>> 0
}

function Portrait({ x, y, color, variant = 0, size = 44, couple = false }: {
  x: number; y: number; color: string; variant?: number; size?: number; couple?: boolean
}) {
  const clip = `rsg-portrait-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const face = (v: number) => <>
    <path d="M-16 22 Q-15 7 -7 6 L7 6 Q15 7 16 22Z" fill={COLORS[v % 5]} />
    <path d="M-8 8 Q0 16 8 8" fill="none" stroke="#e7bd62" strokeWidth="2.2" />
    {v % 2 === 0 && <path d="M-13 8 Q-17 -9 -7 -15 Q1 -21 10 -13 Q17 -6 13 10 L9 14 -10 14Z" fill="#453027" />}
    <ellipse cx="0" cy="-3" rx="10" ry="13" fill={['#c78657', '#d89968', '#a96642'][v % 3]} />
    <path d="M-9 -7 Q-7 -16 1 -16 Q9 -15 10 -7 Q5 -10 2 -13 Q-3 -8 -9 -7Z" fill="#453027" />
    <path d="M-7 -4 q3 -2 5 0 M2 -4 q3 -2 5 0" stroke="#533024" strokeWidth="1.3" fill="none" />
    <circle cx="-4.5" cy="-2" r="1.3" fill="#261a17" /><circle cx="4.5" cy="-2" r="1.3" fill="#261a17" />
    <path d="M0 -1 l-1 4 2 0 M-4 6 q4 3 8 0" fill="none" stroke="#884a36" strokeWidth="1.2" />
    {v % 2 === 0 ? <><circle cx="0" cy="-8" r="1.4" fill="#a32e42" />
      <circle cx="-11" cy="3" r="2" fill="#e7bd62" /><circle cx="11" cy="3" r="2" fill="#e7bd62" /></>
      : <path d="M-12 -9 Q-11 -19 0 -20 Q12 -19 13 -9 Q0 -13 -12 -9Z" fill={COLORS[v % 5]} stroke="#e7bd62" strokeWidth="1.3" />}
  </>
  return <svg x={x} y={y} width={size} height={size} viewBox="-24 -24 48 48" overflow="visible" aria-hidden="true">
    <defs><clipPath id={clip}><circle r="20" /></clipPath></defs>
    <circle r="23" fill="#fffefc" stroke={color} strokeWidth="2" />
    <g clipPath={`url(#${clip})`}><circle r="20" fill="#eee2c8" />
      {couple ? <><g transform="translate(-8 2) scale(.72)">{face(0)}</g>
        <g transform="translate(9 2) scale(.72)">{face(1)}</g></> : face(variant)}
    </g>
    <circle r="20" fill="none" stroke="#f8e7c5" strokeWidth="1.1" />
  </svg>
}

export default function DramaGraph({ nodes, edges, onAdd, onRemove, onClose }: {
  nodes: RadarNode[]; edges: RadarEdge[]
  onAdd?: (source: string, target: string, kind: 'feud' | 'friend', severity: number) => string | void
  onRemove?: (id: string) => void; onClose: () => void
}) {
  const [mode, setMode] = useState<'3D' | '2D'>('3D')
  const [layout, setLayout] = useState<'clusters' | 'orbit'>('clusters')
  const [rotation, setRotation] = useState({ x: .12, y: -.09 })
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1.08)
  const [settings, setSettings] = useState(false)
  const [showFamily, setShowFamily] = useState(true)
  const [showLabels, setShowLabels] = useState(true)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [kind, setKind] = useState<'feud' | 'friend'>('feud')
  const [severity, setSeverity] = useState(5)
  const [message, setMessage] = useState('')
  const [fullscreen, setFullscreen] = useState(false)
  const root = useRef<HTMLElement>(null)
  const canvas = useRef<SVGSVGElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const dragged = useRef(false)
  const points = useMemo(() => {
    const groups = [...new Set(nodes.map((n) => n.group))].sort((a, b) => a.localeCompare(b))
    const index = new Map(groups.map((g, i) => [g, i]))
    const clusters: RadarNode[][] = Array.from({ length: 5 }, () => [])
    nodes.forEach((n) => clusters[(index.get(n.group) ?? 0) % 5].push(n))
    return clusters.flatMap((members, cluster) => {
      const featured = [...new Set(members.map((n) => n.group))].slice(0, 3)
      const seen = new Set<string>()
      return members.map((node, i) => {
        const angle = i * 2.399963 + cluster * .7
        const r = Math.sqrt((i + .7) / Math.max(1, members.length))
        const portrait = featured.includes(node.group) && !seen.has(node.group)
        seen.add(node.group)
        const anchor = portrait ? [[-.68, .05], [.12, -.73], [.55, .52]][featured.indexOf(node.group)] : null
        const seed = hash(node.id)
        const center = groups.length <= 1 ? [600, 350] : CENTERS[cluster]
        return { node, color: COLORS[cluster], portrait, variant: seed % 6,
          x: layout === 'clusters' ? center[0] + (anchor ? anchor[0] : Math.cos(angle) * r) * 175 : 600 + Math.cos(2 * Math.PI * (i + cluster * members.length) / Math.max(1, nodes.length)) * 440,
          y: layout === 'clusters' ? center[1] + (anchor ? anchor[1] : Math.sin(angle) * r) * 128 : 350 + Math.sin(2 * Math.PI * (i + cluster * members.length) / Math.max(1, nodes.length)) * 250,
          z: ((seed % 201) - 100) * .65 }
      })
    })
  }, [nodes, layout])
  const projected = useMemo(() => points.map((p) => {
    if (mode === '2D') return { ...p, depth: 0 }
    const x = p.x - 600, y = p.y - 350
    const xx = x * Math.cos(rotation.y) + p.z * Math.sin(rotation.y)
    const zz = -x * Math.sin(rotation.y) + p.z * Math.cos(rotation.y)
    const yy = y * Math.cos(rotation.x) - zz * Math.sin(rotation.x)
    const depth = y * Math.sin(rotation.x) + zz * Math.cos(rotation.x)
    const scale = 1600 / (1600 + depth)
    return { ...p, x: 600 + xx * scale, y: 350 + yy * scale, depth }
  }).sort((a, b) => b.depth - a.depth), [points, mode, rotation])
  const byId = new Map(projected.map((p) => [p.node.id, p]))
  const selectedNodes = selected.map((id) => byId.get(id)?.node).filter((n): n is RadarNode => Boolean(n))
  const q = query.trim().toLowerCase()
  const visibleEdges = edges.filter((e) => showFamily || e.kind !== 'family')
  const reset = () => { setRotation({ x: .12, y: -.09 }); setPan({ x: 0, y: 0 }); setZoom(1.08) }
  const pick = (id: string) => {
    if (dragged.current) return
    setMessage('')
    setSelected((old) => old.includes(id) ? old.filter((n) => n !== id) : old.length === 2 ? [id] : [...old, id])
  }
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const wheel = (e: WheelEvent) => { e.preventDefault(); setZoom((z) => clampZoom(z - e.deltaY * .001)) }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) onClose() }
    const full = () => setFullscreen(Boolean(document.fullscreenElement))
    window.addEventListener('keydown', key)
    document.addEventListener('fullscreenchange', full)
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', full) }
  }, [onClose])
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await root.current?.requestFullscreen()
    } catch { setMessage('Fullscreen is unavailable in this browser.') }
  }
  const add = () => {
    if (selected.length !== 2 || !onAdd) return
    const error = onAdd(selected[0], selected[1], kind, severity)
    if (error) { setMessage(error); return }
    setSelected([]); setMessage('Relationship added. Solve again to update seating.')
  }
  return <div className="feature-overlay rsg-overlay">
    <section ref={root} className="rsg-screen" role="dialog" aria-modal="true" aria-labelledby="rsg-title">
      <Toran className="rsg-toran" />
      <header className="rsg-header">
        <div><p className="rsg-kicker">Rishtedaar Radar</p><h2 id="rsg-title">Guest graph</h2>
          <p>{nodes.length} guests · {visibleEdges.length} connections</p></div>
        <div className="rsg-tools">
          <button onClick={() => { setLayout(layout === 'clusters' ? 'orbit' : 'clusters'); reset() }}>{layout === 'clusters' ? 'Clusters' : 'Orbit'}</button>
          <div className="rsg-segment" aria-label="Graph view">{(['3D', '2D'] as const).map((m) =>
            <button key={m} aria-pressed={mode === m} onClick={() => { setMode(m); reset() }}>{m}</button>)}</div>
          <button aria-label="Graph settings" aria-expanded={settings} onClick={() => setSettings(!settings)}>☷</button>
          <button aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'} onClick={() => void toggleFullscreen()}>⛶</button>
          <button aria-label="Close graph" onClick={onClose}>×</button>
        </div>
      </header>
      {settings && <div className="rsg-settings">
        <label>Find guests<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or family" /></label>
        <label><input type="checkbox" checked={showFamily} onChange={(e) => setShowFamily(e.target.checked)} /> Family links</label>
        <label><input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} /> Portrait labels</label>
      </div>}
      <svg ref={canvas} className="rsg-canvas" viewBox="0 0 1200 700" aria-label="Interactive guest relationship graph"
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; dragged.current = false }}
        onPointerMove={(e) => {
          if (!drag.current) return
          const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y
          if (!dx && !dy) return
          drag.current = { x: e.clientX, y: e.clientY }; dragged.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          if (mode === '3D') setRotation((r) => ({ x: Math.max(-1.1, Math.min(1.1, r.x + dy * .006)), y: r.y + dx * .006 }))
          else {
            const width = e.currentTarget.clientWidth, height = e.currentTarget.clientHeight
            setPan((p) => ({ x: p.x + dx * 1200 / width, y: p.y + dy * 700 / height }))
          }
        }}
        onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
        <defs>{COLORS.map((color, i) => <radialGradient key={color} id={`rsg-halo-${i}`}>
          <stop offset="0" stopColor={color} stopOpacity=".5" /><stop offset=".35" stopColor={color} stopOpacity=".23" />
          <stop offset="1" stopColor={color} stopOpacity="0" /></radialGradient>)}</defs>
        <g transform={`translate(${600 + pan.x} ${350 + pan.y}) scale(${zoom}) translate(-600 -350)`}>
          {visibleEdges.map((edge) => {
            const a = byId.get(edge.source), b = byId.get(edge.target)
            if (!a || !b) return null
            const resolved = edge.kind === 'feud' && a.node.table && b.node.table && a.node.table !== b.node.table
            const shared = edge.kind === 'feud' && a.node.table && a.node.table === b.node.table
            const color = edge.kind === 'feud' ? '#b8324a' : edge.kind === 'friend' ? '#23785c' : a.color
            return <line key={edge.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color}
              strokeWidth={shared ? 4 : edge.kind === 'feud' ? 1 + edge.severity * .25 : 1}
              opacity={resolved ? .18 : shared ? 1 : edge.kind === 'family' ? .36 : .75}>
              <title>{edge.kind} · severity {edge.severity}</title></line>
          })}
          {projected.map((p) => {
            const active = selected.includes(p.node.id), featured = showLabels && p.portrait
            const dim = q && !`${p.node.label} ${p.node.group}`.toLowerCase().includes(q)
            return <g key={p.node.id} className="rsg-point" role="button" tabIndex={0}
              aria-label={p.node.label} aria-pressed={active} opacity={dim ? .17 : 1} onClick={() => pick(p.node.id)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dragged.current = false; pick(p.node.id) } }}>
              <circle cx={p.x} cy={p.y} r={featured || active ? 30 : 14} fill={`url(#rsg-halo-${COLORS.indexOf(p.color)})`} />
              {featured && !active ? <Portrait x={p.x - 22} y={p.y - 22} color={p.color} variant={p.variant} /> : <>
                <circle cx={p.x} cy={p.y} r={active ? 9 : 4.5} fill={p.color} stroke={active ? '#0f5132' : '#fffefc'} strokeWidth="1.3" />
                <circle cx={p.x - 1} cy={p.y - 1.5} r="1.4" fill="#fffefc" />
              </>}
              {(featured || active) && <text x={p.x} y={p.y + (featured ? 35 : 23)} textAnchor="middle" className="rsg-label">
                {active ? p.node.label : p.node.group}</text>}
              <title>{p.node.label}{p.node.table ? ` · ${p.node.table}` : ''}</title>
            </g>
          })}
          {layout === 'clusters' && <g><circle cx="600" cy="350" r="49" fill="#c59b27" opacity=".13" />
            <Portrait x={560} y={310} size={80} color="#c59b27" couple />
            <text x="600" y="408" textAnchor="middle" className="rsg-couple">Wedding couple</text>
            <text x="600" y="427" textAnchor="middle" className="rsg-sub">Shaadi seating</text></g>}
        </g>
      </svg>
      <footer className="rsg-footer">
        <div className="rsg-legend"><span><i className="rsg-feud" /> Feud</span><span><i className="rsg-friend" /> Friends</span>
          <span><i className="rsg-family" /> Family</span></div>
        <div className="rsg-zoom"><button aria-label="Zoom out" onClick={() => setZoom((z) => clampZoom(z - .1))}>−</button>
          <span>{Math.round(zoom * 100)}%</span><button aria-label="Zoom in" onClick={() => setZoom((z) => clampZoom(z + .1))}>+</button>
          <button aria-label="Reset view" onClick={reset}>⌖</button></div>
        <span className="rsg-hint">{mode === '3D' ? 'Drag to rotate' : 'Drag to pan'} · Scroll to zoom</span>
      </footer>
      {selectedNodes.length > 0 && <aside className="rsg-inspector">
        <button className="rsg-clear" aria-label="Clear selection" onClick={() => setSelected([])}>×</button>
        {selectedNodes.map((n) => <p key={n.id}><strong>{n.label}</strong><br />{n.table ?? 'Not seated yet'}</p>)}
        {onAdd && <div className="drama-editor"><label>Relationship<select value={kind} onChange={(e) => setKind(e.target.value as 'feud' | 'friend')}>
          <option value="feud">Feud</option><option value="friend">Friends</option></select></label>
          <label>Severity {severity}<input type="range" min={1} max={10} value={severity} onChange={(e) => setSeverity(Number(e.target.value))} /></label>
          <button disabled={selected.length !== 2} onClick={add}>Add relationship</button></div>}
        {onRemove && edges.filter((e) => e.kind !== 'family' && (selected.includes(e.source) || selected.includes(e.target)))
          .map((e) => <button key={e.id} onClick={() => onRemove(e.id)}>Remove {e.kind} link</button>)}
        {message && <p role="status">{message}</p>}
      </aside>}
      {message && !selectedNodes.length && <p className="rsg-notice" role="status">{message}</p>}
    </section>
  </div>
}
