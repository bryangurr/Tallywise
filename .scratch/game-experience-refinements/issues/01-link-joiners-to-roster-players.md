# 01: Link joiners to roster Players

**What to build:** A joiner can choose a Player already on the game roster or enter a name for a new Player, without accidentally recreating an existing identity. Claiming an unclaimed roster Player requires no claim-specific host approval; claiming one already claimed by another identity requires host approval. The game's Join policy independently governs admission in the app and browser.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

- [x] App and browser join flows let a joiner select an existing roster Player or enter a name for a new Player.
- [x] Linking an unclaimed roster Player does not require claim-specific host approval.
- [x] Linking a Player already claimed by another identity requires host approval.
- [x] Entering a matching display name alone does not grant access to an already-claimed scoring identity.
- [x] Open, Approval required, and Closed Join policies remain independent from claim approval and continue to govern admission.
- [x] A confirmed claim routes the joiner's score permissions to the selected Player without creating a duplicate roster Player.
- [x] Domain and server tests verify the claim outcomes and permission boundaries.

- Device-only iOS and Android acceptance remains pending in `docs/device-checks.md`.
