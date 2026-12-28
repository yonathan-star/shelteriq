# House of Code: fictional provider network

The demo adds real authenticated staff updates and shared persistence around **ten fictional shelters**. It does not modify the public Broward directory, its review tools, AI, routing, plans, or regional search.

## Run locally

Use Node 24 or newer. Run `npm ci`. In the ignored `.env.local`, set `HOC_DEMO_ADMIN_PASSWORD` to a private password of at least 12 characters. Run `npm run demo:setup`, then `npm run dev`. Visit `/demo` for the visitor and `/demo?view=staff` for staff. Local data persists in `.data/house-of-code.sqlite`, separate from `.data/directory.sqlite`.

Fictional provider accounts follow `<shelter-id>@demo.shelteriq.test` (for example `sunrise@demo.shelteriq.test` and `harbor@demo.shelteriq.test`). The public demonstration password is `ShelterDemo!2027`. Each account is restricted to its own shelter, even when a request is changed outside the interface. These credentials are intentionally public and must never be reused for real provider accounts or real information. The private administrator account is `admin@demo.shelteriq.test`; its password is the server setting above. Sessions expire after one hour; signing out revokes the session.

## Deploy the isolated version

1. Create an empty database or schema-only Neon branch dedicated to fictional demo data. Use a different database/branch from production; the server rejects a connection to the same host and database as `DATABASE_URL`.
2. Create a separate Vercel project. Import this repository's `main` when repository-owner access is available, or upload a ZIP created with `git archive --format=zip HEAD` through Vercel Drop. The ZIP contains the committed source without ignored local settings, database files, or dependencies. Configure `HOC_DEMO_DATABASE_URL` and `HOC_DEMO_ADMIN_PASSWORD` only on that demo project. Set `VITE_HOC_DEMO_ONLY=true` so its root page opens the demo. Do not copy real directory data or credentials into the demo database.
3. With those demo settings available locally, run `npm run demo:setup` once against that database. This creates the `hoc_demo` tables, seeds missing fictional records, and creates/updates the private administrator password. Re-running setup preserves existing shelter counts and history.
4. Deploy and test visitor and staff screens on separate devices. The hosted endpoint fails closed if demo storage is missing; it never falls back to the real `DATABASE_URL` or temporary serverless SQLite.
5. Optionally set `VITE_HOC_DEMO_URL` on the public project to the verified dedicated demo address. Only then does the existing home page show a link to it. `/demo` is also a reserved route for local verification, but no demo entry is advertised on the public home page by default.

A Drop deployment is a snapshot of the uploaded commit. Future pushes to `main` do not update it automatically. Upload a fresh committed archive to the same demo project for each release, or have the repository owner connect the Git integration. Redeploy after changing environment settings. Keep the real public app's existing Git deployment separate.

Do not run database migration scripts or configure the production connection while testing this feature. The demonstration keeps its own shelters, staff assignments, sessions, policy proposals, rate limits, and audit history.

## Two-device presentation

1. Open the visitor page on the phone. Leave **One adult / Shelter / Walk-ins only** selected. Sunrise starts with **23 of 100**, followed by Harbor with **4 of 80**. Distances and locations are fictional demonstration values; do not travel to the pins.
2. On the laptop, sign in as Sunrise staff. Set **Available beds** to **0**, keep **Admissions open** selected, and save. The phone polls every five seconds while visible and refreshes when it comes back into view. Harbor moves above Sunrise, and map labels/colors update.
3. Set Sunrise back to **23** and save. It returns to the top. Refresh both devices to demonstrate persistence.
4. Switch to the administrator account and choose **Show expired Sunrise report**. Its numerical count is hidden and its status becomes **Availability unconfirmed**. Reconfirm from Sunrise staff to restore freshness.
5. Provider hours, services, eligibility and walk-in edits enter the administrator policy queue. They do not change published information until approved. Conflicting record versions require refresh and resubmission.
6. To repeat, sign in as administrator, check the reset confirmation, and choose **Reset demo network**. This restores all ten starting records with higher versions, cancels pending proposals, and retains an audit event. Provider accounts cannot reset or expire the network.

## Data and refresh behavior

Eligibility and selected service are checked first. Sorting uses fresh reported openings, then unconfirmed availability, then full/closed admissions, with walk-in access and fixed demo distance as tie breakers. Positive counts are staff reports, not reservations or guaranteed placement; family matching does not certify that a family-sized unit is available. Reports expire after ten minutes. Failed refreshes and offline data are marked unconfirmed; reconnecting attempts a fresh read. API responses use `no-store`. No visitor search text, names, identification or location is collected by the demo.

Existing map rendering is reused with an optional marker-style hook. The demo does not request visitor location or calculate a route. Choosing a shelter only selects its fictional map pin; an update never silently changes the visitor's chosen shelter. Browser cache contains only the public fictional snapshot under `sq_hoc_snapshot`.

## Checks

`npm test` includes the original regression suite plus demo eligibility/ranking, expiration, access controls, count validation, simultaneous updates, policy review, reset, logout, request validation and isolation checks. `npm run lint` and `npm run build` must also pass. Production readiness additionally requires verifying the dedicated Postgres deployment and the two-device flow; local SQLite tests alone are not a cloud deployment check.

`npm run test:demo-postgres` is included in `npm test`. It runs the actual PostgreSQL schema, transactional writes, conflict protection, policy decisions, and resets against an isolated PGlite PostgreSQL engine. This checks SQL behavior, not the hosted Neon connection.
