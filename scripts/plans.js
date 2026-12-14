// My Plans: upcoming sessions, subscriptions and payment history.
// All data comes from localStorage (see modules/storage.mjs). Actions such as
// cancelling a session create a new state, save it, then re-render the page.

import { activities } from "../data/activities.mjs";
import { packages } from "../data/packages.mjs";
import { cancelSession, cancelSubscription, findById, listSessions, processRenewals } from "./modules/booking.mjs";
import { loadTrainers } from "./modules/data.mjs";
import { buildDemoState } from "./modules/demo.mjs";
import { confirmAction } from "./modules/dialog.mjs";
import { escapeHTML, formatCurrency, formatDate, formatTime, LOCATION_LABELS, parseISODate, pluralize, todayISO } from "./modules/format.mjs";
import { initSiteChrome, updatePlansBadge } from "./modules/nav.mjs";
import { clearAll, emptyState, loadState, saveState } from "./modules/storage.mjs";
import { avatar } from "./modules/templates.mjs";

// Trainers are fetched from data/trainers.json (see modules/data.mjs).
// Top-level await: the rest of this script runs once they have loaded.
const trainers = await loadTrainers();

const today = todayISO();
const activitiesById = Object.fromEntries(activities.map((a) => [a.id, a]));
const $ = (selector) => document.querySelector(selector);
const UPCOMING_PREVIEW = 5;

let state = emptyState();
let showAllUpcoming = false;

/* ---------- Helpers ---------- */
function showNotice(message, type = "success") {
  const notice = $("[data-notice]");
  notice.className = `notice notice--${type}`;
  notice.textContent = message;
  notice.hidden = false;
}

function commit(nextState, message) {
  state = nextState;
  saveState(state);
  render();
  updatePlansBadge(state);
  if (message) showNotice(message);
}

function sessionTitle(session) {
  const trainer = findById(trainers, session.trainerId);
  const activity = activitiesById[session.activityId]?.label ?? "Training";
  return `${activity} with ${trainer?.name ?? "a former trainer"}`;
}

function sessionItem(session, { past = false } = {}) {
  const date = parseISODate(session.date);
  const pkg = findById(packages, session.packageId);
  const longDate = formatDate(session.date, { weekday: "long", month: "long", day: "numeric" });
  return `
    <li class="session ${past ? "session--past" : ""}">
      <p class="session__date" aria-hidden="true">
        <span>${date.toLocaleDateString("en-US", { month: "short" })}</span>
        <strong>${String(date.getDate()).padStart(2, "0")}</strong>
        <span>${date.toLocaleDateString("en-US", { weekday: "short" })}</span>
      </p>
      <div class="session__info">
        <h3>${escapeHTML(sessionTitle(session))}</h3>
        <p><span class="visually-hidden">${longDate}, </span>${formatTime(session.time)} · ${LOCATION_LABELS[session.location] ?? ""} · ${escapeHTML(pkg?.name ?? "")}</p>
        ${past ? `<span class="status status--${session.status}">${session.status}</span>` : ""}
      </div>
      ${
        past
          ? ""
          : `<div class="session__actions">
              <button type="button" class="button button--ghost" data-cancel-session="${session.id}">
                Cancel<span class="visually-hidden"> session on ${longDate}</span>
              </button>
            </div>`
      }
    </li>`;
}

/* ---------- Sections ---------- */
function renderGreeting() {
  const latest = state.bookings.at(-1);
  const firstName = latest?.customer?.name?.split(" ")[0];
  $("[data-greeting]").textContent = firstName ? `Welcome back, ${firstName}` : "My Plans";
}

function renderStats(sessions) {
  const upcoming = sessions.filter((s) => s.status === "scheduled").length;
  const completed = sessions.filter((s) => s.status === "completed").length;
  const activeSubs = state.subscriptions.filter((s) => s.status === "active").length;
  const spent = state.payments.reduce((sum, p) => sum + p.amountCents, 0);

  $("[data-stats]").innerHTML = `
    <li><strong>${upcoming}</strong> upcoming ${upcoming === 1 ? "session" : "sessions"}</li>
    <li><strong>${completed}</strong> completed</li>
    <li><strong>${activeSubs}</strong> active ${activeSubs === 1 ? "subscription" : "subscriptions"}</li>
    <li><strong>${formatCurrency(spent)}</strong> total spent</li>`;
}

