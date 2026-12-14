type Point = { lat: number; lng: number };
type Xy = { x: number; y: number };

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Projects a chronological list of points into a small square SVG sketch (north up). */
export function miniJourney(
  points: Point[],
  size = 84,
  pad = 14,
): { d: string; start: Xy; end: Xy } | null {
  if (points.length === 0) return null;
  const center = size / 2;
  const meanLat = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const k = Math.cos((meanLat * Math.PI) / 180);
  const proj = points.map((p) => ({ x: p.lng * k, y: -p.lat }));
  const xs = proj.map((p) => p.x);
  const ys = proj.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const w = maxX - minX;
  const h = maxY - minY;
  if (w === 0 && h === 0) {
    const c = { x: center, y: center };
    return { d: "", start: c, end: c };
  }
  const scale = (size - 2 * pad) / Math.max(w, h);
  const out = proj.map((p) => ({
    x: round1(center + (p.x - (minX + maxX) / 2) * scale),
    y: round1(center + (p.y - (minY + maxY) / 2) * scale),
  }));
  const d = out.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
  return { d, start: out[0], end: out[out.length - 1] };
}

/** Same projection as `miniJourney`, fitted to a width × height rectangle (north up). */
export function journeySketch(
  points: Point[],
  width: number,
  height: number,
  pad: number,
): { d: string; dots: Xy[] } | null {
  if (points.length === 0) return null;
  const meanLat = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const k = Math.cos((meanLat * Math.PI) / 180);
  const proj = points.map((p) => ({ x: p.lng * k, y: -p.lat }));
  const xs = proj.map((p) => p.x);
  const ys = proj.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const w = maxX - minX;
  const h = maxY - minY;
  const center = { x: width / 2, y: height / 2 };
  if (w === 0 && h === 0) return { d: "", dots: points.map(() => center) };
  const scale = Math.min(w === 0 ? Infinity : (width - 2 * pad) / w, h === 0 ? Infinity : (height - 2 * pad) / h);
  const dots = proj.map((p) => ({
    x: round1(center.x + (p.x - (minX + maxX) / 2) * scale),
    y: round1(center.y + (p.y - (minY + maxY) / 2) * scale),
  }));
  return { d: dots.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" "), dots };
}
