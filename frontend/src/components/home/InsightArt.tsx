import type { CSSProperties, ReactNode } from 'react'

// Editorial artwork for homepage insight cards, in the spirit of
// research-publisher collage art (grey forms, one accent green, a chart line)
// — generated as SVG so there's no stock photography to license or load.
// Lines draw in (.gx-line, pathLength 100) and pixel squares pop in (.gx-px)
// on page load; both are disabled under prefers-reduced-motion (index.css).
export type ArtVariant = 'approach' | 'verify' | 'tax' | 'checklist' | 'exit' | 'advisor'

const G = {
  ground: '#eef1f0', grey1: '#d6dad8', grey2: '#b9bfbc', grey3: '#7d8481', ink: '#111111',
  green: 'var(--hp-teal)', deep: 'var(--hp-teal-deep)', mint: '#bfe8d2', forest: 'var(--hp-forest)',
}
const f = (fill: string): CSSProperties => ({ fill })
const s = (stroke: string, width = 3): CSSProperties => ({ fill: 'none', stroke, strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round' })
const i = (n: number) => ({ '--i': n }) as CSSProperties
const d = (n: number) => ({ '--d': n }) as CSSProperties

// A small cluster of "data pixels" — the recurring motif.
function Pixels({ x, y, cells }: { x: number; y: number; cells: [number, number, string][] }) {
  return (
    <g>
      {cells.map(([cx, cy, c], k) => (
        <rect key={k} className="gx-px" x={x + cx * 13} y={y + cy * 13} width={11} height={11} style={{ ...f(c), ...d(k) }} />
      ))}
    </g>
  )
}

const ART: Record<ArtVariant, ReactNode> = {
  // Skyline of grey towers, one green; a rising return line over it.
  approach: (
    <>
      <circle cx={285} cy={95} r={78} style={f(G.grey1)} />
      <circle cx={330} cy={70} r={34} style={f(G.mint)} />
      {[[40, 120, 34], [80, 90, 30], [116, 140, 26], [148, 70, 36], [190, 110, 28], [224, 130, 32], [262, 85, 30], [298, 150, 26]].map(([x, h, w], k) => (
        <rect key={k} x={x} y={240 - h} width={w} height={h} style={f(k === 3 ? G.green : k % 2 ? G.grey2 : G.grey1)} />
      ))}
      <path className="gx-line" pathLength={100} d="M20 180 L80 160 L130 168 L185 120 L240 128 L300 78 L370 48" style={{ ...s(G.ink, 3), ...i(0) }} />
      <circle className="gx-px" cx={370} cy={48} r={6} style={{ ...f(G.green), ...d(8) }} />
      <Pixels x={22} y={24} cells={[[0, 0, G.green], [1, 0, G.mint], [0, 1, G.deep], [2, 1, G.green], [1, 2, G.mint]]} />
    </>
  ),
  // Two registry documents, a verified seal.
  verify: (
    <>
      <rect x={70} y={40} width={150} height={185} style={f(G.grey1)} />
      <rect x={100} y={22} width={150} height={185} style={f('#ffffff')} />
      {[0, 1, 2, 3, 4, 5].map((k) => <rect key={k} x={118} y={52 + k * 22} width={k % 3 === 2 ? 70 : 112} height={7} style={f(k === 0 ? G.ink : G.grey2)} />)}
      <circle cx={270} cy={160} r={46} style={f(G.green)} />
      <path className="gx-line" pathLength={100} d="M250 160 L265 175 L292 146" style={{ ...s(G.ink, 6), ...i(0) }} />
      <Pixels x={300} y={40} cells={[[0, 0, G.mint], [1, 0, G.green], [1, 1, G.deep], [2, 1, G.mint], [2, 2, G.green]]} />
    </>
  ),
  // A globe and a cross-border arc between two points.
  tax: (
    <>
      <circle cx={200} cy={130} r={92} style={f(G.grey1)} />
      <ellipse cx={200} cy={130} rx={92} ry={34} style={s(G.grey2, 2)} />
      <ellipse cx={200} cy={130} rx={40} ry={92} style={s(G.grey2, 2)} />
      <line x1={108} y1={130} x2={292} y2={130} style={s(G.grey2, 2)} />
      <path className="gx-line" pathLength={100} d="M140 165 Q200 20 268 98" style={{ ...s(G.green, 4), ...i(0) }} />
      <circle cx={140} cy={165} r={8} style={f(G.ink)} />
      <circle className="gx-px" cx={268} cy={98} r={9} style={{ ...f(G.green), ...d(6) }} />
      <Pixels x={312} y={170} cells={[[0, 0, G.green], [1, 0, G.mint], [0, 1, G.mint], [1, 1, G.deep], [2, 0, G.green]]} />
    </>
  ),
  // A checklist, first items ticked.
  checklist: (
    <>
      <rect x={90} y={26} width={220} height={190} style={f('#ffffff')} />
      {[0, 1, 2, 3, 4].map((k) => (
        <g key={k}>
          <rect x={112} y={46 + k * 33} width={20} height={20} style={k < 3 ? f(G.green) : s(G.grey3, 2)} />
          <rect x={146} y={52 + k * 33} width={k % 2 ? 110 : 140} height={8} style={f(k < 3 ? G.ink : G.grey2)} />
        </g>
      ))}
      <path className="gx-line" pathLength={100} d="M30 200 L70 190 L110 196" style={{ ...s(G.grey3, 3), ...i(0) }} />
      <Pixels x={330} y={36} cells={[[0, 0, G.green], [0, 1, G.mint], [1, 1, G.green], [1, 2, G.deep]]} />
    </>
  ),
  // Money moving home: two nodes, a returning arc.
  exit: (
    <>
      <circle cx={110} cy={135} r={58} style={f(G.grey1)} />
      <circle cx={300} cy={110} r={44} style={f(G.mint)} />
      <path className="gx-line" pathLength={100} d="M150 92 Q210 20 272 78" style={{ ...s(G.ink, 3), ...i(0) }} />
      <path className="gx-line" pathLength={100} d="M268 150 Q205 230 148 178" style={{ ...s(G.green, 4), ...i(2) }} />
      <path d="M154 170 L146 180 L158 184" style={s(G.green, 4)} />
      <text x={110} y={148} textAnchor="middle" style={{ ...f(G.ink), fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 40 }}>₹</text>
      <Pixels x={30} y={26} cells={[[0, 0, G.mint], [1, 0, G.green], [2, 0, G.deep], [1, 1, G.green]]} />
    </>
  ),
  // A target: options narrowing to a shortlist.
  advisor: (
    <>
      {[96, 70, 44].map((r, k) => <circle key={r} cx={200} cy={125} r={r} style={f([G.grey1, G.grey2, '#ffffff'][k])} />)}
      <circle cx={200} cy={125} r={18} style={f(G.green)} />
      {[[60, 40], [340, 60], [70, 210], [330, 200], [200, 14]].map(([x, y], k) => (
        <g key={k}>
          <path className="gx-line" pathLength={100} d={`M${x} ${y} L200 125`} style={{ ...s(G.grey3, 1.5), ...i(k) }} />
          <rect className="gx-px" x={x - 6} y={y - 6} width={12} height={12} style={{ ...f(k === 1 ? G.green : G.ink), ...d(k) }} />
        </g>
      ))}
    </>
  ),
}

export default function InsightArt({ variant, className = '' }: { variant: ArtVariant; className?: string }) {
  return (
    <div className={`gx-art overflow-hidden bg-[#eef1f0] ${className}`}>
      <svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" className="w-full h-full block" aria-hidden="true">
        <rect width={400} height={240} style={f(G.ground)} />
        {ART[variant]}
      </svg>
    </div>
  )
}
