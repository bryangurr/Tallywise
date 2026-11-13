-- The rule engine runs in the authenticated Edge Function. Clients may read only
-- admitted games; all canonical writes use the service-only atomic commit RPC.
create table public.games (
  id text primary key,
  host_id uuid not null references auth.users(id),
  invitation text unique,
  revision integer not null check (revision >= 0),
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  updated_at timestamptz not null default now(),
  check (state->>'id' = id),
  check (state->>'hostId' = host_id::text),
  check ((state->>'revision')::integer = revision)
);
create table public.game_members (
  game_id text not null references public.games(id) on delete cascade,
  identity_id uuid not null references auth.users(id),
  primary key (game_id, identity_id)
);
create index game_members_identity on public.game_members(identity_id, game_id);
create table public.game_revisions (
  game_id text not null references public.games(id) on delete cascade,
  revision integer not null,
  state jsonb not null,
  primary key (game_id, revision)
);
create table public.sync_plans (
  game_id text primary key references public.games(id) on delete cascade,
  plan jsonb not null
);
create table public.presets (
  id text primary key,
  owner_id uuid not null references auth.users(id),
  name text not null check (length(name) between 1 and 80),
  setup jsonb not null,
  updated_at timestamptz not null default now()
);
create table public.game_presence (
  game_id text primary key references public.games(id) on delete cascade,
  last_seen timestamptz not null default now()
);
alter table public.games enable row level security;
alter table public.game_members enable row level security;
alter table public.game_revisions enable row level security;
alter table public.sync_plans enable row level security;
alter table public.presets enable row level security;
alter table public.game_presence enable row level security;

create policy own_membership on public.game_members for select to authenticated using (identity_id = (select auth.uid()));
create policy admitted_games on public.games for select to authenticated using (
  host_id = (select auth.uid()) or exists (select 1 from public.game_members m where m.game_id = games.id and m.identity_id = (select auth.uid()))
);
create policy admitted_presence on public.game_presence for select to authenticated using (
  exists (select 1 from public.game_members m where m.game_id = game_presence.game_id and m.identity_id = (select auth.uid()))
);
create policy private_presets on public.presets for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.games, public.game_members, public.game_revisions, public.sync_plans, public.presets, public.game_presence from anon, authenticated;
grant select on public.games, public.game_members, public.game_presence to authenticated;
grant select, insert, update, delete on public.presets to authenticated;
grant all on public.games, public.game_members, public.game_revisions, public.sync_plans, public.presets, public.game_presence to service_role;

-- Presets use last-edit timestamps. Refreshing an older device must not overwrite
-- a newer setup that was already saved from another device.
create function public.save_preset(preset_id text, preset_name text, preset_setup jsonb, edited_at timestamptz)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare saved public.presets%rowtype;
begin
  insert into public.presets(id, owner_id, name, setup, updated_at)
    values(preset_id, auth.uid(), preset_name, preset_setup, edited_at)
    on conflict(id) do update set name = excluded.name, setup = excluded.setup, updated_at = excluded.updated_at
    where public.presets.updated_at <= excluded.updated_at and public.presets.owner_id = auth.uid();
  select * into saved from public.presets where id = preset_id;
  if not found then raise exception 'This preset is not available to this account' using errcode = '42501'; end if;
  return to_jsonb(saved);
end;
$$;
revoke all on function public.save_preset(text, text, jsonb, timestamptz) from public, anon;
grant execute on function public.save_preset(text, text, jsonb, timestamptz) to authenticated;

create function public.commit_game(next_state jsonb, expected_revision integer, reconciliation_plan jsonb default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  game_key text := next_state->>'id';
  previous_revision integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(game_key, 0));
  select revision into previous_revision from public.games where id = game_key for update;
  if coalesce(previous_revision, -1) <> expected_revision then return false; end if;
  if (next_state->>'revision')::integer <= coalesce(previous_revision, -1) then
    raise exception 'Revision must advance';
  end if;
  insert into public.games(id, host_id, invitation, revision, state)
    values(game_key, (next_state->>'hostId')::uuid, nullif(next_state->>'invitation', ''), (next_state->>'revision')::integer, next_state)
    on conflict (id) do update set host_id = excluded.host_id, invitation = excluded.invitation, revision = excluded.revision, state = excluded.state, updated_at = now();
  delete from public.game_members where game_id = game_key;
  insert into public.game_members(game_id, identity_id)
    select game_key, (member->>'identityId')::uuid from jsonb_array_elements(next_state->'members') member on conflict do nothing;
  insert into public.game_revisions(game_id, revision, state) values(game_key, (next_state->>'revision')::integer, next_state);
  if reconciliation_plan is null then delete from public.sync_plans where game_id = game_key;
  else insert into public.sync_plans(game_id, plan) values(game_key, reconciliation_plan) on conflict (game_id) do update set plan = excluded.plan;
  end if;
  return true;
