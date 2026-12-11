// Booking page: a five-step flow (package -> trainer -> details -> payment -> review).
//
// State lives in one `draft` object. Every change updates the draft, saves it to
// localStorage, and re-renders the parts of the page that depend on it. A refresh
// reloads the draft so the user keeps their place.
//
// URL parameters (?package=, ?trainer=, ?activity=) let other pages link straight
// into the flow with choices already made. Unknown values show a friendly notice.

import { activities } from "../data/activities.mjs";
import { packages } from "../data/packages.mjs";
import {
  addBookingToState,
  buildBooking,
  calculatePrice,
  cardBrand,
  createDraft,
  filterTrainers,
  findById,
  furthestAllowedStep,
  lowestSessionPrice,
  MAX_DAYS_AHEAD,
  scheduleSessions,
  STEPS,
  validateDetails,
  validatePackageStep,
  validatePayment,
  validateTrainerStep,
} from "./modules/booking.mjs";
import { loadTrainers } from "./modules/data.mjs";
import { confirmAction, setupDialog } from "./modules/dialog.mjs";
import {
  addDays,
  addMonths,
  escapeHTML,
  formatCurrency,
  formatDate,
  formatTime,
  LOCATION_LABELS,
  pluralize,
  todayISO,
  weekdayOf,
} from "./modules/format.mjs";
import { initSiteChrome, updatePlansBadge } from "./modules/nav.mjs";
import { clearDraft, loadDraft, loadState, saveDraft, saveState } from "./modules/storage.mjs";
import { billingLabel, packageOption, trainerOption, trainerProfile } from "./modules/templates.mjs";

// Trainers are fetched from data/trainers.json (see modules/data.mjs).
// Top-level await: the rest of this script runs once they have loaded.
const trainers = await loadTrainers();

const today = todayISO();
const context = { packages, trainers, today };
const activitiesById = Object.fromEntries(activities.map((a) => [a.id, a]));

const form = document.querySelector("[data-booking-form]");
const sections = STEPS.map((step) => form.querySelector(`[data-step="${step.id}"]`));
const $ = (selector) => document.querySelector(selector);

let draft = loadDraft();
const trainerFilter = { activityId: "", query: "" };

const currentPackage = () => findById(packages, draft.packageId);
const currentTrainer = () => findById(trainers, draft.trainerId);
const persist = () => saveDraft(draft);

/* =========================================================
   Notices
   ========================================================= */
function showNotice(message, type = "info") {
  const notice = $("[data-notice]");
  notice.className = `notice${type === "error" ? " notice--error" : ""}`;
  notice.textContent = message;
  notice.hidden = false;
}

function hideNotice() {
  $("[data-notice]").hidden = true;
}

/* =========================================================
   Changing the draft
   ========================================================= */
function setTrainer(id) {
  if (draft.trainerId === id) return;
  draft.trainerId = id;
  const trainer = currentTrainer();
  const d = draft.details;

  // Clear choices the new trainer does not offer, and pre-pick obvious ones.
  if (!trainer.specialties.includes(d.activityId)) {
    if (trainer.specialties.includes(trainerFilter.activityId)) d.activityId = trainerFilter.activityId;
    else d.activityId = trainer.specialties.length === 1 ? trainer.specialties[0] : "";
  }
  if (!trainer.locations.includes(d.location)) d.location = trainer.locations.length === 1 ? trainer.locations[0] : "";
  if (!trainer.times.includes(d.time)) d.time = "";
  if (d.startDate && !trainer.days.includes(weekdayOf(d.startDate))) d.startDate = "";
}

