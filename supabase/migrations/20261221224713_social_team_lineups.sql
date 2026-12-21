-- The service-only dispatcher continues to verify identity, rate-limit and
-- record mutations. Lineup positions never participate in permission checks.
begin;

-- Rollback keeps the data columns so a re-install can reuse the team's data.
alter table aim_social.members add column if not exists lineup_slot text
  check (lineup_slot in ('duelist','controller','initiator','sentinel','flex','sub','coach','coach2','coach3'));
create unique index if not exists team_lineup_slot on aim_social.members(team_id,lineup_slot)
  where lineup_slot is not null;
alter table aim_social.team_invitations add column if not exists suggested_slot text
  check (suggested_slot in ('duelist','controller','initiator','sentinel','flex','sub','coach','coach2','coach3'));
alter table aim_social.team_applications add column if not exists details jsonb not null default '{}'
  check (jsonb_typeof(details)='object' and octet_length(details::text)<=2000
    and details - array['position','region','language','level','availability'] = '{}'::jsonb);
create index if not exists team_directory_order on aim_social.teams(recruiting desc,lower(name),id)
  where is_public and archived_at is null;
update aim_social.teams set recruiting=false,version=version+1 where not is_public and recruiting;

-- The membership row owns the assignment. Leaving, removal and account
-- deletion free it automatically. Owner deletion already archives the team.
create function aim_social.lineup_member_removed() returns trigger
language plpgsql security invoker set search_path=pg_catalog,aim_social,pg_temp as $$
begin
  update aim_social.teams set version=version+1 where id=old.team_id;
  return old;
end $$;
create trigger team_lineup_member_removed after delete on aim_social.members
  for each row when (old.lineup_slot is not null and old.role<>'owner')
  execute function aim_social.lineup_member_removed();

-- Only the seven position categories are searchable. The extra coach slots
-- describe separate people in one category, not new roles for recruitment.
create function aim_social.recruitment_fields(data jsonb,context_ text) returns jsonb
language plpgsql immutable security invoker set search_path=pg_catalog,aim_social,pg_temp as $$
declare
  allowed constant text[]:=array['duelist','controller','initiator','sentinel','flex','sub','coach'];
  keys_ text[]; key_ text; value_ text; slots text[]; fields jsonb:='{}'; error_ text;
begin
  if context_='team' then
    keys_:=array['color','positions','availability'];
    error_:='invalid_team';
  else
    keys_:=array['position','region','language','level','availability'];
    error_:=case when context_='directory' then 'invalid_query' else 'invalid_application' end;
  end if;
  foreach key_ in array keys_ loop
    if not data ? key_ then continue; end if;
    value_:=btrim(data->>key_);
    if jsonb_typeof(data->key_)<>'string' or value_ ~ '[[:cntrl:]]'
      or length(value_) > (case key_ when 'availability' then 160 when 'positions' then 100 else 50 end)
      then raise exception '%',error_; end if;
    if value_='' then continue; end if;
    if key_='color' then
      if value_ !~ '^#[A-Fa-f0-9]{6}$' then raise exception 'invalid_team'; end if;
      value_:=lower(value_);
    elsif key_='positions' then
      slots:=regexp_split_to_array(value_,' *, *');
      if not slots <@ allowed or cardinality(slots)<>(select count(distinct s) from unnest(slots) s)
        then raise exception 'invalid_team'; end if;
      value_:=array_to_string(slots,',');
    elsif key_='position' and not value_=any(allowed) then
      raise exception '%',error_;
    end if;
    fields:=fields||jsonb_build_object(key_,value_);
  end loop;
  return fields;
end $$;

alter function aim_social.team_details(jsonb) rename to team_details_v1;
create function aim_social.team_details(data jsonb) returns jsonb
language sql immutable security invoker set search_path=pg_catalog,aim_social,pg_temp as $$
  select aim_social.team_details_v1(data)||aim_social.recruitment_fields(data,'team')
$$;

create function aim_social.team_directory(actor uuid,payload jsonb) returns jsonb
language plpgsql stable security invoker set search_path=pg_catalog,aim_social,pg_temp as $$
declare
  filters jsonb:=aim_social.recruitment_fields(payload,'directory');
  needle text:=lower(btrim(coalesce(payload->>'query','')));
  page_no int:=greatest(0,least(10000,coalesce((payload->>'page')::int,0)));
  rows_json jsonb;