end;
$$;
revoke all on function public.commit_game(jsonb, integer, jsonb) from public, anon, authenticated;
grant execute on function public.commit_game(jsonb, integer, jsonb) to service_role;

create function public.host_heartbeat(game_key text, device_id text, editor_epoch integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.games where id = game_key and host_id = auth.uid() and state#>>'{editor,deviceId}' = device_id and (state#>>'{editor,epoch}')::integer = editor_epoch) then
    raise exception 'Not the active host editor' using errcode = '42501';
  end if;
  insert into public.game_presence(game_id) values(game_key) on conflict(game_id) do update set last_seen = now();
end;
$$;
revoke all on function public.host_heartbeat(text, text, integer) from public, anon;
grant execute on function public.host_heartbeat(text, text, integer) to authenticated;

-- A permanent account must prove possession of a valid anonymous Auth token to
-- the Edge Function. There is deliberately no client-callable ownership RPC.
create table public.identity_merges (
  guest_id uuid primary key references auth.users(id),
  account_id uuid not null references auth.users(id),
  merged_at timestamptz not null default now()
);
alter table public.identity_merges enable row level security;
revoke all on public.identity_merges from anon, authenticated;
grant all on public.identity_merges to service_role;

create function public.remap_game_identity(game_state jsonb, old_id uuid, new_id uuid)
returns jsonb language plpgsql immutable set search_path = '' as $$
begin
  if game_state->>'hostId' = old_id::text then game_state := jsonb_set(game_state, '{hostId}', to_jsonb(new_id::text)); end if;
  game_state := jsonb_set(game_state, '{members}', coalesce((select jsonb_agg(case when item->>'identityId' = old_id::text then jsonb_set(item, '{identityId}', to_jsonb(new_id::text)) else item end) from jsonb_array_elements(game_state->'members') item), '[]'::jsonb));
  game_state := jsonb_set(game_state, '{scores}', coalesce((select jsonb_agg(case when item->>'actorId' = old_id::text then jsonb_set(item, '{actorId}', to_jsonb(new_id::text)) else item end) from jsonb_array_elements(game_state->'scores') item), '[]'::jsonb));
  game_state := jsonb_set(game_state, '{requests}', coalesce((select jsonb_agg(case when item->>'identityId' = old_id::text then jsonb_set(item, '{identityId}', to_jsonb(new_id::text)) else item end) from jsonb_array_elements(game_state->'requests') item), '[]'::jsonb));
  return game_state;
end;
$$;
revoke all on function public.remap_game_identity(jsonb, uuid, uuid) from public, anon, authenticated;
grant execute on function public.remap_game_identity(jsonb, uuid, uuid) to service_role;

create function public.merge_guest(guest_id uuid, account_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  record public.games%rowtype;
  migrated jsonb;
  existing_target uuid;
begin
  if guest_id = account_id then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(guest_id::text, 1));
  select m.account_id into existing_target from public.identity_merges m where m.guest_id = merge_guest.guest_id;
  if existing_target is not null then
    if existing_target <> account_id then raise exception 'Guest already merged'; end if;
    return;
  end if;
  for record in select g.* from public.games g where g.host_id = guest_id or exists(select 1 from public.game_members m where m.game_id = g.id and m.identity_id = guest_id) order by g.id for update loop
    -- Offline reconciliation must finish before changing its identity context.
    if (record.state->>'reconciling')::boolean then raise exception 'Resolve offline changes before signing in'; end if;
    migrated := public.remap_game_identity(record.state, guest_id, account_id);
    -- Old sync bases must use the merged identity too, so an offline outbox can
    -- still be replayed under the account after the ownership transfer.
    update public.game_revisions set state = public.remap_game_identity(state, guest_id, account_id) where game_id = record.id;
    migrated := jsonb_set(migrated, '{revision}', to_jsonb(record.revision + 1));
    perform public.commit_game(migrated, record.revision, null);
  end loop;
  update public.presets set owner_id = account_id where owner_id = guest_id;
  insert into public.identity_merges(guest_id, account_id) values(guest_id, account_id);
end;
$$;
revoke all on function public.merge_guest(uuid, uuid) from public, anon, authenticated;
grant execute on function public.merge_guest(uuid, uuid) to service_role;

alter publication supabase_realtime add table public.games;
