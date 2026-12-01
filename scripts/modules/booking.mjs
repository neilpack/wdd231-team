// Booking rules: pricing, scheduling, validation and record creation.
// These functions are pure (no DOM, no localStorage) so the tests in
// /tests can check them directly in the browser or in Node.

import { addDays, addMonths, isISODate, parseISODate, weekdayOf } from "./format.mjs";

export const STEPS = [
  { id: "package", label: "Package" },
  { id: "trainer", label: "Trainer" },
  { id: "details", label: "Details" },
  { id: "payment", label: "Payment" },
  { id: "review", label: "Review" },
];

export const MAX_DAYS_AHEAD = 60;

export function createDraft() {
  return {
    step: 0,
    packageId: null,
    trainerId: null,
    details: { activityId: "", location: "", startDate: "", time: "", name: "", email: "", goals: "" },
    // Only the cardholder name and the last four digits are ever kept.
    payment: null,
  };
}

export const findById = (list, id) => list.find((item) => item.id === id) ?? null;

/* ---------- Pricing ---------- */

export function calculatePrice(pkg, trainer) {
  if (!pkg || !trainer) return null;
  const perSessionCents = Math.round(trainer.rate * 100);
  const subtotalCents = perSessionCents * pkg.sessions;
  const discountCents = Math.round(subtotalCents * pkg.discount);
  return {
    perSessionCents,
    subtotalCents,
    discountCents,
    totalCents: subtotalCents - discountCents,
  };
}

/** Lowest per-session price for a package across all trainers ("from $X"). */
export function lowestSessionPrice(pkg, trainers) {
  const cheapest = Math.min(...trainers.map((t) => t.rate));
  return Math.round(cheapest * 100 * (1 - pkg.discount));
}

/* ---------- Trainers ---------- */

export function filterTrainers(trainers, { activityId = "", query = "" } = {}) {
  const search = query.trim().toLowerCase();
  return trainers.filter((trainer) => {
    const matchesActivity = !activityId || trainer.specialties.includes(activityId);
    const matchesQuery =
      !search ||
      trainer.name.toLowerCase().includes(search) ||
      trainer.title.toLowerCase().includes(search);
    return matchesActivity && matchesQuery;
  });
}

/* ---------- Scheduling ----------
   Starting on startDate, walk forward one day at a time and book any day
   the trainer works, without exceeding `perWeek` sessions in a 7-day window. */

