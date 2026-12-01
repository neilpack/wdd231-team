import { describe, test, assert } from "./harness.mjs";
import {
  addBookingToState,
  buildBooking,
  calculatePrice,
  cancelSession,
  cancelSubscription,
  createDraft,
  filterTrainers,
  furthestAllowedStep,
  listSessions,
  lowestSessionPrice,
  passesLuhn,
  processRenewals,
  scheduleSessions,
  validateDetails,
  validatePayment,
} from "../scripts/modules/booking.mjs";
import { weekdayOf } from "../scripts/modules/format.mjs";
import { emptyState } from "../scripts/modules/storage.mjs";

// Fixed fixtures so these tests don't break when someone edits the real data files.
const TODAY = "2026-12-01"; // a Tuesday
const trainers = [
  { id: "t1", name: "Test Lifter", title: "Strength Coach", specialties: ["weightlifting"], rate: 60, days: ["Mon", "Wed", "Fri"], times: ["06:00", "17:30"], locations: ["gym"] },
  { id: "t2", name: "Test Yogi", title: "Yoga Teacher", specialties: ["yoga", "mobility"], rate: 40, days: ["Tue", "Thu"], times: ["07:00"], locations: ["virtual", "gym"] },
];
const packages = [
  { id: "single", name: "Single", sessions: 1, perWeek: 1, billing: "one-time", discount: 0 },
  { id: "monthly", name: "Monthly", sessions: 8, perWeek: 2, billing: "monthly", discount: 0.2 },
];
const ctx = { packages, trainers, today: TODAY };

let counter = 0;
const idFn = (prefix) => `${prefix}-${++counter}`;

function completeDraft(overrides = {}) {
  return {
    ...createDraft(),
    packageId: "monthly",
    trainerId: "t1",
    details: { activityId: "weightlifting", location: "gym", startDate: "2026-12-02", time: "17:30", name: "  Alex Rivera ", email: "alex@example.com", goals: "" },
    payment: { last4: "4242", brand: "Visa", cardName: "Alex Rivera" },
    ...overrides,
  };
}

describe("pricing", () => {
  test("calculatePrice applies the package discount in whole cents", () => {
    const price = calculatePrice(packages[1], trainers[0]);
    assert.deepEqual(price, { perSessionCents: 6000, subtotalCents: 48000, discountCents: 9600, totalCents: 38400 });
  });

  test("calculatePrice returns null until both choices are made", () => {
    assert.equal(calculatePrice(null, trainers[0]), null);
    assert.equal(calculatePrice(packages[0], null), null);
  });

  test("lowestSessionPrice uses the cheapest trainer", () => {
    assert.equal(lowestSessionPrice(packages[1], trainers), 3200); // $40 less 20%
  });
});

describe("trainer filtering", () => {
  test("filters by activity", () => {
    assert.deepEqual(filterTrainers(trainers, { activityId: "yoga" }).map((t) => t.id), ["t2"]);
  });
  test("searches name and title, ignoring case", () => {
    assert.deepEqual(filterTrainers(trainers, { query: "STRENGTH" }).map((t) => t.id), ["t1"]);
    assert.equal(filterTrainers(trainers, { query: "nobody" }).length, 0);
  });
  test("no filter returns everyone", () => {
    assert.equal(filterTrainers(trainers).length, 2);
  });
});

describe("scheduling", () => {
  test("only books days the trainer works and respects perWeek", () => {
    const dates = scheduleSessions({ startDate: "2026-12-02", count: 8, perWeek: 2, days: ["Mon", "Wed", "Fri"] });
    assert.equal(dates.length, 8);
    assert.equal(dates[0], "2026-12-02", "the chosen start date is the first session");
    assert.ok(dates.every((d) => ["Mon", "Wed", "Fri"].includes(weekdayOf(d))));
    // No 7-day window starting at the first session may contain more than 2 sessions.
    assert.deepEqual(dates.slice(0, 4), ["2026-12-02", "2026-12-04", "2026-12-09", "2026-12-11"]);
  });

  test("returns nothing for an invalid start date", () => {
    assert.deepEqual(scheduleSessions({ startDate: "nope", count: 4, perWeek: 1, days: ["Mon"] }), []);
  });
});

