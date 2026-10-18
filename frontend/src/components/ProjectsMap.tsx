import { useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'
import { divIcon } from 'leaflet'
import { Link } from 'react-router-dom'
import type { Project } from '../lib/api'
import { fmt } from '../lib/constants'
import 'leaflet/dist/leaflet.css'

const BENGALURU_CENTER: [number, number] = [12.9716, 77.5946]

export function pinIcon(color: string) {
  return divIcon({
    className: '',
    html: `<span style="display:block;width:16px;height:16px;border-radius:50%;background:${color};border:2px solid var(--cream,#f3e8d6);box-shadow:0 1px 4px rgba(0,0,0,0.4)"></span>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    popupAnchor: [0, -8],
  })
}

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [40, 40] })
    else if (points.length === 1) map.setView(points[0], 13)
  }, [map, points])
  return null
}

export default function ProjectsMap({ projects, audience, usd }: { projects: Project[]; audience: string; usd: number }) {
  const pinned = projects.filter((p) => p.lat && p.lng)
  const points: [number, number][] = pinned.map((p) => [p.lat as number, p.lng as number])
  const cr = (n: number) => (Number(n) / 10000000).toFixed(2)

  return (
    <div className="border border-[color-mix(in_srgb,var(--ink)_20%,transparent)]">
      <MapContainer
        center={points[0] || BENGALURU_CENTER}
        zoom={11}
        scrollWheelZoom={false}
        style={{ height: '520px', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={points} />
        {pinned.map((p) => (
          <Marker key={p.id} position={[p.lat as number, p.lng as number]} icon={pinIcon(p.presentation?.accent || '#a9803f')}>
            <Popup minWidth={200}>
              <div style={{ fontFamily: 'Jost, sans-serif' }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{p.name}</div>
                <div style={{ fontSize: 12, color: '#555', marginBottom: 6 }}>{p.micro_market}</div>
                <div style={{ fontSize: 13, marginBottom: 8 }}>
                  ₹ {cr(p.price_min_inr)} – {cr(p.price_max_inr)} Cr
                  {audience === 'nri' && ` · $${fmt(Math.round(Number(p.price_min_inr) / usd / 1000))}k+`}
                </div>
                <Link to={`/projects/${p.slug}`} style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--terra, #6d2a35)' }}>
                  View →
                </Link>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      {projects.length > pinned.length && (
        <p className="px-4 py-2.5 text-[14px] text-[color-mix(in_srgb,var(--ink)_45%,transparent)] border-t border-[color-mix(in_srgb,var(--ink)_15%,transparent)]">
          {projects.length - pinned.length} matching project{projects.length - pinned.length === 1 ? '' : 's'} without map coordinates not shown.
        </p>
      )}
    </div>
  )
}