function renderUpcoming(sessions) {
  const upcoming = sessions.filter((s) => s.status === "scheduled");
  const container = $("[data-upcoming]");

  if (!upcoming.length) {
    container.innerHTML = `
      <div class="empty">
        <p>You don't have any sessions coming up.</p>
        <a class="button button--primary" href="book.html">Book your first session</a>
      </div>`;
    return;
  }

  const visible = showAllUpcoming ? upcoming : upcoming.slice(0, UPCOMING_PREVIEW);
  const hiddenCount = upcoming.length - UPCOMING_PREVIEW;
  container.innerHTML = `
    <ul class="session-list" id="upcoming-list">${visible.map((s) => sessionItem(s)).join("")}</ul>
    ${
      hiddenCount > 0
        ? `<button type="button" class="button button--ghost show-more" data-toggle-upcoming aria-expanded="${showAllUpcoming}" aria-controls="upcoming-list">
            ${showAllUpcoming ? "Show fewer" : `Show ${hiddenCount} more`}
          </button>`
        : ""
    }`;
}

function renderSubscriptions() {
  const container = $("[data-subscriptions]");
  if (!state.subscriptions.length) {
    container.innerHTML = `
      <div class="empty">
        <p>No subscriptions yet. Monthly packages renew automatically and show up here.</p>
        <a class="button button--ghost" href="book.html?package=monthly">See the Monthly Membership</a>
      </div>`;
    return;
  }

  const sorted = [...state.subscriptions].sort((a, b) => (a.status === b.status ? 0 : a.status === "active" ? -1 : 1));
  container.innerHTML = `<div class="sub-grid">${sorted
    .map((sub) => {
      const pkg = findById(packages, sub.packageId);
      const trainer = findById(trainers, sub.trainerId);
      const active = sub.status === "active";
      return `
        <article class="sub-card ${active ? "" : "sub-card--cancelled"}">
          <div class="sub-card__head">
            ${trainer ? avatar(trainer) : ""}
            <div>
              <h3>${escapeHTML(pkg?.name ?? "Subscription")}</h3>
              <p class="muted">with ${escapeHTML(trainer?.name ?? "a former trainer")}</p>
            </div>
          </div>
          <p class="sub-card__price">${formatCurrency(sub.priceCents)} <span class="muted">/ month</span></p>
          <dl>
            <div><dt>Status</dt><dd><span class="status status--${sub.status}">${sub.status}</span></dd></div>
            <div><dt>Sessions</dt><dd>${pkg ? `${pkg.sessions} per month` : "—"}</dd></div>
            <div><dt>Started</dt><dd>${formatDate(sub.startedOn, { month: "short", day: "numeric", year: "numeric" })}</dd></div>
            <div><dt>${active ? "Next billing" : "Ended"}</dt><dd>${active ? formatDate(sub.nextBillingDate, { month: "short", day: "numeric", year: "numeric" }) : "Cancelled"}</dd></div>
            <div><dt>Card</dt><dd>${escapeHTML(sub.method ?? "")}</dd></div>
          </dl>
          ${
            active
              ? `<button type="button" class="button button--ghost" data-cancel-subscription="${sub.id}">
                  Cancel subscription<span class="visually-hidden">: ${escapeHTML(pkg?.name ?? "")} with ${escapeHTML(trainer?.name ?? "")}</span>
                </button>`
              : ""
          }
        </article>`;
    })
    .join("")}</div>`;
}

function renderPast(sessions) {
  const past = sessions.filter((s) => s.status !== "scheduled").reverse(); // most recent first
  $("[data-past-summary]").textContent = `Show past sessions (${past.length})`;
  $("[data-past]").innerHTML = past.length
    ? `<ul class="session-list">${past.map((s) => sessionItem(s, { past: true })).join("")}</ul>`
    : `<p class="empty">Completed and cancelled sessions will appear here.</p>`;
}

