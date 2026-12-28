const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function istDateKey(date: Date): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function istHour(date: Date): number {
  return new Date(date.getTime() + IST_OFFSET_MS).getUTCHours();
}

export function istPeriodBounds(days: number, now: Date = new Date()): { start: Date; end: Date } {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  const dayStart = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
  return { start: new Date(dayStart - (days - 1) * 86400000 - IST_OFFSET_MS), end: new Date(dayStart + 86400000 - 1 - IST_OFFSET_MS) };
}

/** Midnight (00:00) today in India time, as a real Date. Works on any server timezone. */
export function startOfTodayIST(now: Date = new Date()): Date {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - IST_OFFSET_MS);
}
