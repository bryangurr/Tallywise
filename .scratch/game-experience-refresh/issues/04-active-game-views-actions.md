# Rework active-game scoring, history, actions, and settings

Status: complete
Depends on: 01-expo-sdk-58.md, 02-my-games-navigation.md, 05-signed-in-shared-hosting.md

## Scope

Implement stories 50–86 in `.scratch/game-experience-refresh/spec.md` in the mobile app. Replace the current crowded game screen with Score and History views, a separate leaderboard, simplified round/end-game actions, full-screen People/Table rules/Adjustments settings, and the specified invitation sharing flow. Preserve existing domain authorization, score history, corrections, pending review, round rules, results, and offline reconciliation. Enforce the signed-in host requirement from ticket 05 for local-game sharing.

## Acceptance criteria

- Score and History views, entry controls, running totals, pending indicators, corrections, zero/missing/not-played values, and leaderboard match the spec.
- Round closure, early finish, result confirmation, reopening, pending review, and tiebreak behavior continue to use the existing validated domain operations.
- Host settings are grouped under People, Table rules, and Adjustments; join requests badge People/settings as specified.
- Sharing follows the specified native menu/sheet behavior and requires sign-in before publishing a local game.
- Focused tests cover behavior at existing domain/server/client seams; no broad visual snapshot harness is added.

## Comments

- Implementation and final review fixes completed in commit `ef1c7be` (shared-game sign-in continuation, header visibility, timestamp collection, and glossary terminology).
