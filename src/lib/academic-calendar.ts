import { getBratislavaClock } from "./schedule-timing.ts";

export type SeasonalNotice = {
  id: string;
  sessionStart: string;
  daysUntilSession: number;
};

// Winter semester 2026/27: 13 teaching weeks end on 18 Dec 2026,
// the exam period starts on 11 Jan 2027 (a few early "predtermíny" may be earlier).
const WINTER_BREAK_2026 = {
  id: "winter-break-2026",
  start: "2026-12-18",
  sessionStart: "2027-01-11",
};

function dayNumber(isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

export function getSeasonalNotice(now = new Date()): SeasonalNotice | null {
  const clock = getBratislavaClock(now);
  const today = Date.UTC(clock.year, clock.month - 1, clock.day) / 86_400_000;
  const start = dayNumber(WINTER_BREAK_2026.start);
  const sessionStart = dayNumber(WINTER_BREAK_2026.sessionStart);
  if (today < start || today >= sessionStart) return null;
  return {
    id: WINTER_BREAK_2026.id,
    sessionStart: WINTER_BREAK_2026.sessionStart,
    daysUntilSession: sessionStart - today,
  };
}
