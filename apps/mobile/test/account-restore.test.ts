import { expect, it, vi } from 'vitest';
import { createAccountRestore } from '../src/account-restore';
import { latestAppError, updateAppErrors } from '../src/app-errors';

it('clears a startup sync banner after a retry succeeds and preserves unrelated errors', async () => {
  let errors = updateAppErrors([], 'pending-deletions', 'A deletion needs attention.');
  const sync = vi
    .fn<() => Promise<void>>()
    .mockRejectedValueOnce(new Error('The sync request could not be completed.'))
    .mockResolvedValue(undefined);
  const restore = createAccountRestore(
    sync,
    () => {
      errors = updateAppErrors(errors, 'account-restore', null);
    },
    (error) => {
      errors = updateAppErrors(errors, 'account-restore', (error as Error).message);
    },
  );

  await restore.run();
  expect(latestAppError(errors)).toBe('The sync request could not be completed.');
  await restore.run();
  expect(latestAppError(errors)).toBe('A deletion needs attention.');
  expect(sync).toHaveBeenCalledTimes(2);
});

it('shares one restore when foreground and manual retries overlap', async () => {
  let complete!: () => void;
  const sync = vi.fn(() => new Promise<void>((resolve) => (complete = resolve)));
  const recovered = vi.fn();
  const restore = createAccountRestore(sync, recovered, vi.fn());

  const foreground = restore.run();
  const manual = restore.run();
  await Promise.resolve();
  expect(sync).toHaveBeenCalledOnce();
  complete();
  await Promise.all([foreground, manual]);
  expect(recovered).toHaveBeenCalledOnce();
});

it('ignores a late failure from a restore stopped after the connection changes', async () => {
  let fail!: (error: Error) => void;
  const rejected = vi.fn();
  const recovered = vi.fn();
  const restore = createAccountRestore(
    () => new Promise<void>((_, reject) => (fail = reject)),
    recovered,
    rejected,
  );
  const pending = restore.run();
  await Promise.resolve();
  restore.stop();
  fail(new Error('Old connection failed'));
  await pending;
  expect(rejected).not.toHaveBeenCalled();
  await restore.run();
  expect(recovered).not.toHaveBeenCalled();
});
