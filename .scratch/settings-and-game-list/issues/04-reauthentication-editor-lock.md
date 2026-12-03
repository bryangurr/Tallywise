# 04: Recover game editing after account sign-in

**What to build:** After signing out and back into the same account on the same installation, games do not show a false “Another device is editing this game. Unsynced changes need review” lock when no unsynced work exists. Genuine queued changes and a different active editor remain protected.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Reproduce the sign-out/sign-in flow and capture local queue/review state, restored game state, device ID, editor epoch, and heartbeat.
- [ ] The current installation can score after account restoration when no pending work or other active editor requires a lock.
- [ ] Genuine queued or review operations remain available and are not discarded or replayed without existing safeguards.
- [ ] A different active editor remains protected.
- [ ] Regression coverage includes both the false-lock case and genuine unsynced work.
