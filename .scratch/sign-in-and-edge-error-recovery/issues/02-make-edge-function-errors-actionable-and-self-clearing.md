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
- 2026-11-24: Reproduced the exact misleading connection message through the installed Expo `FetchResponse` and real Supabase invocation path. Expo replaces `fetch` but retains a different global `Response` constructor, so the transport's `instanceof Response` check discarded HTTP status, safe server messages, and typed error codes. The transport now recognizes the response interface; the native regression failed before the fix and passes afterward. This restores typed recovery paths as well as diagnostics, but does not establish which server rejection originally triggered the phone's banner.
- 2026-11-24: With explicit permission, inspected a temporary copy of the connected iPhone's game database. All 18 records had empty outboxes, matching local/base settings, and no persisted sync errors. The user subsequently reported the startup banner had disappeared. Added a Retry sync action to the app-wide account-recovery banner and retry on foreground after failed startup recovery, with coalesced overlapping retries and suppression of stale completion callbacks. Typecheck and all 105 tests pass. No new phone build was installed; device acceptance and capture of any recurring server rejection remain outstanding.
