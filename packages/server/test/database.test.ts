import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createGame } from '@tallywise/domain';

const db = new PGlite();
const host = '11111111-1111-4111-8111-111111111111';
const outsider = '22222222-2222-4222-8222-222222222222';
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY); INSERT INTO auth.users VALUES ('${host}'), ('${outsider}');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
    CREATE PUBLICATION supabase_realtime;`);
  await db.exec(
    await readFile(
      new URL('../../../supabase/migrations/202611120001_initial.sql', import.meta.url),
      'utf8',
    ),
  );
}, 30000);
afterAll(async () => {
  await db.close();
});

it('atomically saves history, rejects stale commits, and denies direct client writes and unauthorized reads', async () => {
  const game = createGame({}, { identityId: host, deviceId: 'phone', epoch: 1 }, 'sql-game');
  await db.exec('SET ROLE service_role');
  const first = await db.query<{ saved: boolean }>(
    'SELECT public.commit_game($1::jsonb, -1) AS saved',
    [JSON.stringify(game)],
  );
  expect(first.rows[0]?.saved).toBe(true);
  const duplicate = await db.query<{ saved: boolean }>(
    'SELECT public.commit_game($1::jsonb, -1) AS saved',
    [JSON.stringify(game)],
  );
  expect(duplicate.rows[0]?.saved).toBe(false);
  await db.exec(`RESET ROLE; SET ROLE authenticated; SET request.jwt.claim.sub = '${outsider}'`);
  expect((await db.query('SELECT id FROM public.games')).rows).toEqual([]);
  await expect(db.query('UPDATE public.games SET revision = 999')).rejects.toThrow(
    /permission denied/,
  );
  await expect(
    db.query('SELECT public.commit_game($1::jsonb, 0)', [JSON.stringify({ ...game, revision: 1 })]),
  ).rejects.toThrow(/permission denied/);
  await db.exec(`SET request.jwt.claim.sub = '${host}'`);
  expect((await db.query('SELECT id FROM public.games')).rows).toEqual([{ id: 'sql-game' }]);
  await db.exec('RESET ROLE');
});

it('merges guest ownership and sync bases into an account without replacing its existing library', async () => {
  await db.exec('RESET ROLE');
  const guestGame = createGame({}, { identityId: host, deviceId: 'phone', epoch: 1 }, 'guest-game');
  const accountGame = createGame(
    {},
    { identityId: outsider, deviceId: 'tablet', epoch: 1 },
    'account-game',
  );
  await db.exec('SET ROLE service_role');
  await db.query('SELECT public.commit_game($1::jsonb, -1)', [JSON.stringify(guestGame)]);
  await db.query('SELECT public.commit_game($1::jsonb, -1)', [JSON.stringify(accountGame)]);
  await db.query('SELECT public.merge_guest($1::uuid, $2::uuid)', [host, outsider]);
  await db.query('SELECT public.merge_guest($1::uuid, $2::uuid)', [host, outsider]);
  const bases = await db.query<{ host: string }>(
    "SELECT state->>'hostId' AS host FROM public.game_revisions WHERE game_id = 'guest-game' AND revision = 0",
  );
  expect(bases.rows[0]?.host).toBe(outsider);
  await db.exec(`RESET ROLE; SET ROLE authenticated; SET request.jwt.claim.sub = '${outsider}'`);
  const games = await db.query<{ id: string }>('SELECT id FROM public.games ORDER BY id');
  expect(games.rows.map((game) => game.id)).toEqual(['account-game', 'guest-game', 'sql-game']);
  await db.exec('RESET ROLE');
});

it('keeps newer account presets when an older device synchronizes and isolates private presets', async () => {
  await db.exec(`RESET ROLE; SET ROLE authenticated; SET request.jwt.claim.sub = '${outsider}'`);
  const save = async (name: string, at: string) =>
    db.query<{ preset: { name: string } }>(
      'SELECT public.save_preset($1, $2, $3::jsonb, $4::timestamptz) AS preset',
      ['private-preset', name, '{}', at],
    );
  await save('New setup', '2026-11-12T20:00:00Z');
  const stale = await save('Old setup', '2026-11-12T19:00:00Z');
  expect(stale.rows[0]?.preset.name).toBe('New setup');
  await db.exec(`SET request.jwt.claim.sub = '${host}'`);
  expect((await db.query('SELECT id FROM public.presets')).rows).toEqual([]);
  await expect(save('Unauthorized edit', '2026-11-12T21:00:00Z')).rejects.toThrow();
  await db.exec('RESET ROLE');
});

it('cascades permanent game deletion through server-side game data', async () => {
  await db.exec('RESET ROLE; SET ROLE service_role');
  const game = createGame(
    {},
    { identityId: host, deviceId: 'delete-phone', epoch: 1 },
    'delete-cascade',
  );
  await db.query('SELECT public.commit_game($1::jsonb, -1)', [JSON.stringify(game)]);
  await db.query('INSERT INTO public.game_presence(game_id) VALUES ($1)', [game.id]);
  await db.query('INSERT INTO public.sync_plans(game_id, plan) VALUES ($1, $2::jsonb)', [
    game.id,
    JSON.stringify({ conflicts: [] }),
  ]);

  await db.query('DELETE FROM public.games WHERE id = $1 AND host_id = $2', [game.id, host]);

  for (const table of ['games', 'game_members', 'game_revisions', 'sync_plans', 'game_presence']) {
    const remaining = await db.query<{ count: number }>(
      `SELECT count(*)::integer AS count FROM public.${table} WHERE ${table === 'games' ? 'id' : 'game_id'} = $1`,
      [game.id],
    );
    expect(remaining.rows[0]?.count, table).toBe(0);
  }
  await db.exec('RESET ROLE');
});

it('records a heartbeat only for the account and installation at the current editor epoch', async () => {
  const current = createGame(
    {},
    { identityId: host, deviceId: 'current-phone', epoch: 3 },
    'restored-editor',
  );
  await db.exec('RESET ROLE; SET ROLE service_role');
  await db.query('SELECT public.commit_game($1::jsonb, -1)', [JSON.stringify(current)]);
  await db.exec(`RESET ROLE; SET ROLE authenticated; SET request.jwt.claim.sub = '${host}'`);
  try {
    const heartbeat = (deviceId: string, epoch: number) =>
      db.query('SELECT public.host_heartbeat($1, $2, $3)', [current.id, deviceId, epoch]);
    await expect(heartbeat('current-phone', 2)).rejects.toThrow('Not the active host editor');
    await expect(heartbeat('other-tablet', 3)).rejects.toThrow('Not the active host editor');
    expect(
      (
        await db.query('SELECT last_seen FROM public.game_presence WHERE game_id = $1', [
          current.id,
        ])
      ).rows,
    ).toEqual([]);

    await heartbeat('current-phone', 3);
    expect(
      (
        await db.query('SELECT last_seen FROM public.game_presence WHERE game_id = $1', [
          current.id,
        ])
      ).rows,
    ).toHaveLength(1);
  } finally {
    await db.exec('RESET ROLE');
  }
});
