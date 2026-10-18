// Three-layer parallax city skyline — pure SVG rectangles (no hand-drawn
// paths), each layer a seamlessly tiled strip that drifts sideways at its
// own speed. Deterministic seeded generator so the skyline is stable across
// renders (no hydration/flicker), not visual noise from Math.random().
function seededRandom(seed: number) {
  let s = seed
  return () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
}

interface Building { x: number; w: number; h: number }
interface Skyline { buildings: Building[]; totalWidth: number }

function buildSkyline(seed: number, count: number, minH: number, maxH: number, minW: number, maxW: number, minGap: number, maxGap: number): Skyline {
  const rand = seededRandom(seed)
  let x = 0
  const buildings: Building[] = []
  for (let i = 0; i < count; i++) {
    const w = minW + rand() * (maxW - minW)
    const h = minH + rand() * (maxH - minH)
    buildings.push({ x, w, h })
    x += w + minGap + rand() * (maxGap - minGap)
  }
  return { buildings, totalWidth: x }
}

const LAYER_HEIGHT = 220

// Sparse, with generous gaps — a background hint, not a solid gray band.
const FAR = buildSkyline(11, 9, 40, 80, 20, 34, 30, 60)
const MID = buildSkyline(23, 7, 60, 120, 26, 44, 26, 54)
const NEAR = buildSkyline(37, 5, 90, 170, 34, 60, 34, 66)

function SkylineLayer({ skyline, opacity, duration, color }: { skyline: Skyline; opacity: number; duration: number; color: string }) {
  const { buildings, totalWidth } = skyline
  return (
    <svg
      className="city-drift absolute bottom-0 left-0 h-full"
      style={{ width: '200%', animationDuration: `${duration}s` }}
      viewBox={`0 0 ${totalWidth * 2} ${LAYER_HEIGHT}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
    >
      {[0, totalWidth].map((offset) => (
        <g key={offset} transform={`translate(${offset}, 0)`} fill={color} fillOpacity={opacity}>
          {buildings.map((b, i) => (
            <rect key={i} x={b.x} y={LAYER_HEIGHT - b.h} width={b.w} height={b.h} />
          ))}
        </g>
      ))}
    </svg>
  )
}

// Normal-flow closing strip (not overlaid on the text above it) — sits at
// the base of the hero as a horizon line, so there's no risk of buildings
// colliding with the stat captions above it regardless of viewport width.
// `color` defaults to the Apple hero's ink tone; pass a light color (e.g.
// seafoam) when the hero background is dark, for a night-skyline effect.
export default function CityscapeBackground({ color = 'var(--a-ink)' }: { color?: string }) {
  return (
    <div className="relative h-[100px] md:h-[150px] overflow-hidden" aria-hidden>
      <SkylineLayer skyline={FAR} opacity={0.06} duration={90} color={color} />
      <SkylineLayer skyline={MID} opacity={0.1} duration={60} color={color} />
      <SkylineLayer skyline={NEAR} opacity={0.15} duration={38} color={color} />
    </div>
  )
}
