import { describe, expect, it, vi } from 'vitest';
import { verifyThenSync } from '../src/sign-in-flow';
import {
  accountSyncFailed,
  accountVerificationFailed,
  accountVerificationSucceeded,
  type AccountSignInState,
} from '../src/account-sign-in';

describe('post-sign-in synchronization', () => {
  it('returns an authenticated identity before sync is started', async () => {
    let finishSync!: () => void;
    const sync = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishSync = resolve;
        }),
    );
    const result = await verifyThenSync(async () => ({ email: 'person@example.com' }), sync);

    expect(result.email).toBe('person@example.com');
    expect(sync).not.toHaveBeenCalled();
    const syncAttempt = result.sync();
    await Promise.resolve();
    expect(sync).toHaveBeenCalledOnce();
    let complete = false;
    void syncAttempt.then(() => {
      complete = true;
    });
    await Promise.resolve();
    expect(complete).toBe(false);
    finishSync();
    await syncAttempt;
    expect(complete).toBe(true);
  });

  it('keeps authentication failures separate and does not start sync', async () => {
    const sync = vi.fn();
    await expect(
      verifyThenSync(async () => Promise.reject(new Error('Invalid OTP')), sync),
    ).rejects.toThrow('Invalid OTP');
    expect(sync).not.toHaveBeenCalled();
  });
});

describe('Account screen sign-in behavior', () => {
  const codeEntry: AccountSignInState = {
    signedIn: null,
    enteringCode: true,
    authError: null,
    syncError: null,
    syncPending: false,
  };

  it('shows signed-in state immediately after successful authentication', () => {
    expect(accountVerificationSucceeded(codeEntry, 'person@example.com')).toEqual({
      signedIn: 'person@example.com',
      enteringCode: false,
      authError: null,
      syncError: null,
      syncPending: true,
    });
  });

  it('shows a retryable sync issue while retaining the signed-in identity', () => {
    const signedIn = accountVerificationSucceeded(codeEntry, 'person@example.com');
    expect(accountSyncFailed(signedIn, 'Cloud is unavailable')).toEqual({
      ...signedIn,
      syncPending: false,
      syncError: 'Cloud is unavailable',
    });
  });

  it('keeps invalid codes on code entry and reflects an existing account session', () => {
    expect(accountVerificationFailed(codeEntry, 'Invalid or expired code', null)).toEqual({
      ...codeEntry,
      authError: 'Invalid or expired code',
    });
    expect(
      accountVerificationFailed(codeEntry, 'Invalid or expired code', 'person@example.com'),
    ).toEqual({
      signedIn: 'person@example.com',
      enteringCode: false,
      authError: null,
      syncError: null,
      syncPending: false,
    });
  });
});
