# 02: Make Edge Function errors actionable and self-clearing

**What to build:** When a game request to the Edge Function is rejected, the app explains the safe, actionable reason and recovers when the underlying operation succeeds. The currently recurring rejected requests can be identified and their reproducible cause addressed.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

- [x] The app reliably reads the Edge Function's structured error code and safe message when available, with a clear fallback for unexpected responses instead of exposing only the generic non-2xx message.
- [x] Safe diagnostics identify the rejected operation and its status/error code without recording access tokens, guest proofs, or request bodies.
- [ ] The recurring rejected game request is traced to its operation and cause; valid game flows complete successfully, and expected conflicts or permission rejections give the person an actionable outcome instead of blind repeated retries.
- [x] An app-wide error banner clears after the operation that caused it succeeds, without requiring an app restart; unrelated errors remain visible until their own recovery or resolution.

## Comments

- Implemented transport error parsing, safe operation/status/code diagnostics, typed fallbacks for authorization and conflict responses, and operation-scoped app-wide error clearing. Targeted tests and typecheck pass.
- The backup-path change points to `sync` as the recurring request, but this checkout does not include a rejected response or reproduction log to establish the exact server-side cause. Capture the diagnostic operation/status/code and safe server message during reproduction before marking that criterion complete.
- The handoff mentions an earlier post-login 409 investigation but provides no response details, reproduction steps, or root-cause conclusion, and repository history contains no captured rejected response. Keep the investigation criterion open and this ticket `ready-for-human` until a reproduction records the request operation, HTTP status/error code, safe server message, and steps that trigger it.
- A startup-time invocation was captured on 2026-11-25 at 03:10:37 UTC: `game-api` returned HTTP 409 with a 78-byte response. The associated function log contains only the runtime boot event. The invocation metadata omits the action and response body, so this confirms a function-level conflict response but not the rejected operation or cause. The next reproduction needs the client diagnostic's operation and code, plus the safe error message shown by the updated transport.
