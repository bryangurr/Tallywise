# Tallywise

A scorekeeper for casual tabletop games, built as a TypeScript monorepo. Start locally as a guest, keep playing offline, and share the same game when the table is ready.

| Location          | Responsibility                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| `apps/mobile`     | Expo / React Native app for iOS and Android; SQLite storage, QR scanning, optional email-code sign-in |
| `apps/join`       | Invitation page and account-free browser participation for shared games                               |
| `packages/domain` | Validated GameSession operations, permissions, rounds, scoring, result calculation, reconciliation    |
| `packages/client` | Durable SQLite records and outbox, session and preset library, Supabase transport                     |
| `packages/server` | Authenticated server operations and atomic persistence adapter                                        |
| `supabase`        | Postgres migration, RLS policies, Auth configuration, Realtime, and Edge Function                     |

## Run locally

Use Node 22.13 or later in the Node 22 release line (`nvm use` reads `.nvmrc`). Expo and React Native also support Node 24.3+. Node 23 is outside their supported range.

```sh
npm ci --legacy-peer-deps
npm start
```

Open the project with a compatible Expo Go client or a development build. `npm run ios` and `npm run android` launch a configured simulator or emulator. No backend or environment variables are needed for local games and private local presets.

Run `npm run join` to open the homepage. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `apps/join/.env` to use browser invitations. The invitation page is at `/join/?code=…`, and older `/?code=…` links forward there. `npm run build:join` writes both pages to `apps/join/dist`.

## Enable shared games and accounts

Install the Supabase CLI and start Docker, then:

```sh
supabase start
supabase db reset
supabase functions serve game-api
```

Copy `.env.example` to `apps/mobile/.env` and set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` from `supabase status`. Use your computer's LAN address rather than `127.0.0.1` for a physical phone; Android emulators commonly use `10.0.2.2`. Restart Expo after changing environment variables. Never put the service-role key in the app.

Set `EXPO_PUBLIC_JOIN_URL` to your deployed invitation site's origin. Without it, QR codes and shares use the `tallywise://join?code=…` app link. The invitation page offers app handoff or joining as a browser Player or Spectator; browser scoring and name changes use the same server permissions as the app. To enable store downloads, create `apps/join/.env` with real `VITE_IOS_APP_URL` and `VITE_ANDROID_APP_URL` values before building. Store listings and production hosting are not created by this repository.

An HTTPS join origin also configures iOS associated domains and Android verified app links in the native build. Set the actual `VITE_IOS_TEAM_ID` and `VITE_ANDROID_SHA256_CERT_FINGERPRINT` in `apps/join/.env`; the web build generates the two `.well-known` association files. Serve the Apple file as JSON without redirecting it, and rebuild the native app after setting its join origin. These values must match the real signed app for the OS to open HTTPS invitations directly. The new Android build opens `/join/` invitations in the app. Older root invitations can still open the browser invitation page, which offers **Open in Tallywise**.

For a hosted Supabase project, enable anonymous sign-ins and email OTP, configure SMTP, apply the migration, and deploy `game-api`. Set the email template to include `{{ .Token }}` so the app receives a one-time code rather than requiring a magic-link flow. Local emails are available in the Supabase mail viewer. The function validates bearer tokens with `Auth.getUser`; its gateway JWT check is disabled to support current Auth key types. Every request still requires an authenticated guest or account.

## Production deployment

GitHub Actions deploys the invitation site to Cloudflare Pages and database migrations plus Edge Functions to Supabase after each push to `main`. Configure the required Cloudflare and Supabase repository variables and secrets using [the deployment guide](docs/deployment.md). The Cloudflare Pages project must use Direct Upload for the workflow's Wrangler deployment.

## Data and synchronization

All local session changes and their operation outbox commit together in SQLite. Original scores, pending revisions, rejections, superseded versions, result confirmations, and management events remain available. Presets are copied into independent sessions; team submitters are session-specific.

The same validated operations run on the app and the Edge Function. Client identities come from validated Auth tokens. Postgres denies direct game writes, allows reads only to admitted members, and persists a game, its membership projection, immutable revision snapshot, and reconciliation plan in one transaction with revision checking. Presets have owner-only RLS.

Online player submissions can continue while the host is offline. On reconnect, the server reconstructs queued host operations against their saved base revision. Independent scores merge; conflicting or stale submissions pause player mutations until host review. Losing values remain visible in history. If accepting a server score changes an already-confirmed result, that result is retained and reopened for host confirmation.

An editor epoch fences takeover. An old device's queue is retained for review rather than replayed. Guest-to-account merges require proof of both Auth sessions and run as one database transaction; existing account items remain. The app also migrates its local records and uploads private presets and saved games. Account-backed local games can sync without enabling invitations.

## Checks

```sh
npm run typecheck
npm test
npm run check:backend
npm run build:join
npm run bundle:mobile
```

Tests exercise the agreed GameSession seam, SQLite restarts and outbox durability, permissions, result rules, approval, reconciliation, and exactly-once replay. PostgreSQL tests use PGlite to run the actual migration and verify RLS, database grants, revision checking, and account ownership transfer without Docker. `npm run check:backend` typechecks the deployable Deno function.

For a full local Supabase stack, put `SUPABASE_URL` and `SUPABASE_ANON_KEY` in root `.env`, then run `npm run test:backend`. This additional smoke check uses real anonymous Auth sessions, the Edge Function, and PostgREST. It deliberately fails when the stack is absent.

Before release, run the device acceptance checks in [docs/device-checks.md](docs/device-checks.md). Bundle export validates both platform bundles; it does not replace native camera, email delivery, app-link, or two-device network testing.

The source spec is [`.scratch/tallywise-mvp/spec.md`](.scratch/tallywise-mvp/spec.md); accepted domain language and architecture decisions live in `GLOSSARY.md` and `docs/adr`.
