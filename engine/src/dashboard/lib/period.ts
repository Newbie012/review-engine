const DAYS_BY_DAY = 31;
const WEEK = 7;

export const PERIODS = [7, 30, 90] as const;

export type Span = { start: Date; end: Date };

export type Period = Span & { days: number; previous: Span; parts: Span[] };

export function findPeriod(days: number, now: Date): Period {
  const end = addDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), 1);
  const start = addDays(end, -days);
  const step = days > DAYS_BY_DAY ? WEEK : 1;

  const parts = Array.from({ length: Math.ceil(days / step) }, (_, index) => ({
    start: addDays(start, index * step),
    end: addDays(start, Math.min((index + 1) * step, days)),
  }));

  return { days, start, end, previous: { start: addDays(start, -days), end: start }, parts };
}

export function isWithin(time: string, { start, end }: Span): boolean {
  const value = Date.parse(time);
  return value >= start.getTime() && value < end.getTime();
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}
