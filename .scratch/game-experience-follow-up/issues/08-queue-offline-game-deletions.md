# 08: Queue Ongoing-game deletion while offline

**What to build:** When a Host confirms deletion of an Ongoing game while offline, the game disappears from the Host's list immediately and the deletion remains pending until it can sync.

**Blocked by:** 07 — Delete Ongoing games while online

**Status:** ready-for-agent

- [ ] A confirmed offline deletion immediately removes the Game session from the Host's Ongoing Games list.
- [ ] The pending deletion survives app restarts and syncs when connectivity returns.
- [ ] Temporary sync failures keep the deletion pending and the game hidden from the Host's list.
- [ ] If the server permanently rejects deletion, restore the Game session to the Host's list and show a clear error.
- [ ] Successful sync permanently deletes the shared Game session for all participants.
