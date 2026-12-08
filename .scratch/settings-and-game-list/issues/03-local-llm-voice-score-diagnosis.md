# 03: Diagnose local voice-score interpretation

**What to build:** Local score dictation no longer repeatedly fails with “The model returned unreadable score data. Try recording again.” Reproduce the local inference failure, identify the actual response/decoder mismatch, and fix the verified cause while retaining local processing and Host review before any score is recorded.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] A deterministic repro reaches the reported error before the fix and captures the response at the decoder boundary.
- [ ] The cause is established from actual local inference output.
- [ ] Representative dictation produces validated review rows after the fix.
- [ ] Malformed output still fails safely; model output never writes scores without Host confirmation.
- [ ] Temporary diagnostic logging is removed and audio/transcript remain local.
