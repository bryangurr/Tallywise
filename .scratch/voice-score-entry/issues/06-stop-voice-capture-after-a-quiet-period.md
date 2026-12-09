# 06: Stop voice capture after a quiet period

**What to build:** The Host can dictate scores without manually stopping each recording: capture ends after a brief pause in speech, finalizes the transcript, and opens the existing review flow. Manual Stop and Cancel remain available.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] After detected speech ends, two seconds without detected speech stops recognition; speech resuming during the interval cancels and resets the quiet timer.
- [ ] If no speech is detected within ten seconds after the microphone becomes active, capture stops and shows the existing no-words-recognized message instead of opening an empty review.
- [ ] Automatic stopping waits for the final transcript and opens review when recognized words are available.
- [ ] Manual Stop and Cancel continue to work, and duplicate end events or timer races do not open review more than once.
- [ ] Scores are still recorded only through the existing Host review and confirmation flow.
