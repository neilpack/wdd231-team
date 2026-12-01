# How the Project Works

This guide explains what each file in **Spotter: Personal Trainer Scheduler** is for, how the files connect, and what calls what. It doesn't cover every function; for that, open the file. Each file starts with a short comment describing it.

---

## 1. The big picture

The site is three HTML pages. Each page loads:

1. **`styles/base.css`**, the shared look (colours, buttons, header, footer, cards, dialogs)
2. **One page stylesheet**: `home.css`, `book.css` or `plans.css`
3. **One page script**: `home.js`, `book.js` or `plans.js`

Each page script is the "boss" for its page. It imports:

- **Data** from the `data/` folder (trainers, packages, activities). This is our pretend backend.
- **Helper modules** from `scripts/modules/` that do the real work (pricing, saving, formatting, building HTML).

Anything the user creates (bookings, payments, subscriptions, the half-finished booking) is saved in the browser's **localStorage**. That's why things stay the same after a refresh. Nothing is ever sent to a server.

```
 HTML page ──loads──▶ base.css + page.css
     │
     └──loads──▶ page script (home.js / book.js / plans.js)
                     │
                     ├──imports──▶ data/*.mjs           (trainers, packages, activities)
                     ├──imports──▶ scripts/modules/*.mjs (logic + helpers)
                     └──reads/writes──▶ localStorage      (through storage.mjs)
```

---

## 2. Folder map

```
wdd231-team/
├── index.html            Landing page
├── book.html             Booking flow
├── plans.html            My Plans
├── data/                 The simulated "backend" (plain data, no logic)
│   ├── trainers.mjs
│   ├── packages.mjs
│   └── activities.mjs
├── scripts/
│   ├── home.js           Page script for index.html
│   ├── book.js           Page script for book.html
│   ├── plans.js          Page script for plans.html
│   └── modules/          Shared building blocks
│       ├── booking.mjs
│       ├── storage.mjs
│       ├── format.mjs
│       ├── templates.mjs
│       ├── nav.mjs
│       ├── dialog.mjs
│       └── demo.mjs      ◀── the demo data lives here
├── styles/
│   ├── base.css
│   ├── home.css
│   ├── book.css
│   └── plans.css
├── images/
│   └── favicon.svg       Browser tab icon
├── tests/                Automated tests
├── .github/workflows/
│   └── tests.yml         Runs the tests on every pull request
├── docs/                 Learning contracts and this guide
└── README.md             Setup, testing and deployment instructions
```

---

## 3. What calls what

### Module dependency diagram

Arrows mean "imports from". GitHub draws this as a diagram when you view the file there.

```mermaid
graph LR
  subgraph Pages
    index.html --> home.js
    book.html --> book.js
    plans.html --> plans.js
  end

  subgraph Data
    trainers.mjs
    packages.mjs
    activities.mjs
  end

  home.js --> Data
  book.js --> Data
  plans.js --> Data

  home.js --> booking.mjs & storage.mjs & format.mjs & templates.mjs & nav.mjs & dialog.mjs
  book.js --> booking.mjs & storage.mjs & format.mjs & templates.mjs & nav.mjs & dialog.mjs
  plans.js --> booking.mjs & storage.mjs & format.mjs & templates.mjs & nav.mjs & dialog.mjs & demo.mjs

  booking.mjs --> format.mjs
  storage.mjs --> booking.mjs & format.mjs
  templates.mjs --> format.mjs
  nav.mjs --> booking.mjs & format.mjs & storage.mjs
  demo.mjs --> trainers.mjs & packages.mjs & booking.mjs & format.mjs & storage.mjs
```

### The same thing as a table

| File | Imports from | Used by |
| --- | --- | --- |
| `scripts/home.js` | all 3 data files, `booking`, `storage`, `format`, `templates`, `nav`, `dialog` | `index.html` |
| `scripts/book.js` | all 3 data files, `booking`, `storage`, `format`, `templates`, `nav`, `dialog` | `book.html` |
| `scripts/plans.js` | all 3 data files, `booking`, `storage`, `format`, `templates`, `nav`, `dialog`, **`demo`** | `plans.html` |
| `modules/booking.mjs` | `format` | all 3 page scripts, `storage`, `nav`, `demo`, tests |
| `modules/storage.mjs` | `booking`, `format` | all 3 page scripts, `nav`, `demo`, tests |
| `modules/format.mjs` | nothing | almost everything |
| `modules/templates.mjs` | `format` | all 3 page scripts |
| `modules/nav.mjs` | `booking`, `format`, `storage` | all 3 page scripts |
| `modules/dialog.mjs` | nothing | all 3 page scripts |
| `modules/demo.mjs` | `trainers`, `packages`, `booking`, `format`, `storage` | **only `plans.js`** |
| `data/*.mjs` | nothing | page scripts, `demo`, `data.test.mjs` |