function applyUrlParams() {
  const params = new URLSearchParams(window.location.search);
  if (![...params.keys()].length) return;

  const problems = [];
  const packageId = params.get("package");
  const trainerId = params.get("trainer");
  const activityId = params.get("activity");

  const validPackage = packageId !== null && findById(packages, packageId);
  const validTrainer = trainerId !== null && findById(trainers, trainerId);

  if (packageId !== null) {
    if (validPackage) draft.packageId = packageId;
    else problems.push(`We couldn't find a package called "${packageId}".`);
  }
  if (activityId !== null) {
    if (activitiesById[activityId]) trainerFilter.activityId = activityId;
    else problems.push(`"${activityId}" isn't an activity we offer.`);
  }
  if (trainerId !== null) {
    if (validTrainer) setTrainer(trainerId);
    else problems.push(`We couldn't find a trainer called "${trainerId}".`);
  }

  // Jump to the first step that still needs the user's input.
  let target = draft.step;
  if (validTrainer) target = draft.packageId ? 2 : 0;
  else if (validPackage) target = 1;
  draft.step = Math.min(target, furthestAllowedStep(draft, context));

  if (problems.length) showNotice(`${problems.join(" ")} Please choose from the options below.`, "error");

  // Remove the parameters so a refresh restores the saved draft instead of re-applying them.
  window.history.replaceState(null, "", window.location.pathname);
  persist();
}

/* =========================================================
   Rendering
   ========================================================= */
function renderStepper() {
  const allowed = furthestAllowedStep(draft, context);
  $("[data-stepper]").innerHTML = STEPS.map((step, index) => {
    const isCurrent = index === draft.step;
    const isDone = index < allowed && !isCurrent;
    const status = isCurrent ? "current step" : isDone ? "completed" : index > allowed ? "not available yet" : "";
    return `
      <li>
        <button type="button" data-goto="${index}" ${index > allowed ? "disabled" : ""}
          ${isCurrent ? 'aria-current="step"' : ""} data-state="${isDone ? "done" : "todo"}">
          <span class="stepper__label">${step.label}</span>
          <span class="visually-hidden">, ${status}</span>
        </button>
      </li>`;
  }).join("");
}

function renderPackageStep() {
  $("[data-package-options]").innerHTML = packages
    .map((pkg) => packageOption(pkg, { selected: pkg.id === draft.packageId, fromSessionCents: lowestSessionPrice(pkg, trainers) }))
    .join("");
}

function renderTrainerFilters() {
  const options = [{ id: "", label: "All" }, ...activities];
  $("[data-trainer-filters]").innerHTML = options
    .map(
      (a) =>
        `<button type="button" class="filter-chip" data-filter-activity="${a.id}" aria-pressed="${a.id === trainerFilter.activityId}">${escapeHTML(a.label)}</button>`,
    )
    .join("");
}

function renderTrainerOptions() {
  const pkg = currentPackage();
  const list = filterTrainers(trainers, trainerFilter);
  $("[data-trainer-options]").innerHTML = list.length
    ? list
        .map((trainer) =>
          trainerOption(trainer, activitiesById, {
            selected: trainer.id === draft.trainerId,
            perSessionCents: pkg ? Math.round(trainer.rate * 100 * (1 - pkg.discount)) : trainer.rate * 100,
          }),
        )
        .join("")
    : `<p class="empty">No trainers match that search. Try another activity or clear the search box.</p>`;

  const selectedHidden = draft.trainerId && !list.some((t) => t.id === draft.trainerId);
  $("[data-trainer-count]").textContent =
    `Showing ${pluralize(list.length, "trainer")}.` +
    (selectedHidden ? ` Your selected trainer, ${currentTrainer().name}, is hidden by this filter.` : "");
}

function nextAvailableDates(trainer, howMany = 4) {
  const dates = [];
  for (let offset = 1; offset <= MAX_DAYS_AHEAD && dates.length < howMany; offset += 1) {
    const date = addDays(today, offset);
    if (trainer.days.includes(weekdayOf(date))) dates.push(date);
  }
  return dates;
}

