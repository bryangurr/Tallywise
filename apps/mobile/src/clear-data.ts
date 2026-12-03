import type { SupabaseClient } from '@supabase/supabase-js';
import type { GameSessions } from '@tallywise/client';
import type { Game } from '@tallywise/domain';

export const clearDataCategories = {
  ongoing: 'Ongoing games',
  past: 'Past games',
  players: 'Saved players',
  presets: 'Rule presets',
} as const;

export const clearDataLocations = {
  local: 'Local',
  server: 'Server',
  both: 'Both',
} as const;

export type ClearDataCategory = keyof typeof clearDataCategories;
export type ClearDataLocation = keyof typeof clearDataLocations;

async function accountGames(
  client: SupabaseClient,
  accountId: string,
  lifecycle: Game['lifecycle'],
) {
  const games: Pick<Game, 'id' | 'name'>[] = [];
  let lastId: string | undefined;
  for (;;) {
    const query = client
      .from('games')
      .select('id,name:state->>name')
      .eq('host_id', accountId)
      .eq('state->>lifecycle', lifecycle)
      .order('id')
      .limit(500);
    const { data, error } = await (lastId === undefined ? query : query.gt('id', lastId));
    if (error) throw new Error(error.message);
    if (!data?.length) return games;
    games.push(...data);
    lastId = data.at(-1)!.id;
  }
}

export function createClearData(
  client: SupabaseClient | null,
  sessions: GameSessions,
  clearCloudPresets: (accountId: string, location: ClearDataLocation) => Promise<void>,
  clearLocalPresets: (ownerId: string) => Promise<void>,
) {
  return async function clearData(
    categories: readonly ClearDataCategory[],
    location: ClearDataLocation,
    { online }: { online: boolean },
  ) {
    if (location === 'server' && categories.includes('players'))
      throw new Error('Saved players are stored only on this device.');

    const localOwnerId = sessions.actor.identityId;
    let accountId: string | undefined;
    if (location !== 'local') {
      if (!online) throw new Error('Connect to the internet to clear server data.');
      if (!client) throw new Error('Sign in to clear server data.');
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      const user = data.session?.user;
      if (!user || user.is_anonymous) throw new Error('Sign in to clear server data.');
      accountId = user.id;
    }

    const failures: string[] = [];
    for (const category of new Set(categories)) {
      const label = clearDataCategories[category];
      try {
        switch (category) {
          case 'ongoing':
          case 'past': {
            const lifecycle = category === 'ongoing' ? 'active' : 'confirmed';
            const games = accountId ? await accountGames(client!, accountId, lifecycle) : [];
            const rejected = accountId
              ? await sessions.deleteCloudGames(games, lifecycle, accountId, {
                  keepDeviceCopies: location === 'server',
                })
              : [];
            failures.push(
              ...rejected.map(({ gameName, message }) => `${label} · ${gameName}: ${message}`),
            );
            if (location !== 'server')
              await sessions.clearLocalGames(lifecycle, {
                excludeIds: rejected.map(({ gameId }) => gameId),
                ownerId: accountId ?? localOwnerId,
              });
            break;
          }
          case 'players':
            await sessions.clearSavedPlayers();
            break;
          case 'presets':
            if (accountId) await clearCloudPresets(accountId, location);
            else await clearLocalPresets(localOwnerId);
            break;
        }
      } catch (error) {
        failures.push(
          `${label}: ${error instanceof Error ? error.message : 'Could not clear data.'}`,
        );
      }
    }
    return failures;
  };
}