`format.mjs` and `dialog.mjs` import nothing, so they sit at the bottom of the chain. `booking.mjs` only needs `format.mjs`, which keeps it easy to test.

---

## 4. The pages (HTML)

All three pages share the same header (logo, navigation, mobile menu button) and footer. The header is written out in each HTML file; `nav.mjs` adds the behaviour.

| Page | Linked CSS | Linked script | Dialogs on the page | Purpose |
| --- | --- | --- | --- | --- |
| `index.html` | `base.css`, `home.css` | `home.js` | `#trainer-dialog` | Landing page: packages overview, trainer grid, "how it works" |
| `book.html` | `base.css`, `book.css` | `book.js` | `#trainer-dialog`, `#confirm-dialog` | The five-step booking flow |
| `plans.html` | `base.css`, `plans.css` | `plans.js` | `#confirm-dialog` | Upcoming sessions, subscriptions, payment history, demo tools |

The HTML files mostly hold **empty containers** marked with `data-` attributes, for example `<div data-package-grid></div>` or `<div data-trainer-grid></div>`. The page script finds these containers and fills them with cards built from the data files. To change what a card looks like, edit `templates.mjs`. To change where it goes on the page, edit the HTML.

Each page also has a one-line inline script that adds a `js` class to `<html>`. The CSS uses it so the mobile menu only collapses when JavaScript is running. If a script fails to load, the links stay visible.

---

## 5. The data files (`data/`): our pretend backend

These files contain **only data**: arrays of plain objects that are exported. There is no logic in them. Every card on the site is generated by looping over these arrays.

| File | What it holds | Where it shows up |
| --- | --- | --- |
| `trainers.mjs` | 8 trainers: name, title, specialties, price per session, rating, bio, certifications, working days, start times, locations, avatar colour | Trainer grid on the home page, step 2 of booking, profile dialogs, My Plans |
| `packages.mjs` | 4 packages: Drop-In, Starter 4-Pack, Monthly Membership, Elite. Each has a session count, sessions per week, `"one-time"` or `"monthly"` billing, and a discount | Package cards on the home page, step 1 of booking, prices everywhere |
| `activities.mjs` | 7 activities (weightlifting, yoga, sports, running, boxing, pilates, mobility) | Filter chips, the activity dropdown in booking, the coloured tags on cards |

**How they connect to each other:** trainers point to activities by `id`. For example, `specialties: ["yoga", "mobility"]` must match ids in `activities.mjs`. Packages don't name trainers. Any package works with any trainer, and the price is *trainer rate × sessions − package discount*.

**Adding a trainer:** copy an object in `trainers.mjs`, change the `id` and the details, and save. The whole site picks it up. The data tests catch typos such as a misspelled specialty or weekday.

---

## 6. The page scripts (`scripts/`)

### `home.js` → `index.html`
- Builds the **package cards** and the **trainer cards** from the data files.
- Runs the **activity filter** chips and saves the chosen filter in localStorage, so it survives a refresh.
- Opens the **trainer profile dialog** through `dialog.mjs`.
- Shows the visitor's **next booked session** in the hero panel, read from localStorage through `storage.mjs`.
- Runs `processRenewals()` from `booking.mjs` so monthly memberships stay up to date.

### `book.js` → `book.html`
The biggest script. It controls the **package → trainer → details → payment → review** flow.
- Keeps one **draft** object describing the booking in progress, and saves it with `storage.mjs` after every change. A refresh puts you back on the same step with your answers filled in.
- Reads **URL parameters** (`?package=`, `?trainer=`, `?activity=`) so other pages can link straight to a step. Unknown values show a message.
- Uses `booking.mjs` to **validate** each step, work out **prices**, and preview the **session schedule**.
- Uses `templates.mjs` to draw the package and trainer options, and `dialog.mjs` for the trainer profile and the "Start over?" confirmation.
- On **Confirm**: calls `buildBooking()` in `booking.mjs` to turn the draft into a booking, a payment and possibly a subscription. Then it saves them with `storage.mjs`, clears the draft, and shows the confirmation screen.
- Never saves a full card number. Only the last four digits go into the draft.

