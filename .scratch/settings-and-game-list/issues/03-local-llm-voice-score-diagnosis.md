# 03: Diagnose local voice-score interpretation

**What to build:** Local score dictation no longer repeatedly fails with “The model returned unreadable score data. Try recording again.” Reproduce the local inference failure, identify the actual response/decoder mismatch, and fix the verified cause while retaining local processing and Host review before any score is recorded.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] A deterministic repro reaches the reported error before the fix and captures the response at the decoder boundary.
- [ ] The cause is established from actual local inference output.
- [ ] Representative dictation produces validated review rows after the fix.
- [ ] Malformed output still fails safely; model output never writes scores without Host confirmation.
- [ ] Temporary diagnostic logging is removed and audio/transcript remain local.

## Comments

Reproduced with the cached Qwen2.5-0.5B model and the app's vendored llama.cpp locally, using synthetic score transcripts. The default chat format generated all six sample scores and reached end-of-sequence after 136 tokens, but added an assistant marker before the JSON. The native chat parser rejected the output, leaving a raw field the app could not decode. At the older 256-token limit, a separate 14-score sample also cut off partway through the JSON.

With plain-content mode and the existing JSON schema, the six-score sample produced six valid signed rows after 66 tokens. Three four-score phrasing samples produced the expected values after mapping “went down by” before a number to “lost” in the model prompt. Score application still goes through Host review. No recordings, transcripts, or diagnostic logging were added to the app.