describe("validation", () => {
  test("a complete details step has no errors", () => {
    assert.deepEqual(validateDetails(completeDraft().details, trainers[0], TODAY), {});
  });

  test("rejects today, far-future dates and days the trainer is off", () => {
    const base = completeDraft().details;
    assert.ok(validateDetails({ ...base, startDate: TODAY }, trainers[0], TODAY).startDate);
    assert.ok(validateDetails({ ...base, startDate: "2027-06-01" }, trainers[0], TODAY).startDate);
    assert.ok(validateDetails({ ...base, startDate: "2026-12-03" }, trainers[0], TODAY).startDate, "Thursday is not a work day");
  });

  test("rejects an activity, time or location the trainer does not offer", () => {
    const errors = validateDetails({ ...completeDraft().details, activityId: "yoga", time: "09:00", location: "outdoor" }, trainers[0], TODAY);
    assert.deepEqual(Object.keys(errors).sort(), ["activityId", "location", "time"]);
  });

  test("rejects a missing name and a malformed email", () => {
    const errors = validateDetails({ ...completeDraft().details, name: " ", email: "alex@" }, trainers[0], TODAY);
    assert.ok(errors.name);
    assert.ok(errors.email);
  });

  test("Luhn check accepts the test card and rejects typos", () => {
    assert.ok(passesLuhn("4242 4242 4242 4242"));
    assert.ok(!passesLuhn("4242 4242 4242 4241"));
  });

  test("validatePayment accepts the test card with a future expiry", () => {
    const now = new Date(2026, 11, 1);
    assert.deepEqual(validatePayment({ cardName: "Alex", cardNumber: "4242424242424242", expiry: "12/28", cvc: "123" }, now), {});
  });

  test("validatePayment rejects expired cards and bad codes", () => {
    const now = new Date(2026, 11, 1);
    const errors = validatePayment({ cardName: "", cardNumber: "1234", expiry: "11/26", cvc: "12" }, now);
    assert.deepEqual(Object.keys(errors).sort(), ["cardName", "cardNumber", "cvc", "expiry"]);
  });

  test("a card is still valid during its expiry month", () => {
    const now = new Date(2026, 11, 15);
    assert.deepEqual(validatePayment({ cardName: "Alex", cardNumber: "4242424242424242", expiry: "12/26", cvc: "123" }, now), {});
  });
});

describe("step access", () => {
  test("users cannot skip ahead past an incomplete step", () => {
    assert.equal(furthestAllowedStep(createDraft(), ctx), 0);
    assert.equal(furthestAllowedStep({ ...createDraft(), packageId: "single" }, ctx), 1);
    assert.equal(furthestAllowedStep({ ...completeDraft(), payment: null }, ctx), 3);
    assert.equal(furthestAllowedStep(completeDraft(), ctx), 4);
  });

  test("an unknown package id from the URL or storage counts as incomplete", () => {
    assert.equal(furthestAllowedStep({ ...completeDraft(), packageId: "does-not-exist" }, ctx), 0);
  });
});

describe("creating and changing bookings", () => {
  test("a one-time package creates no subscription", () => {
    const { booking, payment, subscription } = buildBooking(completeDraft({ packageId: "single" }), { ...ctx, idFn });
    assert.equal(booking.sessions.length, 1);
    assert.equal(payment.amountCents, 6000);
    assert.equal(subscription, null);
  });

  test("a monthly package creates a subscription that bills next month", () => {
    const { booking, payment, subscription } = buildBooking(completeDraft(), { ...ctx, idFn });
    assert.equal(booking.sessions.length, 8);
    assert.equal(booking.customer.name, "Alex Rivera", "name is trimmed");
    assert.equal(payment.method, "Visa •••• 4242");
    assert.equal(subscription.nextBillingDate, "2027-01-02");
    assert.equal(subscription.status, "active");
  });

  test("buildBooking refuses an incomplete draft", () => {
    assert.throws(() => buildBooking(createDraft(), { ...ctx, idFn }));
  });

  test("cancelSession only changes the chosen session and does not mutate the old state", () => {
    const state = addBookingToState(emptyState(), buildBooking(completeDraft(), { ...ctx, idFn }));
    const target = state.bookings[0].sessions[2];
    const next = cancelSession(state, target.id);
    assert.equal(next.bookings[0].sessions[2].status, "cancelled");
    assert.equal(next.bookings[0].sessions[1].status, "scheduled");
    assert.equal(state.bookings[0].sessions[2].status, "scheduled", "original state is untouched");
  });

  test("cancelSubscription cancels future sessions but keeps past ones", () => {
    const state = addBookingToState(emptyState(), buildBooking(completeDraft(), { ...ctx, idFn }));
    const next = cancelSubscription(state, state.subscriptions[0].id, "2026-12-08");
    const statuses = next.bookings[0].sessions.map((s) => `${s.date}:${s.status}`);
    assert.equal(next.subscriptions[0].status, "cancelled");
    assert.ok(statuses.includes("2026-12-02:scheduled"), "past session untouched");
    assert.ok(statuses.includes("2026-12-09:cancelled"), "future session cancelled");
  });

  test("processRenewals bills once per elapsed month and is safe to run twice", () => {
    const state = addBookingToState(emptyState(), buildBooking(completeDraft(), { ...ctx, idFn }));
    const renewed = processRenewals(state, { ...ctx, today: "2027-01-05", idFn });
    assert.equal(renewed.payments.length, 2);
    assert.equal(renewed.bookings[0].sessions.length, 16);
    assert.equal(renewed.subscriptions[0].nextBillingDate, "2027-02-02");

    const again = processRenewals(renewed, { ...ctx, today: "2027-01-05", idFn });
    assert.equal(again, renewed, "no change returns the same object");
  });

  test("listSessions marks past scheduled sessions as completed", () => {
    const state = addBookingToState(emptyState(), buildBooking(completeDraft(), { ...ctx, idFn }));
    const sessions = listSessions(state, "2026-12-05");
    assert.equal(sessions[0].status, "completed");
    assert.equal(sessions.at(-1).status, "scheduled");
  });
});
