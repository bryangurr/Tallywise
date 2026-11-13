# Device acceptance checks

Run on both iOS and Android, with a host and at least one second device. Use a configured Supabase stack and the published or locally reachable invitation site. These checks are release gates; they have not been executed merely by exporting the bundles.

- Start a local quick game without network access, enter signed changes, kill and restart the app, and resume the same totals and history.
- Create each win rule; confirm co-winners or no winner, reopen, correct a score, and retain the previous result confirmation.
- Save a multi-tracker preset, start a session, edit the preset, and verify the session stays independent. Set up teams and move the designated submitter; old totals must remain with the old team.
- Run open-ended and fixed rounds. Cancel a missing-score warning, then continue with explicit zeros. Close the final open-ended round and confirm. Add both kinds of tiebreak round. Add a late entrant and distinguish Not played from zero.
- Share mid-game. Join with a code, scanned QR, and app link. Open the web invitation on a device without the app; verify the code and configured store links remain usable. Test Open, Approval required, and Closed policies and invitation rotation.
- Claim an existing player place from a replacement device; require host confirmation. Verify a spectator and view-only player can read but cannot submit. Rename a player when permitted and explicitly depart/reinstate one.
- Submit pending scores, revise them, inspect earlier revisions, and approve or reject. Compare confirmed and provisional totals on each device. Correct a host-entered or closed-round score and require approval.
- Eliminate a participant, increase life without restoring, change away from and back to last standing, preview a threshold change, and explicitly restore above the threshold.
- Put the host offline. Score, advance, pause, change settings, confirm, kill, and restart. Submit from the online player against last-synced settings. Reconnect, review stale submissions and conflicts, choose each side and all-host values, and ensure losing values remain in history and no operation duplicates.
- Resume an account-backed game on a second host device, acknowledge the takeover warning, then reconnect the original device. Its queue must remain available for review without replaying.
- Sign a guest into a new account and an account with existing games and presets. Verify both libraries and player permissions survive. Restart after a sign-in interruption and retry migration. Repeat on a second signed-in device.
