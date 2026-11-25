# 01: Keep sign-in successful when post-sign-in sync fails

**What to build:** A person who enters a valid email sign-in code is shown as signed in as soon as authentication succeeds, even if guest-game merging or cloud restoration needs to retry. Authentication errors and follow-up sync errors are clearly distinguished.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

- [x] Successful OTP verification immediately updates the Account screen to the signed-in state without waiting for guest merging or cloud restoration.
- [x] A failure while merging guest data or restoring cloud data is presented as a separate, recoverable sync issue and does not make successful authentication look like an expired or rejected code.
- [x] A recoverable post-sign-in failure can be retried without asking the person to enter another OTP or signing them out.
- [x] An invalid or expired OTP leaves the person on code entry with a clear explanation and a way to request a fresh code; if a valid non-anonymous session already exists, the screen reflects that session.
