/** Local-calendar Monday 00:00 for the given date, returned as YYYY-MM-DD. */
export function toLocalMondayDateString(d: Date): string {
  const dt = new Date(d);
  const day = dt.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diff);
  dt.setHours(0, 0, 0, 0);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const dayNum = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${dayNum}`;
}

export function getCurrentWeekMondayLocal(): string {
  return toLocalMondayDateString(new Date());
}

export function parseWeekParam(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const [y, m, d] = value.split("-").map(Number);
  const start = new Date(y, m - 1, d);
  if (Number.isNaN(start.getTime())) {
    return null;
  }
  return value;
}

export function getMondayFromAnyLocalDateString(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return toLocalMondayDateString(new Date(y, m - 1, d));
}

export function getSunday(d: Date): Date {
  const dt = new Date(d);
  const day = dt.getDay();
  const diff = day === 0 ? 0 : 7 - day;
  dt.setDate(dt.getDate() + diff);
  return dt;
}

export function formatWeekRange(mon: Date, sun: Date): string {
  const mOpts: Intl.DateTimeFormatOptions = { month: "long", day: "numeric" };
  const mStr = mon.toLocaleDateString("en-US", mOpts);
  const sStr =
    mon.getMonth() === sun.getMonth() && mon.getFullYear() === sun.getFullYear()
      ? String(sun.getDate())
      : sun.toLocaleDateString("en-US", mOpts);
  return `${mStr} – ${sStr}`;
}

export function shiftWeekLocal(weekYmd: string, deltaWeeks: number): string {
  const [y, m, d] = weekYmd.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaWeeks * 7);
  return toLocalMondayDateString(dt);
}

export function jumpMonthLocal(weekYmd: string, deltaMonths: number): string {
  const [y, m, d] = weekYmd.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setMonth(dt.getMonth() + deltaMonths);
  return toLocalMondayDateString(dt);
}

export function isSameWeekAsToday(weekYmd: string): boolean {
  return weekYmd === getCurrentWeekMondayLocal();
}

export function isPastWeek(weekYmd: string): boolean {
  const todayMon = getCurrentWeekMondayLocal();
  return weekYmd < todayMon;
}

export function isFutureWeek(weekYmd: string): boolean {
  const todayMon = getCurrentWeekMondayLocal();
  return weekYmd > todayMon;
}

export function localMondayDateFromParts(year: number, monthIndex: number, day: number): string {
  return toLocalMondayDateString(new Date(year, monthIndex, day));
}
