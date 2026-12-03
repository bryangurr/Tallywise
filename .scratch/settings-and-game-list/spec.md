# Settings and game-list interactions

Status: complete
Product scope: Accepted

## Problem statement

People need one place to manage account access, appearance, and on-device voice-model storage. Game-list actions should be easier to discover and should expose useful information without opening a game. The existing app also has reported issues with the iOS Saved players sheet in dark mode and local LLM voice-score interpretation.

## Settings

- Rename the Account tab to Settings and show a Settings heading at the top of the screen.
- Keep email sign-in and sign-out. Show the signed-in email immediately above Log out.
- Show whether the on-device language model is downloaded and allow removing it. Voice scoring may download it again later.
- Offer a dropdown with Light, Dark, and Follow system. Persist the mobile selection on this device. Follow system is the default. Browser join pages remain device-themed. This updates the prior theme decision recorded in ADR 0013; ADR 0015 records the mobile-only preference.

## Clear Data

Clear Data first asks which categories to clear using checkboxes:

- Ongoing games
- Past games
- Saved players
- Rule presets

Then one location choice applies to all checked categories:

- Local: remove selected device records only.
- Server: remove selected account data from the database only, with local caches of deleted shared games disappearing as they sync.
- Both: remove selected local records and their server copies when present.

Saved players are local-only, so the checkbox is unavailable for Server-only. Rule presets include device copies for Local, cloud copies for Server, and both for Both. Server clearing requires an internet connection and a signed-in account. Deleting a shared game removes it for all participants; their cached copies disappear as those devices sync. Clearing preserves the sign-in session and downloaded language model. After the selection and location are chosen, show a second confirmation that names the selected data and location and warns the deletion cannot be undone.

## Game Settings and navigation

- In the Game Settings sheet, display People, Table rules, and Adjustments as three equal-width tabs on one row, each with its icon above its label.
- Add permanent deletion to Adjustments for the Host of an Ongoing game, using the existing delete confirmation.
- Left swiping a deletable game card tracks the finger continuously and reveals the trash action underneath. Existing confirmation and Host access rules remain.
- Add left-edge swipe-back wherever a visible Back action exists. It follows that Back action. If a sheet, modal, or dialog is open, the gesture is ignored.
- Ensure every scrollable app surface has enough bottom clearance for its final content to scroll fully above persistent navigation and system safe areas. This includes the Presets page and Ongoing games page, where the bottom menu currently obscures the last item.

## Player entry

- Fix the iOS new-game Saved players sheet so its background follows dark mode and its text remains visible.
- In ongoing Game Settings → People, place a Save Player checkbox to the right of the new-player name field, with “Save Player” beneath it. It starts checked and resets to checked after each add.
- When checked, save the new name as a device-local Saved player. If a Saved player with that name already exists, keep the existing entry and still add the Player to the game. When unchecked, add the Player to the current game only.

## Local LLM voice scoring

Diagnose and fix the report that score dictation repeatedly ends with “The model returned unreadable score data. Try recording again.” The failure currently comes from the response decoder when neither model response field contains parseable JSON. The root cause is not yet established. Capture a representative local inference response in a safe, non-production debug loop, distinguish malformed/truncated generation from a decoder mismatch, and cover the verified failure path before implementing a fix. Keep audio and transcript local and preserve the review-before-write flow.

## Account reauthentication and editor lock

After signing out and back into an account, the user reports that games show “Another device is editing this game. Unsynced changes need review,” despite no visible unsynced changes; score editing is blocked. Diagnose why the local/server editor device ID or epoch is considered stale after reauthentication. Restore editing on the current installation when no actual queue or review work needs attention. Preserve review/reconciliation when genuine unsynced operations exist and do not silently take over from a different active device.

## Game preview and bulk selection

- Long-pressing a game in the list opens a preview without opening the game. It stays open after the finger lifts and dismisses by a close gesture or tapping outside.
- Show every Player or Team and its current total on the game's Primary tracker.
- Add an Edit button at the top-right of the Games and Presets page headers. Edit mode allows selecting multiple items from the current page and deleting the selection after one count-based confirmation.
- In card view on the Presets page, place each preset's pencil action at the top-right of its card, aligned on the same row as the preset title.
- Multi-select game deletion includes Ongoing and Past games, remains Host-only for shared games, and removes a shared game for all participants. Require internet when a selected batch includes shared games; local-only selections may be removed offline.
- Multi-select preset deletion removes local copies and cloud copies when present.

## Domain and compatibility notes

- The glossary now defines Past game and allows Game deletion for Ongoing or Past games. This is an intentional expansion of the prior term.
- ADR 0012's queued-offline behavior remains specific to deleting Ongoing games; batch deletion of shared games requires an internet connection.
- The preview, card swipe-to-delete, and Edit selection gestures must not steal one another's gestures. Long-press preview is disabled while Edit mode is active.
- Game Settings deletion remains Ongoing-only, as requested, even though bulk deletion can include Past games.

## Acceptance checks

- Settings can change and retain each appearance choice; mobile surfaces update live and browser join pages remain device-based.
- Each Clear Data category works for each applicable location, observes sign-in and connection requirements, and presents an irreversible second confirmation.
- Shared game deletion is authorized for the Host and propagates to participants; Past games can be deleted by the bulk/server flow.
- Game Settings tabs remain one row with equal segments and icon-over-label layout at supported screen widths.
- Card movement follows the finger; left-edge back works only when a Back action exists and no overlay is open.
- On every scrollable screen, the final item can be scrolled fully above the bottom menu and device safe area.
- The dark Saved players sheet is readable on iOS dark mode.
- The Save Player checkbox defaults and resets to checked, skips duplicate Saved player creation, and does not prevent adding the game Player.
- The voice-scoring failure has a reproduced cause and a regression check; representative dictated scores produce review rows without bypassing Host confirmation.
- Long-press previews show all current standings and do not navigate; multi-select delete confirms the count and applies the selected scope.
- In preset card view, each pencil action aligns at the upper right with its title.

## Verification

- Ran the TypeScript, automated test, browser build, and backend checks. Exported the iOS and Android bundles.
- Used an isolated iPhone simulator to reproduce and verify the voice decoder fix, switch appearance, inspect the Saved players sheet and Game Settings tabs, exercise the game preview and Back gestures, and check game and preset scroll clearance and deletion confirmations.
- Exercised reauthentication, shared deletion, and Clear Data with local tests and simulated accounts.
