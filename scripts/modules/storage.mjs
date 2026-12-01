// localStorage persistence with validation.
//
// Two keys are used:
//   trainerScheduler.state.v1   saved bookings, payments and subscriptions
//   trainerScheduler.draft.v1   the in-progress booking, so a refresh keeps your place
//
// Stored data can be missing, edited by hand in DevTools, or left over from an
// older version of the site. Every load validates the data and falls back to a
// safe default instead of crashing. The `storage` parameter lets the tests pass
// in a fake storage object.

import { createDraft, STEPS } from "./booking.mjs";
import { isISODate } from "./format.mjs";

export const STATE_KEY = "trainerScheduler.state.v1";
export const DRAFT_KEY = "trainerScheduler.draft.v1";
export const STATE_VERSION = 1;

export function emptyState() {
  return { version: STATE_VERSION, bookings: [], payments: [], subscriptions: [] };
}

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // some browsers throw when storage is disabled
  }
}

function readJSON(key, storage) {
  if (!storage) return { value: null, problem: null };
  let raw;
  try {
    raw = storage.getItem(key);
  } catch {
    return { value: null, problem: "unavailable" };
  }
  if (raw === null) return { value: null, problem: null };
  try {
    return { value: JSON.parse(raw), problem: null };
  } catch {
    return { value: null, problem: "malformed" };
  }
}

function writeJSON(key, value, storage) {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // quota exceeded or storage disabled
  }
}

/* ---------- Validation ---------- */

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isText = (v) => typeof v === "string" && v.length > 0;
const isTime = (v) => typeof v === "string" && /^\d{2}:\d{2}$/.test(v);
const isCents = (v) => Number.isInteger(v) && v >= 0;

function isValidSession(s) {
  return isObject(s) && isText(s.id) && isISODate(s.date) && isTime(s.time) && ["scheduled", "cancelled"].includes(s.status);
}

function isValidBooking(b) {
  return (
    isObject(b) &&
    isText(b.id) &&
    isText(b.packageId) &&
    isText(b.trainerId) &&
    isObject(b.customer) &&
    Array.isArray(b.sessions) &&
    b.sessions.every(isValidSession)
  );
}

function isValidPayment(p) {
  return isObject(p) && isText(p.id) && isText(p.date) && isCents(p.amountCents) && isText(p.description);
}

function isValidSubscription(s) {
  return (
    isObject(s) &&
    isText(s.id) &&
    isText(s.bookingId) &&
    isCents(s.priceCents) &&
    ["active", "cancelled"].includes(s.status) &&
    (s.nextBillingDate === null || isISODate(s.nextBillingDate))
  );
}

/**
 * Keep the valid records and drop anything malformed.
 * Returns { state, dropped } where dropped counts removed records.
 */
export function sanitizeState(raw) {
  if (!isObject(raw) || raw.version !== STATE_VERSION) {
    return { state: emptyState(), dropped: raw == null ? 0 : 1 };
  }
  const pick = (list, isValid) => (Array.isArray(list) ? list.filter(isValid) : []);
  const state = {
    version: STATE_VERSION,
    bookings: pick(raw.bookings, isValidBooking),
    payments: pick(raw.payments, isValidPayment),
    subscriptions: pick(raw.subscriptions, isValidSubscription),
  };
  const count = (list) => (Array.isArray(list) ? list.length : 0);
  const dropped =
    count(raw.bookings) - state.bookings.length +
    (count(raw.payments) - state.payments.length) +
    (count(raw.subscriptions) - state.subscriptions.length);
  return { state, dropped };
}

/**
 * Load saved state. `warning` is a short message when something had to be
 * repaired, so the page can tell the user instead of failing silently.
 */
export function loadState(storage = defaultStorage()) {
  const { value, problem } = readJSON(STATE_KEY, storage);
  if (problem === "malformed") {
    return { state: emptyState(), warning: "Your saved plans could not be read, so they were reset." };
  }
  const { state, dropped } = sanitizeState(value);
  const warning = dropped > 0 ? "Some saved records were damaged and have been removed." : null;
  return { state, warning };
}

export function saveState(state, storage = defaultStorage()) {
  return writeJSON(STATE_KEY, state, storage);
}

export function clearAll(storage = defaultStorage()) {
  try {
    storage?.removeItem(STATE_KEY);
    storage?.removeItem(DRAFT_KEY);
  } catch {
    /* nothing to clear */
  }
}

/* ---------- Booking draft ---------- */

export function sanitizeDraft(raw) {
  const draft = createDraft();
  if (!isObject(raw)) return draft;

  if (Number.isInteger(raw.step) && raw.step >= 0 && raw.step < STEPS.length) draft.step = raw.step;
  if (typeof raw.packageId === "string") draft.packageId = raw.packageId;
  if (typeof raw.trainerId === "string") draft.trainerId = raw.trainerId;

  if (isObject(raw.details)) {
    for (const key of Object.keys(draft.details)) {
      if (typeof raw.details[key] === "string") draft.details[key] = raw.details[key].slice(0, 300);
    }
  }
  if (isObject(raw.payment) && /^\d{4}$/.test(raw.payment.last4 ?? "")) {
    draft.payment = {
      last4: raw.payment.last4,
      brand: typeof raw.payment.brand === "string" ? raw.payment.brand : "Card",
      cardName: typeof raw.payment.cardName === "string" ? raw.payment.cardName : "",
    };
  }
  return draft;
}

export function loadDraft(storage = defaultStorage()) {
  return sanitizeDraft(readJSON(DRAFT_KEY, storage).value);
}

export function saveDraft(draft, storage = defaultStorage()) {
  return writeJSON(DRAFT_KEY, draft, storage);
}

export function clearDraft(storage = defaultStorage()) {
  try {
    storage?.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}
