# 05: Match likely spoken-name errors to the roster

**What to build:** The Host can dictate a name that speech recognition misheard, and the on-device interpreter assigns the score row to the clearly corresponding current Player or Team. Uncertain names remain unresolved for the Host to match during review.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The on-device interpreter uses current Player or Team names and remembered nicknames when resolving names from the transcript.
- [ ] A clear single match is selected automatically, including a case such as “Devon” resolving to “Devin” when Devin is the only plausible roster match.
- [ ] If there are multiple plausible matches or no clear match, the row remains unresolved and the Host can choose a current Player or Team during review.
- [ ] The transcript remains available for review as recognized, and resolving a row does not write a score or bypass Host confirmation.
- [ ] Name matching remains on-device and does not invent a Player or Team outside the current roster.