begin
  if length(needle)>64 or (payload?'recruiting' and jsonb_typeof(payload->'recruiting')<>'boolean')
    then raise exception 'invalid_query'; end if;
  select coalesce(jsonb_agg(aim_social.team_summary(t) order by t.recruiting desc,lower(t.name),t.id),'[]')
    into rows_json
  from (
    select x.* from aim_social.teams x
    where x.archived_at is null and x.is_public
      and (needle='' or strpos(lower(x.name||' '||x.tag),needle)>0)
      and (not payload?'recruiting' or x.recruiting=(payload->>'recruiting')::boolean)
      and (not filters?'position' or filters->>'position'=any(string_to_array(x.settings->>'positions',',')))
      and (not filters?'region' or strpos(lower(x.settings->>'region'),lower(filters->>'region'))>0)
      and (not filters?'language' or strpos(lower(x.settings->>'language'),lower(filters->>'language'))>0)
      and (not filters?'level' or strpos(lower(x.settings->>'level'),lower(filters->>'level'))>0)
      and (not filters?'availability' or strpos(lower(x.settings->>'availability'),lower(filters->>'availability'))>0)
      and not exists(select from aim_social.members m where m.team_id=x.id and m.user_id=actor)
      and not exists(select from aim_social.members m where m.team_id=x.id
        and m.role='owner' and aim_social.blocked(actor,m.user_id))
    order by x.recruiting desc,lower(x.name),x.id offset page_no*20 limit 20
  ) t;
  return jsonb_build_object('teams',rows_json);
end $$;