### `plans.js` → `plans.html`
- Loads everything saved in localStorage through `storage.mjs` and shows it: a greeting, summary stats, upcoming sessions (with "Show more"), subscriptions, past sessions and the payment history table.
- **Cancel session** and **Cancel subscription** ask for confirmation with `dialog.mjs`, update the data with `booking.mjs`, then save and redraw.
- The **Demo tools** buttons: **Load demo data** calls `demo.mjs` (see section 9). **Reset all data** clears localStorage.
- Shows a warning if the saved data was damaged and had to be repaired.

---

## 7. The helper modules (`scripts/modules/`)

| Module | Purpose in the grand plan |
| --- | --- |
| **`booking.mjs`** | **The rules of the app.** It holds the list of booking steps, price calculation, trainer filtering, session scheduling (only on days the trainer works), step validation (details, card, expiry), and creating, cancelling and renewing bookings. Every function is *pure*: no HTML, no localStorage. Data goes in, a result comes out, which is why most tests target this file. |
| **`storage.mjs`** | **The only file that talks to localStorage** for bookings and the draft. It loads, saves and clears data, and checks it on the way in. Missing, malformed or outdated data is replaced with a safe default instead of crashing the page. |
| **`format.mjs`** | **Small shared helpers:** money (stored as cents, shown as `$45.00`), dates (`"2026-12-02"` strings handled in local time), times (`17:30` → `5:30 PM`), initials for avatars, location labels, and `escapeHTML()`, which keeps user-typed text from being treated as HTML. |
| **`templates.mjs`** | **Turns data into HTML.** It holds functions that return the markup for package cards, trainer cards, booking options, avatars and the trainer profile. Page scripts call these and put the result on the page. |
| **`nav.mjs`** | **Shared header behaviour** for every page: the mobile menu button (open, close, Escape, click-away), the number badge on "My Plans" showing upcoming sessions, and the footer year. Each page script calls `initSiteChrome()` once at start-up. |
| **`dialog.mjs`** | **Reusable pop-ups** built on the HTML `<dialog>` element. `setupDialog()` powers the trainer profile and `confirmAction()` powers every "Are you sure?" question. Both close with Escape or a click on the backdrop and return focus to the button that opened them. |
| **`demo.mjs`** | **Builds the sample data** for presentations. Only `plans.js` uses it. See section 9. |

---

## 8. Where the data is saved (localStorage)

| Key | Written by | Contents |
| --- | --- | --- |
| `trainerScheduler.state.v1` | `storage.mjs` (called from `book.js`, `plans.js`, `home.js`) | All confirmed **bookings** (with their sessions), **payments** and **subscriptions** |
| `trainerScheduler.draft.v1` | `storage.mjs` (called from `book.js`) | The **booking in progress**: current step, choices, details, and the card's last four digits only |
| `trainerScheduler.homeFilter` | `home.js` directly | The activity filter picked on the home page |

To look at these yourself: DevTools → **Application** → **Local Storage**. Deleting a key there is the same as starting fresh. **Reset all data** on My Plans removes all three.

---

## 9. The demo data

**Where it lives:** `scripts/modules/demo.mjs`. It is the only demo-data file.

**How it gets on screen:**
1. On **My Plans** (`plans.html`), the user clicks **Load demo data**.
2. `plans.js` calls `buildDemoState(today)` from `demo.mjs`.
3. `demo.mjs` builds the sample bookings and returns a complete saved-state object.
4. `plans.js` saves it to localStorage (`trainerScheduler.state.v1`) through `storage.mjs` and redraws the page. From then on, the demo data behaves exactly like real bookings, and it's still there after a refresh.

**What it contains:**
- A customer named **Alex Rivera** (`alex@example.com`, card ending 4242).
- A **Monthly Membership with Maya Chen** (weightlifting, in the gym, 5:30 PM) that started about 40 days ago. It has completed sessions, upcoming sessions, and one renewal payment.
- A **Starter 4-Pack with Priya Raman** (yoga, virtual, 6:30 AM) that starts a few days from now.

**Important details:**
- The demo data is **not a fixed list**. `demo.mjs` creates it **relative to today's date**, so it always has a mix of past and upcoming sessions whenever you present.
- It is built with the **same functions as a real booking** (`buildBooking()` and `processRenewals()` from `booking.mjs`). So it always matches the shape of real data.
- It uses the real trainers and packages from `data/trainers.mjs` and `data/packages.mjs` (trainer ids `maya-chen` and `priya-raman`, package ids `monthly` and `starter-4`). **If you rename or remove either trainer or either package, update `demo.mjs` too.**
- Loading demo data **replaces** whatever bookings were saved, and asks first if there are any.

