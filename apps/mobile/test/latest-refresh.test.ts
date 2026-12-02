import { expect, it } from 'vitest';
import { createLatestRefresh } from '../src/latest-refresh';

it('ignores an older game refresh that finishes after the latest one', async () => {
  const refresh = createLatestRefresh();
  const values: string[] = [];
  let finishOlder!: (value: string) => void;
  let finishNewer!: (value: string) => void;
  const older = new Promise<string>((resolve) => {
    finishOlder = resolve;
  });
  const newer = new Promise<string>((resolve) => {
    finishNewer = resolve;
  });

  const olderRefresh = refresh(
    () => older,
    (value) => values.push(value),
  );
  const newerRefresh = refresh(
    () => newer,
    (value) => values.push(value),
  );
  finishNewer('latest settings');
  await newerRefresh;
  finishOlder('stale settings');
  await olderRefresh;

  expect(values).toEqual(['latest settings']);
});

it('suppresses errors from an older refresh after a newer one succeeds', async () => {
  const refresh = createLatestRefresh();
  let failOlder!: (error: Error) => void;
  const older = new Promise<string>((_, reject) => {
    failOlder = reject;
  });

  const olderRefresh = refresh(
    () => older,
    () => {},
  );
  await refresh(
    async () => 'latest settings',
    () => {},
  );
  failOlder(new Error('stale read failed'));

  await expect(olderRefresh).resolves.toBeUndefined();
});
