// Leaf shapes swaying behind the homepage's glass surfaces. Fixed to the
// viewport and decorative only; styles and the phone / reduced-motion
// fallbacks are in index.css (.gt-leaves, .gt-leaf).
const LEAVES = [
  { cls: 'gt-w1', style: { width: 300, height: 300, left: '-3%', top: '12%', background: '#2FBF71', opacity: 0.8 } },
  { cls: 'gt-w2', style: { width: 260, height: 260, right: '4%', top: '4%', background: '#B8E04A', opacity: 0.8 } },
  { cls: 'gt-w3', style: { width: 320, height: 320, right: '18%', top: '38%', background: '#1E9E8F', opacity: 0.6 } },
  { cls: 'gt-w4', style: { width: 240, height: 240, left: '20%', bottom: '4%', background: '#FF8A5B', opacity: 0.65 } },
  { cls: 'gt-w5', style: { width: 280, height: 280, right: '-2%', bottom: '-6%', background: '#2FBF71', opacity: 0.55 } },
]

export default function GardenBackdrop() {
  return (
    <div className="gt-leaves" aria-hidden="true">
      {LEAVES.map((l) => <div key={l.cls} className={`gt-leaf ${l.cls}`} style={l.style} />)}
    </div>
  )
}
