// Loads the trainer list from data/trainers.json with fetch().
// Activities and packages are small and are still imported as .mjs modules.
//
// The URL is built from this module's own location (import.meta.url), so it
// works from every page and on GitHub Pages, where the site lives in a subfolder.

const TRAINERS_URL = new URL("../../data/trainers.json", import.meta.url);

/** Fetches the trainers array. Throws if the request fails or the data is not a list. */
export async function fetchTrainers(fetchFn = (url) => fetch(url), url = TRAINERS_URL) {
  const response = await fetchFn(url);
  if (!response.ok) throw new Error(`Could not load trainers (HTTP ${response.status}).`);
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error("Trainer data is not a list.");
  return data;
}

/**
 * Used by each page script. If loading fails, shows an error message at the top
 * of the page, then stops the page script, because every page needs the trainers.
 */
export async function loadTrainers() {
  try {
    return await fetchTrainers();
  } catch (error) {
    const main = document.querySelector("main");
    const notice = document.createElement("p");
    notice.className = "notice notice--error";
    notice.setAttribute("role", "alert");
    notice.textContent = "Sorry, the trainer list could not be loaded. Check your connection and refresh the page.";
    if (main?.classList.contains("container")) {
      main.prepend(notice);
    } else if (main) {
      const wrapper = document.createElement("div");
      wrapper.className = "container";
      wrapper.style.marginBlock = "var(--space-l)";
      wrapper.append(notice);
      main.prepend(wrapper);
    }
    throw error;
  }
}
