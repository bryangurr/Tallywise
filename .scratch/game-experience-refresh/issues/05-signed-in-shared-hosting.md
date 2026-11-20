# Require signed-in accounts to host shared games

Status: complete
Depends on: 01-expo-sdk-58.md

## Scope

Implement stories 96–101 in `.scratch/game-experience-refresh/spec.md` and update ADR-0005. Require a non-anonymous signed-in account for creating or sharing a shared game. Preserve account-free local play and account-free guest joining/scoring. Simplify the Account screen to the specified login/logout actions and note; logout must preserve local games, Rule presets, and Saved players. Keep the existing email-code authentication and account merge/restore flow.

## Acceptance criteria

- Shared-game publishing is denied for anonymous identities at the server authorization boundary and allowed for signed-in accounts.
- A guest can still create/use a local game and join a shared game without an account.
- Logout leaves all local library data intact; signed-in account merge/restore remains available.
- ADR-0005 records the new host requirement and account-free join/local-game behavior.
- API and persistence tests cover account-only publish, anonymous join/scoring, logout preservation, and merge/restore behavior.

## Comments

- Implementation and final review fixes completed in commit `ef1c7be` (shared-game sign-in continuation, header visibility, timestamp collection, and glossary terminology).
