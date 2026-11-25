# 08: Queue Ongoing-game deletion while offline

**What to build:** When a Host confirms deletion of an Ongoing game while offline, the game disappears from the Host's list immediately and the deletion remains pending until it can sync.

**Blocked by:** 07 — Delete Ongoing games while online

**Status:** ready-for-human

- [x] A confirmed offline deletion immediately removes the Game session from the Host's Ongoing Games list.
- [x] The pending deletion survives app restarts and syncs when connectivity returns.
- [x] Temporary sync failures keep the deletion pending and the game hidden from the Host's list.
- [x] If the server permanently rejects deletion, restore the Game session to the Host's list and show a clear error.
- [x] Successful sync permanently deletes the shared Game session for all participants.

## Comments

- 2026-11-21: Added a durable local deletion tombstone. Ongoing Games and cloud refresh both honor it, and transient network, conflict, or server failures leave it pending for retries with capped backoff. A missing remote game counts as success. Definitive host authorization or lifecycle rejection clears the tombstone, restores the saved game, and surfaces the server message to the host. Device-level Saved players are untouched. Focused client storage tests passed; iOS/Android reconnect and multi-device acceptance remains for human verification in `docs/device-checks.md`.
