// HTML template functions. Each one takes data and returns a string of markup.
// Any text that could come from a user is passed through escapeHTML first.

import { escapeHTML, formatCurrency, initials, LOCATION_LABELS } from "./format.mjs";

export function avatar(trainer, size = "md") {
  return `<span class="avatar avatar--${size}" style="--avatar-color: ${escapeHTML(trainer.accent)}" aria-hidden="true">${escapeHTML(initials(trainer.name))}</span>`;
}

export function activityChips(ids, activitiesById) {
  return ids
    .map((id) => activitiesById[id])
    .filter(Boolean)
    .map((a) => `<li class="chip chip--${a.id}">${escapeHTML(a.label)}</li>`)
    .join("");
}

function rating(trainer) {
  return `<span class="rating"><span aria-hidden="true">★</span> ${trainer.rating.toFixed(1)} <span class="muted">(${trainer.reviews} reviews)</span></span>`;
}

/** Trainer card for the home page grid. */
export function trainerCard(trainer, activitiesById) {
  return `
    <article class="trainer-card">
      <div class="trainer-card__top">
        ${avatar(trainer)}
        <div>
          <h3 class="trainer-card__name">${escapeHTML(trainer.name)}</h3>
          <p class="trainer-card__title">${escapeHTML(trainer.title)}</p>
        </div>
      </div>
      <ul class="chip-list" aria-label="Specialties">${activityChips(trainer.specialties, activitiesById)}</ul>
      <p class="trainer-card__meta">${rating(trainer)} · ${trainer.experienceYears} yrs</p>
      <p class="trainer-card__price"><strong>${formatCurrency(trainer.rate * 100)}</strong> / session</p>
      <div class="trainer-card__actions">
        <button type="button" class="button button--ghost" data-profile="${escapeHTML(trainer.id)}">
          View profile<span class="visually-hidden"> for ${escapeHTML(trainer.name)}</span>
        </button>
        <a class="button button--primary" href="book.html?trainer=${encodeURIComponent(trainer.id)}">
          Book<span class="visually-hidden"> ${escapeHTML(trainer.name)}</span>
        </a>
      </div>
    </article>`;
}

/** Selectable trainer option for step 2 of the booking flow. */
export function trainerOption(trainer, activitiesById, { selected, perSessionCents }) {
  return `
    <div class="option-card option-card--trainer">
      <input type="radio" name="trainerId" id="trainer-${escapeHTML(trainer.id)}" value="${escapeHTML(trainer.id)}" ${selected ? "checked" : ""}>
      <label for="trainer-${escapeHTML(trainer.id)}">
        <span class="option-card__head">
          ${avatar(trainer)}
          <span>
            <span class="option-card__title">${escapeHTML(trainer.name)}</span>
            <span class="option-card__sub">${escapeHTML(trainer.title)}</span>
          </span>
        </span>
        <span class="chip-list" aria-hidden="true">${trainer.specialties.map((id) => `<span class="chip chip--${id}">${escapeHTML(activitiesById[id]?.label ?? id)}</span>`).join("")}</span>
        <span class="option-card__foot">
          ${rating(trainer)}
          <span><strong>${formatCurrency(perSessionCents)}</strong> / session</span>
        </span>
      </label>
      <button type="button" class="text-button" data-profile="${escapeHTML(trainer.id)}">
        Profile<span class="visually-hidden"> for ${escapeHTML(trainer.name)}</span>
      </button>
    </div>`;
}

/** Full profile shown inside the trainer dialog. */
export function trainerProfile(trainer, activitiesById, { bookable = true } = {}) {
  return `
    <div class="profile">
      <div class="profile__head">
        ${avatar(trainer, "lg")}
        <div>
          <h2 id="trainer-dialog-title">${escapeHTML(trainer.name)}</h2>
          <p class="profile__title">${escapeHTML(trainer.title)}</p>
          <p>${rating(trainer)}</p>
        </div>
      </div>
      <p>${escapeHTML(trainer.bio)}</p>
      <dl class="profile__facts">
        <div><dt>Coaches</dt><dd>${trainer.specialties.map((id) => escapeHTML(activitiesById[id]?.label ?? id)).join(", ")}</dd></div>
        <div><dt>Available</dt><dd>${trainer.days.join(", ")}</dd></div>
        <div><dt>Locations</dt><dd>${trainer.locations.map((l) => LOCATION_LABELS[l]).join(", ")}</dd></div>
        <div><dt>Experience</dt><dd>${trainer.experienceYears} years</dd></div>
        <div><dt>Certifications</dt><dd>${trainer.certifications.map(escapeHTML).join(", ")}</dd></div>
        <div><dt>Rate</dt><dd>${formatCurrency(trainer.rate * 100)} per session</dd></div>
      </dl>
      ${bookable ? `<a class="button button--primary" href="book.html?trainer=${encodeURIComponent(trainer.id)}">Book with ${escapeHTML(trainer.name.split(" ")[0])}</a>` : ""}
    </div>`;
}

export function billingLabel(pkg) {
  return pkg.billing === "monthly" ? "per month" : pkg.sessions === 1 ? "one session" : "one-time";
}

/** Package card for the landing page. */
export function packageCard(pkg, fromSessionCents) {
  return `
    <article class="package-card ${pkg.featured ? "package-card--featured" : ""}">
      ${pkg.featured ? `<p class="package-card__flag">Most popular</p>` : ""}
      <h3>${escapeHTML(pkg.name)}</h3>
      <p class="package-card__tagline">${escapeHTML(pkg.tagline)}</p>
      <p class="package-card__price">
        <span class="muted">from</span>
        <strong>${formatCurrency(fromSessionCents)}</strong>
        <span class="muted">/ session</span>
      </p>
      <p class="package-card__billing">${pkg.sessions} ${pkg.sessions === 1 ? "session" : "sessions"} · ${pkg.billing === "monthly" ? "billed monthly" : "pay once"}</p>
      <ul class="check-list">${pkg.perks.map((perk) => `<li>${escapeHTML(perk)}</li>`).join("")}</ul>
      <a class="button ${pkg.featured ? "button--accent" : "button--primary"}" href="book.html?package=${encodeURIComponent(pkg.id)}">
        Choose ${escapeHTML(pkg.name)}
      </a>
    </article>`;
}

/** Selectable package option for step 1 of booking. */
export function packageOption(pkg, { selected, fromSessionCents }) {
  return `
    <div class="option-card">
      <input type="radio" name="packageId" id="package-${escapeHTML(pkg.id)}" value="${escapeHTML(pkg.id)}" ${selected ? "checked" : ""}>
      <label for="package-${escapeHTML(pkg.id)}">
        <span class="option-card__title">${escapeHTML(pkg.name)} ${pkg.featured ? `<span class="tag">Popular</span>` : ""}</span>
        <span class="option-card__sub">${escapeHTML(pkg.tagline)}</span>
        <span class="option-card__foot">
          <span>${pkg.sessions} ${pkg.sessions === 1 ? "session" : "sessions"} · ${pkg.billing === "monthly" ? "monthly" : "one-time"}</span>
          <span>from <strong>${formatCurrency(fromSessionCents)}</strong> / session</span>
        </span>
      </label>
    </div>`;
}
