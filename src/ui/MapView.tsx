import { Fragment } from 'react'
import { Circle, CircleMarker, MapContainer, Polygon, TileLayer, Tooltip } from 'react-leaflet'
import { SECTORS, VILLAGE_CENTRE } from '../lib/geo'
import type { State } from '../lib/types'
import { landmarkLabel, mergeBadge, TRIAGE_COLOUR } from './labels'

export interface MapViewProps {
  state: State
}

/**
 * Leaflet map centred on the village with sector polygons, request pins, and confidence rings.
 */
export function MapView({ state }: MapViewProps) {
  return (
    <div className="map-container">
      <MapContainer center={VILLAGE_CENTRE} zoom={15} className="leaflet-root">
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {SECTORS.map(sec => {
          const flashing = sec.id === state.flashSector
          return (
            <Polygon
              key={`${sec.id}-${flashing}`}
              positions={sec.polygon}
              pathOptions={{
                color: flashing ? '#ff6f00' : '#455a64',
                weight: flashing ? 3 : 1,
                fillColor: flashing ? '#ff9800' : '#607d8b',
                fillOpacity: flashing ? 0.35 : 0.08,
                className: flashing ? 'sector-flash' : '',
              }}
            />
          )
        })}

        {state.requests.map(req => {
          const colour = TRIAGE_COLOUR[req.triage]
          const badge = mergeBadge(req, state.reports)
          return (
            <Fragment key={req.id}>
              <Circle
                center={[req.lat, req.lng]}
                radius={req.ringM}
                pathOptions={{
                  color: colour,
                  fillColor: colour,
                  fillOpacity: 0.12,
                  weight: 1,
                  dashArray: '4 4',
                }}
              />
              <CircleMarker
                center={[req.lat, req.lng]}
                radius={9}
                pathOptions={{
                  color: '#ffffff',
                  weight: 2,
                  fillColor: colour,
                  fillOpacity: 0.95,
                }}
              >
                <Tooltip>
                  <div className="map-tooltip">
                    <strong>{landmarkLabel(req.landmarkId, req.sector)}</strong>
                    <div>{`${req.triage} · ${req.people} people · ${req.status}`}</div>
                    {req.team && <div>{`Team: ${req.team}`}</div>}
                    {badge && <div>{badge}</div>}
                  </div>
                </Tooltip>
              </CircleMarker>
            </Fragment>
          )
        })}
      </MapContainer>
    </div>
  )
}
