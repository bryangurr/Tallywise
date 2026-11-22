# 05: Use platform-native bottom navigation

**What to build:** The app's bottom menu uses the platform-native navigation appearance while keeping the current destinations and their order.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

- [x] Use iOS Liquid Glass for the bottom menu where supported.
- [x] Use the native equivalent bottom navigation on Android.
- [x] Preserve the existing bottom-menu destinations and order.
- [x] Selection, accessibility labels, and navigation behavior remain available for each destination.

## Comments

- Implemented Expo Router native tabs with My games, Presets, Join, and Account in the existing order. Shared app state remains above the tab routes, and the native tab bar stays hidden during game and setup flows as before.
- TypeScript validation for the mobile app and iOS/Android bundle export pass. The app now uses Expo Router's SDK 58 native tabs API, which supplies the iOS system Liquid Glass appearance and Android's native Material bottom navigation.
- Human device check remains: on iOS, verify the Liquid Glass appearance on a supported OS; on Android, verify the native Material bar. On both platforms, verify tab order and selected state, VoiceOver/TalkBack labels for all four destinations, joining from an app link, and that entering a game or setup hides the tab bar and backing out restores it.
