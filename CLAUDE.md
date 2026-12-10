# Show Me The Money

Personal finance app built on T. Harv Eker's jar system: six jars (NEC, LTSS, PLAY and GIVE in the personal Wise account; EDU and the FFA outbox in the holding company's Wise account), net worth over time, progress towards financial independence, payables. Forked from Vintana (OneTake-Pte-Ltd/vintana). Everything is in euros.

## How the code is organised

* No build step. `index.html` loads Vue 3, Vue Router, Tailwind (Play CDN), Chart.js and Lucide from CDNs; the app is plain ES modules.
* `js/app.js`: routes, app-wide state (settings, late payables, the declaration of the day), dialogs and toasts passed down with `provide`/`inject`.
* `js/views/*.js`: one file per page. `components/*.js`: shared components (`AppModal`, `SortTh`, `EditHint`, `SearchInput`, `InlineEdit`, `ChartWrapper`...).
* `js/logic/*.js`: the rules, as pure functions with no Vue, DOM or database (jars, glide, split, rebalancing, FIRE, LTSS, net worth, declarations). They are unit-tested: `npm test` (Node's own test runner, no dependencies).
* `js/data.js` reads and writes the data, encrypting and decrypting on the way (`js/crypto.js`). `js/schema.js` holds the tables. `js/db.js` talks to the database (libSQL/Turso over its HTTP API, from the browser).
* A comment at the top of each file says what it is for; comments explain why, not what.

## Encryption

* Every financial value (amounts, names, references, notes, settings) is encrypted in the browser with AES-GCM before it is saved. The key comes from the passphrase typed at unlock (PBKDF2) and lives in memory only; nothing can decrypt the data without it, and there is no recovery.
* Stored in plain text, for sorting and for the relay: ids, dates and months, jar codes, kinds, priority numbers and the jar percentages.
* Never write a financial value to the database without `enc()`, and never send one in plain text to the relay or anywhere else.
* Totals are computed in JavaScript after decrypting, never in SQL.

## The jars

* Percentages are in basis points (1 % = 100); the six jars' current and target allocations each add up to 10 000. They are only ever set in the app (Jars page), never in code.
* The allocation glides 1 point a month towards the target (`js/logic/glide.js`). The relay keeps a copy of `glideStep`; change both together.
* Income on the holdco: EDU and FFA stay there, the rest is paid to the personal account. Money reaching the personal account is spread over LTSS, PLAY and GIVE in proportion, NEC keeps the rest (`js/logic/split.js`).

## Dependencies

* Never add an external library, CDN script or service without asking first.
* Fonts come from Bunny Fonts (`fonts.bunny.net`), never Google Fonts.
* Every CDN script names an exact version (`chart.js@4.6.1`), never `latest` or a bare package name.

## Database

* Schema changes only add tables, nullable columns (or columns with a default) and rows; existing data is never changed.
* New tables go in `DDL` and `TABLES` in `js/schema.js`; new columns in `ADDED_COLUMNS`. `ensureSchema()` applies them on every unlock.

## Page conventions

### Layout

* The page title (`<h1 class="text-2xl font-bold text-gray-900">`) is on the left; the main action ("+ Add payable") is the indigo button on the right.
* The page title is the same as the item's name in the menu (`components/Sidebar.js`).
* While a page loads it shows "Loading..."; an empty list shows a short sentence saying what would be there, inside the table area.
* Content sits in white cards: `bg-white rounded-xl border border-gray-200`.

### Lists and tables

* **Clicking a row opens the item's edit form**: the same form wherever the item is listed.
  * The row has `group cursor-pointer hover:bg-gray-50` and `@click` opening the form. There is no "Edit" link; an Actions column keeps only the other actions (Delete), and goes away when nothing else is in it.
  * The item's name is a `<button>` that opens the same form (for the keyboard, with `aria-label="Edit <name>"`), followed by `<edit-hint/>`: a pencil shown while the row is hovered or focused, so it is clear the row can be edited.
  * Controls inside the row (checkboxes, buttons, selects, `<inline-edit>`) stop the click (`@click.stop`, on the control or its cell) so they don't open the form.
* **Every table is sortable** by clicking its column headers: use `useSort()` from `js/sort.js` and `<sort-th>` for each header. The sort is remembered per table in the browser. Empty values go last in both directions.
  * Amount columns sort largest first on the first click: `<sort-th ... amount>`. Other columns sort A to Z, oldest first, smallest first.
* A list long enough to scroll has a search field (`<search-input>`), and filters where they help (paid or not, jar...).
* Wide tables scroll sideways on phones (`overflow-x-auto`), and the first column (the item's name) stays visible (`sticky-col`).
* A table of amounts has a total row at the bottom (`<tfoot>`), for what is shown after search and filters.
* Selecting several rows (checkboxes) shows a bar above the table with the selection count, the actions for the selection, and "Clear".

### Search fields

* Always use `<search-input>`: it has a clear (x) button once text is typed, and Escape clears it.

### Forms and dialogs

* Every form or dialog uses `<app-modal>`: Escape and a click outside close it, focus moves to its first field.
* The actions are at the bottom right: "Cancel", then the main action (indigo; red for a delete).
* Fields have visible labels (`<label for>` or `aria-label`); required fields end with `*`.

### Deleting and confirming

* Ask before deleting, or before any change that can't be undone, with the app's own dialog: `const ok = await inject('confirm')({ title, message, confirmLabel })`. Never the browser's `confirm()`, `alert()` or `prompt()`: a question that needs a typed answer (a new department's name) is a small `<app-modal>` form.
* Say what will be lost or what happens to linked data ("Its value comes off your net worth").

### Feedback

* Every save, delete or failure shows a toast: `inject('toast')(message, 'success' | 'error')`. Error toasts include the error message ("Save failed: ...").
* Reminders that need action (a late payable) are an amber banner at the top of every page, with a link to the page where it is fixed.

### Money, numbers and dates

* Amounts are cents (integers) and shown with `formatCents()` (`js/utils.js`) the French way, "1 234,56 €"; negative amounts are in parentheses. Typed amounts are read with `parseAmount()`, which takes "1 234,56" or "1234.56".
* Months are shown with `monthLabel()` ("Jan '26") or `monthLabelFull()` ("January 2026"); days with `dateLabel()`.
* Amounts are right-aligned with `tabular-nums` so the digits line up.
* Every figure must also hide in confidential mode: see "Confidential mode" below.

### Confidential mode

The eye in the top bar hides every figure behind "****" so the app can be shown to someone. It is remembered in the browser, and a dark bar at the bottom says it is on. Everything lives in `js/confidential.js`. Every new page, component or figure must use these tools; nothing else hides a figure.

| To show | Use | In confidential mode |
|---|---|---|
| An amount | `formatCents(cents)` (`js/utils.js`) | "**** €": the currency stays, the figure and its sign go |
| A plain number (multiple, share count) | `formatNumber(n)` (`js/utils.js`) | "****" |
| Free text that may hold figures (an AI answer, a message) | `maskText(text)` | amounts, numbers of 3 digits or more and counted things ("45 days") become "****" |
| An amount field in a form | `v-amount` on the `<input>`, after `v-model` (also on `:value` inputs; `<formula-input>` already has it) | shows "****", read-only; an empty field stays empty; saving keeps the real value |
| A chart | nothing to do: every `new Chart(...)` goes through the mask | no value axis labels, "****" in tooltips; the shapes stay |
| Anything else that gives a figure away (a bar's length, a date when cash runs out, a red/green colour for a sign) | `confidential.value` and `MASK` | hide it or show `MASK` yourself |

* Never build a figure with `toFixed()`, `toLocaleString()` or `/ 100` for the screen: it won't be hidden. Use the helpers above.
* `formatCentsPlain()` ignores the mode. Use it only for what never reaches the screen (what the assistant is told).
* The page is rebuilt when the mode changes (the `<router-view>` key in `index.html`), so text computed once at load (a toast, a chart, a description) is redrawn with the mode. Open forms close.
* CSV exports and other downloaded files are not affected.
* Check a new page with the mode on: no figure, total, percentage of progress or chart value should be readable.

### Charts

* Charts go in `<chart-wrapper>` / `<chart-frame>`, which can be expanded to full size.

### Remembered choices

* Choices about how a page is shown (sort order, a collapsed menu) are remembered in the browser: `useSort()`, or `localStorage` wrapped in `try`/`catch`. The page works the same when storage is unavailable.

### Icons

* Lucide icons: `<i data-lucide="name">`. Lucide replaces the element, so wrap an icon shown with `v-if` in a `<span>`, and call `lucide.createIcons()` after new icons render.

## Writing

* Labels, buttons and headings are in sentence case: "Add company", not "Add Company".
* Page names are proper names and keep their capitals wherever they appear: "Net Worth", "Payables" ("Open Net Worth").
* Write in plain, short sentences that say what happens, without jargon.
* Never use em dashes; use a semicolon, a colon or a comma instead.

## Before you finish a change

* Run `npm test`.
* Check the page in a browser (Playwright is installed), on a wide screen and a phone-sized one, and with confidential mode on.
* Check new pages and changes against the conventions above.
