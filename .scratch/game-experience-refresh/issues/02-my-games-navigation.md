# Refresh My games and app navigation

Status: complete
Depends on: 01-expo-sdk-58.md

## Scope

Implement stories 1–13 in `.scratch/game-experience-refresh/spec.md` in the mobile app shell and library. Preserve the current tab destinations while removing promotional copy, separating ongoing and past games, showing loading and empty states correctly, sorting by latest activity, limiting the home list to three with See all, and opening selected games directly. Keep pause and offline-review games in Ongoing. Add any minimal client persistence needed for activity ordering while preserving old saved games.

## Acceptance criteria

- My games prioritizes Start a game and ongoing sessions, with only the three most recently active cards and an access path to all ongoing games.
- Empty/loading states and Past games visibility match the spec; latest activity is used, falling back to creation time.
- Game cards contain only the game name and player/team count and resume in one action.
- Existing navigation destinations remain available and the bottom navigation uses supported native glass styling where available.
- Focused behavior tests cover ordering, list limits, filters, and state transitions at existing seams.

## Comments

- Implementation and final review fixes completed in commit `ef1c7be` (shared-game sign-in continuation, header visibility, timestamp collection, and glossary terminology).
