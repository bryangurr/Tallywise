import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;
assert(
  url && key,
  'Set SUPABASE_URL and SUPABASE_ANON_KEY in .env. Start Supabase and serve game-api first.',
);
const makeClient = () =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const host = makeClient();
const outsider = makeClient();
for (const client of [host, outsider]) {
  const result = await client.auth.signInAnonymously();
  assert.ifError(result.error);
}
async function call(client, body) {
  const { data, error } = await client.functions.invoke('game-api', { body });
  if (error) {
    const payload = error.context instanceof Response ? await error.context.json() : null;
    throw new Error(payload?.error ?? error.message);
  }
  return data;
}
const gameId = crypto.randomUUID();
const deviceId = crypto.randomUUID();
const game = await call(host, {
  action: 'publish',
  gameId,
  setup: { name: 'Backend integration check' },
  operations: [],
  deviceId,
});
await assert.rejects(() => call(outsider, { action: 'fetch', gameId }), /not a member/);
const denied = await outsider.from('games').select('state').eq('id', gameId);
assert.ifError(denied.error);
assert.deepEqual(denied.data, []);
const write = await host.from('games').update({ revision: 999 }).eq('id', gameId);
assert(write.error, 'RLS/grants must deny direct writes even for the host');
const operation = {
  id: crypto.randomUUID(),
  at: new Date().toISOString(),
  command: {
    type: 'score',
    subjectId: game.players[0].id,
    trackerId: game.settings.primaryTrackerId,
    value: 7,
  },
};
const first = await call(host, { action: 'mutate', gameId, operation, deviceId, epoch: 1 });
const replay = await call(host, { action: 'mutate', gameId, operation, deviceId, epoch: 1 });
assert.equal(first.scores.length, 1);
assert.equal(replay.scores.length, 1);
const joined = await call(outsider, {
  action: 'join',
  code: game.invitation,
  name: 'Watcher',
  role: 'spectator',
  deviceId: 'watcher',
  operationId: crypto.randomUUID(),
});
assert.equal(joined.game.members.at(-1).role, 'spectator');
await assert.rejects(() =>
  call(outsider, {
    action: 'mutate',
    gameId,
    operation: { ...operation, id: crypto.randomUUID() },
    deviceId: 'watcher',
    epoch: 1,
  }),
);
console.log(
  'Passed: authenticated Edge API, RLS isolation, direct-write denial, exactly-once score replay, and spectator permissions.',
);
