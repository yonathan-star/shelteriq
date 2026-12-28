# House of Code: ShelterIQ's built-in simulated shelter network

The network is part of the original ShelterIQ app, at **https://shelteriq-five.vercel.app/**. Choose **Explore the shelter network · demo** on the home screen. Search, Results, Map and Staff use ShelterIQ's existing app shell and theme. The Home logo or Exit demo returns to the original home screen. Direct links `/demo`, `/demo?view=results`, `/demo?view=map` and `/demo?view=staff` open the same app. Browser Back and Forward work between these sections.

## Database and hosting

Keep the existing Neon **shelteriq-house-of-code** database and all ten fictional shelter records. A separate database is intentional; a separate public website is not needed. Existing real directory, AI, navigation, housing plans, disaster tools and outreach behavior are preserved. Fictional matching never calls real intake logging, AI, visit check-ins or personal-plan storage.

The published original site connects its same-origin `/api/demo` endpoint to the already-configured fictional-data service. This connection is server-side and deployed from GitHub; the visitor stays on the original ShelterIQ address. Database credentials remain in the existing backend's private hosting settings, never in GitHub or browser code. No additional sign-in or hosting-setting change is required on the original project.

The relay is restricted to the original ShelterIQ project and a fixed backend address. It forwards only supported demo actions and the fictional network's session cookie, checks incoming write origins and request sizes, and disables caching. The backend still enforces passwords, provider ownership, count limits, version checks, review permissions, session expiry, audit history and rate limits. Its existing rate limits also apply to relayed requests. If the service fails or returns invalid data, counts remain unconfirmed; the real directory database is never used as a fallback.

Keep the existing configured backend deployment running: it is the database service behind the single user-facing app. Its public address is not linked from ShelterIQ's interface. The service is currently the deployed snapshot of this repository at `b15c63c`; future changes to its API/schema must also be deployed there. The GitHub-controlled original site supplies the integrated interface and the relay.

A future owner may optionally set `HOC_DEMO_DATABASE_URL` and `HOC_DEMO_ADMIN_PASSWORD` on the original project to connect directly to the same existing demo database; a configured direct connection takes precedence over the relay. Preserve all real-directory settings, including `DATABASE_URL`. The direct store refuses the real directory database. Other unconfigured hosted projects continue to fail closed. No `VITE_HOC_DEMO_ONLY` or `VITE_HOC_DEMO_URL` setting is used.

Re-running `npm run demo:setup` against the demo settings is idempotent: it adds missing demo records and updates the private administrator password without resetting existing counts or history. The existing database needs no setup run to use the relay.

## Run locally

Use Node 24 or newer and run `npm ci`. Put the existing demo connection and administrator password in ignored `.env.local`, then run `npm run dev`. For a new local-only database, omit the Neon connection, set a private administrator password of at least 12 characters, and run `npm run demo:setup`. Local demo data persists in `.data/house-of-code.sqlite`, separate from `.data/directory.sqlite`.

## Accounts

Fictional provider emails are `<shelter-id>@demo.shelteriq.test`, for example `sunrise@demo.shelteriq.test` or `harbor@demo.shelteriq.test`. Their intentionally public demonstration password is `ShelterDemo!2027`. Each provider can access only its assigned shelter, including when a caller changes request parameters outside the interface. These accounts must never be used for real shelter information.

The administrator email is `admin@demo.shelteriq.test`; use the existing private server password. Sessions expire after one hour, and signing out revokes the session. Staff tools are in English; the visitor search, results, map notices and network navigation support the app's English, Spanish and Haitian Creole choices.

## Two-device walkthrough

1. On a phone, open the original ShelterIQ home page, enter the demo network, and search for **One adult / Shelter / Walk-ins only**. After an administrator reset, Sunrise has **23 of 100** beds and Harbor has **4 of 80**. All records, distances and coordinates are fictional.
2. On a laptop, open Staff in the same app and sign in as Sunrise staff. Change availability to **0**, keep admissions open, and save. Within five seconds while the phone page is visible, Harbor moves above Sunrise. The map's marker colors and counts update too.
3. Restore Sunrise to **23** and save. It returns to the top. Reload to demonstrate shared persistence. A shelter selection is retained until the visitor changes it; a full or unconfirmed selection produces a warning instead of silently redirecting the visitor.
4. Sign in as administrator and use **Show expired Sunrise report**. The count is hidden and status becomes **Availability unconfirmed**. Reconfirm from the provider dashboard to restore freshness.
5. Provider changes to hours, walk-in rules, services and eligibility enter the administrator review queue. They do not alter published information until approved. Version checks protect against overwriting another person's update. Staff history shows timestamped changes for the assigned shelter.
6. To repeat the presentation, sign in as administrator, check the reset confirmation and choose **Reset demo network**. This restores the starting fictional records, cancels pending proposals, increments record versions and retains audit history. Providers cannot reset or expire the network.
7. Choose **Exit demo** or the **ShelterIQ** logo to return to the original home page. All the original public services remain reachable there.

## Data and refresh behavior

Eligibility and selected service are checked before ranking. Sorting puts fresh reported openings first, then unconfirmed availability, then full/closed admissions, with walk-in access and fixed demo distance as tie breakers. Reports are not reservations or guaranteed placement. A family match does not certify a family-sized unit.

Reports expire after ten minutes. Visible pages poll every five seconds and refresh when they become visible again. Failed requests and offline snapshots are unconfirmed. Only public fictional records are cached under `sq_hoc_snapshot`; visitor filters stay in component memory and no names, identification, search text or GPS location are sent. Responses are `no-store`.

The existing map component is reused in selection-only mode. Fictional pins have no directions links or route requests. Real directory maps retain their existing navigation. Fictional markers use green for openings, red for full and amber for unconfirmed, with text labels as well.

## Verification

Run `npm test`, `npm run lint` and `npm run build`. Tests include the original regression suite, same-site routing boundaries, eligibility/ranking, freshness, authentication/ownership, count bounds, concurrent updates, policy review, reset, logout and database isolation. The included PostgreSQL suite runs the actual schema and SQL against an isolated PGlite instance. Also verify the hosted original website and provider-to-visitor workflow; local checks alone do not establish a working production connection. The shared-service suite covers deployment selection, fixed upstream routing, private-cookie isolation, session-cookie handling, write-origin validation, request bounds, upstream failures and the real API integration.
