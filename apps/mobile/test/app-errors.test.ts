import { describe, expect, it } from 'vitest';
import { latestAppError, updateAppErrors } from '../src/app-errors.ts';

describe('app-wide operation errors', () => {
  it('clears a recovered operation and keeps unrelated errors visible', () => {
    let errors = updateAppErrors([], 'pending-deletions', 'Could not delete the game.');
    errors = updateAppErrors(errors, 'account-restore', 'Could not restore the account.');

    errors = updateAppErrors(errors, 'pending-deletions', null);

    expect(latestAppError(errors)).toBe('Could not restore the account.');
  });

  it('shows the most recently raised error and restores the earlier one when resolved', () => {
    let errors = updateAppErrors([], 'runtime', 'Storage could not open.');
    errors = updateAppErrors(errors, 'account-restore', 'Account recovery failed.');

    expect(latestAppError(errors)).toBe('Account recovery failed.');
    errors = updateAppErrors(errors, 'account-restore', null);
    expect(latestAppError(errors)).toBe('Storage could not open.');
  });

  it('clears a failed account restore after Account screen sync succeeds', () => {
    let errors = updateAppErrors([], 'account-restore', 'Guest game merge failed.');
    errors = updateAppErrors(errors, 'pending-deletions', 'Could not delete the game.');

    errors = updateAppErrors(errors, 'account-restore', null);

    expect(latestAppError(errors)).toBe('Could not delete the game.');
  });
});
