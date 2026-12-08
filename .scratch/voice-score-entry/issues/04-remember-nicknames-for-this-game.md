# 04: Remember nicknames for this Game session

**What to build:** When the Host corrects a spoken nickname to a current Player or Team, Tallywise remembers that mapping locally on the Host's phone for later Voice score batches in the same Game session.

**Blocked by:** 03: Handle rapid-fire score batches

Status: complete

- [x] The Host can correct an uncertain spoken name to a current Player or Team during batch review.
- [x] A Host-confirmed nickname correction is remembered for later batches in the same Game session.
- [x] A remembered nickname is used as a match candidate in later recordings and remains subject to Host review.
- [x] Nickname mappings are stored only on the Host's device and are not included in shared game operations or server state.
- [x] Removing or renaming a referenced Player or Team does not leave an active stale mapping that can score a different subject.
- [x] Nickname mappings are removed when the corresponding local Game session is deleted.
