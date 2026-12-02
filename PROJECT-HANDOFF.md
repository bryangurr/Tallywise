# Tallywise Project Handoff

**Prepared:** 2026-11-21  
**Purpose:** Transfer the project’s product, architecture, decisions, current implementation state, and next requested work to another ChatGPT account.

## Start here

Tallywise is a cross-platform scorekeeping app for casual tabletop games. A host can start locally without an account, keep playing offline, and later share a game. Other people can join in the mobile app or through a browser without an account. Shared writes are authorized by a server-side domain/API boundary; local work and queued host operations persist in SQLite.

The current repository is at `/Users/is543/Desktop/Code/Tallywise`. Read `AGENTS.md`, `README.md`, `GLOSSARY.md`, and the relevant files under `docs/adr/` before changing behavior. The canonical MVP spec is `.scratch/tallywise-mvp/spec.md`; the accepted game-experience refresh is `.scratch/game-experience-refresh/spec.md`. Local issues and their status live under `.scratch/`.

The current checkout was on branch `codex/deploy-main` at commit `388e269` (`Extend native game acceptance checklist`), five commits ahead of its tracked branch, when this handoff was prepared. It had pre-existing uncommitted changes in `.DS_Store`, `GLOSSARY.md`, `docs/adr/0003-host-confirms-existing-player-claims.md`, and `docs/adr/0009-score-corrections-preserve-history.md`, plus untracked `.scratch/game-experience-refinements/` and ADRs `0010` and `0011`. Preserve and inspect these edits before any cleanup, checkout, or reset; they were already present and are not part of this handoff document.

## Product and scope

Tallywise supports individual or team games; named integer score trackers with signed changes; optional no-round, open-ended, and fixed-round play; high, low, target, and last-standing win rules; host-confirmed results; score review/correction; saved Rule presets and device-local Saved players; shared play, browser participation, guest access, account sync, and offline reconciliation.

The host is the sole game administrator. A game can be local or shared, and a local game can become shared without resetting its roster or history. Mobile is the full host experience. The browser is an invitation and participant experience, not a host-administration surface. Mandatory accounts, arbitrary rules scripting, decimal trackers, multiple simultaneous hosts, and a public preset library are out of scope.

The complete accepted user stories, product defaults, behavior scenarios, and detailed rules are in `.scratch/tallywise-mvp/spec.md` and `.scratch/game-experience-refresh/spec.md`; those files are the detailed source of truth beyond this summary.

## Repository map and technology

| Path | Responsibility |
| --- | --- |
| `apps/mobile` | Expo / React Native iOS and Android app; SQLite storage, QR scanning, account sign-in, setup, scoring, settings, game library |
| `apps/join` | Vite invitation site and browser participation for shared games |
| `packages/domain` | Validated game operations, permissions, rounds, scoring, results, reconciliation |
| `packages/client` | Durable SQLite data/outbox, game and preset library, Supabase transport |
| `packages/server` | Authenticated server operations and persistence adapter |
| `supabase` | PostgreSQL schema/migrations, RLS, Auth setup, Realtime, `game-api` Edge Function |
| `.scratch/` | Accepted specs and local issue tracker |
| `docs/adr/` | Accepted architecture decisions |

The project is a TypeScript/npm monorepo. Use Node 22.13+ in the Node 22 line (or Expo-supported Node 24.3+); Node 23 is unsupported. `nvm use` follows `.nvmrc`. Common commands are documented in `README.md`: `npm ci --legacy-peer-deps`, `npm start`, `npm run ios`, `npm run android`, `npm run join`, `npm run build:join`, `npm run typecheck`, `npm test`, `npm run check:backend`, and `npm run bundle:mobile`.

## Important domain and architecture decisions

