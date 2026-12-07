import { useEffect, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl'
import { Crosshair, Maximize2, Minimize2 } from 'lucide-react'
import type { BasemapMode, LayerVisibility, Workspace } from '../types'
import { acColors, acGeo, acTints, data, districtGeo, mandalById, mandalsGeo, regionBounds, villageById, villagesGeo } from '../lib/data'
import { cx, fmt, pct } from '../lib/format'

const GOOGLE_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
type Bounds = [number, number, number, number]

interface Props {
  ws: Workspace
  wsIds: Set<string>
  clickTarget: 'mandal' | 'village'
  focusBounds: Bounds | null
  focusKey: string
  highlightMandal: string
  highlightAc: string
  layers: LayerVisibility
  basemap: BasemapMode
  onBasemap: (b: BasemapMode) => void
  onMandalClick: (id: string) => void
  onVillageClick: (id: string) => void
  scopeKicker: string
  scopeName: string
}

const acColorExpr = (prop: string, table: Record<string, string>, fallback = '#94a3b8'): ExpressionSpecification =>
  ['match', ['get', prop], ...Object.entries(table).flat(), fallback] as unknown as ExpressionSpecification

function baseStyle(): StyleSpecification {
  const sources: StyleSpecification['sources'] = {
    light: {
      type: 'raster',
      tiles: ['a', 'b', 'c'].map((s) => `https://${s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png`),
      tileSize: 256,
      attribution: '© OpenStreetMap contributors © CARTO',
    },
    satellite: {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
    },
  }
  const layers: StyleSpecification['layers'] = [
    { id: 'bg', type: 'background', paint: { 'background-color': '#e6edf4' } },
    { id: 'light', type: 'raster', source: 'light' },
    { id: 'satellite', type: 'raster', source: 'satellite', layout: { visibility: 'none' } },
  ]
  if (GOOGLE_KEY) {
    sources.google = {
      type: 'raster',
      tiles: [0, 1, 2].map((n) => `https://mt${n}.googleapis.com/vt/lyrs=s&x={x}&y={y}&z={z}&key=${GOOGLE_KEY}`),
      tileSize: 256,
      attribution: '© Google',
    }
    layers.push({ id: 'google', type: 'raster', source: 'google', layout: { visibility: 'none' } })
  }
  return { version: 8, sources, layers }
}

export function MapView(p: Props) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [ready, setReady] = useState(false)
  const [full, setFull] = useState(false)
  const [hover, setHover] = useState<{ x: number; y: number; html: { kicker: string; title: string; lines: string[]; status?: string } } | null>(null)
  const markers = useRef<{ ac: maplibregl.Marker[]; mandal: maplibregl.Marker[] }>({ ac: [], mandal: [] })
  const prevState = useRef<{ v: Map<string, string>; m: Set<string> }>({ v: new Map(), m: new Set() })
  const propsRef = useRef(p)
  propsRef.current = p

  // init
  useEffect(() => {
    const map = new maplibregl.Map({
      container: box.current!,
      style: baseStyle(),
      bounds: regionBounds,
      fitBoundsOptions: { padding: 30 },
      attributionControl: { compact: true },
      maxZoom: 15.5,
    })
    mapRef.current = map
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')
    map.on('load', () => {
      map.addSource('mandals', { type: 'geojson', data: mandalsGeo, promoteId: 'id' })
      map.addSource('villages', { type: 'geojson', data: villagesGeo, promoteId: 'id' })
      map.addSource('acs', { type: 'geojson', data: acGeo, promoteId: 'id' })
      map.addSource('district', { type: 'geojson', data: districtGeo })
      map.addLayer({
        id: 'mandal-fill', type: 'fill', source: 'mandals',
        paint: {
          'fill-color': acColorExpr('a', acTints),
          'fill-opacity': ['case', ['boolean', ['feature-state', 'sel'], false], 0.12, ['boolean', ['feature-state', 'hl'], false], 0.5, 0.32],
        },
      })
      map.addLayer({
        id: 'village-fill', type: 'fill', source: 'villages',
        paint: {
          'fill-color': ['match', ['coalesce', ['feature-state', 'st'], 'none'], 'ws', '#d6a93b', 'add', '#e7bf5a', 'ex', '#64748b', 'rgba(0,0,0,0)'] as unknown as ExpressionSpecification,
          'fill-opacity': ['match', ['coalesce', ['feature-state', 'st'], 'none'], 'ws', 0.55, 'add', 0.7, 'ex', 0.35, 0] as unknown as ExpressionSpecification,
        },
      })
      map.addLayer({
        id: 'village-line', type: 'line', source: 'villages', minzoom: 8.2,
        paint: { 'line-color': '#334155', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 8.2, 0.12, 11, 0.45], 'line-width': 0.5 },
      })
      map.addLayer({ id: 'village-hover', type: 'line', source: 'villages', paint: { 'line-color': '#0b1220', 'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 2, 0] } })
      map.addLayer({ id: 'mandal-line', type: 'line', source: 'mandals', paint: { 'line-color': '#1e293b', 'line-width': 2.6, 'line-opacity': 0.55 } })
      map.addLayer({ id: 'mandal-sel', type: 'line', source: 'mandals', paint: { 'line-color': '#b8860b', 'line-width': ['case', ['boolean', ['feature-state', 'sel'], false], 3.6, 0] } })
      map.addLayer({ id: 'ac-line', type: 'line', source: 'acs', paint: { 'line-color': acColorExpr('id', acColors), 'line-width': ['case', ['boolean', ['feature-state', 'hl'], false], 4.5, 2.6], 'line-dasharray': [3, 1.5] } })
      map.addLayer({ id: 'district-line', type: 'line', source: 'district', paint: { 'line-color': '#0b1220', 'line-width': 3.2 } })

      // labels as HTML markers (raster basemaps carry no glyphs)
      for (const c of data.constituencies) {
        const el = document.createElement('div')
        el.className = 'map-label map-label--ac'
        el.innerHTML = `<span class="map-label__dot" style="background:${acColors[c.id]}"></span>${c.name}`
        markers.current.ac.push(new maplibregl.Marker({ element: el }).setLngLat(c.labelPoint).addTo(map))
      }
      for (const m of data.mandals) {
        if (!m.labelPoint) continue
        const el = document.createElement('div')
        el.className = 'map-label map-label--mandal'
        el.dataset.id = m.id
        el.textContent = m.name
        markers.current.mandal.push(new maplibregl.Marker({ element: el }).setLngLat(m.labelPoint).addTo(map))
      }
      const zoomLabels = () => {
        const z = map.getZoom()
        for (const mk of markers.current.mandal) mk.getElement().style.display = z >= 8.3 && propsRef.current.layers.labels ? '' : 'none'
        for (const mk of markers.current.ac) mk.getElement().style.display = z < 9.6 && propsRef.current.layers.labels ? '' : 'none'
      }
      map.on('zoom', zoomLabels)
      zoomLabels()

      let hovered: string | null = null
      map.on('mousemove', (e) => {
        const f = map.queryRenderedFeatures(e.point, { layers: ['village-fill', 'mandal-fill'] })
        const vf = f.find((x) => x.layer.id === 'village-fill')
        const mf = f.find((x) => x.layer.id === 'mandal-fill')
        const pr = propsRef.current
        if (hovered) map.setFeatureState({ source: 'villages', id: hovered }, { hover: false })
        hovered = null
        if (!vf && !mf) { setHover(null); map.getCanvas().style.cursor = ''; return }
        map.getCanvas().style.cursor = 'pointer'
        if (pr.clickTarget === 'village' && vf) {
          const v = villageById.get(String(vf.properties.id))
          if (!v) return
          hovered = v.id
          map.setFeatureState({ source: 'villages', id: v.id }, { hover: true })
          const viaM = pr.ws.mandals.includes(v.mandalId)
          const status = viaM ? (pr.ws.excluded.includes(v.id) ? 'Excluded from workspace · click to add back' : 'In workspace · click to exclude')
            : pr.ws.extra.includes(v.id) ? 'Added to workspace · click to remove' : 'Click to add to workspace'
          const lines = [
            `${v.areaType} · ${v.mandalName} mandal · ${v.acName}`,
            v.population ? `Population ${fmt(v.population)} · SC ${pct((v.sc / v.population) * 100)} · ST ${pct((v.st / v.population) * 100)}` : 'Un-inhabited (Census 2011)',
          ]
          if (v.casteProfile) {
            const r = v.casteProfile.religion
            const tot = v.casteProfile.records || 1
            lines.push(`Roll: Hindu ${pct((r.hindu / tot) * 100)} · Muslim ${pct((r.muslim / tot) * 100)} · ${fmt(v.casteProfile.records)} electors`)
          }
          setHover({ x: e.point.x, y: e.point.y, html: { kicker: 'Village', title: v.name, lines, status } })
        } else if (mf) {
          const m = mandalById.get(String(mf.properties.id))
          if (!m) return
          const on = pr.ws.mandals.includes(m.id)
          const lines = [
            `${m.district} · ${m.acIds.map((a) => data.constituencies.find((c) => c.id === a)!.name).join(' + ')}`,
            `Population ${fmt(m.population)} · SC ${pct(m.scPct)} · ST ${pct(m.stPct)}`,
            `Muslim ${m.muslim === null ? 'unavailable at this level' : pct(m.muslimPct)} · Urban ${pct(m.urbanPct)}`,
          ]
          setHover({ x: e.point.x, y: e.point.y, html: { kicker: m.split ? 'Mandal · split across ACs' : 'Mandal', title: m.name, lines, status: pr.clickTarget === 'mandal' ? (on ? 'Selected · click to remove' : 'Click to select whole mandal') : undefined } })
        }
      })
      map.on('mouseout', () => setHover(null))
      map.on('click', (e) => {
        const pr = propsRef.current
        const f = map.queryRenderedFeatures(e.point, { layers: pr.clickTarget === 'village' ? ['village-fill'] : ['mandal-fill'] })
        if (!f.length) return
        const id = String(f[0].properties.id)
        if (pr.clickTarget === 'village') pr.onVillageClick(id)
        else pr.onMandalClick(id)
      })
      map.resize()
      map.fitBounds(regionBounds, { padding: 30, duration: 0 })
      setReady(true)
    })
    return () => map.remove()
  }, [])

  // feature states for selection
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const next = new Map<string, string>()
    const sel = new Set(p.ws.mandals)
    const ex = new Set(p.ws.excluded)
    for (const id of p.wsIds) next.set(id, sel.has(villageById.get(id)!.mandalId) ? 'ws' : 'add')
    for (const id of ex) if (sel.has(villageById.get(id)?.mandalId ?? '')) next.set(id, 'ex')
    const prev = prevState.current.v
    for (const id of prev.keys()) if (!next.has(id)) map.setFeatureState({ source: 'villages', id }, { st: 'none' })
    for (const [id, s] of next) if (prev.get(id) !== s) map.setFeatureState({ source: 'villages', id }, { st: s })
    prevState.current.v = next
    for (const id of prevState.current.m) if (!sel.has(id)) map.setFeatureState({ source: 'mandals', id }, { sel: false })
    for (const id of sel) map.setFeatureState({ source: 'mandals', id }, { sel: true })
    prevState.current.m = sel
    for (const mk of markers.current.mandal) mk.getElement().classList.toggle('map-label--selected', sel.has(mk.getElement().dataset.id ?? ''))
  }, [p.ws, p.wsIds, ready])

  // highlight from filters
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    for (const m of data.mandals) map.setFeatureState({ source: 'mandals', id: m.id }, { hl: m.id === p.highlightMandal })
    for (const c of data.constituencies) map.setFeatureState({ source: 'acs', id: c.id }, { hl: c.id === p.highlightAc })
  }, [p.highlightMandal, p.highlightAc, ready])

  // layer visibility
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const vis = (on: boolean) => (on ? 'visible' : 'none')
    map.setLayoutProperty('mandal-fill', 'visibility', vis(p.layers.mandals))
    map.setLayoutProperty('mandal-line', 'visibility', vis(p.layers.mandals))
    map.setLayoutProperty('village-line', 'visibility', vis(p.layers.villages))
    map.setLayoutProperty('ac-line', 'visibility', vis(p.layers.acBorders))
    map.setLayoutProperty('district-line', 'visibility', vis(p.layers.districtBoundary))
    map.fire('zoom')
  }, [p.layers, ready])

  // basemap
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    map.setLayoutProperty('light', 'visibility', p.basemap === 'light' ? 'visible' : 'none')
    map.setLayoutProperty('satellite', 'visibility', p.basemap === 'satellite' ? 'visible' : 'none')
    if (GOOGLE_KEY) map.setLayoutProperty('google', 'visibility', p.basemap === 'google' ? 'visible' : 'none')
  }, [p.basemap, ready])

  // focus on filter change
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    map.fitBounds(p.focusBounds ?? regionBounds, { padding: 40, duration: 700 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.focusKey, ready])

  const fitSelection = () => {
    const map = mapRef.current
    if (!map) return
    let b: Bounds | null = null
    for (const id of p.wsIds) {
      const v = villageById.get(id)
      if (!v?.bbox) continue
      b = b ? [Math.min(b[0], v.bbox[0]), Math.min(b[1], v.bbox[1]), Math.max(b[2], v.bbox[2]), Math.max(b[3], v.bbox[3])] : [...v.bbox]
    }
    map.fitBounds(b ?? p.focusBounds ?? regionBounds, { padding: 50, duration: 700 })
  }

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const t = setTimeout(() => {
      map.resize()
      if (full) fitSelection()
    }, 60)
    document.body.style.overflow = full ? 'hidden' : ''
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false)
    window.addEventListener('keydown', onKey)
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full])

  const btn = 'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition'
  return (
    <div className={cx('relative overflow-hidden border border-ink-100 bg-white shadow-card', full ? 'fixed inset-0 z-50 rounded-none' : 'h-[560px] rounded-2xl xl:sticky xl:top-4 xl:h-[calc(100vh-2rem)] xl:max-h-[920px]')}>
      <div ref={box} className="absolute inset-0" />
      <div className="pointer-events-none absolute left-3 top-3 flex max-w-[70%] flex-col gap-2">
        <div className="pointer-events-auto rounded-xl bg-white/95 px-3 py-2 shadow-lift ring-1 ring-ink-100 backdrop-blur">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-ink-400">{p.scopeKicker}</p>
          <p className="font-display text-[14px] font-extrabold text-ink-950">{p.scopeName}</p>
          <p className="text-[11px] text-ink-500">Click {p.clickTarget === 'village' ? 'villages' : 'mandals'} to {p.clickTarget === 'village' ? 'add, exclude or remove' : 'select or remove'}</p>
        </div>
        <div className="pointer-events-auto flex gap-1 rounded-xl bg-white/95 p-1 shadow-lift ring-1 ring-ink-100">
          {(['light', 'satellite', ...(GOOGLE_KEY ? ['google'] : [])] as BasemapMode[]).map((b) => (
            <button key={b} onClick={() => p.onBasemap(b)} className={cx(btn, p.basemap === b ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-ink-100')}>
              {b === 'light' ? 'Light' : b === 'satellite' ? 'Satellite' : 'Google Satellite'}
            </button>
          ))}
        </div>
      </div>
      <div className="absolute bottom-8 right-3 flex flex-col items-end gap-2">
        <div className="rounded-xl bg-white/95 p-2.5 shadow-lift ring-1 ring-ink-100">
          <p className="mb-1.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-ink-400">Assembly constituencies</p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
            {data.constituencies.map((c) => (
              <span key={c.id} className="flex items-center gap-1.5 text-[10.5px] font-medium text-ink-700">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: acColors[c.id] }} />
                {c.name}
              </span>
            ))}
          </div>
          <div className="mt-2 flex gap-3 border-t border-ink-100 pt-1.5 text-[10.5px] text-ink-600">
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-gold-500/70" />Workspace</span>
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-slate-500/50" />Excluded</span>
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" />Split mandal</span>
          </div>
        </div>
      </div>
      <div className="absolute right-12 top-3 flex gap-1.5">
        <button onClick={fitSelection} className={cx(btn, 'bg-white/95 text-ink-700 shadow-lift ring-1 ring-ink-100 hover:bg-white')}>
          <Crosshair className="h-3.5 w-3.5" /> Fit to selection
        </button>
        <button onClick={() => setFull((f) => !f)} className={cx(btn, 'bg-ink-900 text-white shadow-lift hover:bg-ink-800')}>
          {full ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />} {full ? 'Exit full screen' : 'Full screen'}
        </button>
      </div>
      {hover ? (
        <div className="pointer-events-none absolute z-10 w-[260px] rounded-xl bg-ink-950/95 px-3 py-2.5 text-white shadow-lift" style={{ left: Math.min(hover.x + 14, (box.current?.clientWidth ?? 600) - 270), top: Math.max(hover.y - 10, 8) }}>
          <p className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-gold-300">{hover.html.kicker}</p>
          <p className="font-display text-[14px] font-bold">{hover.html.title}</p>
          {hover.html.lines.map((l) => (
            <p key={l} className="mt-0.5 text-[11px] leading-4 text-ink-200">{l}</p>
          ))}
          {hover.html.status ? <p className="mt-1.5 border-t border-white/10 pt-1.5 text-[11px] font-semibold text-gold-300">{hover.html.status}</p> : null}
        </div>
      ) : null}
    </div>
  )
}
