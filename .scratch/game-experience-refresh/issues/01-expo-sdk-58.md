# Upgrade the mobile app to the current Expo SDK

Status: complete
Depends on: none

## Scope

Upgrade `apps/mobile` from Expo SDK 57 to the latest stable SDK available during implementation (currently SDK 58), align Expo-managed package versions, and update configuration for SDK 58. Preserve app links and app identity. Remove the SDK 57-only `ios.enableSceneSupport` opt-in because SDK 58 generates scene support by default. Follow the SDK 58 migration guidance and fix any compatibility issues in the existing app.

## Acceptance criteria

- Expo, React Native, React, Expo modules, and native dependencies match the SDK 58 compatibility matrix.
- `npx expo install --check` and `npx expo-doctor@latest` report no actionable dependency or app-configuration problems.
- Mobile TypeScript checks and a platform bundle export succeed.
- iOS and Android app links remain configured from `EXPO_PUBLIC_JOIN_URL`.
- No app screens or product behavior change in this ticket.

## Comments

- Implementation and final review fixes completed in commit `ef1c7be` (shared-game sign-in continuation, header visibility, timestamp collection, and glossary terminology).
