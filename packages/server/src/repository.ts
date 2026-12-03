import type { SupabaseClient } from '@supabase/supabase-js';
import type { Game, ReconciliationPlan } from '../../domain/src/index.ts';
import type { GameRepository } from './service.ts';

export class SupabaseGameRepository implements GameRepository {
  constructor(private database: SupabaseClient) {}
  async load(id: string): Promise<Game | null> {
    const { data, error } = await this.database
      .from('games')
      .select('state')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return data?.state ?? null;
  }
  async revision(id: string, revision: number): Promise<Game | null> {
    const { data, error } = await this.database
      .from('game_revisions')
      .select('state')
      .eq('game_id', id)
      .eq('revision', revision)
      .maybeSingle();
    if (error) throw error;
    return data?.state ?? null;
  }
  async findInvitation(code: string): Promise<Game | null> {
    const { data, error } = await this.database
      .from('games')
      .select('state')
      .eq('invitation', code)
      .maybeSingle();
    if (error) throw error;
    return data?.state ?? null;
  }
  async commit(game: Game, expectedRevision: number, plan: ReconciliationPlan | null = null) {
    const { data, error } = await this.database.rpc('commit_game', {
      next_state: game,
      expected_revision: expectedRevision,
      reconciliation_plan: plan,
    });
    if (error) throw error;
    return data === true;
  }
  async plan(id: string): Promise<ReconciliationPlan | null> {
    const { data, error } = await this.database
      .from('sync_plans')
      .select('plan')
      .eq('game_id', id)
      .maybeSingle();
    if (error) throw error;
    return data?.plan ?? null;
  }
  async delete(id: string, hostId: string, expectedRevision: number, lifecycle: Game['lifecycle']) {
    const { data, error } = await this.database
      .from('games')
      .delete()
      .eq('id', id)
      .eq('host_id', hostId)
      .eq('revision', expectedRevision)
      .eq('state->>lifecycle', lifecycle)
      .select('id');
    if (error) throw error;
    return data.length > 0;
  }
}
