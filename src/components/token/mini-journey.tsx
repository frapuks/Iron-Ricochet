import { miniJourney } from "@/lib/mini-journey";

export function MiniJourney({ points }: { points: { lat: number; lng: number }[] }) {
  const j = miniJourney(points);
  return (
    <svg
      width="84"
      height="84"
      viewBox="0 0 84 84"
      aria-hidden="true"
      className="shrink-0 rounded-[18px] bg-sand"
    >
      {j && (
        <>
          {j.d && (
            <path d={j.d} strokeWidth="2" strokeDasharray="3 4" fill="none" strokeLinecap="round" strokeLinejoin="round" className="stroke-primary" />
          )}
          <circle cx={j.start.x} cy={j.start.y} r="5" strokeWidth="1.5" className="fill-secondary stroke-white" />
          <circle cx={j.end.x} cy={j.end.y} r="5" strokeWidth="1.5" className="fill-primary stroke-white" />
        </>
      )}
    </svg>
  );
}
