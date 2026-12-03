import { createClient } from '@supabase/supabase-js';
import { GameError, operationSchema } from '../../../packages/domain/src/index.ts';
import { GameServer, SupabaseGameRepository } from '../../../packages/server/src/index.ts';
import { z } from 'zod';

const identifier = z.string().min(1).max(160);
const device = { deviceId: identifier, epoch: z.number().int().min(1).default(1) };
const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('invitation'),
    code: z.string().regex(/^[A-Z2-9]{6,12}$/),
  }),
  z.object({
    action: z.literal('join_status'),
    code: z.string().regex(/^[A-Z2-9]{6,12}$/),
    ...device,
  }),
  z.object({
    action: z.literal('publish'),
    gameId: identifier,
    setup: z.unknown(),
    operations: z.array(operationSchema).max(10000),
    share: z.boolean().default(true),
    ...device,
  }),
  z.object({ action: z.literal('fetch'), gameId: identifier }),
  z.object({ action: z.literal('delete'), gameId: identifier }),
  z.object({
    action: z.literal('delete_scoped'),
    gameId: identifier,
    lifecycle: z.enum(['active', 'confirmed']),
  }),
  z.object({
    action: z.literal('mutate'),
    gameId: identifier,
    operation: operationSchema,
    ...device,
  }),
  z.object({
    action: z.literal('join'),
    code: z.string().regex(/^[A-Z2-9]{6,12}$/),
    name: z.string().trim().min(1).max(80),
    role: z.enum(['player', 'spectator']),
    claimPlayerId: identifier.optional(),
    operationId: identifier,
    ...device,
  }),
  z.object({
    action: z.literal('sync'),
    gameId: identifier,
    baseRevision: z.number().int().min(0),
    operations: z.array(operationSchema).max(10000),
    ...device,
  }),
  z.object({
    action: z.literal('resolve'),
    gameId: identifier,
    decisions: z.record(z.string(), z.enum(['host', 'server'])),
    ...device,
  }),
  z.object({ action: z.literal('merge_guest'), guestToken: z.string().min(20).max(8192) }),
]);
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
};
const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return respond({ error: 'Use POST.' }, 405);
  try {
    const token = request.headers.get('Authorization')?.replace(/^Bearer /i, '');
    if (!token) return respond({ error: 'Sign in as a guest or account first.' }, 401);
    const client = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false } },
    );
    const {
      data: { user },
      error,
    } = await client.auth.getUser(token);
    if (error || !user) return respond({ error: 'Your sign-in has expired.' }, 401);
    const raw = await request.text();
    if (raw.length > 4_000_000) return respond({ error: 'Request is too large.' }, 413);
    const body = schema.parse(JSON.parse(raw));
    if (body.action === 'merge_guest') {
      const guest = await client.auth.getUser(body.guestToken);
      if (guest.error || !guest.data.user?.is_anonymous || user.is_anonymous)
        return respond({ error: 'A valid guest and signed-in account are required.' }, 403);
      const result = await client.rpc('merge_guest', {
        guest_id: guest.data.user.id,
        account_id: user.id,
      });
      if (result.error) throw result.error;
      return respond({ merged: true });
    }
    const actor = {
      identityId: user.id,
      isAnonymous: user.is_anonymous,
      deviceId: 'deviceId' in body ? body.deviceId : '',
      epoch: 'epoch' in body ? body.epoch : 1,
    };
    const server = new GameServer(new SupabaseGameRepository(client));
    switch (body.action) {
      case 'invitation':
        return respond(await server.invitation(body.code));
      case 'join_status':
        return respond(await server.joinStatus(body.code, actor));
      case 'publish':
        return respond(
          await server.publish(body.gameId, body.setup, body.operations, actor, body.share),
        );
      case 'fetch':
        return respond(await server.fetch(body.gameId, actor));
      case 'delete':
      case 'delete_scoped':
        await server.delete(
          body.gameId,
          actor,
          body.action === 'delete_scoped' ? body.lifecycle : undefined,
        );
        return respond({ deleted: true });
      case 'mutate':
        return respond(await server.mutate(body.gameId, body.operation, actor));
      case 'join':
        return respond(
          await server.join(
            body.code,
            body.name,
            body.role,
            actor,
            body.operationId,
            body.claimPlayerId,
          ),
        );
      case 'sync':
        return respond(await server.sync(body.gameId, body.baseRevision, body.operations, actor));
      case 'resolve':
        return respond(await server.resolve(body.gameId, body.decisions, actor));
    }
  } catch (error) {
    if (error instanceof z.ZodError)
      return respond({ error: 'Check the request fields.', details: error.issues }, 400);
    if (error instanceof GameError)
      return respond(
        { error: error.message, code: error.code, details: error.details },
        error.code === 'forbidden' ? 403 : 409,
      );
    if (error instanceof SyntaxError) return respond({ error: 'Send valid JSON.' }, 400);
    console.error(
      'game-api request failed',
      error instanceof Error ? error.message : 'database error',
    );
    return respond({ error: 'The game could not be updated. Try again.' }, 500);
  }
});
