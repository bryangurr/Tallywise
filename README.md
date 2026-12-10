# Tallywise

[Watch the Loom walkthrough](https://www.loom.com/share/0e475148220c49ac887a6aab26d5d1e4)

## TL;DR — Run on a Mac iOS Simulator

Requires Xcode with an iOS Simulator and Node 22 (`nvm` reads the repository's `.nvmrc`). From the repository root:

```sh
nvm use
npm ci --legacy-peer-deps
cp .env.example apps/mobile/.env
```

Before the first `npm run ios`, set `apps/mobile/.env` to the hosted values below. The project uses Supabase for its hosted backend; no local Supabase or Docker setup is needed to run against it.

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://tawzgksangcegvonmmjl.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<SUPABASE_PUBLISHABLE_OR_ANON_KEY>
EXPO_PUBLIC_JOIN_URL=https://tallywise.bryangurr.com
```

The Supabase URL is `https://tawzgksangcegvonmmjl.supabase.co`. The environment variable values are in the ZIP folder attached with the submission; copy them into your local `.env`. After changing these values, rerun `npm run ios` so Expo rebuilds with the hosted configuration.

Once the environment file is saved, start the simulator and build/run the app:

```sh
open -a Simulator
npm run ios
```

A mobile-first scorekeeper for casual tabletop games, built as a TypeScript monorepo. Hosts can create and manage games on iOS or Android, keep playing offline, and invite Players or Spectators to a shared game.

## Project 2 — Option 2: Your Own Full-Stack App

Tallywise is the custom full-stack app option, not the Recipe Catalog. It gives tabletop groups a reliable way to record scores, manage game rules, and share a live game without requiring every participant to create an account.

### Short project spec

- **Problem:** Tabletop groups need a simple scorekeeper that can handle different rules, preserve score history, and continue working when a phone loses its connection.
- **Users:** A **Host** creates and manages a game. **Players** join and submit scores when allowed. **Spectators** can follow a shared game without submitting scores.
- **Domain data:** Game sessions, Players and Teams, Rule presets, Saved players, score changes, rounds, and game results.
- **Hosting choice:** Supabase is the selected platform for Postgres, Auth, Realtime, and server-side game operations. Cloudflare Pages serves the public invitation and browser-join site.
- **Full spec:** See [the Tallywise MVP spec](.scratch/tallywise-mvp/spec.md) and the architecture decisions in `docs/adr/`.

### Stack and rationale

| Layer | Technology | Why it fits |
| --- | --- | --- |
| Mobile app | React Native, Expo, and TypeScript | One app supports iOS and Android and can be installed on phones. |
| Game rules | Shared TypeScript domain package | The app and server apply the same scoring, result, and permission rules. |
| Offline storage | Expo SQLite with a durable operation queue | Hosts can keep playing offline and sync changes later. |
| Hosted backend | Supabase Postgres, Auth, Realtime, and Edge Functions | Provides public, authenticated game sharing and account sync. |
| Invitation site | Cloudflare Pages | Gives guests a public URL to enter a game code and join in a browser. |

### CRUD and demo flows

| Data | Create | Read | Update | Delete |
| --- | --- | --- | --- | --- |
| Game sessions | Start a game from quick setup or a Rule preset | Browse ongoing and past games; view scores and history | Change game settings, roster, rounds, scores, and results | Delete a game with confirmation |
| Rule presets | Save a reusable set of game rules | Browse saved presets | Edit rules and names | Delete a preset |
| Saved players | Add a person for future games | Browse and select saved people | Edit a saved name | Remove a saved player |
| Score changes | Record a signed score for a Player or Team | Read current totals and score history | Correct a score while preserving its history | Host can delete confirmed scores in an ongoing game |

For a presentation or review, demonstrate creating a game, editing its rules or roster, recording and correcting scores, then browsing and changing a preset or Saved player. Share the game and show the browser invitation flow to demonstrate hosted access.

### Account sign-in

Sign-in is optional for local games and guest participation. To create an account or access account sync, open the **Account** tab, enter an email address, and request a sign-in code. A one-time code is sent to that email; enter the code in the app to finish signing in. No password is required.

## Hosted demo

- **Public invitation and browser-join site:** [https://tallywise.bryangurr.com](https://tallywise.bryangurr.com)
- **Hosting:** Supabase provides the hosted database, email-code authentication, Realtime updates, and Edge Function API. Cloudflare Pages hosts the public site where guests can enter an invitation code and join in a browser.
- The full game-hosting client is the native iOS and Android app. Browser participation is for joining shared games; it is not a full web version of game setup and management.

The `main` branch deploys the invitation site through the connected Cloudflare Pages project. GitHub Actions applies Supabase migrations and deploys Edge Functions. See [the deployment guide](docs/deployment.md) for production configuration.

## Run locally

Use Node 22.13 or later in the Node 22 release line (`nvm use` reads `.nvmrc`). Expo and React Native also support Node 24.3+. Node 23 is outside their supported range.

```sh
npm ci --legacy-peer-deps
npm start
```

Open the project with a compatible Expo Go client or a development build. `npm run ios` and `npm run android` launch a configured simulator or emulator. Voice recording and on-device model inference require a custom native build; Expo Go uses the sample voice preview.

Run `npm run join` to serve the invitation site locally at `http://localhost:5173`. The local web join flow uses the Supabase values described below. `npm run build:join` writes both pages to `apps/join/dist`.

### Environment variables for local use and grading

Copy `.env.example` to `apps/mobile/.env` and use the Supabase project values provided for the grading environment. Replace placeholders with your own values locally; do not commit real keys, passwords, or tokens.

`apps/mobile/.env`:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=<SUPABASE_PROJECT_URL>
EXPO_PUBLIC_SUPABASE_ANON_KEY=<SUPABASE_PUBLISHABLE_OR_ANON_KEY>
EXPO_PUBLIC_JOIN_URL=https://tallywise.bryangurr.com
```

`apps/join/.env` for browser invitations and participation:

```dotenv
VITE_SUPABASE_URL=<SUPABASE_PROJECT_URL>
VITE_SUPABASE_ANON_KEY=<SUPABASE_PUBLISHABLE_OR_ANON_KEY>
```

These client keys are publishable/anonymous keys and are embedded in client builds. Never put a Supabase service-role key in a mobile or browser app. For local backend integration tests, set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in the root `.env` using the values printed by `supabase status`.

### Start the local backend

Install the Supabase CLI and start Docker, then run:

```sh
supabase start
supabase db reset
supabase functions serve game-api
```

Restart Expo after changing environment variables. For a physical phone, use your computer's LAN address rather than `127.0.0.1`; Android emulators commonly use `10.0.2.2`.

For a hosted Supabase project, enable anonymous sign-ins and email OTP, configure SMTP, apply the migration, and deploy `game-api`. Set the email template to include `{{ .Token }}` so users receive a one-time code. Local emails are available in the Supabase mail viewer. The app requires an authenticated guest or account for server requests.

## Production deployment configuration

The grader only needs the client environment variables above to build and run the app against the hosted project. Deployment maintainers also configure:

| Where | Name | Example value |
| --- | --- | --- |
| Cloudflare Pages build variables | `VITE_SUPABASE_URL` | `<SUPABASE_PROJECT_URL>` |
| Cloudflare Pages build variables | `VITE_SUPABASE_ANON_KEY` | `<SUPABASE_PUBLISHABLE_OR_ANON_KEY>` |
| GitHub Actions repository variable | `SUPABASE_PROJECT_ID` | `<SUPABASE_PROJECT_REF>` |
| GitHub Actions repository secrets | `SUPABASE_ACCESS_TOKEN` | `<PROJECT_SCOPED_SUPABASE_ACCESS_TOKEN>` |
| GitHub Actions repository secrets | `SUPABASE_DB_PASSWORD` | `<SUPABASE_DATABASE_PASSWORD>` |

Cloudflare Pages builds with `npm run build:join` and publishes `apps/join/dist`. Optional `VITE_IOS_APP_URL`, `VITE_ANDROID_APP_URL`, `VITE_IOS_TEAM_ID`, and `VITE_ANDROID_SHA256_CERT_FINGERPRINT` configure store links and native app links; leave them unset until real release values are available. See [docs/deployment.md](docs/deployment.md) for setup and hosted email-delivery checks.

## Data and synchronization

Local session changes and their operation outbox commit together in SQLite. Scores, pending revisions, rejections, superseded versions, result confirmations, and management events remain available. Rule presets are copied into independent game sessions; team submitters are session-specific.

The same validated operations run on the app and the Edge Function. Client identities come from validated Auth tokens. Postgres denies direct game writes, allows reads only to admitted members, and persists a game, its membership projection, immutable revision snapshot, and reconciliation plan in one transaction with revision checking. Presets have owner-only row-level security.

Online Player submissions can continue while the Host is offline. On reconnect, the server reconstructs queued Host operations against their saved base revision. Independent scores merge; conflicting or stale submissions pause Player mutations until Host review. Losing values remain visible in history. If accepting a server score changes an already-confirmed result, the result is retained and reopened for Host confirmation.

An editor epoch fences takeover. An old device's queue is retained for review rather than replayed. Guest-to-account merges require proof of both Auth sessions and run as one database transaction; existing account items remain. The app also migrates its local records and uploads private presets and saved games. Account-backed local games can sync without enabling invitations.

## Checks

```sh
npm run typecheck
npm test
npm run check:backend
npm run build:join
npm run bundle:mobile
```

Tests cover GameSession operations, SQLite restarts and outbox durability, permissions, result rules, approval, reconciliation, and exactly-once replay. PostgreSQL tests use PGlite to run the actual migration and verify row-level security, database grants, revision checking, and account ownership transfer without Docker. `npm run check:backend` typechecks the deployable Deno function.

For a full local Supabase stack, put `SUPABASE_URL` and `SUPABASE_ANON_KEY` in root `.env`, then run `npm run test:backend`. This additional smoke check uses real anonymous Auth sessions, the Edge Function, and PostgREST. It deliberately fails when the stack is absent.

Before release, run the device acceptance checks in [docs/device-checks.md](docs/device-checks.md). Bundle export validates both platform bundles; it does not replace native camera, email delivery, app-link, or two-device network testing.