function renderPayments() {
  const container = $("[data-payments]");
  if (!state.payments.length) {
    container.innerHTML = `<p class="empty">No payments yet.</p>`;
    return;
  }
  const rows = [...state.payments].sort((a, b) => b.date.localeCompare(a.date));
  const total = rows.reduce((sum, p) => sum + p.amountCents, 0);

  container.innerHTML = `
    <div class="table-wrap">
      <table class="payments">
        <caption>${pluralize(rows.length, "payment")}, newest first</caption>
        <thead>
          <tr><th scope="col">Date</th><th scope="col">Description</th><th scope="col">Card</th><th scope="col">Status</th><th scope="col" class="num">Amount</th></tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (p) => `
            <tr>
              <td data-label="Date">${new Date(p.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
              <td data-label="Description">${escapeHTML(p.description)}</td>
              <td data-label="Card">${escapeHTML(p.method ?? "")}</td>
              <td data-label="Status"><span class="status status--${escapeHTML(p.status)}">${escapeHTML(p.status)}</span></td>
              <td data-label="Amount" class="num">${formatCurrency(p.amountCents)}</td>
            </tr>`,
            )
            .join("")}
        </tbody>
        <tfoot>
          <tr><th scope="row" colspan="4">Total</th><td class="num">${formatCurrency(total)}</td></tr>
        </tfoot>
      </table>
    </div>`;
}

function render() {
  const sessions = listSessions(state, today);
  renderGreeting();
  renderStats(sessions);
  renderUpcoming(sessions);
  renderSubscriptions();
  renderPast(sessions);
  renderPayments();
}

/* ---------- Events ---------- */
function setupEvents() {
  document.addEventListener("click", async (event) => {
    const cancelSessionButton = event.target.closest("[data-cancel-session]");
    const cancelSubButton = event.target.closest("[data-cancel-subscription]");

    if (cancelSessionButton) {
      const session = listSessions(state, today).find((s) => s.id === cancelSessionButton.dataset.cancelSession);
      const when = `${formatDate(session.date, { weekday: "long", month: "long", day: "numeric" })} at ${formatTime(session.time)}`;
      const ok = await confirmAction({
        title: "Cancel this session?",
        message: `${sessionTitle(session)} on ${when} will be cancelled. This can't be undone.`,
        confirmLabel: "Cancel session",
      });
      if (!ok) return;
      commit(cancelSession(state, session.id), `Cancelled ${sessionTitle(session)} on ${when}.`);
      $("#upcoming-title").focus();
    }

    if (cancelSubButton) {
      const sub = state.subscriptions.find((s) => s.id === cancelSubButton.dataset.cancelSubscription);
      const pkg = findById(packages, sub.packageId);
      const ok = await confirmAction({
        title: "Cancel subscription?",
        message: `Your ${pkg?.name ?? "subscription"} will stop renewing and its remaining upcoming sessions will be cancelled.`,
        confirmLabel: "Cancel subscription",
      });
      if (!ok) return;
      commit(cancelSubscription(state, sub.id, today), `${pkg?.name ?? "Subscription"} cancelled. You won't be charged again.`);
      $("#subscriptions-title").focus();
    }

    if (event.target.closest("[data-toggle-upcoming]")) {
      showAllUpcoming = !showAllUpcoming;
      renderUpcoming(listSessions(state, today));
      $("[data-toggle-upcoming]")?.focus();
    }
  });

  $("[data-load-demo]").addEventListener("click", async () => {
    if (state.bookings.length) {
      const ok = await confirmAction({
        title: "Replace your data?",
        message: "Loading demo data replaces the bookings saved in this browser.",
        confirmLabel: "Load demo data",
      });
      if (!ok) return;
    }
    showAllUpcoming = false;
    commit(buildDemoState(today, trainers), "Demo data loaded. Refresh the page and it will still be here.");
  });

  $("[data-reset]").addEventListener("click", async () => {
    const ok = await confirmAction({
      title: "Reset all data?",
      message: "This removes every booking, subscription and payment saved in this browser, plus any booking in progress.",
      confirmLabel: "Reset everything",
    });
    if (!ok) return;
    clearAll();
    try {
      localStorage.removeItem("trainerScheduler.homeFilter");
    } catch {
      /* ignore */
    }
    commit(emptyState(), "All saved data has been cleared.");
  });
}

/* ---------- Start ---------- */
function init() {
  initSiteChrome();
  const loaded = loadState();
  state = loaded.state;

  const renewed = processRenewals(state, { packages, trainers, today });
  if (renewed !== state) {
    state = renewed;
    saveState(state);
    updatePlansBadge(state);
  }

  render();
  setupEvents();
  if (loaded.warning) showNotice(loaded.warning, "error");
}

init();
