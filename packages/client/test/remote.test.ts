import { describe, expect, it, vi } from 'vitest';
import { GameError } from '@tallywise/domain';
import { SupabaseTransport } from '../src/remote.ts';

function transportFor(
  status: number,
  payload: unknown,
  message = 'Edge Function returned a non-2xx status code',
) {
  return new SupabaseTransport({
    functions: {
      invoke: vi.fn().mockResolvedValue({
        data: null,
        error: {
          message,
          context: new Response(JSON.stringify(payload), {
            status,
            headers: { 'Content-Type': 'application/json' },
          }),
        },
      }),
    },
  } as never);
}

describe('SupabaseTransport error responses', () => {
  it('preserves the safe structured code and message', async () => {
    await expect(
      transportFor(403, {
        code: 'forbidden',
        error: 'Ask the host to restore your access.',
      }).request({
        action: 'mutate',
      }),
    ).rejects.toMatchObject({
      name: 'GameError',
      code: 'forbidden',
      message: 'Ask the host to restore your access.',
    });
  });

  it('uses an actionable fallback when the response is not structured', async () => {
    await expect(
      transportFor(409, { detail: 'opaque server payload' }).request({ action: 'sync' }),
    ).rejects.toThrow(
      'The game changed before this sync request finished. Refresh the game and try again.',
    );
  });

  it('turns an unstructured permission rejection into a typed, actionable error', async () => {
    await expect(
      transportFor(403, { error: 'Permission denied.' }).request({ action: 'delete' }),
    ).rejects.toMatchObject({
      name: 'GameError',
      code: 'forbidden',
      message: 'Permission denied.',
    });
  });

  it('reports operation, status, and code without logging the request body', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const body = { action: 'mutate', guestToken: 'secret-proof', accessToken: 'secret-token' };
    try {
      await expect(
        transportFor(403, { code: 'forbidden', error: 'Permission denied.' }).request(body),
      ).rejects.toBeInstanceOf(GameError);
      expect(warn).toHaveBeenCalledWith('Edge Function request rejected', {
        operation: 'mutate',
        status: 403,
        code: 'forbidden',
      });
      expect(JSON.stringify(warn.mock.calls)).not.toContain('secret-proof');
      expect(JSON.stringify(warn.mock.calls)).not.toContain('secret-token');
    } finally {
      warn.mockRestore();
    }
  });
});

it('does not send a queued Host deletion with a replacement Guest session', async () => {
  const invoke = vi.fn();
  const transport = new SupabaseTransport({
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: 'guest' }, access_token: 'guest-token' } },
        error: null,
      }),
    },
    functions: { invoke },
  } as never);
  await expect(
    transport.delete('game', { identityId: 'host', deviceId: 'phone', epoch: 1 }),
  ).rejects.toMatchObject({ code: 'unauthorized' });
  expect(invoke).not.toHaveBeenCalled();
});
