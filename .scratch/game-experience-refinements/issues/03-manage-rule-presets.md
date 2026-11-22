# 03: Manage Rule presets in card and list views

**What to build:** A host can switch the Presets tab between card and list layouts, open a preset's edit page from its card pencil, rename it, and delete it after confirmation. The selected layout is remembered on that device.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

- [x] Each preset card has a pencil action that opens that Rule preset's edit page.
- [x] The edit page supports renaming and has a trash icon in the top-right corner.
- [x] Preset deletion requires confirmation and does not affect Game sessions already created from the preset.
- [x] Existing explicit Save changes behavior for editing preset rules remains intact.
- [x] The Presets tab has a pill switcher with native card and list icons and presents both layouts.
- [x] The selected card/list layout is remembered and restored on that device.

## Comments

- Verified the acceptance criteria against the implementation already present in the integration base: `apps/mobile/src/App.tsx`, `apps/mobile/src/SetupScreen.tsx`, and the device-local `GameSessions` preferences in `packages/client/src/sessions.ts`. No additional product code was needed. Automated mobile UI tests are out of scope per the spec; device acceptance remains the prescribed UI verification.