function renderDetailsStep() {
  const trainer = currentTrainer();
  if (!trainer) return;
  const d = draft.details;

  $("[data-trainer-availability]").textContent =
    `${trainer.name} trains on ${trainer.days.join(", ")} and offers ${trainer.times.map(formatTime).join(", ")}.`;

  $("#activityId").innerHTML =
    `<option value="">Choose an activity</option>` +
    trainer.specialties
      .map((id) => `<option value="${id}" ${id === d.activityId ? "selected" : ""}>${escapeHTML(activitiesById[id].label)}</option>`)
      .join("");

  $("#time").innerHTML =
    `<option value="">Choose a time</option>` +
    trainer.times.map((t) => `<option value="${t}" ${t === d.time ? "selected" : ""}>${formatTime(t)}</option>`).join("");

  $("[data-location-options]").innerHTML = trainer.locations
    .map(
      (loc) => `
      <span class="radio-pill">
        <input type="radio" name="location" id="location-${loc}" value="${loc}" ${loc === d.location ? "checked" : ""}>
        <label for="location-${loc}">${LOCATION_LABELS[loc]}</label>
      </span>`,
    )
    .join("");

  const dateInput = $("#startDate");
  dateInput.min = addDays(today, 1);
  dateInput.max = addDays(today, MAX_DAYS_AHEAD);
  dateInput.value = d.startDate;
  $("[data-date-hint]").textContent = `Pick a ${trainer.days.join(", ")} between tomorrow and ${formatDate(dateInput.max)}.`;

  $("[data-quick-dates]").innerHTML = nextAvailableDates(trainer)
    .map((date) => `<button type="button" data-quick-date="${date}" aria-pressed="${date === d.startDate}">${formatDate(date)}</button>`)
    .join("");

  $("#name").value = d.name;
  $("#email").value = d.email;
  $("#goals").value = d.goals;
  updateGoalsCount();
}

function updateGoalsCount() {
  $("[data-goals-count]").textContent = `${$("#goals").value.length} / 300 characters`;
}

function renderPaymentStep() {
  const saved = $("[data-saved-card]");
  if (draft.payment) {
    saved.hidden = false;
    saved.textContent = `${draft.payment.brand} ending in ${draft.payment.last4} is ready to use. Enter a different card below to replace it, or continue.`;
  } else {
    saved.hidden = true;
  }
  if (!$("#cardName").value) $("#cardName").value = draft.payment?.cardName || draft.details.name;
}

function priceLines(pkg, trainer) {
  const price = calculatePrice(pkg, trainer);
  return { price, per: pkg.billing === "monthly" ? " / month" : "" };
}

function renderReviewStep() {
  const pkg = currentPackage();
  const trainer = currentTrainer();
  if (!pkg || !trainer || !draft.payment) return;
  const d = draft.details;
  const { price, per } = priceLines(pkg, trainer);
  const dates = scheduleSessions({ startDate: d.startDate, count: pkg.sessions, perWeek: pkg.perWeek, days: trainer.days });

  const editButton = (step, label) =>
    `<button type="button" class="text-button" data-goto="${step}">Edit<span class="visually-hidden"> ${label}</span></button>`;

  $("[data-review]").innerHTML = `
    <div class="review">
      <dl class="summary-list">
        <div><dt>Package</dt><dd>${escapeHTML(pkg.name)} ${editButton(0, "package")}</dd></div>
        <div><dt>Trainer</dt><dd>${escapeHTML(trainer.name)} ${editButton(1, "trainer")}</dd></div>
        <div><dt>Activity</dt><dd>${escapeHTML(activitiesById[d.activityId]?.label ?? "")}</dd></div>
        <div><dt>Location</dt><dd>${LOCATION_LABELS[d.location]}</dd></div>
        <div><dt>Contact</dt><dd>${escapeHTML(d.name)}<br>${escapeHTML(d.email)} ${editButton(2, "details")}</dd></div>
        ${d.goals ? `<div><dt>Goals</dt><dd>${escapeHTML(d.goals)}</dd></div>` : ""}
        <div><dt>Payment</dt><dd>${escapeHTML(draft.payment.brand)} •••• ${draft.payment.last4} ${editButton(3, "payment")}</dd></div>
      </dl>
      <div>
        <h3>Your ${pluralize(dates.length, "session")} at ${formatTime(d.time)}</h3>
        <ul class="schedule-list">
          ${dates.map((date) => `<li><strong>${formatDate(date, { weekday: "short" })}</strong>${formatDate(date, { month: "short", day: "numeric", year: "numeric" })}</li>`).join("")}
        </ul>
      </div>
      <p class="summary-total"><span>Due today</span><strong>${formatCurrency(price.totalCents)}</strong></p>
      ${
        pkg.billing === "monthly"
          ? `<p class="muted">Then ${formatCurrency(price.totalCents)}${per}, starting ${formatDate(addMonths(d.startDate, 1), { month: "long", day: "numeric", year: "numeric" })}. Cancel any time in My Plans.</p>`
          : ""
      }
    </div>`;
}

