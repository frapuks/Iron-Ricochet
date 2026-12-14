import { journeySketch } from "@/lib/mini-journey";

const W = 350;
const H = 170;

export function JourneySketch({ points, ariaLabel }: { points: { lat: number; lng: number }[]; ariaLabel: string }) {
  const sketch = journeySketch(points, W, H, 24);
  const dots = sketch?.dots ?? [];
  const last = dots.length - 1;
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className="rounded-3xl bg-[#F0E6E1]">
      {sketch?.d && (
        <path d={sketch.d} stroke="#A13923" strokeWidth="2.5" strokeDasharray="5 6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {dots.map((dot, i) =>
        i === 0 && last > 0 ? (
          <circle key={i} cx={dot.x} cy={dot.y} r="7" fill="#396850" />
        ) : i === last ? (
          <g key={i}>
            <circle cx={dot.x} cy={dot.y} r="15" fill="#A13923" opacity="0.15" />
            <circle cx={dot.x} cy={dot.y} r="8" fill="#A13923" />
          </g>
        ) : (
          <circle key={i} cx={dot.x} cy={dot.y} r="5" fill="#57423D" />
        ),
      )}
    </svg>
  );
}
