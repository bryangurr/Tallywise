# 08: Clear selected data

**What to build:** Settings offers Clear Data with checkboxes for Ongoing games, Past games, Saved players, and Rule presets, then one Local, Server, or Both choice for all checked categories. The flow requires internet and sign-in for server deletion, preserves sign-in and the downloaded model, and uses a second irreversible confirmation naming the selected data and location.

**Blocked by:** 01: Settings, account, appearance, and speech model; 06: Edit and delete multiple presets; 07: Edit and delete multiple games.

**Status:** ready-for-agent

- [ ] All four categories can be selected; Saved players is unavailable for Server-only because Saved players are device-local.
- [ ] Local, Server, and Both apply correctly to selected categories; Rule presets clear local copies, cloud copies, or both as selected.
- [ ] Server game deletion removes Host-owned shared games of the selected lifecycle for every participant.
- [ ] Server clearing requires an internet connection and signed-in account and explains when unavailable.
- [ ] A second confirmation names selected categories and location and warns deletion cannot be undone.
- [ ] Sign-in session and downloaded speech model remain after clearing.