function renderSummary() {
  const pkg = currentPackage();
  const trainer = currentTrainer();
  const d = draft.details;
  const rows = [
    ["Package", pkg?.name],
    ["Trainer", trainer?.name],
    ["Activity", activitiesById[d.activityId]?.label],
    ["Location", LOCATION_LABELS[d.location]],
    ["Starts", d.startDate ? `${formatDate(d.startDate)}${d.time ? `, ${formatTime(d.time)}` : ""}` : ""],
    ["Card", draft.payment ? `•••• ${draft.payment.last4}` : ""],
  ];

  let priceHTML = `<p class="muted">Choose a package and a trainer to see your price.</p>`;
  if (pkg && trainer) {
    const { price, per } = priceLines(pkg, trainer);
    priceHTML = `
      <dl class="summary-list">
        <div><dt>${pkg.sessions} × ${formatCurrency(price.perSessionCents)}</dt><dd>${formatCurrency(price.subtotalCents)}</dd></div>
        ${price.discountCents ? `<div><dt>Package discount (${Math.round(pkg.discount * 100)}%)</dt><dd>−${formatCurrency(price.discountCents)}</dd></div>` : ""}
      </dl>
      <p class="summary-total"><span>Total <span class="muted-light">(${billingLabel(pkg)})</span></span><strong>${formatCurrency(price.totalCents)}<span class="muted-light">${per}</span></strong></p>`;
  }

  $("[data-summary]").innerHTML = `
    <dl class="summary-list">
      ${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value ? escapeHTML(value) : '<span class="muted">—</span>'}</dd></div>`).join("")}
    </dl>
    ${priceHTML}`;
}

function updateNavButtons() {
  const back = form.querySelector("[data-back]");
  const next = form.querySelector("[data-next]");
  back.hidden = draft.step === 0;

  if (draft.step === 3) next.textContent = "Review booking";
  else if (draft.step === 4) {
    const price = calculatePrice(currentPackage(), currentTrainer());
    next.textContent = price ? `Confirm and pay ${formatCurrency(price.totalCents)}` : "Confirm booking";
  } else next.textContent = "Continue";
}

const stepRenderers = [renderPackageStep, renderTrainerOptions, renderDetailsStep, renderPaymentStep, renderReviewStep];

function showStep(index, { focus = true } = {}) {
  const allowed = furthestAllowedStep(draft, context);
  draft.step = Math.max(0, Math.min(index, allowed));
  persist();

  stepRenderers[draft.step]();
  sections.forEach((section, i) => {
    section.hidden = i !== draft.step;
  });
  clearErrors();
  renderSummary();
  renderStepper();
  updateNavButtons();

  if (focus) {
    const heading = sections[draft.step].querySelector("h2");
    heading.focus({ preventScroll: true });
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

/* =========================================================
   Validation messages
   ========================================================= */
function clearErrors(section = sections[draft.step]) {
  section.querySelectorAll("[data-error-for]").forEach((el) => {
    el.textContent = "";
  });
  section.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
}

function clearFieldError(name) {
  const message = form.querySelector(`[data-error-for="${name}"]`);
  if (message) message.textContent = "";
  form.querySelector(`#${name}`)?.removeAttribute("aria-invalid");
}

function showErrors(errors) {
  clearErrors();
  const fields = Object.keys(errors);
  for (const field of fields) {
    const message = form.querySelector(`[data-error-for="${field}"]`);
    if (message) message.textContent = errors[field];
    form.querySelector(`#${field}`)?.setAttribute("aria-invalid", "true");
  }
  if (fields.length) {
    const first = form.querySelector(`#${fields[0]}`) ?? form.querySelector(`[name="${fields[0]}"]`);
    first?.focus();
  }
  return fields.length === 0;
}

