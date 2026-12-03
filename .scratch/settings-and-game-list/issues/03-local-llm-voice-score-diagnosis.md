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

Reproduced in an isolated iOS Simulator build with the cached Qwen2.5-0.5B model and a synthetic transcript. The model generated all six named scores and finished after 133 tokens. It put a ChatML assistant marker before the complete score JSON, and the native parser returned no content field. A second 14-score sample in the vendored llama.cpp harness hit the historical 256-token limit partway through the JSON.

The decoder accepts the observed ChatML framing around a complete JSON value and still validates every row. It rejects incomplete and malformed data. “Went down by” before a number is passed as “lost” to the model to preserve its sign. Score application still goes through Host review. No recordings, transcripts, or diagnostic logging were added to the app.
