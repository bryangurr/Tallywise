# Add browser participation to game invitations

Status: complete
Depends on: 01-expo-sdk-58.md, 05-signed-in-shared-hosting.md

## Scope

Implement stories 87–95 and 102 in `.scratch/game-experience-refresh/spec.md`. Replace the static invitation landing page with game-name resolution, app/browser choices, and a browser participant flow supporting player/spectator joining, approval states, Score/History/leaderboard, allowed name changes, and permitted score submission. Use the existing server-backed join/score/review behavior and preserve the shared policies. Room creation and host administration remain app-only.

## Acceptance criteria

- Invitation codes work in the app and browser. Invalid or expired codes show an unavailable state without join actions.
- Browser players can join anonymously as a Player or Spectator, including Open, Approval required, and Closed policies, and see waiting/rejected/retry outcomes.
- Browser score and name actions obey existing server permissions; host-only, direct, and approval-required scoring outcomes match the app and server behavior.
- Browser guest scores are covered by focused client/API integration checks; Vite production build succeeds.

## Comments

- Implementation and final review fixes completed in commit `ef1c7be` (shared-game sign-in continuation, header visibility, timestamp collection, and glossary terminology).