- **Identity and access:** A Player is a game-roster identity, separate from a device, account, or joining identity. Selecting an existing unclaimed Player can link without claim-specific approval; claiming a Player already claimed by another identity requires host approval. Join policy independently controls admission. See ADRs 0003 and 0010.
- **Host and scoring authority:** The host is the only administrator and can score for any participant. Player submissions are limited to that Player or their designated team, with host-only, direct, or approval-required modes. Shared-game hosting requires a signed-in account; local play and guest joining/scoring remain account-free. See ADRs 0002, 0005, and current refresh spec.
- **Rounds and results:** The host advances rounds and confirms the game outcome. Calculated results do not end the game automatically. Target games distinguish first-arrival target races from round-scored target games. See ADRs 0001 and 0002.
- **Edits:** Score corrections add a revised value and preserve the original in history. An explicit host deletion of a Player from an ongoing game is the narrow exception: remove that Player and their individual scores from that game, while leaving a device Saved player and team-owned scores intact. See ADRs 0009 and 0011.
- **Offline and shared storage:** Expo SQLite stores local state and a durable operation outbox. Supabase Postgres/Auth/Realtime hold shared and account data. The same validated operations run on client and Edge Function; RLS and server checks enforce authorization. The host can continue offline; queued host operations replay/reconcile on reconnect. Only one editing host device controls a shared game. See ADRs 0004, 0006, and 0007.
- **Migration and sharing:** A local game may become shared without losing participants, scores, rounds, or history. Guest-to-account merge preserves both existing account data and guest data. See ADRs 0005 and 0008.
- **Terminology:** Use the canonical terms in `GLOSSARY.md` (Game session, Rule preset, Saved player, Player, Team, Score change, Score history, Ongoing game, Confirmed result, etc.). Repo guidance asks for one root glossary and ADRs, with local Markdown specs/issues under `.scratch/`.

## Implementation and current status

The repository is beyond the original MVP build: core offline/shared game behavior, guided setup and presets, Saved players, Score/History/leaderboard views, browser participation, signed-in shared hosting, and the recent game-experience refresh are implemented. The six issues in `.scratch/game-experience-refresh/issues/` are marked `complete`; their comments point to commit `ef1c7be` and final review fixes. The more recent refinement issue set under `.scratch/game-experience-refinements/issues/` has nine tickets and was marked `ready-for-agent` at the time of the implementation conversation. The later implementation conversation reports ticket work and a successful mobile bundle export, but the local issue files still show `ready-for-agent`; reconcile ticket status with the commit/worktree before assuming all nine were completed.

The recent implementation work resulted in commits including `c4fde20` (game experience refinements), `73eb7c2` (history/editor polish), `01b31ab` (review fixes), `eb0c0bb` (closed admission for player claims), and the current `388e269` acceptance checklist commit. Check `git log` and `git status` directly for the precise state before building on it.

Known verification boundaries:

- A recent chat reported `npm run bundle:mobile` succeeded, exporting iOS and Android bundles to `artifacts/mobile`. That verifies bundling, not installable release builds or device behavior.
- `docs/device-checks.md` is the acceptance checklist for both iOS and Android, including real QR/app links, email delivery, keyboard and native-sheet behavior, permissions, offline recovery, and two-device sync. It has not been established that this checklist was executed after the latest UI changes.
- `docs/implementation-review.md` records resolved Standards and Spec findings from the initial implementation. It calls out real device and full Supabase-stack scenarios as separate checks.
- Production deployment instructions are in `docs/deployment.md`. Pushes to `main` deploy the invitation site through Cloudflare Pages and Supabase migrations/functions through GitHub Actions. Review database migrations carefully.

## Conversation and decision history

This handoff summarizes the project context available in the current Codex workspace; it is not a verbatim export of every conversation. Conversation titles are included so the other account can locate or request a separate transcript export if available.

- **“Choose a flow for app specs”** — established `.scratch/` Markdown specs and issues as the workflow for product changes; the game-experience refresh was accepted and marked ready to implement.
- **“Set up automatic Cloudflare and Supabase…”** — covered implementation of the refresh, deployment configuration, and reported/fixed product issues such as app startup/render errors. Treat its implementation history as supplemental to the actual repository and issue files.
- **“Fix post-login game sync”** — earlier production setup notes covered the hosted Supabase project, guest Auth, OTP email, and a post-login sync/409 investigation. Later commits addressed account/shared-game behavior, but verify current production status from the app/logs before relying on old chat claims. Do not copy credentials from chat history into this handoff.
- **“Update preset and player flows”** — requested preset edit/rename/delete, roster linking, independent Table rules, player editing/removal, native icons, draggable sheets, and pinned game header. This led to the nine-ticket `.scratch/game-experience-refinements/` set.
- **“Implement the tickets”** — ran the refinement implementation workflow. The subsequent thread **“Implement the tickets”** / readiness check reported a successful `npm run bundle:mobile`; check the worktree and ticket statuses rather than treating chat summaries as authoritative.
- **“Improve game player and history UI”** — newest requested changes are captured in full in the **Up next** section below. The conversation also surfaced a keyboard issue in preset creation, Saved players setup friction, history-grid layout/actions, a broken header layout, coupled Table rules, a native bottom menu request, and ongoing-game swipe deletion.
- Other project threads include **“Diagnose Tallywise launch error”**, **“Fix VS Code folder opening”**, **“Check iPhone landscape support”**, and **“Compare backend hosting options”**. These are troubleshooting/research context; repository state and current device verification take precedence.