function readPaymentFields() {
  return {
    cardName: $("#cardName").value,
    cardNumber: $("#cardNumber").value,
    expiry: $("#expiry").value,
    cvc: $("#cvc").value,
  };
}

function validateCurrentStep() {
  switch (STEPS[draft.step].id) {
    case "package":
      return showErrors(validatePackageStep(draft, packages));
    case "trainer":
      return showErrors(validateTrainerStep(draft, trainers));
    case "details":
      return showErrors(validateDetails(draft.details, currentTrainer(), today));
    case "payment": {
      const values = readPaymentFields();
      const cardFieldsEmpty = !values.cardNumber.trim() && !values.expiry.trim() && !values.cvc.trim();
      if (cardFieldsEmpty && draft.payment) return true; // keep the card entered earlier

      if (!showErrors(validatePayment(values))) return false;
      const digits = values.cardNumber.replace(/\D/g, "");
      // Only the last four digits are kept. The full number is cleared from the form.
      draft.payment = { last4: digits.slice(-4), brand: cardBrand(digits), cardName: values.cardName.trim() };
      $("#cardNumber").value = "";
      $("#expiry").value = "";
      $("#cvc").value = "";
      return true;
    }
    case "review":
      return showErrors($("#agree").checked ? {} : { agree: "Please tick the box to confirm." });
    default:
      return false;
  }
}

/* =========================================================
   Completing the booking
   ========================================================= */
function completeBooking() {
  const records = buildBooking(draft, context);
  const { state } = loadState();
  const nextState = addBookingToState(state, records);

  if (!saveState(nextState)) {
    showNotice("Your browser blocked saving this booking. Check that site data is allowed and try again.", "error");
    return;
  }

  const pkg = currentPackage();
  const trainer = currentTrainer();
  const first = records.booking.sessions[0];

  clearDraft();
  draft = createDraft();
  updatePlansBadge(nextState);
  hideNotice();

  $("[data-booking-area]").hidden = true;
  $("[data-stepper]").closest("nav").hidden = true;
  $("[data-confirmation-details]").innerHTML = `
    <p>${escapeHTML(pkg.name)} with <strong>${escapeHTML(trainer.name)}</strong>.
    Your first session is <strong>${formatDate(first.date, { weekday: "long", month: "long", day: "numeric" })} at ${formatTime(first.time)}</strong>.</p>
    <p class="muted">${pluralize(records.booking.sessions.length, "session")} scheduled · Paid ${formatCurrency(records.payment.amountCents)} with ${escapeHTML(records.payment.method)}${
      records.subscription ? ` · Renews ${formatDate(records.subscription.nextBillingDate, { month: "long", day: "numeric" })}` : ""
    }</p>`;

  const confirmation = $("[data-confirmation]");
  confirmation.hidden = false;
  confirmation.querySelector("h2").focus();
}

/* =========================================================
   Events
   ========================================================= */
