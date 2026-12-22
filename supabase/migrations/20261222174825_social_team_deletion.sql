begin;

alter function aim_social.teams_api(uuid,text,jsonb) rename to teams_api_v2;

create function aim_social.teams_api(actor uuid, action text, payload jsonb)
returns jsonb language plpgsql security invoker
set search_path=pg_catalog,aim_social,pg_temp as $$
declare
  team uuid;
  actor_role text;
  former_members uuid[];
  member_id uuid;
begin
  if action is distinct from 'teams.delete' then
    return aim_social.teams_api_v2(actor,action,payload);
  end if;

  team := (payload->>'teamId')::uuid;
  perform 1 from aim_social.teams t
    where t.id=team and t.archived_at is null for update;
  if not found then raise exception 'team_unavailable'; end if;

  select m.role into actor_role from aim_social.members m
    where m.team_id=team and m.user_id=actor;
  if actor_role is null then raise exception 'team_unavailable'; end if;
  if actor_role <> 'owner' then raise exception 'forbidden'; end if;

  select array_agg(m.user_id order by m.user_id) into former_members
    from aim_social.members m where m.team_id=team and m.user_id<>actor;
  delete from aim_social.teams where id=team;

  foreach member_id in array coalesce(former_members,array[]::uuid[]) loop
    perform aim_social.touch(member_id);
  end loop;
  return '{"ok":true}'::jsonb;
end $$;

revoke all on function aim_social.teams_api(uuid,text,jsonb)
  from public,anon,authenticated,service_role;

commit;
