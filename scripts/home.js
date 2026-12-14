// Landing page: renders packages (imported) and trainers (fetched from JSON),
// remembers the activity filter in localStorage, and shows the visitor's
// next booked session if they have one.

import { activities } from "../data/activities.mjs";
import { packages } from "../data/packages.mjs";
import { filterTrainers, findById, listSessions, lowestSessionPrice, processRenewals } from "./modules/booking.mjs";
import { loadTrainers } from "./modules/data.mjs";
import { setupDialog } from "./modules/dialog.mjs";
import { escapeHTML, formatDate, formatTime, todayISO } from "./modules/format.mjs";
import { initSiteChrome, updatePlansBadge } from "./modules/nav.mjs";
import { loadState, saveState } from "./modules/storage.mjs";
import { avatar, packageCard, trainerCard, trainerProfile } from "./modules/templates.mjs";

// Trainers are fetched from data/trainers.json (see modules/data.mjs).
// Top-level await: the rest of this script runs once they have loaded.
const trainers = await loadTrainers();

const FILTER_KEY = "trainerScheduler.homeFilter";
const activitiesById = Object.fromEntries(activities.map((a) => [a.id, a]));
const today = todayISO();

/* ---------- Packages ---------- */
function renderPackages() {
  document.querySelector("[data-package-grid]").innerHTML = packages
    .map((pkg) => packageCard(pkg, lowestSessionPrice(pkg, trainers)))
    .join("");
}

/* ---------- Trainer filter (persisted) ---------- */
function loadFilter() {
  try {
    const saved = localStorage.getItem(FILTER_KEY) ?? "";
    // Ignore anything that is no longer a real activity id.
    return saved === "" || activitiesById[saved] ? saved : "";
  } catch {
    return "";
  }
}

function saveFilter(activityId) {
  try {
    localStorage.setItem(FILTER_KEY, activityId);
  } catch {
    /* storage unavailable; the filter just won't persist */
  }
}

function renderFilters(selected) {
  const options = [{ id: "", label: "All" }, ...activities];
  document.querySelector("[data-activity-filters]").innerHTML = options
    .map(
      (a) =>
        `<button type="button" class="filter-chip" data-activity="${a.id}" aria-pressed="${a.id === selected}">${escapeHTML(a.label)}</button>`,
    )
    .join("");
}

function renderTrainers(activityId) {
  const list = filterTrainers(trainers, { activityId });
  document.querySelector("[data-trainer-grid]").innerHTML = list
    .map((trainer) => trainerCard(trainer, activitiesById))
    .join("");

  const label = activityId ? ` for ${activitiesById[activityId].label}` : "";
  document.querySelector("[data-results-count]").textContent =
    `Showing ${list.length} of ${trainers.length} trainers${label}.`;
}

function setupTrainerSection() {
  let selected = loadFilter();
  renderFilters(selected);
  renderTrainers(selected);

  document.querySelector("[data-activity-filters]").addEventListener("click", (event) => {
    const button = event.target.closest("[data-activity]");
    if (!button) return;
    selected = button.dataset.activity;
    saveFilter(selected);
    document
      .querySelectorAll("[data-activity]")
      .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.activity === selected)));
    renderTrainers(selected);
  });

  const dialog = document.querySelector("#trainer-dialog");
  const modal = setupDialog(dialog);
  document.querySelector("[data-trainer-grid]").addEventListener("click", (event) => {
    const button = event.target.closest("[data-profile]");
    if (!button) return;
    const trainer = findById(trainers, button.dataset.profile);
    dialog.querySelector("[data-dialog-content]").innerHTML = trainerProfile(trainer, activitiesById);
    modal.open(button);
  });
}

/* ---------- Hero panel ---------- */
function renderHero(state) {
  const upcoming = listSessions(state, today).filter((s) => s.status === "scheduled");
  const next = upcoming[0];
  const panel = document.querySelector("[data-next-session]");

  if (next) {
    const trainer = findById(trainers, next.trainerId);
    panel.innerHTML = `
      <div class="next-card">
        <p class="next-card__label">Your next session</p>
        <p class="next-card__when">${formatDate(next.date, { weekday: "long", month: "long", day: "numeric" })}<br>${formatTime(next.time)}</p>
        <div class="next-card__row">
          ${trainer ? avatar(trainer, "sm") : ""}
          <span>${escapeHTML(activitiesById[next.activityId]?.label ?? "Training")} with ${escapeHTML(trainer?.name ?? "your trainer")}</span>
        </div>
        <a class="button button--primary" href="plans.html">View My Plans</a>
      </div>`;
  } else {
    panel.innerHTML = `
      <div class="next-card">
        <p class="next-card__label">No sessions yet</p>
        <p class="next-card__when">Your first workout is a few clicks away.</p>
        <p class="muted">Booked sessions appear here and in My Plans, even after you refresh.</p>
      </div>`;
  }

  document.querySelector("[data-hero-stats]").innerHTML = `
    <li><strong>${trainers.length}</strong> coaches</li>
    <li><strong>${activities.length}</strong> activities</li>
    <li><strong>${packages.length}</strong> packages</li>`;
}

/* ---------- Start ---------- */
function init() {
  initSiteChrome();

  let { state } = loadState();
  const renewed = processRenewals(state, { packages, trainers, today });
  if (renewed !== state) {
    state = renewed;
    saveState(state);
    updatePlansBadge(state);
  }

  renderHero(state);
  renderPackages();
  setupTrainerSection();
}

init();