**Not demo data:** the tests in `tests/booking.test.mjs` and `tests/storage.test.mjs` use their own small made-up trainers and packages ("Test Lifter", "Test Yogi"). Those exist only inside the test files so the tests don't break when someone edits the real data. They never appear on the website.

---

## 10. A booking from start to finish

This traces one booking through the files:

1. **`index.html`**: the user clicks **Choose Monthly Membership**, a link to `book.html?package=monthly` built by `templates.mjs`.
2. **`book.js`** reads `?package=monthly`, checks it exists in `packages.mjs`, selects it, and jumps to the trainer step. It then removes the parameter from the address bar.
3. The user picks a trainer, fills in details and enters the test card. After every change, `book.js` saves the draft with `storage.mjs` (`trainerScheduler.draft.v1`).
4. When they click **Continue**, `book.js` asks `booking.mjs` to validate the step. Errors appear under the fields.
5. On **Confirm and pay**, `booking.mjs` → `buildBooking()` creates the booking, its sessions, a payment and a subscription. `storage.mjs` saves them to `trainerScheduler.state.v1` and deletes the draft.
6. `nav.mjs` updates the **My Plans** badge with the number of upcoming sessions.
7. **`plans.js`** reads the saved state and shows the new sessions, the subscription and the payment.
8. A month later, `processRenewals()` in `booking.mjs` (run when the home page or My Plans loads) adds a renewal payment and the next month of sessions.

---

## 11. Styles (`styles/`)

| File | Purpose |
| --- | --- |
| `base.css` | Loaded on **every** page. Holds the design tokens (CSS custom properties for colours, fonts, spacing), the reset, the header, mobile menu and footer, buttons, chips, notices, cards, avatars and dialogs. Change a colour here and it changes everywhere. |
| `home.css` | The hero, package cards, trainer grid and "how it works" steps. |
| `book.css` | The step indicator, selectable option cards, form fields and error messages, the order summary sidebar, the review screen and the confirmation screen. |
| `plans.css` | Summary stats, session list, subscription cards, the past-sessions disclosure, the payment table (which stacks into cards on phones) and the demo tools box. |

The CSS is mobile-first: base rules target small screens, and `min-width` media queries add columns on wider screens.

---

## 12. Tests and automation

| File | Purpose | Runs in |
| --- | --- | --- |
| `tests/harness.mjs` | Our tiny test tool: `test()`, `describe()`, `assert`, and a fake localStorage (`MemoryStorage`) | Both |
| `tests/format.test.mjs` | Checks money, dates, times and HTML escaping in `format.mjs` | Both |
| `tests/booking.test.mjs` | Checks pricing, scheduling, validation, creating, cancelling and renewing in `booking.mjs` | Both |
| `tests/storage.test.mjs` | Checks that saving and loading work, and that damaged or missing data is handled, in `storage.mjs` | Both |
| `tests/data.test.mjs` | Checks the data files: unique ids, valid specialties, weekdays, times, prices and discounts | Both |
| `tests/site.test.mjs` | Checks the HTML pages: title, description, one `<h1>`, every link and import exists with the right letter case, no paths starting with `/`, labels point at real ids | Node only (needs file access) |
| `tests/run-node.mjs` | Command-line runner: imports all five test files, prints the results, and fails if any test fails | Node |
| `tests/index.html` | Browser runner: imports the four browser-safe test files and lists the results on the page. Links to `../styles/base.css` | Browser |
| `.github/workflows/tests.yml` | GitHub Actions file. On every pull request and push to `main`, it checks the JavaScript syntax and runs `node tests/run-node.mjs` | GitHub |

```
tests/index.html ──▶ format / booking / storage / data tests ──▶ harness.mjs
tests/run-node.mjs ─▶ the same four tests + site.test.mjs ──▶ harness.mjs
.github/workflows/tests.yml ──runs──▶ tests/run-node.mjs
```

The test files import the **real modules** from `scripts/modules/` and the real data from `data/`. They never load the HTML pages or the page scripts. That's why most of the logic lives in modules without any DOM code.

---

## 13. Other files

| File | Purpose |
| --- | --- |
| `images/favicon.svg` | The small triangle logo in the browser tab. Linked from all three pages. |
| `README.md` | How to run the site, run the tests, protect `main` with the test check, and deploy to GitHub Pages. |
| `docs/` | Learning contracts, the recommended path, the competency tracker, the original project prompt (`prompt.md`), and this guide. The site never loads anything from here, and the site tests skip this folder. |
