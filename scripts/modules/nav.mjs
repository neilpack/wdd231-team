// Shared header behaviour used on every page:
//  - mobile menu toggle with synced aria-expanded, Escape and click-away closing
//  - "My Plans" badge showing how many sessions are coming up (from localStorage)
//  - current year in the footer

import { listSessions } from "./booking.mjs";
import { todayISO } from "./format.mjs";
import { loadState } from "./storage.mjs";

export function setupMenu(root = document) {
  const button = root.querySelector(".menu-toggle");
  const nav = root.querySelector("#site-nav");
  if (!button || !nav) return;

  const setOpen = (open) => {
    button.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("is-open", open);
  };

  button.addEventListener("click", () => {
    setOpen(button.getAttribute("aria-expanded") !== "true");
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && button.getAttribute("aria-expanded") === "true") {
      setOpen(false);
      button.focus();
    }
  });

  document.addEventListener("click", (event) => {
    if (!nav.contains(event.target) && !button.contains(event.target)) setOpen(false);
  });

  // Close the menu after following an in-page link such as "Packages".
  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false);
  });
}

export function updatePlansBadge(state = loadState().state) {
  const badge = document.querySelector("[data-plans-badge]");
  if (!badge) return;
  const today = todayISO();
  const upcoming = listSessions(state, today).filter((s) => s.status === "scheduled").length;
  badge.hidden = upcoming === 0;
  badge.innerHTML = `${upcoming}<span class="visually-hidden"> upcoming sessions</span>`;
}

export function initSiteChrome() {
  setupMenu();
  updatePlansBadge();
  const year = document.querySelector("[data-year]");
  if (year) year.textContent = new Date().getFullYear();
}
