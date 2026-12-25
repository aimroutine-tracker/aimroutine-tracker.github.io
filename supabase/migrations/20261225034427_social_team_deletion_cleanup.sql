begin;

create or replace function aim_social.teams_api(actor uuid, action text, payload jsonb)
returns jsonb language plpgsql security invoker
set search_path=pg_catalog,aim_social,pg_temp as $$
declare
  team uuid;
  actor_role text;
  revision integer;
  affected uuid[];
  member_id uuid;
begin
  if action is distinct from 'teams.delete' then
    return aim_social.teams_api_v2(actor,action,payload);
  end if;

  team := (payload->>'teamId')::uuid;
  select t.version into revision from aim_social.teams t
    where t.id=team and t.archived_at is null for update;
  if not found then raise exception 'team_unavailable'; end if;

  select m.role into actor_role from aim_social.members m
    where m.team_id=team and m.user_id=actor;
  if actor_role is null then raise exception 'team_unavailable'; end if;
  if actor_role <> 'owner' then raise exception 'forbidden'; end if;

  if payload ? 'version' and (payload->>'version')::integer is distinct from revision then
    raise exception 'team_changed';
  end if;

  -- Include applicants and invitees so their inboxes refresh, even outside the roster.
  select array_agg(w.person order by w.person) into affected from (
    select m.user_id as person from aim_social.members m where m.team_id=team
    union select i.recipient_id from aim_social.team_invitations i where i.team_id=team
    union select a.user_id from aim_social.team_applications a where a.team_id=team
    union select n.recipient from aim_social.notifications n where n.team_id=team
  ) as w where w.person<>actor;

  delete from aim_social.teams where id=team;
  -- Notifications and channel receipts are not tied to teams by foreign keys.
  delete from aim_social.notifications n where n.team_id=team;
  delete from aim_social.receipts r
    where r.channel in ('team:'||team::text,'staff:'||team::text)
       or r.channel like ('coach:'||team::text||':%');

  foreach member_id in array coalesce(affected,array[]::uuid[]) loop
    perform aim_social.touch(member_id);
  end loop;
  return '{"ok":true}'::jsonb;
end $$;

revoke all on function aim_social.teams_api(uuid,text,jsonb)
  from public,anon,authenticated,service_role;

commit;
