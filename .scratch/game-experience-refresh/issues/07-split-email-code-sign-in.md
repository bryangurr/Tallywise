# 07: Split email-code sign-in into address and code screens

**What to build:** Separate mobile Account sign-in into an email step and a code step, with a clear return path to change the address and a per-address resend cooldown enforced by Supabase Auth.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

- [x] The first screen asks for an email and advances to code entry only after the sign-in code request succeeds; request errors remain visible on the email screen.
- [x] The code screen identifies the destination email and offers code verification and resend.
- [x] A visible Change email action and device back navigation return to the prefilled email screen.
- [x] Submitting a changed address requests a fresh code; the old code is cleared, and the screen advances only after the new request succeeds.
- [x] A rejected or expired code leaves the person on the code screen with an error and the ability to retry or resend.
- [x] Resend is limited to one successful email per destination address every 60 seconds. The app shows a countdown and enables resend when the cooldown ends; submitting to a different address uses that address's own cooldown.
- [ ] Supabase Auth enforces the 60-second per-address limit across devices and app restarts, and the configured email sender supports that product limit. Any additional provider rejection is explained clearly.
- [x] Successful sign-in continues the existing account merge and restore behavior.

## Comments

- 2026-11-24: Split email and code entry, added a persisted per-address resend countdown and change-email/back flow, and set the local Supabase Auth email frequency to 60 seconds. Focused cooldown tests (3) and TypeScript checks passed. Hosted Auth settings and SMTP sender capacity require human deployment verification; see `docs/deployment.md`.
