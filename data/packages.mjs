// Training packages shown on the landing page and in step 1 of booking.
//
// Field notes
//   sessions     sessions included per purchase (or per month for subscriptions)
//   perWeek      most sessions that can be scheduled in one week
//   billing      "one-time" or "monthly"
//   discount     fraction taken off the trainer's per-session rate (0.1 = 10%)

export const packages = [
  {
    id: "drop-in",
    name: "Drop-In Session",
    tagline: "Try a trainer with no commitment.",
    sessions: 1,
    perWeek: 1,
    billing: "one-time",
    discount: 0,
    featured: false,
    perks: ["One 60-minute session", "Movement assessment", "Cancel any time before the session"],
  },
  {
    id: "starter-4",
    name: "Starter 4-Pack",
    tagline: "A month of weekly sessions to build the habit.",
    sessions: 4,
    perWeek: 1,
    billing: "one-time",
    discount: 0.1,
    featured: false,
    perks: ["Four weekly sessions", "Personal goal plan", "10% off the per-session rate"],
  },
  {
    id: "monthly",
    name: "Monthly Membership",
    tagline: "Twice a week with the same coach, renewed monthly.",
    sessions: 8,
    perWeek: 2,
    billing: "monthly",
    discount: 0.2,
    featured: true,
    perks: ["Eight sessions every month", "Progress check-ins", "20% off the per-session rate", "Cancel any time"],
  },
  {
    id: "elite",
    name: "Elite Performance",
    tagline: "Three sessions a week for serious goals.",
    sessions: 12,
    perWeek: 3,
    billing: "monthly",
    discount: 0.25,
    featured: false,
    perks: ["Twelve sessions every month", "Custom nutrition guide", "25% off the per-session rate", "Priority scheduling"],
  },
];
