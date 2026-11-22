# 03: Improve Player setup and the Saved player picker

**What to build:** A Host can see the Players added to the current Game session, find existing Saved players with search and sorting, and create a Player who is saved for future games and added to the current setup.

**Blocked by:** None (can start immediately)

**Status:** complete

- [x] Remove the “Saved Players on this phone” section from setup.
- [x] Individual-player setup shows the Players added to this Game session and, when the list is empty, prompts the Host to tap **Add Player**.
- [x] The picker supports multi-select and lists Saved players with search and a sort button beside the search bar.
- [x] The sort menu offers **Most recently used** and **Alphabetical A–Z**; it defaults to Most recently used and remembers the Host's last choice on this phone.
- [x] Players with equal recent-use times are ordered alphabetically.
- [x] A Saved player's recent-use time updates only after a Game session is successfully created with that Player.
- [x] A bottom-right **Create player** button saves the new Player for future games and adds them to the current setup.

## Comments

- 2026-11-21: Implemented the setup roster and searchable multi-select Saved player picker, recent-use and alphabetical sorting, phone-local sort preference, and Create player flow. Successful game creation updates last-used times for its Saved players atomically with the game record. `npm test -- --run packages/client/test/storage.test.ts` passed (11 tests). Prettier check passed for changed files. Full `npm test` still has an unrelated existing player-removal expectation failure in `packages/domain/test/session.test.ts`; repo-wide `npm run format:check` flags the untouched `apps/mobile/src/GameScreen.tsx`; type checks encounter existing domain test UUID type errors and missing Expo packages in this worktree environment.
