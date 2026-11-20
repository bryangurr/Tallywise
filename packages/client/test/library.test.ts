import { describe, expect, it } from 'vitest';
import type { SavedGame } from '../src/sessions.ts';
import { deriveLibraryView } from '../src/library.ts';

function savedGame(
  id: string,
  options: {
    lastActivityAt?: string;
    createdAt?: string;
    lifecycle?: 'active' | 'confirmed';
    paused?: boolean;
    reconciling?: boolean;
  } = {},
): SavedGame {
  return {
    game: {
      id,
      lifecycle: options.lifecycle ?? 'active',
      paused: options.paused ?? false,
      reconciling: options.reconciling ?? false,
    } as SavedGame['game'],
    base: {} as SavedGame['base'],
    setup: {} as SavedGame['setup'],
    queue: [],
    ownerId: 'host',
    syncError: null,
    createdAt: options.createdAt,
    lastActivityAt: options.lastActivityAt,
  };
}

describe('My games library view', () => {
  it('shows loading until the saved games have loaded, then distinguishes empty from populated', () => {
    expect(deriveLibraryView([], true).state).toBe('loading');
    expect(deriveLibraryView([], false).state).toBe('empty');
    expect(deriveLibraryView([savedGame('one')], false).state).toBe('games');
  });

  it('orders ongoing games by latest activity, falling back to creation time', () => {
    const view = deriveLibraryView(
      [
        savedGame('untouched-new', { createdAt: '2026-01-03T00:00:00.000Z' }),
        savedGame('recent', {
          createdAt: '2026-01-01T00:00:00.000Z',
          lastActivityAt: '2026-01-04T00:00:00.000Z',
        }),
        savedGame('untouched-old', { createdAt: '2026-01-02T00:00:00.000Z' }),
      ],
      false,
    );

    expect(view.ongoing.map(({ game }) => game.id)).toEqual([
      'recent',
      'untouched-new',
      'untouched-old',
    ]);
  });

  it('keeps paused and offline-review games ongoing and limits the home list to three', () => {
    const games = [
      savedGame('old', { createdAt: '2026-01-01T00:00:00.000Z' }),
      savedGame('review', {
        createdAt: '2026-01-02T00:00:00.000Z',
        paused: true,
        reconciling: true,
      }),
      savedGame('newest', { createdAt: '2026-01-04T00:00:00.000Z' }),
      savedGame('middle', { createdAt: '2026-01-03T00:00:00.000Z' }),
      savedGame('finished', {
        createdAt: '2026-01-05T00:00:00.000Z',
        lifecycle: 'confirmed',
      }),
    ];
    const view = deriveLibraryView(games, false);

    expect(view.ongoing.map(({ game }) => game.id)).toEqual(['newest', 'middle', 'review', 'old']);
    expect(view.homeOngoing.map(({ game }) => game.id)).toEqual(['newest', 'middle', 'review']);
    expect(view.hasMoreOngoing).toBe(true);
    expect(view.past.map(({ game }) => game.id)).toEqual(['finished']);
  });
});
