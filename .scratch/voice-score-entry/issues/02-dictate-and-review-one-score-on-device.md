# 02: Dictate and review one score on-device

**What to build:** In an installed native app build, the Host can record one spoken score, have it transcribed and interpreted locally, review the proposed Player or Team and signed value, and record it through the existing score flow.

**Blocked by:** 01: Preview sample dictation in Expo Go

Status: complete

- [x] The active Game screen shows a bottom-right microphone control to the Host; tapping starts a recording when native prerequisites are ready, and the recording control stops it.
- [x] The app requests microphone permission when needed and clearly handles denial, interruption, and cancellation.
- [x] English speech recognition and score interpretation run on the device; audio and transcript are not uploaded or persisted after review.
- [x] On first use, the Host explicitly opts into a Wi-Fi-only model download with progress, cancellation, and retry; cached models support offline use.
- [x] Model download analytics are disabled; audio and transcripts never leave the device.
- [x] The Host reviews the transcript and proposed Score change before it can be recorded.
- [x] A single score can be spoken in a simple English name-first or value-first form with positive or negative wording.
- [x] The proposed subject is limited to a current Player or Team, and the value is a validated signed integer for the current Primary tracker and open Round (or no-round Score change).
- [x] Confirmation records through the existing score dispatch so permissions, score history, offline storage, and sync behavior remain in force.
- [x] Expo Go keeps using the sample provider; real dictation requires an app build with the native runtime.
- [x] The voice feature shows an unavailable state below the selected runtime's minimum OS requirements (iOS 17 and Android 13); manual score entry continues to work.
