import { z } from 'zod';

const id = z.string().min(1).max(160);
const name = z.string().trim().min(1).max(80);
const gameName = z.string().trim().max(80);
const integer = z.number().int().min(-1_000_000_000).max(1_000_000_000);
export const scoreCardColorSchema = z.enum([
  'coral',
  'orange',
  'gold',
  'mint',
  'teal',
  'sky',
  'blue',
  'lavender',
  'plum',
  'rose',
]);
export type ScoreCardColor = z.infer<typeof scoreCardColorSchema>;
export const settingsSchema = z.object({
  gameType: z.enum(['individual', 'team']).default('individual'),
  scoringFormat: z.enum(['score', 'life']).default('score'),
  primaryTrackerId: id,
  winRule: z.enum(['high_score', 'low_score', 'target', 'last_standing']).default('high_score'),
  target: integer.default(100),
  targetMode: z.enum(['first_to_target', 'highest_score']).default('first_to_target'),
  threshold: integer.default(0),
  allowRestoration: z.boolean().default(true),
  rounds: z.enum(['none', 'open_ended', 'fixed']).default('none'),
  plannedRounds: z.number().int().min(1).max(999).default(5),
  joinPolicy: z.enum(['open', 'approval_required', 'closed']).default('open'),
  scoringMode: z.enum(['host_only', 'direct', 'approval_required']).default('host_only'),
  allowOlderEdits: z.boolean().default(false),
  allowSelfNaming: z.boolean().default(false),
});
export type Settings = z.infer<typeof settingsSchema>;
type SettingsPatch = Partial<Omit<Settings, 'gameType' | 'rounds'>>;
const settingsPatchShape = Object.fromEntries(
  Object.entries(settingsSchema.omit({ gameType: true, rounds: true }).shape).map(
    ([field, schema]) => [
      field,
      (schema instanceof z.ZodDefault ? schema.unwrap() : schema).optional(),
    ],
  ),
) as z.ZodRawShape;
const settingsPatchSchema = z.object(settingsPatchShape) as z.ZodType<SettingsPatch, SettingsPatch>;
export const setupSchema = z.object({
  name: gameName.default('Game night'),
  players: z.array(name).max(100).default(['Player 1', 'Player 2']),
  teams: z.array(name).max(50).default([]),
  teamAssignments: z.record(name, name).default({}),
  trackers: z
    .array(z.object({ name, startingValue: integer.default(0) }))
    .min(1)
    .max(12)
    .default([{ name: 'Points', startingValue: 0 }]),
  settings: settingsSchema.partial().omit({ primaryTrackerId: true }).default({}),
  primaryTrackerIndex: z.number().int().min(0).default(0),
});
export type Setup = z.input<typeof setupSchema>;
export interface Actor {
  identityId: string;
  deviceId: string;
  epoch: number;
  isAnonymous?: boolean;
}
export interface Player {
  id: string;
  name: string;
  status: 'active' | 'view_only' | 'departed';
  teamId: string | null;
  joinedRound: number;
  eligible: boolean;
  eliminated: boolean;
  color?: ScoreCardColor | null;
}
export interface Team {
  id: string;
  name: string;
  submitterId: string | null;
  eligible: boolean;
  joinedRound: number;
  eliminated: boolean;
  status: 'active' | 'departed';
  color?: ScoreCardColor | null;
}
export interface Member {
  identityId: string;
  role: 'host' | 'player' | 'spectator';
  playerId: string | null;
}
export interface JoinRequest {
  id: string;
  identityId: string;
  name: string;
  role: 'player' | 'spectator';
  claimPlayerId: string | null;
  status: 'pending' | 'approved' | 'rejected';
}
export interface Tracker {
  id: string;
  name: string;
  startingValue: number;
}
export interface Round {
  number: number;
  status: 'open' | 'closed';
  kind: 'regular' | 'tiebreak';
  subjects: string[];
}
export interface Score {
  id: string;
  subjectId: string;
  trackerId: string;
  round: number | null;
  value: number;
  status: 'confirmed' | 'pending' | 'rejected' | 'superseded';
  actorId: string;
  source: 'host' | 'player' | 'system';
  at: string;
  replacesId: string | null;
  operationId: string;
  offline: boolean;
}
export interface Confirmation {
  id: string;
  at: string;
  winners: string[];
  basis: 'calculated' | 'highest_score' | 'first_at_highest' | 'uncertain_order' | 'no_winner';
  reopenedAt?: string;
}
export interface GameEvent {
  id: string;
  at: string;
  actorId: string;
  type: string;
  detail: unknown;
}
export interface Game {
  id: string;
  name: string;
  hostId: string;
  shared: boolean;
  lifecycle: 'active' | 'confirmed';
  paused: boolean;
  reconciling: boolean;
  settings: Settings;
  trackers: Tracker[];
  players: Player[];
  teams: Team[];
  members: Member[];
  requests: JoinRequest[];
  rounds: Round[];
  scores: Score[];
  confirmations: Confirmation[];
  events: GameEvent[];
  appliedOperationIds: string[];
  invitation: string;
  editor: { deviceId: string; epoch: number };
  revision: number;
}
export const commandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('score'),
    subjectId: id,
    trackerId: id,
    usePrimaryTracker: z.literal(true).optional(),
    value: integer,
    round: z.number().int().min(1).nullable().optional(),
    replacesId: id.optional(),
  }),
  z.object({ type: z.literal('review'), scoreId: id, approve: z.boolean() }),
  z.object({ type: z.literal('delete_score'), scoreId: id }),
  z.object({
    type: z.literal('advance'),
    fillMissing: z.boolean().default(false),
    finishRounds: z.boolean().default(false),
  }),
  z.object({ type: z.literal('tiebreak'), scope: z.enum(['all_active', 'tied_leaders']) }),
  z.object({
    type: z.literal('settings'),
    patch: settingsPatchSchema,
  }),
  z.object({ type: z.literal('pause'), paused: z.boolean() }),
  z.object({
    type: z.literal('confirm'),
    rejectPending: z.boolean().default(false),
    basis: z
      .enum(['calculated', 'highest_score', 'first_at_highest', 'uncertain_order', 'no_winner'])
      .default('calculated'),
    winners: z.array(id).optional(),
  }),
  z.object({ type: z.literal('reopen') }),
  z.object({ type: z.literal('share'), code: z.string().regex(/^[A-Z2-9]{6,12}$/) }),
  z.object({ type: z.literal('rotate_invitation'), code: z.string().regex(/^[A-Z2-9]{6,12}$/) }),
  z.object({
    type: z.literal('join'),
    code: z.string(),
    name,
    role: z.enum(['player', 'spectator']),
    claimPlayerId: id.optional(),
  }),
  z.object({
    type: z.literal('review_join'),
    requestId: id,
    approve: z.boolean(),
    teamId: id.optional(),
  }),
  z.object({ type: z.literal('add_player'), name, teamId: id.optional() }),
  z.object({ type: z.literal('remove_player'), playerId: id }),
  z.object({ type: z.literal('add_team'), name }),
  z.object({
    type: z.literal('team'),
    teamId: id,
    name: name.optional(),
    color: scoreCardColorSchema.nullable().optional(),
    eligible: z.boolean().optional(),
  }),
  z.object({ type: z.literal('assign_team'), playerId: id, teamId: id.nullable() }),
  z.object({ type: z.literal('team_submitter'), teamId: id, playerId: id.nullable() }),
  z.object({
    type: z.literal('player'),
    playerId: id,
    name: name.optional(),
    color: scoreCardColorSchema.nullable().optional(),
    status: z.enum(['active', 'view_only', 'departed']).optional(),
    eligible: z.boolean().optional(),
  }),
  z.object({ type: z.literal('assign_member'), identityId: id, playerId: id }),
  z.object({ type: z.literal('restore'), subjectId: id, life: integer }),
  z.object({ type: z.literal('takeover'), acknowledgeUnsynced: z.literal(true) }),
]);
export type Command = z.input<typeof commandSchema>;
export type ParsedCommand = z.infer<typeof commandSchema>;
export const operationSchema = z.object({
  id,
  at: z.string().datetime(),
  offline: z.boolean().default(false),
  command: commandSchema,
});
export type Operation = z.infer<typeof operationSchema>;
export type OperationInput = z.input<typeof operationSchema>;
export interface LeaderboardRow {
  subjectId: string;
  name: string;
  color?: ScoreCardColor | null;
  total: number;
  totals: Record<string, number>;
  eligible: boolean;
  eliminated: boolean;
  status: string;
}
export interface Result {
  winners: string[];
  uncertain: boolean;
  reason: string;
}
export class GameError extends Error {
  constructor(
    public code: string,
    message: string,
    public details: unknown = null,
  ) {
    super(message);
    this.name = 'GameError';
  }
}
export function ensure(
  condition: unknown,
  code: string,
  message: string,
  details?: unknown,
): asserts condition {
  if (!condition) throw new GameError(code, message, details);
}
