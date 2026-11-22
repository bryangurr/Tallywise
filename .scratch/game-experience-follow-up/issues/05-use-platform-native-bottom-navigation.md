# 05: Use platform-native bottom navigation

**What to build:** The app's bottom menu uses the platform-native navigation appearance while keeping the current destinations and their order.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

- [x] Use iOS Liquid Glass for the bottom menu where supported.
- [x] Use the native equivalent bottom navigation on Android.
- [x] Preserve the existing bottom-menu destinations and order.
- [x] Selection, accessibility labels, and navigation behavior remain available for each destination.

## Comments

- 2026-11-21: Implemented Expo Router native tabs with My games, Presets, Join, and Account in the existing order. Shared app state remains above the tab routes, and the native tab bar stays hidden during game and setup flows as before.
- 2026-11-21: Mobile TypeScript validation and iOS/Android bundle export passed. Expo Router's SDK 58 native tabs provide the iOS system Liquid Glass appearance and Android's native Material bottom navigation.
- 2026-11-21: Human device check remains: on iOS, verify Liquid Glass on a supported OS; on Android, verify the native Material bar. On both platforms, verify tab order and selected state, VoiceOver/TalkBack labels, app-link joining, and that entering a game or setup hides the tab bar and backing out restores it.
