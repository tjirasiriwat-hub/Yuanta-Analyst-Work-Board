/**
 * Date helpers. The whole application stores dates as plain `YYYY-MM-DD`
 * strings (no timezone) and renders them as `DD/MM/YYYY` with a Gregorian
 * (ค.ศ.) year, in both Thai and English.
 */

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function todayISO(): string {
  const now = new Date();
  return toISO(now);
}

export function toISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d + days);
  return toISO(date);
}

/** `2026-08-27` -> `27/08/2026` */
export function formatDate(iso: string): string {
  if (!ISO_DATE.test(iso)) return iso;
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Parses what a user types into a date field. Accepts `DD/MM/YYYY`, the same
 * with `-` or `.` separators, single-digit day/month, and 8 bare digits
 * (`27082026`). Returns an ISO date, or null when the text is not a real date.
 */
export function parseDMY(input: string): string | null {
  const text = input.trim();
  if (!text) return null;

  let d: string, m: string, y: string;
  const digits = text.replace(/\D/g, "");
  const parts = text.split(/[/\-.]/).filter(Boolean);

  if (parts.length === 3) {
    [d, m, y] = parts;
  } else if (/^\d{8}$/.test(digits) && parts.length === 1) {
    [d, m, y] = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)];
  } else {
    return null;
  }

  if (!/^\d{1,2}$/.test(d) || !/^\d{1,2}$/.test(m) || !/^\d{4}$/.test(y)) return null;

  const day = Number(d);
  const month = Number(m);
  const year = Number(y);
  const date = new Date(year, month - 1, day);
  // Rejects impossible dates such as 31/02, which JavaScript would roll over.
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return toISO(date);
}

/** Trims a Postgres `time` value (`09:00:00`) down to `09:00`. */
export function formatTime(time: string): string {
  return time.slice(0, 5);
}

const MONTHS_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTHS_TH = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];
const MONTHS_SHORT_EN = MONTHS_EN.map((m) => m.slice(0, 3));
const MONTHS_SHORT_TH = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

/** `2026-08-27` -> `27 August 2026` / `27 สิงหาคม 2026` (Gregorian year). */
export function formatLongDate(iso: string, lang: "th" | "en"): string {
  if (!ISO_DATE.test(iso)) return iso;
  const [y, m, d] = iso.split("-");
  const months = lang === "th" ? MONTHS_TH : MONTHS_EN;
  return `${Number(d)} ${months[Number(m) - 1]} ${y}`;
}

/** `2026-08` -> `Aug 2026` / `ส.ค. 2026` */
export function formatMonthLabel(month: string, lang: "th" | "en"): string {
  const [y, m] = month.split("-");
  const months = lang === "th" ? MONTHS_SHORT_TH : MONTHS_SHORT_EN;
  return `${months[Number(m) - 1]} ${y}`;
}

export function weekdayName(iso: string, lang: "th" | "en"): string {
  const [y, m, d] = iso.split("-").map(Number);
  const index = new Date(y, m - 1, d).getDay();
  const en = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const th = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
  return lang === "th" ? th[index] : en[index];
}

/** Every 15-minute slot from 07:00 to 20:00 inclusive. */
export function meetingTimeSlots(): string[] {
  const slots: string[] = [];
  for (let minutes = 7 * 60; minutes <= 20 * 60; minutes += 15) {
    const h = String(Math.floor(minutes / 60)).padStart(2, "0");
    const m = String(minutes % 60).padStart(2, "0");
    slots.push(`${h}:${m}`);
  }
  return slots;
}

/** Inclusive list of `YYYY-MM` between two ISO dates, for the monthly chart. */
export function monthsBetween(fromISO: string, toISO_: string): string[] {
  const months: string[] = [];
  let [y, m] = fromISO.split("-").map(Number);
  const [ty, tm] = toISO_.split("-").map(Number);
  // Guard against a reversed or absurd range producing an endless loop.
  let guard = 0;
  while ((y < ty || (y === ty && m <= tm)) && guard++ < 600) {
    months.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return months;
}
