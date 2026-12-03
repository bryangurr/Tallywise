# 04: Recover game editing after account sign-in

**What to build:** After signing out and back into the same account on the same installation, games do not show a false “Another device is editing this game. Unsynced changes need review” lock when no unsynced work exists. Genuine queued changes and a different active editor remain protected.

**Blocked by:** None (can start immediately).

Status: complete

- [x] Reproduce the sign-out/sign-in flow and capture local queue/review state, restored game state, device ID, editor epoch, and heartbeat.
- [x] The current installation can score after account restoration when no pending work or other active editor requires a lock.
- [x] Genuine queued or review operations remain available and are not discarded or replayed without existing safeguards.
- [x] A different active editor remains protected.
- [x] Regression coverage includes both the false-lock case and genuine unsynced work.

## Comments

### Local reproduction

- With an empty outbox and review queue, the cached game listed the tablet at epoch 2. The server already listed the same phone installation at epoch 3. A Score change submitted as soon as the signed-in library became visible failed before cloud sync could refresh the editor. It now refreshes the editor and records the score. The restored phone heartbeat succeeds at epoch 3.
- With a durable offline Score change of 7, restarting as a Guest and refreshing the cloud library removed the old account's game and its outbox. After signing in again, the cloud copy showed 0. The account keeps its cloud game and outbox through the Guest transition, and the same active editor's existing sync path restores the score of 7.
- When the tablet is the server editor at epoch 2 and has a fresh heartbeat, the phone's pending Score change moves to review and remains there across sign-in. The phone can resume scoring after an explicit takeover. The retained Score change stays in review.

These checks use local SQLite and the game service with simulated Auth and remote endpoints. A local PostgreSQL check confirms that stale epochs and other devices cannot update the actual heartbeat row.

Regression checks also cover a Guest joining the Host’s game during sign-out, late responses across identity changes, and queued game deletion resuming under its owning account.