create function aim_social.set_lineup(actor uuid,payload jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,aim_social,pg_temp as $$
declare
  tid uuid:=(payload->>'teamId')::uuid; slot_ text:=payload->>'position';
  target_ uuid:=(payload->>'target')::uuid; occupant uuid; revision int; recipient_ uuid;
begin
  -- Same serialization point as role changes, revocations and departures.
  select t.version into revision from aim_social.teams t
    where t.id=tid and t.archived_at is null for update;
  if not found or not aim_social.permitted(actor,tid,'member') then raise exception 'team_unavailable'; end if;
  if not aim_social.permitted(actor,tid,'members') then raise exception 'forbidden'; end if;
  if (payload->>'version')::integer is distinct from revision then raise exception 'team_changed'; end if;
  if not payload?'target' or slot_ is null or slot_ not in
    ('duelist','controller','initiator','sentinel','flex','sub','coach','coach2','coach3')
    then raise exception 'invalid_input'; end if;
  select m.user_id into occupant from aim_social.members m where m.team_id=tid and m.lineup_slot=slot_;
  if (occupant is not null and aim_social.blocked(actor,occupant)) or
    (target_ is not null and (aim_social.blocked(actor,target_) or not exists(
      select from aim_social.members m where m.team_id=tid and m.user_id=target_)))
    then raise exception 'player_unavailable'; end if;
  if occupant is not distinct from target_ then return jsonb_build_object('ok',true,'version',revision); end if;

  -- Clear the destination first. Updating a member's one slot also frees
  -- their previous position, with no change to their permission role.
  update aim_social.members set lineup_slot=null where team_id=tid and user_id=occupant;
  if target_ is not null then
    update aim_social.members set lineup_slot=slot_ where team_id=tid and user_id=target_;
    if not found then raise exception 'player_unavailable'; end if;
  end if;
  update aim_social.teams set version=version+1 where id=tid returning version into revision;
  for recipient_ in select user_id from aim_social.members where team_id=tid and user_id<>actor order by user_id loop
    -- notify respects blocks and per-user settings. No lineup data is copied
    -- to the inbox, so a later permission or privacy change takes effect.
    perform aim_social.notify(recipient_,'team_lineup',actor,tid);
  end loop;
  return jsonb_build_object('ok',true,'version',revision);
end $$;

alter function aim_social.teams_api(uuid,text,jsonb) rename to teams_api_v1;
create function aim_social.teams_api(actor uuid,action text,payload jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,aim_social,pg_temp as $$
declare
  tid uuid:=(payload->>'teamId')::uuid;
  previous jsonb; details_ jsonb; response jsonb; lineup jsonb; applications jsonb;
  invitations jsonb; suggested text; existing boolean;
begin
  if actor is null or not exists(select from aim_social.people p where p.user_id=actor)
    then raise exception 'not_authenticated'; end if;
  if action='teams.lineup' then return aim_social.set_lineup(actor,payload); end if;
  if action='teams.directory' then return aim_social.team_directory(actor,payload); end if;
  if action in ('teams.invite','teams.link') then
    suggested:=nullif(payload->>'position','');
    if suggested not in ('duelist','controller','initiator','sentinel','flex','sub','coach','coach2','coach3')
      then raise exception 'invalid_input'; end if;
  end if;

  if action in ('teams.create','teams.update') then
    if not coalesce((payload->>'public')::boolean,false) then
      payload:=payload||'{"recruiting":false}'::jsonb;
    end if;
    if action='teams.update' and not payload ?& array['color','availability','positions'] then
      -- Older clients omit these keys. Preserve them on edits while still
      -- accepting explicit empty strings to clear a field.
      select jsonb_strip_nulls(jsonb_build_object('color',t.settings->'color',
        'positions',t.settings->'positions','availability',t.settings->'availability'))
        into previous from aim_social.teams t where t.id=tid and t.archived_at is null for update;
      payload:=coalesce(previous,'{}')||payload;
    end if;
  elsif action='teams.apply' then
    -- Serialize with applications and reviews. A second submission must
    -- leave both the message and the original structured answers intact.
    perform 1 from aim_social.teams t where t.id=tid and t.archived_at is null for update;
    select exists(select from aim_social.team_applications a where a.team_id=tid and a.user_id=actor) into existing;
    details_:=aim_social.recruitment_fields(payload,'application');
  elsif action='teams.get' then
    -- Keep membership, permissions and the version consistent across the
    -- legacy view and the extra fields, including paginated rosters.
    perform 1 from aim_social.teams t where t.id=tid and t.archived_at is null for share;
  end if;

  response:=aim_social.teams_api_v1(actor,action,payload);
  if action in ('teams.invite','teams.link') and suggested is not null then
    -- The suggestion expires with the invitation. Acceptance still uses
    -- the ordinary player role, and does not change anyone's lineup.
    update aim_social.team_invitations set suggested_slot=suggested
      where team_id=tid and id=(response->>'id')::uuid;
  elsif action='teams.preview' then
    -- v1 has already validated this one-time code and all block rules.
    select i.suggested_slot into suggested from aim_social.team_invitations i
      where i.team_id=(response#>>'{team,id}')::uuid
        and i.code_digest=sha256(convert_to(payload->>'code','UTF8'));
    if suggested is not null then response:=response||jsonb_build_object('position',suggested); end if;
  elsif action='teams.apply' and not existing and details_<>'{}'::jsonb then
    update aim_social.team_applications set details=details_ where team_id=tid and user_id=actor;
  elsif action='teams.get' then
    -- Build each card with the viewer's current grants. This projection
    -- stays separate from team_summary (directory and invite previews).
    select coalesce(jsonb_object_agg(m.lineup_slot,
      aim_social.card(actor,m.user_id)||jsonb_build_object('role',m.role)),'{}')
      into lineup from aim_social.members m
      where m.team_id=tid and m.lineup_slot is not null and not aim_social.blocked(actor,m.user_id);
    response:=response||jsonb_build_object('lineup',lineup);
    if jsonb_array_length(response->'applications')>0 then
      -- Enrich only the rows already visible under the invite permission
      -- and block checks in v1. Keep the original display order.
      select jsonb_agg(item.value||a.details order by item.n) into applications
      from jsonb_array_elements(response->'applications') with ordinality item(value,n)
      join aim_social.team_applications a on a.team_id=tid and a.id=(item.value->>'id')::uuid;
      response:=response||jsonb_build_object('applications',coalesce(applications,'[]'));
    end if;
  end if;
  if action in ('teams.get','teams.list') and jsonb_array_length(response->'invitations')>0 then
    select jsonb_agg(item.value || case when i.suggested_slot is null then '{}'::jsonb
      else jsonb_build_object('position',i.suggested_slot) end order by item.n) into invitations
    from jsonb_array_elements(response->'invitations') with ordinality item(value,n)
    join aim_social.team_invitations i on i.id=(item.value->>'id')::uuid;
    response:=response||jsonb_build_object('invitations',coalesce(invitations,'[]'));
  end if;
  return response;
end $$;

revoke all on function aim_social.lineup_member_removed(),aim_social.recruitment_fields(jsonb,text),
  aim_social.team_details(jsonb),aim_social.team_directory(uuid,jsonb),
  aim_social.set_lineup(uuid,jsonb),aim_social.teams_api(uuid,text,jsonb)
  from public,anon,authenticated,service_role;

commit;
