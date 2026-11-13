# Initial implementation review

Baseline: `8a7e361338d40c9e15b7f3fc21fe2dceb80973b6`, the specification-only repository. The implementation was reviewed against the current `.scratch/tallywise-mvp/spec.md`, the glossary, repository instructions, and accepted ADRs. User edits to the spec and unrelated reference files were preserved outside the implementation commit.

## Standards

Two independent review passes found four documented ADR violations in the first implementation. All four were fixed and verified by the reviewer:

1. Reject operation IDs that collide with existing game records and namespace newly added players/teams, preventing a crafted join from claiming an existing player place (ADR 0003).
2. Remap identity-bearing queued and retained operations during serialized guest migration, preserving local host-player assignment when sharing or signing in (ADRs 0005 and 0008).
3. Freeze admissions during reconciliation so a join cannot delete the stored conflict plan (ADR 0006).
4. Freeze further administrative mutations while the plan is active, preventing resolution from discarding actions recorded after its snapshot (ADRs 0006 and 0007).

No additional substantive smell findings remained. Regression checks exercise each corrected behavior.

A final preset-sync check also prevents an older device or delayed cloud response from overwriting newer edits. Private preset writes run under owner RLS, stale uploads retain the newer server version, and serialized local cache writes preserve newer unsynced changes.

## Spec

The independent spec review found five gaps, all fixed and verified by the reviewer:

1. Player revisions of pending submissions remain pending, including after a scoring-mode change and when correcting a host-entered score.
2. Reconciliation rejects further administrative mutations until its frozen plan is resolved.
3. Joining cannot commit over an active reconciliation plan.
4. A configured HTTPS invitation origin registers native associated domains and verified app links. The site builds association files from the actual signing values supplied by the developer.
5. The host can enter missing historical round scores from round history, including Not played rounds for a late entrant.

No substantive scope creep was identified. Four Standards findings and five Spec findings were resolved; no outstanding findings remained in either review.

Native link handoff, camera scanning, email delivery, and two-device network scenarios still require the signed-build checks in [device-checks.md](device-checks.md). The local full Supabase smoke check requires a running Docker/Supabase stack and configured credentials; PostgreSQL policy and ownership checks run independently through PGlite.
