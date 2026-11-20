import type { Game } from '@tallywise/domain';
import type { SavedGame } from './sessions.ts';

export type LibraryViewState = 'loading' | 'empty' | 'games';

export interface LibraryView {
  state: LibraryViewState;
  ongoing: SavedGame[];
  homeOngoing: SavedGame[];
  past: SavedGame[];
  hasMoreOngoing: boolean;
}

const HOME_ONGOING_LIMIT = 3;

export function deriveLibraryView(
  records: SavedGame[],
  loading: boolean,
  limit = HOME_ONGOING_LIMIT,
): LibraryView {
  const ongoing = records
    .filter(({ game }) => game.lifecycle !== 'confirmed')
    .sort((left, right) => activityTime(right) - activityTime(left));
  const past = records
    .filter(({ game }) => game.lifecycle === 'confirmed')
    .sort((left, right) => activityTime(right) - activityTime(left));
  return {
    state: loading ? 'loading' : ongoing.length ? 'games' : 'empty',
    ongoing,
    homeOngoing: ongoing.slice(0, limit),
    past,
    hasMoreOngoing: ongoing.length > limit,
  };
}

function activityTime(record: SavedGame) {
  return parseTimestamp(record.lastActivityAt ?? record.createdAt) ?? 0;
}

function parseTimestamp(value: string | undefined) {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function latestGameActivity(game: Game) {
  const timestamps = [
    ...game.events.map(({ at }) => at),
    ...game.scores.map(({ at }) => at),
    ...game.confirmations.map(({ at }) => at),
  ]
    .map((value) => Date.parse(value))
    .filter(Number.isFinite);
  return timestamps.length ? new Date(Math.max(...timestamps)).toISOString() : undefined;
}

export function earliestGameActivity(game: Game) {
  const timestamps = [
    ...game.events.map(({ at }) => at),
    ...game.scores.map(({ at }) => at),
    ...game.confirmations.map(({ at }) => at),
  ]
    .map((value) => Date.parse(value))
    .filter(Number.isFinite);
  return timestamps.length ? new Date(Math.min(...timestamps)).toISOString() : undefined;
}
