import { miniJourney } from "@/lib/mini-journey";

export function MiniJourney({ points }: { points: { lat: number; lng: number }[] }) {
  const j = miniJourney(points);
  return (
    <svg
      width="84"
      height="84"
      viewBox="0 0 84 84"
      aria-hidden="true"
      className="shrink-0 rounded-[18px] bg-[#F0E6E1]"
    >
      {j && (
        <>
          {j.d && (
            <path d={j.d} stroke="#A13923" strokeWidth="2" strokeDasharray="3 4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          )}
          <circle cx={j.start.x} cy={j.start.y} r="5" fill="#396850" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx={j.end.x} cy={j.end.y} r="5" fill="#A13923" stroke="#FFFFFF" strokeWidth="1.5" />
        </>
      )}
    </svg>
  );
}
