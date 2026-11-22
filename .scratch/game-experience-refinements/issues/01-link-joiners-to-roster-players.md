# 01: Link joiners to roster Players

**What to build:** A joiner can choose a Player already on the game roster or enter a name for a new Player, without accidentally recreating an existing identity. Claiming an unclaimed roster Player requires no claim-specific host approval; claiming one already claimed by another identity requires host approval. The game's Join policy independently governs admission in the app and browser.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] App and browser join flows let a joiner select an existing roster Player or enter a name for a new Player.
- [ ] Linking an unclaimed roster Player does not require claim-specific host approval.
- [ ] Linking a Player already claimed by another identity requires host approval.
- [ ] Entering a matching display name alone does not grant access to an already-claimed scoring identity.
- [ ] Open, Approval required, and Closed Join policies remain independent from claim approval and continue to govern admission.
- [ ] A confirmed claim routes the joiner's score permissions to the selected Player without creating a duplicate roster Player.
- [ ] Domain and server tests verify the claim outcomes and permission boundaries.
