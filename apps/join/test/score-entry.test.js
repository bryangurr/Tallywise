// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createGame, applyOperation } from '@tallywise/domain';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'guest' } } } }) },
    functions: { invoke },
  }),
}));
let game;
const host = { identityId: 'host', deviceId: 'phone', epoch: 1 };
function act(actor, command) {
  game = applyOperation(game, actor, {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    command,
  });
}
const guest = { identityId: 'guest', deviceId: 'browser', epoch: 1 };
beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-key');
  window.history.replaceState({}, '', '/?code=ABC234');
  document.head.innerHTML = '<meta name="theme-color">';
  document.body.innerHTML = '<main id="app"></main>';
  game = createGame(
    {
      players: ['Ada', 'Lin'],
      trackers: [
        { name: 'Points', startingValue: 0 },
        { name: 'Bonus', startingValue: 0 },
      ],
      settings: { scoringMode: 'approval_required', rounds: 'open_ended' },
    },
    host,
    'test',
  );
  act(host, { type: 'share', code: 'ABC234' });
  act(guest, {
    type: 'join',
    code: 'ABC234',
    role: 'player',
    name: 'Ada',
    claimPlayerId: game.players[0].id,
  });
  invoke.mockImplementation(async (_name, { body }) => {
    if (body.action === 'invitation') return { data: { name: game.name }, error: null };
    if (body.action === 'join_status')
      return { data: { status: 'joined', game: structuredClone(game) }, error: null };
    if (body.action === 'mutate') {
      act(guest, body.operation.command);
      return { data: structuredClone(game), error: null };
    }
    throw new Error(`Unexpected action ${body.action}`);
  });
  await import('../main.js');
  await vi.advanceTimersByTimeAsync(0);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
function inputScore(value) {
  const input = document.querySelector('.score-form input');
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return input;
}
function submit() {
  document
    .querySelector('.score-form')
    .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}
it('keeps the live score field, negative draft, cursor, and focus while totals update', async () => {
  const input = inputScore('-123');
  input.focus();
  input.setSelectionRange(2, 3);
  act(host, {
    type: 'score',
    subjectId: game.players[1].id,
    trackerId: game.settings.primaryTrackerId,
    value: 8,
  });
  await vi.advanceTimersByTimeAsync(5000);
  expect(document.querySelector('.score-form input')).toBe(input);
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe('-123');
  expect([input.selectionStart, input.selectionEnd]).toEqual([2, 3]);
  expect(document.querySelector('[data-sign]').textContent).toBe('− Negative');
  expect(document.querySelector('#app').textContent).toContain('8');
});

it('keeps sign-toggle and quick-adjustment drafts through polling and submits in the current round', async () => {
  const input = inputScore('5');
  document.querySelector('[data-sign]').click();
  await vi.advanceTimersByTimeAsync(5000);
  expect(input.value).toBe('-5');
  document.querySelector('[data-adjust="-1"]').click();
  act(host, { type: 'advance', fillMissing: true });
  await vi.advanceTimersByTimeAsync(5000);
  expect(input.value).toBe('-6');
  submit();
  await vi.advanceTimersByTimeAsync(0);
  expect(game.scores.at(-1)).toMatchObject({ value: -6, round: 2, status: 'pending' });
  expect(input.value).toBe('');
});

it('preserves a failed submission for retry and clears it after success', async () => {
  const input = inputScore('7');
  invoke.mockImplementationOnce(async () => ({ error: { message: 'Try again' }, data: null }));
  submit();
  await vi.advanceTimersByTimeAsync(0);
  expect(input.value).toBe('7');
  expect(document.querySelector('[role="alert"]').textContent).toBe('Try again');
  submit();
  await vi.advanceTimersByTimeAsync(0);
  expect(input.value).toBe('');
  expect(game.scores.at(-1)).toMatchObject({ value: 7, status: 'pending' });
});

it('keeps a newer draft typed while the previous value is being submitted', async () => {
  const input = inputScore('5');
  let finish;
  invoke.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  submit();
  inputScore('9');
  finish({ data: structuredClone(game), error: null });
  await vi.advanceTimersByTimeAsync(0);
  expect(input.value).toBe('9');
});

it('keeps the draft when the primary tracker changes and submits to the new tracker', async () => {
  const input = inputScore('4');
  const trackerId = game.trackers[1].id;
  act(host, { type: 'settings', patch: { primaryTrackerId: trackerId } });
  await vi.advanceTimersByTimeAsync(5000);
  expect(input.value).toBe('4');
  submit();
  await vi.advanceTimersByTimeAsync(0);
  expect(game.scores.at(-1)).toMatchObject({ trackerId, value: 4 });
});

it('submits to the current primary tracker before the next status refresh', async () => {
  inputScore('7');
  const previousTrackerId = game.settings.primaryTrackerId;
  const trackerId = game.trackers[1].id;
  act(host, { type: 'settings', patch: { primaryTrackerId: trackerId } });
  submit();
  await vi.advanceTimersByTimeAsync(0);
  const { command } = invoke.mock.lastCall[1].body.operation;
  expect(command).toMatchObject({ trackerId: previousTrackerId, usePrimaryTracker: true });
  expect(game.scores.at(-1)).toMatchObject({ trackerId, value: 7 });
});

it('keeps the focused draft while scoring is temporarily paused', async () => {
  const input = inputScore('-42');
  input.focus();
  act(host, { type: 'pause', paused: true });
  await vi.advanceTimersByTimeAsync(5000);
  expect(document.querySelector('.score-form button[type="submit"]').disabled).toBe(true);
  expect(document.activeElement).toBe(input);
  submit();
  expect(game.scores).toHaveLength(0);

  act(host, { type: 'pause', paused: false });
  await vi.advanceTimersByTimeAsync(5000);
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe('-42');
  submit();
  await vi.advanceTimersByTimeAsync(0);
  expect(game.scores.at(-1)).toMatchObject({ value: -42, status: 'pending' });
});

it('keeps focus on the next draft when an earlier pending score is resolved', async () => {
  inputScore('5');
  submit();
  await vi.advanceTimersByTimeAsync(0);
  const pendingId = game.scores.at(-1).id;
  const input = inputScore('9');
  input.focus();
  act(host, { type: 'review', scoreId: pendingId, approve: true });
  await vi.advanceTimersByTimeAsync(5000);
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe('9');
});
