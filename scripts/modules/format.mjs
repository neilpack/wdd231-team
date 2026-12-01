// Small, pure helpers for money, dates and safe HTML.
// Nothing in this file touches the DOM, so every function can be unit tested.

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** Money is stored as whole cents to avoid floating-point rounding errors. */
export function formatCurrency(cents) {
  return currency.format((Number(cents) || 0) / 100);
}

/** Escape text before placing it inside an HTML template string. */
export function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/* ---------- Dates ----------
   Dates are stored as "YYYY-MM-DD" strings and parsed in local time.
   new Date("2026-12-01") would be parsed as UTC midnight, which shows
   the previous day for anyone west of London, so we never do that. */

export function isISODate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = parseISODate(value);
  return toISODate(date) === value; // rejects 2026-02-31
}

export function parseISODate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(isoDate, days) {
  const date = parseISODate(isoDate);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** Add calendar months, clamping to the last day (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(isoDate, months) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const target = new Date(year, month - 1 + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return toISODate(target);
}

export function weekdayOf(isoDate) {
  return WEEKDAYS[parseISODate(isoDate).getDay()];
}

export function todayISO(now = new Date()) {
  return toISODate(now);
}

export function formatDate(isoDate, options = { weekday: "short", month: "short", day: "numeric" }) {
  if (!isISODate(isoDate)) return "";
  return parseISODate(isoDate).toLocaleDateString("en-US", options);
}

/** "17:30" -> "5:30 PM" */
export function formatTime(time) {
  const match = /^(\d{2}):(\d{2})$/.exec(time ?? "");
  if (!match) return "";
  const hours = Number(match[1]);
  const suffix = hours >= 12 ? "PM" : "AM";
  const twelveHour = hours % 12 || 12;
  return `${twelveHour}:${match[2]} ${suffix}`;
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function initials(name) {
  return String(name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export const LOCATION_LABELS = {
  gym: "In the gym",
  virtual: "Virtual (video call)",
  outdoor: "Outdoors",
};
