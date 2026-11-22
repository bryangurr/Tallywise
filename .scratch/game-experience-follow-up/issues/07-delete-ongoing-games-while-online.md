# 07: Delete Ongoing games while online

**What to build:** A Host can permanently delete an Ongoing game from the Ongoing Games list after confirming the consequences; deleting a shared game removes it for every participant.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

- [ ] Swiping left on an Ongoing game reveals a trash action for the Host.
- [ ] Confirming deletion permanently removes the Game session and its game-specific data.
- [ ] The confirmation clearly states that deleting a shared game removes it for everyone and cannot be undone.
- [ ] Only the Host can delete a shared game.
- [ ] Confirmed shared-game deletion removes the game for all participants.
- [ ] Deleting a Game session does not delete device-level Saved players.

## Comments

- 2026-11-21: Implemented server-authorized deletion for Ongoing games, including host checks at the server and repository seams. Persistent deletion cascades through game members, revisions, sync plans, and presence. The host's local record is removed only after remote success; other participants evict cached copies on realtime deletion or their next online refresh. Saved players remain on the device. Added swipe deletion and explicit shared-game confirmation on the home and full Ongoing lists. Focused automated checks passed; iOS/Android swipe and multi-device acceptance remains for human verification in `docs/device-checks.md`.