function handleFieldChange(event) {
  const { name, value, type } = event.target;
  if (!name || ["cardName", "cardNumber", "expiry", "cvc", "agree"].includes(name)) return;

  if (name === "packageId") {
    draft.packageId = value;
    clearFieldError("packageId");
  } else if (name === "trainerId") {
    setTrainer(value);
    clearFieldError("trainerId");
  } else if (name in draft.details) {
    if (type === "radio" && !event.target.checked) return;
    draft.details[name] = value;
    clearFieldError(name);
    if (name === "goals") updateGoalsCount();
    if (name === "startDate") {
      document.querySelectorAll("[data-quick-date]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.quickDate === value)));
    }
  } else {
    return;
  }
  persist();
  renderSummary();
  renderStepper();
  updateNavButtons();
}

function formatCardInputs(event) {
  const input = event.target;
  if (input.id === "cardNumber") {
    input.value = input.value.replace(/\D/g, "").slice(0, 19).replace(/(\d{4})(?=\d)/g, "$1 ");
  } else if (input.id === "expiry") {
    const digits = input.value.replace(/\D/g, "").slice(0, 4);
    input.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
  } else if (input.id === "cvc") {
    input.value = input.value.replace(/\D/g, "").slice(0, 4);
  }
}

function setupEvents() {
  $("#agree").addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) event.currentTarget.click();
  });

  form.addEventListener("change", handleFieldChange);
  form.addEventListener("input", (event) => {
    formatCardInputs(event);
    if (["name", "email", "goals"].includes(event.target.name)) handleFieldChange(event);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validateCurrentStep()) return;
    if (draft.step === STEPS.length - 1) completeBooking();
    else showStep(draft.step + 1);
  });

  form.querySelector("[data-back]").addEventListener("click", () => showStep(draft.step - 1));

  // Stepper buttons and "Edit" links in the review step
  document.addEventListener("click", (event) => {
    const goto = event.target.closest("[data-goto]");
    if (goto && !goto.disabled) showStep(Number(goto.dataset.goto));
  });

  // Trainer filters
  $("[data-trainer-filters]").addEventListener("click", (event) => {
    const chip = event.target.closest("[data-filter-activity]");
    if (!chip) return;
    trainerFilter.activityId = chip.dataset.filterActivity;
    renderTrainerFilters();
    renderTrainerOptions();
  });

  $("#trainer-search").addEventListener("input", (event) => {
    trainerFilter.query = event.target.value;
    renderTrainerOptions();
  });

  // Quick date buttons
  $("[data-quick-dates]").addEventListener("click", (event) => {
    const button = event.target.closest("[data-quick-date]");
    if (!button) return;
    const input = $("#startDate");
    input.value = button.dataset.quickDate;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  // Trainer profile dialog (reuses the same dialog module as the home page)
  const dialog = $("#trainer-dialog");
  const modal = setupDialog(dialog);
  $("[data-trainer-options]").addEventListener("click", (event) => {
    const button = event.target.closest("[data-profile]");
    if (!button) return;
    const trainer = findById(trainers, button.dataset.profile);
    dialog.querySelector("[data-dialog-content]").innerHTML =
      trainerProfile(trainer, activitiesById, { bookable: false }) +
      `<div class="dialog__actions"><button type="button" class="button button--primary" data-select-trainer="${trainer.id}">Choose ${escapeHTML(trainer.name.split(" ")[0])}</button></div>`;
    modal.open(button);
  });

  dialog.addEventListener("click", (event) => {
    const select = event.target.closest("[data-select-trainer]");
    if (!select) return;
    setTrainer(select.dataset.selectTrainer);
    clearFieldError("trainerId");
    persist();
    renderTrainerOptions();
    renderSummary();
    renderStepper();
    modal.close();
    form.querySelector(`#trainer-${select.dataset.selectTrainer}`)?.focus();
  });

  $("[data-fill-test-card]").addEventListener("click", () => {
    const nextYear = String((new Date().getFullYear() + 2) % 100).padStart(2, "0");
    $("#cardName").value ||= draft.details.name || "Test User";
    $("#cardNumber").value = "4242 4242 4242 4242";
    $("#expiry").value = `12/${nextYear}`;
    $("#cvc").value = "123";
    $("#cardNumber").focus();
  });

  $("[data-start-over]").addEventListener("click", async () => {
    const ok = await confirmAction({
      title: "Start over?",
      message: "This clears every choice in your current booking. Bookings you already confirmed are not affected.",
      confirmLabel: "Start over",
    });
    if (!ok) return;
    clearDraft();
    draft = createDraft();
    trainerFilter.activityId = "";
    trainerFilter.query = "";
    $("#trainer-search").value = "";
    form.reset();
    renderTrainerFilters();
    renderSummary();
    showStep(0);
  });
}

/* =========================================================
   Start
   ========================================================= */
function init() {
  initSiteChrome();
  applyUrlParams();
  renderTrainerFilters();
  renderSummary();
  setupEvents();
  showStep(draft.step, { focus: false });
}

init();
