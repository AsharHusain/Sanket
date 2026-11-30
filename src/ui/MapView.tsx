import L from 'leaflet'
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Circle, MapContainer, Marker, Polygon, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { SECTORS, VILLAGE_CENTRE } from '../lib/geo'
import type { Request, State } from '../lib/types'
import { landmarkLabel, mergeBadge, TRIAGE_COLOUR } from './labels'
import { MapOverlays } from './MapOverlays'
import { spreadPins } from './pins'
import './styles/map.css'

export interface MapViewProps {
  state: State
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)

/** Tag text, e.g. "Temple // Red // 3"; caps come from CSS. */
function tagText(req: Request): string {
  const place = landmarkLabel(req.landmarkId, req.sector)
  if (req.status === 'rescued') return `${place} // Rescued`
  const word = req.triage === 'BLACK' ? 'Deceased' : req.triage[0] + req.triage.slice(1).toLowerCase()
  return `${place} // ${word} // ${req.people}`
}

/** Dashed corner brackets, solid centre square, black tag, and an optional lock-on range ring. */
function pinHtml(req: Request, fresh: boolean, spread: boolean): string {
  const c = TRIAGE_COLOUR[req.triage]
  const dash = req.triage === 'BLACK' ? ' stroke-dasharray="5 4"' : ''
  const range = fresh
    ? `<svg class="pin-range" viewBox="-100 -100 200 200" aria-hidden="true"><circle r="76"/><path d="M0 -82l-6 -10h12zM0 82l-6 10h12zM-82 0l-10 -6v12zM82 0l10 -6v12z"/></svg>`
    : ''
  return `<div class="pin${spread ? ' pin-left' : ''}" style="--c:${c}" role="img" aria-label="${esc(tagText(req))}">${range}<svg class="pin-brk" viewBox="-40 -40 80 80" aria-hidden="true"><path class="brk" d="M-40 -26V-40H-26M26 -40H40V-26M40 26V40H26M-26 40H-40V26"${dash}/><rect class="dash" x="-40" y="-40" width="80" height="80"/><rect x="-7" y="-7" width="14" height="14" fill="${c}"/></svg><span class="pin-tag">${esc(tagText(req))}</span></div>`
}

function PinMarker({ req, pos, fresh, spread, children }: { req: Request; pos: [number, number]; fresh: boolean; spread: boolean; children: React.ReactNode }) {
  const html = pinHtml(req, fresh, spread)
  const icon = useMemo(() => L.divIcon({ className: 'hud-pin', html, iconSize: [0, 0] }), [html])
  return (
    <Marker position={pos} icon={icon} keyboard={false}>
      {children}
    </Marker>
  )
}

const VILLAGE_BOUNDS = SECTORS.flatMap(s => s.polygon)

/** Fit all four sectors once, clear of the intercept box (left) and the feed (bottom). */
function FitVillage() {
  const map = useMap()
  const done = useRef(false)
  useEffect(() => {
    if (done.current) return
    done.current = true
    map.fitBounds(VILLAGE_BOUNDS, { paddingTopLeft: [360, 24], paddingBottomRight: [24, 240], animate: false })
  }, [map])
  return null
}

/** Sector name pinned inside the sector's north-west corner, away from the pins. */
function sectorLabelIcon(id: number) {
  return L.divIcon({ className: 'sector-label', html: `<span>Sector ${id}</span>`, iconSize: [0, 0] })
}

/**
 * Dark Leaflet map centred on the village: sector outlines, bracket targets, confidence rings,
 * and HUD overlays (rendered inside the map container so the polygons stay its direct children).
 */
export function MapView({ state }: MapViewProps) {
  const pins = spreadPins(state.requests)
  const newest = state.reports.at(-1)?.id
  return (
    <div className="map-container">
      <MapContainer center={VILLAGE_CENTRE} zoom={15} className="leaflet-root">
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          className="osm-dark"
        />
        <FitVillage />

        {SECTORS.map(sec => {
          const flashing = sec.id === state.flashSector
          return (
            <Polygon
              key={`${sec.id}-${flashing}`}
              positions={sec.polygon}
              className={flashing ? 'sector-flash' : undefined}
              pathOptions={{
                color: flashing ? '#6cc7e8' : '#2f4650',
                weight: flashing ? 3 : 1.5,
                dashArray: flashing ? undefined : '8 7',
                fillColor: '#6cc7e8',
                fillOpacity: flashing ? 0.18 : 0,
                className: flashing ? 'sector-flash' : '',
              }}
            />
          )
        })}

        {SECTORS.map(sec => (
          <Marker
            key={`label-${sec.id}`}
            position={[Math.max(...sec.polygon.map(p => p[0])), Math.min(...sec.polygon.map(p => p[1]))]}
            icon={sectorLabelIcon(sec.id)}
            interactive={false}
            keyboard={false}
          />
        ))}

        {state.requests.map(req => {
          const colour = TRIAGE_COLOUR[req.triage]
          const badge = mergeBadge(req, state.reports)
          const pos = pins.get(req.id)!
          const spread = pos[0] !== req.lat || pos[1] !== req.lng
          // Tags point inward so they never run off the map edge.
          const tagLeft = req.lng > VILLAGE_CENTRE[1]
          return (
            <Fragment key={req.id}>
              <Circle
                center={[req.lat, req.lng]}
                radius={req.ringM}
                pathOptions={{ color: colour, fillColor: colour, fillOpacity: 0.06, weight: 1, dashArray: '4 4' }}
              />
              {spread && (
                <Polyline positions={[pos, [req.lat, req.lng]]} pathOptions={{ color: colour, weight: 1, dashArray: '3 4' }} />
              )}
              <PinMarker req={req} pos={pos} spread={tagLeft} fresh={!!newest && req.reportIds.includes(newest)}>
                <Tooltip direction="top" offset={[0, -34]} className="hud-tip">
                  <strong>{landmarkLabel(req.landmarkId, req.sector)}</strong>
                  <div>{`${req.triage} // ${req.people} people // ${req.status}`}</div>
                  {req.team && <div>{`Team: ${req.team}`}</div>}
                  {badge && <div>{badge}</div>}
                </Tooltip>
              </PinMarker>
            </Fragment>
          )
        })}

        <MapOverlays state={state} />
      </MapContainer>
    </div>
  )
}
