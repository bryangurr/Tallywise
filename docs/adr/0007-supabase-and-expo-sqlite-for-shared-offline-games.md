# Supabase and Expo SQLite for shared offline games

Use Supabase Postgres, Auth, and Realtime for shared games and account data, with server-checked mutations and row-level security for permissions. Use Expo SQLite for local games, shared-game state, and a durable queue of uniquely identified host operations; the app handles offline replay and reconciliation. This places shared authorization on the server while allowing the host to continue and finish a game offline across app restarts.