export function scheduleSessions({ startDate, count, perWeek, days }) {
  const dates = [];
  if (!isISODate(startDate) || !days?.length || count < 1) return dates;

  let cursor = startDate;
  let windowStart = startDate;
  let inWindow = 0;
  let guard = 0;

  while (dates.length < count && guard < 400) {
    const daysSinceWindow = Math.round((parseISODate(cursor) - parseISODate(windowStart)) / 86_400_000);
    if (daysSinceWindow >= 7) {
      windowStart = cursor;
      inWindow = 0;
    }
    if (days.includes(weekdayOf(cursor)) && inWindow < perWeek) {
      dates.push(cursor);
      inWindow += 1;
    }
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return dates;
}

/* ---------- Validation ----------
   Each validator returns an object of { fieldName: "message" }.
   An empty object means the step is valid. */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validatePackageStep(draft, packages) {
  return findById(packages, draft.packageId) ? {} : { packageId: "Choose a package to continue." };
}

export function validateTrainerStep(draft, trainers) {
  return findById(trainers, draft.trainerId) ? {} : { trainerId: "Choose a trainer to continue." };
}

export function validateDetails(details, trainer, today) {
  const errors = {};
  if (!trainer) return { trainerId: "Choose a trainer first." };

  if (!trainer.specialties.includes(details.activityId)) {
    errors.activityId = "Choose an activity this trainer coaches.";
  }
  if (!trainer.locations.includes(details.location)) {
    errors.location = "Choose where you would like to train.";
  }

  if (!isISODate(details.startDate)) {
    errors.startDate = "Choose a start date.";
  } else if (details.startDate <= today) {
    errors.startDate = "Choose a date after today.";
  } else if (details.startDate > addDays(today, MAX_DAYS_AHEAD)) {
    errors.startDate = `Choose a date within the next ${MAX_DAYS_AHEAD} days.`;
  } else if (!trainer.days.includes(weekdayOf(details.startDate))) {
    errors.startDate = `${trainer.name.split(" ")[0]} trains on ${trainer.days.join(", ")}. Pick one of those days.`;
  }

  if (!trainer.times.includes(details.time)) {
    errors.time = "Choose a start time.";
  }
  if (details.name.trim().length < 2) {
    errors.name = "Enter your full name.";
  }
  if (!EMAIL_PATTERN.test(details.email.trim())) {
    errors.email = "Enter an email address like name@example.com.";
  }
  if (details.goals.length > 300) {
    errors.goals = "Keep your goals under 300 characters.";
  }
  return errors;
}

/** Luhn checksum, the same check real payment forms use to catch typos. */
export function passesLuhn(number) {
  const digits = String(number).replace(/\D/g, "");
  if (digits.length < 12) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

export function cardBrand(number) {
  const digits = String(number).replace(/\D/g, "");
  if (/^4/.test(digits)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  if (/^3[47]/.test(digits)) return "Amex";
  if (/^6/.test(digits)) return "Discover";
  return "Card";
}

export function validatePayment(payment, now = new Date()) {
  const errors = {};
  const digits = String(payment.cardNumber ?? "").replace(/\D/g, "");

  if ((payment.cardName ?? "").trim().length < 2) {
    errors.cardName = "Enter the name on the card.";
  }
  if (digits.length < 13 || digits.length > 19 || !passesLuhn(digits)) {
    errors.cardNumber = "Enter a valid card number. Try the test card 4242 4242 4242 4242.";
  }

  const expiry = /^(\d{2})\s*\/\s*(\d{2})$/.exec(payment.expiry ?? "");
  if (!expiry || Number(expiry[1]) < 1 || Number(expiry[1]) > 12) {
    errors.expiry = "Enter the expiry date as MM/YY.";
  } else {
    // A card is valid through the last day of its expiry month.
    const endOfMonth = new Date(2000 + Number(expiry[2]), Number(expiry[1]), 0, 23, 59, 59);
    if (endOfMonth < now) errors.expiry = "This card has expired.";
  }

  if (!/^\d{3,4}$/.test(payment.cvc ?? "")) {
    errors.cvc = "Enter the 3 or 4 digit security code.";
  }
  return errors;
}

/** Highest step index the user is allowed to open, based on what is complete. */
export function furthestAllowedStep(draft, { packages, trainers, today }) {
  if (Object.keys(validatePackageStep(draft, packages)).length) return 0;
  if (Object.keys(validateTrainerStep(draft, trainers)).length) return 1;
  const trainer = findById(trainers, draft.trainerId);
  if (Object.keys(validateDetails(draft.details, trainer, today)).length) return 2;
  if (!draft.payment?.last4) return 3;
  return 4;
}

/* ---------- Creating records ---------- */

export function makeId(prefix) {
  const random =
    globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10);
  return `${prefix}-${random}`;
}

/**
 * Turn a completed draft into the records saved in localStorage.
 * Returns { booking, payment, subscription } (subscription is null for one-time packages).
 */
export function buildBooking(draft, { packages, trainers, now = new Date(), idFn = makeId }) {
  const pkg = findById(packages, draft.packageId);
  const trainer = findById(trainers, draft.trainerId);
  if (!pkg || !trainer) throw new Error("A package and trainer are required.");

  const price = calculatePrice(pkg, trainer);
  const bookingId = idFn("bk");
  const dates = scheduleSessions({
    startDate: draft.details.startDate,
    count: pkg.sessions,
    perWeek: pkg.perWeek,
    days: trainer.days,
  });

  const booking = {
    id: bookingId,
    createdAt: now.toISOString(),
    packageId: pkg.id,
    trainerId: trainer.id,
    activityId: draft.details.activityId,
    location: draft.details.location,
    goals: draft.details.goals.trim(),
    customer: { name: draft.details.name.trim(), email: draft.details.email.trim() },
    sessions: dates.map((date) => ({
      id: idFn("ss"),
      date,
      time: draft.details.time,
      status: "scheduled",
    })),
  };

  const payment = {
    id: idFn("pay"),
    bookingId,
    date: now.toISOString(),
    description: `${pkg.name} with ${trainer.name}`,
    amountCents: price.totalCents,
    method: `${draft.payment.brand} •••• ${draft.payment.last4}`,
    status: "paid",
  };

  const subscription =
    pkg.billing === "monthly"
      ? {
          id: idFn("sub"),
          bookingId,
          packageId: pkg.id,
          trainerId: trainer.id,
          priceCents: price.totalCents,
          startedOn: draft.details.startDate,
          nextBillingDate: addMonths(draft.details.startDate, 1),
          method: payment.method,
          status: "active",
        }
      : null;

  return { booking, payment, subscription };
}

/* ---------- Changing saved state ----------
   These return a NEW state object instead of editing the old one,
   which keeps state changes easy to test and reason about. */

export function addBookingToState(state, { booking, payment, subscription }) {
  return {
    ...state,
    bookings: [...state.bookings, booking],
    payments: [...state.payments, payment],
    subscriptions: subscription ? [...state.subscriptions, subscription] : state.subscriptions,
  };
}

export function cancelSession(state, sessionId) {
  return {
    ...state,
    bookings: state.bookings.map((booking) => ({
      ...booking,
      sessions: booking.sessions.map((session) =>
        session.id === sessionId ? { ...session, status: "cancelled" } : session,
      ),
    })),
  };
}

/** Cancel a subscription and every session from it that has not happened yet. */
export function cancelSubscription(state, subscriptionId, today) {
  const subscription = state.subscriptions.find((s) => s.id === subscriptionId);
  if (!subscription) return state;
  return {
    ...state,
    subscriptions: state.subscriptions.map((s) =>
      s.id === subscriptionId ? { ...s, status: "cancelled", nextBillingDate: null } : s,
    ),
    bookings: state.bookings.map((booking) =>
      booking.id !== subscription.bookingId
        ? booking
        : {
            ...booking,
            sessions: booking.sessions.map((session) =>
              session.status === "scheduled" && session.date >= today
                ? { ...session, status: "cancelled" }
                : session,
            ),
          },
    ),
  };
}

/**
 * Simulate monthly billing: for each active subscription whose billing date
 * has arrived, record a renewal payment and schedule next month's sessions.
 */
export function processRenewals(state, { packages, trainers, today, now = new Date(), idFn = makeId }) {
  let next = state;
  let changed = false;

  for (const sub of state.subscriptions) {
    if (sub.status !== "active") continue;
    const pkg = findById(packages, sub.packageId);
    const trainer = findById(trainers, sub.trainerId);
    if (!pkg || !trainer) continue;

    let billingDate = sub.nextBillingDate;
    let guard = 0;
    while (billingDate && billingDate <= today && guard < 24) {
      const booking = next.bookings.find((b) => b.id === sub.bookingId);
      const lastSession = booking?.sessions.at(-1);
      const startFrom = lastSession ? addDays(lastSession.date, 1) : billingDate;
      const dates = scheduleSessions({ startDate: startFrom, count: pkg.sessions, perWeek: pkg.perWeek, days: trainer.days });

      next = {
        ...next,
        payments: [
          ...next.payments,
          {
            id: idFn("pay"),
            bookingId: sub.bookingId,
            date: `${billingDate}T12:00:00.000Z`,
            description: `${pkg.name} renewal with ${trainer.name}`,
            amountCents: sub.priceCents,
            method: sub.method,
            status: "paid",
          },
        ],
        bookings: next.bookings.map((b) =>
          b.id !== sub.bookingId
            ? b
            : {
                ...b,
                sessions: [
                  ...b.sessions,
                  ...dates.map((date) => ({ id: idFn("ss"), date, time: lastSession?.time ?? trainer.times[0], status: "scheduled" })),
                ],
              },
        ),
      };
      billingDate = addMonths(billingDate, 1);
      changed = true;
      guard += 1;
    }

    if (billingDate !== sub.nextBillingDate) {
      next = {
        ...next,
        subscriptions: next.subscriptions.map((s) => (s.id === sub.id ? { ...s, nextBillingDate: billingDate } : s)),
      };
    }
  }
  return changed ? next : state;
}

/** Flatten all sessions with their booking info and a derived status. */
export function listSessions(state, today) {
  return state.bookings
    .flatMap((booking) =>
      booking.sessions.map((session) => ({
        ...session,
        bookingId: booking.id,
        packageId: booking.packageId,
        trainerId: booking.trainerId,
        activityId: booking.activityId,
        location: booking.location,
        status: session.status === "scheduled" && session.date < today ? "completed" : session.status,
      })),
    )
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
