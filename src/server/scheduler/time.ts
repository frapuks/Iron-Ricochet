import { todayInParis } from "@/lib/paris-date";

export type Slot = { hour: number; minute: number; dayOfMonth?: number };

const DEFAULT_ZONE = "Europe/Paris";

function offsetMs(at: Date, timeZone: string): number {
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value;
  const m = part?.match(/GMT([+-])(\d{2}):(\d{2})/);
  if (!m) return 0; // "GMT" alone means UTC
  const sign = m[1] === "-" ? -1 : 1;
  return sign * (Number(m[2]) * 60 + Number(m[3])) * 60_000;
}

/** The instant whose wall-clock time in `timeZone` is the given one (day overflow is normalised). */
function wallToInstant(y: number, mo: number, d: number, h: number, mi: number, timeZone: string): Date {
  const wall = Date.UTC(y, mo, d, h, mi);
  const first = wall - offsetMs(new Date(wall), timeZone);
  return new Date(wall - offsetMs(new Date(first), timeZone));
}

function zonedDate(at: Date, timeZone: string): { y: number; mo: number; d: number } {
  const [y, mo, d] = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(at)
    .split("-")
    .map(Number);
  return { y, mo: mo - 1, d };
}

/** Slot instants around `now`, in ascending order (enough days or months to cover both directions). */
function candidates(now: Date, slot: Slot, timeZone: string): Date[] {
  const { y, mo, d } = zonedDate(now, timeZone);
  const out: Date[] = [];
  if (slot.dayOfMonth === undefined) {
    for (let k = -2; k <= 2; k++) out.push(wallToInstant(y, mo, d + k, slot.hour, slot.minute, timeZone));
  } else {
    for (let k = -2; k <= 2; k++) out.push(wallToInstant(y, mo + k, slot.dayOfMonth, slot.hour, slot.minute, timeZone));
  }
  return out;
}

/** First instant strictly after `now` whose wall-clock time in `timeZone` is the slot. */
export function nextRunAt(now: Date, slot: Slot, timeZone = DEFAULT_ZONE): Date {
  return candidates(now, slot, timeZone).find((c) => c.getTime() > now.getTime())!;
}

/** Last slot instant at or before `now`. */
export function previousRunAt(now: Date, slot: Slot, timeZone = DEFAULT_ZONE): Date {
  return candidates(now, slot, timeZone)
    .filter((c) => c.getTime() <= now.getTime())
    .pop()!;
}

/** Identifies one occurrence of a slot: the Paris date (daily) or the Paris month (monthly). */
export function slotKey(at: Date, slot: Slot): string {
  const day = todayInParis(at);
  return slot.dayOfMonth === undefined ? day : day.slice(0, 7);
}

/** Rejects a slot that would never fire (or fire on the wrong day): dayOfMonth stops at 28 so every month has it. */
export function assertValidSlot(slot: Slot): void {
  const inRange = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
  if (!inRange(slot.hour, 0, 23)) throw new RangeError(`Invalid slot hour: ${slot.hour}`);
  if (!inRange(slot.minute, 0, 59)) throw new RangeError(`Invalid slot minute: ${slot.minute}`);
  if (slot.dayOfMonth !== undefined && !inRange(slot.dayOfMonth, 1, 28)) {
    throw new RangeError(`Invalid slot day of month: ${slot.dayOfMonth}`);
  }
}
