// Reusable modal helpers built on the native <dialog> element.
// showModal() gives us a focus trap, Escape-to-close and an inert page
// behind the dialog for free. We add click-on-backdrop closing and return
// focus to whichever button opened the dialog.

export function setupDialog(dialog) {
  let trigger = null;

  dialog.addEventListener("click", (event) => {
    // A click on the ::backdrop is reported as a click on the dialog itself.
    if (event.target === dialog) dialog.close("cancel");
    if (event.target.closest("[data-close-dialog]")) dialog.close("cancel");
  });

  dialog.addEventListener("close", () => {
    trigger?.focus();
    trigger = null;
  });

  return {
    open(openedBy = document.activeElement) {
      trigger = openedBy;
      dialog.showModal();
    },
    close(value = "cancel") {
      dialog.close(value);
    },
  };
}

/**
 * Ask a yes/no question using the page's #confirm-dialog.
 * Resolves to true when the user confirms.
 */
export function confirmAction({ title, message, confirmLabel = "Confirm" }) {
  const dialog = document.querySelector("#confirm-dialog");
  dialog.querySelector("[data-confirm-title]").textContent = title;
  dialog.querySelector("[data-confirm-message]").textContent = message;
  dialog.querySelector("[data-confirm-yes]").textContent = confirmLabel;

  if (!dialog.dataset.ready) {
    setupDialog(dialog);
    dialog.dataset.ready = "true";
  }

  const opener = document.activeElement;
  dialog.returnValue = "";
  dialog.showModal();

  return new Promise((resolve) => {
    dialog.addEventListener(
      "close",
      () => {
        opener?.focus?.();
        resolve(dialog.returnValue === "confirm");
      },
      { once: true },
    );
  });
}
