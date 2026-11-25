# Sign-in and Edge Function error recovery

Keep account authentication distinct from follow-up synchronization, and make rejected game requests understandable and recoverable.

## Expected behavior

- A valid email sign-in code signs the person in as soon as authentication succeeds. Guest-game merging and cloud restoration may retry without undoing sign-in or requiring another code. Invalid or expired codes remain a clear authentication error; existing valid sessions remain reflected in the Account screen.
- Failures in guest merging or cloud restoration are shown as separate, recoverable sync issues. A person can retry them without signing out.
- When an Edge Function request is rejected, show its safe structured reason when available and a clear fallback otherwise. Safe diagnostics identify the operation and status or error code without recording access tokens, guest proofs, or request bodies.
- Clear an app-wide error when its own operation succeeds, while keeping unrelated errors visible. Expected conflicts and permission rejections should lead to an actionable outcome rather than blind repeated retries.
- Identify the recurring rejected game request and establish its reproducible cause before considering that investigation complete.
