// Builds sample data for presentations: one monthly membership that started
// last month (so it has past sessions and a renewal payment) and a 4-pack that
// starts next week. It uses the same buildBooking() function as the real flow,
// so the demo data always matches the shape of real bookings.

import { packages } from "../../data/packages.mjs";
import { addBookingToState, buildBooking, createDraft, processRenewals } from "./booking.mjs";
import { addDays, weekdayOf } from "./format.mjs";
import { emptyState } from "./storage.mjs";

function nextWorkingDay(fromDate, days) {
  let date = fromDate;
  while (!days.includes(weekdayOf(date))) date = addDays(date, 1);
  return date;
}

function demoDraft({ packageId, trainerId, activityId, location, startDate, time }) {
  return {
    ...createDraft(),
    packageId,
    trainerId,
    details: { activityId, location, startDate, time, name: "Alex Rivera", email: "alex@example.com", goals: "Get stronger and stay consistent." },
    payment: { last4: "4242", brand: "Visa", cardName: "Alex Rivera" },
  };
}

/** `trainers` is the list fetched by the page (see modules/data.mjs). */
export function buildDemoState(today, trainers) {
  const maya = trainers.find((t) => t.id === "maya-chen");
  const priya = trainers.find((t) => t.id === "priya-raman");
  const context = { packages, trainers };

  const membershipStart = nextWorkingDay(addDays(today, -40), maya.days);
  const membership = buildBooking(
    demoDraft({ packageId: "monthly", trainerId: maya.id, activityId: "weightlifting", location: "gym", startDate: membershipStart, time: "17:30" }),
    { ...context, now: new Date(`${addDays(membershipStart, -2)}T15:00:00`) },
  );

  const packStart = nextWorkingDay(addDays(today, 3), priya.days);
  const pack = buildBooking(
    demoDraft({ packageId: "starter-4", trainerId: priya.id, activityId: "yoga", location: "virtual", startDate: packStart, time: "06:30" }),
    { ...context, now: new Date(`${addDays(today, -1)}T09:30:00`) },
  );

  let state = addBookingToState(emptyState(), membership);
  state = addBookingToState(state, pack);
  return processRenewals(state, { ...context, today });
}
