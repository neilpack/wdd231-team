# Spotter: Personal Trainer Scheduler

A team website for **WDD 231**. Visitors compare training packages, choose a personal trainer for activities like weightlifting, yoga, running, boxing and sports performance, and book sessions through a five-step flow. **My Plans** shows upcoming sessions, active subscriptions and payment history.

This is a **simulation** built with plain HTML, CSS and JavaScript. There is no real backend: trainers live in `data/trainers.json`, which the pages load with `fetch()`, while packages and activities live in `.mjs` files that the pages import, and bookings are saved in the browser's `localStorage`. No real payments are made.

## Team

- **Neil Pack**
- **Jacob Hirschi**
- **Dias Doktyrbek**

## Pages

| Page | What it does |
| --- | --- |
| `index.html` | Landing page: package overview, trainer grid with an activity filter (remembered after refresh), trainer profile dialog, and your next session if you have one |
| `book.html` | Multi-step booking: **package → trainer → details → payment → review**. Progress is saved as you go, so a refresh keeps your place |
| `plans.html` | My Plans: upcoming sessions, subscriptions, past sessions, payment history, cancel actions, and demo tools |
| `tests/index.html` | Runs the unit, storage and data tests in the browser |

The booking page accepts URL parameters so other pages can link straight into the flow:

- `book.html?package=monthly` opens the trainer step with the Monthly Membership selected
- `book.html?trainer=maya-chen` preselects a trainer
- `book.html?activity=yoga` filters the trainer list
- Unknown values (for example `?trainer=nobody`) show a friendly message instead of breaking

## Running the site locally

Pages use JavaScript **modules** (`import` / `export`), and browsers block modules opened straight from the file system (`file://`). Use a local server:

- **VS Code:** install the **Live Server** extension, right-click `index.html`, and choose **Open with Live Server**.
- **Python (optional):** run `python -m http.server` in the project folder and open <http://localhost:8000>.

Tip: on **My Plans**, click **Load demo data** to fill the site with a sample membership, upcoming sessions and payments. **Reset all data** clears everything.

## Project structure

```
index.html, book.html, plans.html   Pages
data/
  trainers.json       Trainers, loaded with fetch() (the simulated "backend")
  packages.mjs        Training packages
  activities.mjs      Activities trainers can coach
scripts/
  home.js, book.js, plans.js   One entry script per page
  modules/
    booking.mjs       Pricing, scheduling, validation, creating/cancelling bookings (pure functions)
    data.mjs          Fetches data/trainers.json and shows an error if it fails
    storage.mjs       localStorage load/save with validation of missing or damaged data
    format.mjs        Money, date and HTML-escaping helpers
    templates.mjs     HTML template functions for cards and options
    nav.mjs           Mobile menu, My Plans badge, footer year
    dialog.mjs        Reusable <dialog> helpers (profile modal, confirm dialog)
    demo.mjs          Sample data for presentations
styles/
  base.css            Design tokens, layout, header/footer and shared components
  home.css, book.css, plans.css   Page styles
tests/                Test harness and test files
.github/workflows/tests.yml   Runs the tests on every pull request
docs/                 Learning contracts and planning notes
```

### Adding a trainer

Open `data/trainers.json`, copy one trainer object (JSON needs double quotes and no trailing commas), give it a unique `id`, and save. The home page, the booking page and the price calculations pick it up automatically. The data tests check that its specialties, weekdays, times and locations are valid.

### What is saved in localStorage

| Key | Contents |
| --- | --- |
| `trainerScheduler.state.v1` | Confirmed bookings, sessions, subscriptions and payments |
| `trainerScheduler.draft.v1` | The booking in progress (never the full card number, only the last four digits) |
| `trainerScheduler.homeFilter` | The activity filter chosen on the home page |

Saved data is validated on every load. Malformed JSON, records from an older version, or hand-edited values are dropped, and the page shows a message instead of crashing.

## Testing

### In the browser

Start Live Server and open `tests/index.html`. It runs the unit, storage and data tests and lists each result.

### From the command line

If Node.js is installed:

```
node tests/run-node.mjs
```

This runs everything above **plus** the site checks in `tests/site.test.mjs`, which need file access:

- every page has `lang`, a unique `<title>`, a meta description and exactly one `<h1>`
- every local `href`, `src` and `import` points to a file that exists, **with matching letter case**
- no root-relative paths such as `/styles/base.css`
- ids are unique, and `for`, `aria-describedby` and `aria-controls` point at real ids
- images have `alt` text

Node is used only to run the tests. The site has no `package.json`, no dependencies and no build step.

### Automatic checks on pull requests

`.github/workflows/tests.yml` runs on every pull request and every push to `main`. It checks the JavaScript syntax, then runs `node tests/run-node.mjs`. A failing test puts a red ✗ on the pull request, and the **Details** link shows which test failed.

To block merging until the checks pass: **Settings → Branches → Add branch protection rule** for `main`, then turn on **Require status checks to pass before merging** and select **Unit, data and site checks**.

### Why these checks matter in production

Windows and macOS ignore letter case in file names, but GitHub Pages does not. A link to `Styles/base.css` works on a laptop and breaks on the deployed site. Paths starting with `/` also break, because a GitHub Pages project site is served from `/wdd231-team/`, not from the domain root. The site tests catch both before they are merged.

## Deploying to GitHub Pages

1. Merge into `main`.
2. In the repository, go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, and save.
4. After a minute the site is live at `https://neilpack.github.io/wdd231-team/`. Test it there, not just locally.

## Definition of Done (Team Standard)

A task is done when it:

- Is responsive at mobile and desktop widths
- Can be fully used with a keyboard
- Produces no console errors
- Passes `node tests/run-node.mjs` (and the GitHub Actions check)
- Has been reviewed through a pull request and merged into `main` without breaking the site

## Workflow

1. Pick up a task from the issues or task list.
2. Create a branch for the task.
3. Commit and push your work to that branch.
4. Open a pull request and request a review from a teammate.
5. Wait for the **Tests** check to pass and address the review feedback.
6. Merge into `main`, pull the latest changes, and test the integrated site.

## Learning contracts

See the [`docs/`](docs/) folder for the learning contracts, the recommended path, and the competency tracker.
