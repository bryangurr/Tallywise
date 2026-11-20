# Build guided setup, Saved players, and Rule presets

Status: complete
Depends on: 01-expo-sdk-58.md, 02-my-games-navigation.md

## Scope

Implement stories 14–49 in `.scratch/game-experience-refresh/spec.md`. Replace the current long setup form with name, rules, and players/teams steps; add device-local Saved players and named Rule presets; keep the existing Presets tab and its start/edit/rename/delete actions. Migrate the current Rule preset data by interpreting its rule fields without reusing saved game or roster names. Preserve full historical setup data in existing games.

## Acceptance criteria

- Defaults and transitions match the spec for names, Score/Life, rounds, individual/team sessions, and optional team assignment, including one-player individual games and teams without players.
- Saved players support multi-select, individual creation, uniqueness, rename, and confirmed deletion without changing existing rosters.
- Rule presets store only reusable rule choices and preserve manual game names and player choices when loaded.
- Existing presets remain usable, and edits only persist on explicit Save changes.
- Client persistence tests cover Saved player and Rule preset persistence, uniqueness, migration, and preservation of historical records.

## Comments

- Implementation and final review fixes completed in commit `ef1c7be` (shared-game sign-in continuation, header visibility, timestamp collection, and glossary terminology).
