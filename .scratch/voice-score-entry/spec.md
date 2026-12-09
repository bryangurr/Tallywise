# Voice score entry

Status: in progress
Product scope: Accepted

## Problem Statement

Hosts who are keeping score by hand must repeatedly open score entry for each Player or Team. Rapid-fire voice entry should let a Host say several signed scores naturally, then review the interpreted names and values before recording them.

## Solution

Add a Host-only microphone action at the bottom-right of the in-game screen. The Host taps to start recording and taps again to stop. On-device English speech recognition and a local language model turn the recording into a Voice score batch. The Host reviews and edits each proposed Score change before selected valid rows are recorded through the existing score flow.

Expo Go provides a clearly labeled sample preview that exercises the review interface without microphone access, model downloads, or score writes. Real dictation requires a custom native app build. Model files are downloaded only after the Host opts in, over Wi-Fi, and cached for offline use.

## User Stories

1. As a Host, I want to start and stop one recording with the microphone button, so that I can dictate several scores without reopening score entry for each person.
2. As a Host, I want dictated names matched to current Players or Teams and signed values shown for review, so that I can correct misheard entries before they change the game.
3. As a Host, I want to edit, remove, or select individual rows, so that a partly unclear batch can still be used safely.
4. As a Host, I want a sample dictation preview in Expo Go, so that I can try the score review experience without installing a native development build.
5. As a Host, I want host-confirmed nicknames remembered on this phone for this Game session, so that later recordings are easier to match.
6. As a Host, I want clear speech-to-text name errors matched to the current roster and uncertain matches left for review, so that spoken names such as “Devon” can resolve to a Player named Devin without silently assigning ambiguous names.
7. As a Host, I want voice capture to stop after a short quiet period, so that I can dictate scores without tapping Stop while still reviewing every proposed change.

## Implementation Decisions

- The microphone action appears on the active Game screen for the Host. Tapping toggles recording. Recording, speech recognition, and language-model interpretation run locally on iOS and Android.
- English is the v1 language. Examples to support include “Bryan got 5 points, Devin lost 7, Emily gained 4, Derek went down by 6”; “Bryan: 5; Devin: negative 7, Emily: 4, Derek: minus 6”; and “5 points for Bryan, negative 7 for Devin, 4 for Emily, and minus 6 for Derek.” Plain values are positive; explicit negative, minus, lost, or down wording makes the value negative.
- Voice entry uses the Game session's current Primary tracker and open Round. It records signed Score changes, not new overall totals. Individual games match against Players; Team games match against Teams. Existing scoring rules remain authoritative.
- Every Voice score batch is reviewed before application. The Host can edit and remove rows and confirm only selected valid rows. Uncertain or ambiguous names and values are surfaced for correction. No score is written from model output alone.
- A phrase that clearly corrects an earlier value in the same recording replaces that draft row. Other repeated mentions are flagged. Without rounds, the Host may keep multiple entries as separate Score changes. With rounds, the Host resolves repeats to one value for that current round score.
- Selected rows use the existing Score command and dispatch path, preserving score history, authorization, offline storage, and synchronization. If a row becomes invalid while review is open, it is not recorded and its error remains visible.
- Audio and transcript remain in memory through review and are discarded when review ends. They are not uploaded or retained. Model downloads require Wi-Fi and explicit opt-in, show progress and retry, persist for offline use, and disable anonymous download analytics.
- Host-confirmed nickname mappings are device-local metadata scoped to the Game session. They are not synced and are deleted with the local game data.
- The native inference runtime is included in development and production app builds. Expo Go selects a stub provider: a clearly labeled built-in sample transcript and rows use the same review interface, and closing the preview never writes scores. Real microphone and model inference are unavailable in Expo Go.
- Voice entry is unavailable on devices below the selected runtime's supported OS minimums (selected: iOS 17 and Android 13) and provides a clear status. Manual scoring remains available.
- After speech is detected, two seconds without detected speech ends capture; speech resuming during that interval resets the timer. If no speech is detected within ten seconds after the microphone becomes active, capture ends with the existing no-words-recognized message. Manual Stop and Cancel remain available, and capture waits for the final transcript before opening review.
- The on-device interpreter may map a clear speech-to-text name error to one current Player or Team, using the roster and remembered nicknames as context. If the match is ambiguous or unclear, the row remains unresolved for Host review. The recognized transcript stays visible, and no score is recorded before review.

## Testing Decisions

- Test the sample path in Expo Go: sample labeling, editable review rows, and no score writes.
- Test local inference fixtures for the three supplied phrasing patterns, sign direction, speech-to-text ambiguity, unknown names, aliases, correction phrases, repeated names, malformed model output, and integer validation.
- Verify that no row dispatches before Host confirmation, only selected valid rows dispatch, and row-level retry cannot duplicate an already-recorded change.
- Use the existing iOS and Android device acceptance workflow for microphone permission, recording interruption/cancel, Wi-Fi-only model download and retry, offline inference after download, native-build behavior, and unsupported-device messaging.

## Out of Scope

- Cloud speech recognition or cloud language-model inference.
- Languages other than English in v1.
- Voice control of tracker selection, round advancement, game settings, or game lifecycle.
- Persistent audio or transcript history.
- Syncing nickname mappings to other devices or participants.
- Automatically recording scores without Host review.
