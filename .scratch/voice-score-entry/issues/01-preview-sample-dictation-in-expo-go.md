# 01: Preview sample dictation in Expo Go

**What to build:** A Host can open a clearly labeled sample dictation preview in Expo Go, inspect and edit a built-in transcript and proposed score rows through the voice review interface, and close the preview without changing the Game session.

**Blocked by:** None (can start immediately)

Status: complete

- [x] Expo Go uses the sample path without importing or invoking the native inference runtimes.
- [x] The Host can open the sample path from the in-game voice entry affordance.
- [x] The preview includes a realistic English transcript and multiple signed rows, including a negative value.
- [x] Sample rows use the same review and editing interface as real dictation and are visibly marked as sample data.
- [x] Closing or completing the preview never dispatches a Score change or modifies the Game session.
- [x] The sample path is unavailable in production builds.