## Up next: Player experience and game management polish

Treat this as the accepted next-work request. It refines existing behavior; keep the domain rules, permissions, persistence, and history semantics described above. Capture implementation as local `.scratch/` issues if continuing the project’s normal tracker workflow.

### Keyboard visibility

- Keep every focused text input visible when the keyboard opens, including inputs in sheets and the browser-based join flow.
- Check the app’s other text-entry surfaces as part of a reusable solution; do not let the keyboard cover the active field or prevent the user from seeing what they are typing.

### Players and teams setup

- Remove the **Saved Players on this phone** section from the Players and Teams setup step.
- For individual-player setup, show only the players already added to the game. If empty, prompt the host to tap **Add Player**.
- **Add Player** opens a picker listing existing device-saved players. Include search and a sort button beside the search bar.
- The sort menu offers **Most recently used** and **Alphabetical A–Z**. Default to Most recently used; remember the host’s last choice on this phone. Update a saved player’s use time when they are added to a game.
- Put **Create player** at the picker’s bottom right. Creating a player saves them for future games and adds them to the current game.
- Preserve team setup and existing-game rosters while changing this flow.

### Score history

- Remove the **Entry** column and all of its contents.
- Reduce spacing between Player or Team columns; each column should be only as wide as its content requires.
- Show a plus button beneath every column’s total, including when there are no scores yet. It opens the existing scoring flow for that Player or Team and obeys the game’s current permissions and scoring rules.
- Preserve round grouping, score alignment, corrections, and running totals. Corrections remain revisions of their original score entry under ADR 0009.

### Game header

- Place **‹ My Games** at top left and leaderboard, share, and settings actions at top right.
- Keep **My Games** clickable, remove its button background, and style the text to look interactive.
- Keep actions aligned in one header row and preserve the pinned-header behavior where already supported.

### Table Rules

- Fix the critical settings bug: changing **Player Scoring** must not change **New Arrivals**, and vice versa.
- **Players can rename themselves** and **Allow direct edits of older scores** are independent booleans and must both remain enabled together.
- Add tests proving each setting can be configured and the values stay independent. Include integration/UI state coverage as appropriate, with domain tests at the settings operation seam.

### Bottom navigation

- Use the platform-native bottom menu, including iOS Liquid Glass where supported and the native equivalent on Android.
- Preserve the existing tab destinations and their behavior.

### Ongoing game deletion

- In the Ongoing Games list, allow a left swipe on a game to reveal a trash action.
- Require explicit confirmation before permanently deleting the game and its data.
- In shared games, only the host may delete; a confirmed deletion removes the game for all participants.
- If the host is offline, remove the game from their list immediately and queue deletion durably for synchronization when connectivity returns. Ensure reconnect/retry is safe and does not resurrect the deleted game.
- Cover authorization, local/offline persistence and replay, and shared deletion behavior in tests; include confirmation and swipe behavior in device checks.

## Safe continuation checklist

1. Inspect `git status --short --branch` and the latest log. Preserve the pre-existing dirty changes identified at the top of this document.
2. Reconcile the nine refinement issue statuses with actual code and commits; do not overwrite the prior issue history. The explicit next changes in this document are new work unless existing code already satisfies them.
3. Read `GLOSSARY.md` and relevant ADRs, especially 0003, 0004, 0006, 0007, 0009, 0010, and 0011, before changing roster, deletion, settings, or sync behavior.
4. Inspect `docs/device-checks.md` and run the requested verification appropriate to the change. A successful bundle export does not prove native keyboard, swipe, Liquid Glass, app-link, or offline behavior.
5. Keep secrets out of Markdown, source, logs, and this handoff. Use local env files or managed deployment secrets. This document intentionally excludes credentials and private key material.

## Reference files

- `README.md` — local development, backend setup, data/sync model, checks, deployment overview.
- `.scratch/tallywise-mvp/spec.md` — complete accepted MVP behavior and testing approach.
- `.scratch/game-experience-refresh/spec.md` — accepted app, setup, game view, browser, and account refresh.
- `.scratch/game-experience-refresh/issues/` — six completed implementation tickets.
- `.scratch/game-experience-refinements/issues/` — nine follow-up refinement tickets and current recorded statuses.
- `GLOSSARY.md` — product/domain terms.
- `docs/adr/` — accepted architecture decisions, numbered 0001 onward.
- `docs/device-checks.md` — iOS/Android acceptance checklist.
- `docs/implementation-review.md` — initial implementation review and resolved findings.
- `docs/deployment.md` — Cloudflare Pages and Supabase production deployment setup.
