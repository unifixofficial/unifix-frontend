export const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function toDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseDateKey(dateKey: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) };
}

const SHORT_MONTH_MAP: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

export function parseFlexibleDate(
  raw?: string | null
): { year: number; month: number; day: number } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const iso = parseDateKey(trimmed);
  if (iso) return iso;

  const mmmMatch = /^([A-Za-z]{3})[a-z]*\s+(\d{1,2}),\s*(\d{4})$/.exec(trimmed);
  if (mmmMatch) {
    const month = SHORT_MONTH_MAP[mmmMatch[1].toLowerCase()];
    const day = Number(mmmMatch[2]);
    const year = Number(mmmMatch[3]);
    if (month !== undefined && Number.isFinite(day) && Number.isFinite(year)) {
      return { year, month, day };
    }
  }

  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return {
      year: parsed.getFullYear(),
      month: parsed.getMonth(),
      day: parsed.getDate(),
    };
  }
  return null;
}

export function parseBoundaryMonth(raw?: string | null): { year: number; month: number } | null {
  if (!raw) return null;
  const full = parseFlexibleDate(raw);
  if (full) return { year: full.year, month: full.month };
  const isoMatch = /^(\d{4})-(\d{2})/.exec(raw.trim());
  if (isoMatch) {
    return { year: Number(isoMatch[1]), month: Number(isoMatch[2]) - 1 };
  }
  return null;
}

export function compareMonth(
  a: { year: number; month: number },
  b: { year: number; month: number }
): number {
  if (a.year !== b.year) return a.year - b.year;
  return a.month - b.month;
}

export function buildMonthCells(year: number, month: number): (number | null)[] {
  const first = new Date(year, month, 1);
  const leadingBlanks = (first.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const total = leadingBlanks + daysInMonth;
  const trailing = (7 - (total % 7)) % 7;
  const cells: (number | null)[] = [];
  for (let i = 0; i < leadingBlanks; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  for (let i = 0; i < trailing; i++) cells.push(null);
  return cells;
}
