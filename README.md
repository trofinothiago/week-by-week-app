# Week by Week (our own app)

Thiago and Rory's household money system, as an app of our own. Not for sale.

- The page is in `src/`, one file per area: `page.html` (the frame), `styles/` (base, report, iphone, helpers: a later file
  wins) and `app/` (its code). To change something, open its area:
  - the ground: `base.js` (money, dates, words, the page's state), `facts.js` (Irish rules, bank holidays, paydays);
  - the money: `bills.js`, `debts.js`, `card.js`, `spending.js`, `pocket.js` (will the money be there, the review), `budget.js`,
    `transfers.js` (the week's, by hand, Brazil), `pay.js`, `check.js` (the money check), `plan.js` (the stages, the emergency
    fund, the first million), `energy.js`, `compare.js`, `ready.js`, `balance.js`, `advisor.js` (and the wishlist);
  - for Rory and for the year: `report.js` (the weekly report and the PDF), `year.js` (tax and the year report);
  - the rest: `today.js`, `week.js`, `settings.js` (setup, rules, system health, backup, notifications, History) and
    `app.js` (titles, tabs, drawing, writing, every tap, the start).
- `python3 tools/build.py` joins them, in the order listed in it, into `index.html` (the page + its data connection) and
  `import.html` (the account page); both are committed. `--page OUT` writes only the joined page, for the kit. A new file goes
  in that list, or the build stops.
- `app/bridge.js` gives the page what it asks for (`window.wbw.use('db' | 'user' | 'downloads' | 'account' | 'notify')`) from Supabase:
  sign-in, the `docs` table, live updates, and notifications on this phone. It keeps the last copy of the data on the phone
  (IndexedDB, only for the account signed in there; signing out deletes it), so the app opens at once and then asks only for what
  changed; until the server has answered, a change waits, and is refused if newer numbers had arrived. `sw.js` only shows pushed notifications and
  opens the app on a tap (it caches nothing). The sender is the Edge Function in `supabase/functions/push`. `app/config.js` holds the project URL and the publishable key (public by design).
- `supabase/001_base.sql`: the tables and the locks (Row Level Security). Thiago (editor) writes; Rory (viewer) reads;
  nobody else sees anything. `002_rory_answers.sql`: Rory's own answers. `003_notifications.sql` and `004_push_sender.sql`:
  who is told what, each person's choices and quiet hours, the queue, and the sender's wake-up (pg_cron, Vault).
- Tests: `test/smoke.py` (sign-in, roles, invite link, import, phone fit, with a fake Supabase);
  `test/make_kit.py` turns the WBW System Kit into the app's kit (the page played through the app's own connection);
  the SQL is tested on a local Postgres with `test/rls_test.mjs`, `test/answers_test.mjs` and `test/push_test.mjs` (PGlite);
  the sender's Web Push code with `test/webpush_test.mjs`, the service worker with `test/sw_test.mjs`;
  `test/backup_to_data.py` turns a backup into the kit's data folder (never commit a backup: this repository is public).
