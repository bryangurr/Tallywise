# Host confirms claims to existing players

Status: superseded by ADR-0010

A person joining from a new device cannot claim an existing player's scoring identity by entering the same name. The host confirms reassignment of a guest's existing player identity and assignment to a player identity brought into the game from a preset, even when the game otherwise permits open joining. This protects score history and submission permissions while letting guests participate without accounts.

ADR-0010 narrows the claim-approval requirement: host approval is required when the selected Player is already claimed by another identity. An unclaimed roster Player can be linked without claim-specific approval; the game's Join policy continues to determine whether the joining person is admitted.
