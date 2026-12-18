-- All social data stays outside PostgREST's public schema. Only the authenticated
-- Edge dispatcher at the end of the migration series can call these functions.
create schema aim_social;
revoke all on schema aim_social from public, anon, authenticated, service_role;
alter default privileges in schema aim_social revoke execute on functions from public;
create table aim_social.people (
  user_id uuid primary key references auth.users on delete cascade,
  public_id uuid not null unique default gen_random_uuid(),
  privacy jsonb not null default '{}' check(jsonb_typeof(privacy)='object'),
  presence text not null default 'online' check(presence in ('online','training','dnd','invisible','offline')),
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table aim_social.blocks (
  actor uuid references auth.users on delete cascade,
  target uuid references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key(actor,target), check(actor<>target)
);
create index block_target_idx on aim_social.blocks(target,actor);
create table aim_social.quotas (
  actor uuid references auth.users on delete cascade,
  bucket text not null,
  starts timestamptz not null default now(),
  hits integer not null,
  primary key(actor,bucket)
);
create table aim_social.notification_preferences (
  user_id uuid references auth.users on delete cascade,
  kind text not null,
  enabled boolean not null,
  primary key(user_id,kind)
);
create table aim_social.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient uuid not null references auth.users on delete cascade,
  actor uuid references auth.users on delete cascade,
  kind text not null,
  team_id uuid,
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_inbox_idx on aim_social.notifications(recipient,created_at desc,id);
create index notifications_actor_idx on aim_social.notifications(actor);
create index notifications_unread_idx on aim_social.notifications(recipient) where read_at is null;
create table aim_social.activity (
  actor uuid not null references auth.users on delete cascade,
  request_id uuid not null,
  action text not null,
  team_id uuid, subject uuid,
  created_at timestamptz not null default now(),
  primary key(actor,request_id)
);
create index social_activity_retention on aim_social.activity(created_at);
-- Signal carries no social contents. Each subscriber may see only their own version.
create table public.aim_social_signal (
  user_id uuid primary key references auth.users on delete cascade,
  revision bigint not null default 1,
  touched_at timestamptz not null default clock_timestamp()
);
alter table public.aim_social_signal enable row level security;
revoke all on table public.aim_social_signal from public, anon, authenticated;
grant select on public.aim_social_signal to authenticated;
create policy read_own_signal on public.aim_social_signal for select to authenticated using ((select auth.uid())=user_id);
do $$
begin
  if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables) then
    alter publication supabase_realtime add table public.aim_social_signal;
  end if;
end $$;

create function aim_social.touch(person uuid) returns void language sql
set search_path = pg_catalog, aim_social, pg_temp as $$
  insert into public.aim_social_signal as s(user_id) values(person)
    on conflict(user_id) do update set revision=s.revision+1,touched_at=clock_timestamp()
$$;

create function aim_social.rate(actor uuid,bucket text,max_count int,seconds int) returns void
language plpgsql set search_path=pg_catalog,aim_social,pg_temp as $$
declare hits_now integer;
begin
  insert into quotas as q(actor,bucket,hits) values($1,$2,1)
  on conflict on constraint quotas_pkey do update set
    hits=case when q.starts<=now()-make_interval(secs=>$4) then 1 else q.hits+1 end,
    starts=case when q.starts<=now()-make_interval(secs=>$4) then now() else q.starts end
  returning hits into hits_now;
  if hits_now>$3 then raise exception 'rate_limited'; end if;
end $$;

create function aim_social.blocked(a uuid,b uuid) returns boolean language sql stable
set search_path=pg_catalog,aim_social,pg_temp as $$
  select exists(select from blocks where (actor,target) in (($1,$2),($2,$1)))
$$;

create function aim_social.notify(recipient uuid,kind text,actor uuid,team_id uuid,data jsonb default '{}')
returns void language plpgsql set search_path=pg_catalog,aim_social,pg_temp as $$
begin
  if $1 is null or blocked($1,$3) then return; end if;
  perform touch($1);
  if exists(select from notification_preferences p where p.user_id=$1 and p.kind=$2 and not p.enabled) then return; end if;
  insert into notifications(recipient,kind,actor,team_id,data) values($1,$2,$3,$4,coalesce($5,'{}'));
end $$;

create function aim_social.display_name(person uuid) returns text language sql stable
set search_path=pg_catalog,aim_social,pg_temp as $$
  select left(coalesce(nullif(btrim(p.profile->>'name'),''),nullif(btrim(u.raw_user_meta_data->>'aim_username'),''),'Joueur'),64)
  from auth.users u left join public.aim_account_player_profiles p on p.user_id=u.id where u.id=$1
$$;

-- PL/pgSQL defers the membership and friendship references until first use.
create function aim_social.can_share(viewer uuid,subject uuid,field text) returns boolean
language plpgsql stable set search_path=pg_catalog,aim_social,pg_temp as $$
declare audience text;
begin
  if $1 is null or $2 is null or blocked($1,$2) then return false; end if;
  if $1=$2 then return true; end if;
  select p.privacy->>$3 into audience from people p where p.user_id=$2;
  if audience='public' then return true; end if;
  if audience='friends' then return are_friends($1,$2); end if;
  if audience in ('team','staff') then
    return exists(select from members m where m.user_id=$2 and
      permitted($1,m.team_id,case when audience='staff' then 'stats' else 'member' end));
  end if;
  return false;
end $$;

create function aim_social.card(viewer uuid,subject uuid) returns jsonb
language plpgsql stable set search_path=pg_catalog,aim_social,pg_temp as $$
declare p people%rowtype; profile_data jsonb; result jsonb;
begin
  select * into p from people where user_id=$2;
  if not found then return null; end if;
  result:=jsonb_build_object('id',$2,'publicId',p.public_id,'name',display_name($2));
  if blocked($1,$2) then return result; end if;
  select profile into profile_data from public.aim_account_player_profiles where user_id=$2;
  if can_share($1,$2,'avatar') and profile_data->>'avatarDataUrl' like 'data:image/png;base64,%' then
    result:=result||jsonb_build_object('avatar',profile_data->'avatarDataUrl');
  end if;
  if can_share($1,$2,'rank') then
    result:=result||jsonb_build_object('rank',profile_data->'rank','division',profile_data->'division');
  end if;
  if can_share($1,$2,'training') then
    result:=result||jsonb_build_object('level',profile_data->'mechanicalLevel');
  end if;
  if can_share($1,$2,'presence') then
    result:=result||jsonb_build_object('presence',case when $1<>$2 and
      (p.presence='invisible' or p.last_seen < now()-interval '120 seconds') then 'offline' else p.presence end);
  end if;
  if p.presence<>'invisible' and can_share($1,$2,'lastSeen') then
    result:=result||jsonb_build_object('lastSeen',p.last_seen);
  end if;
  if can_share($1,$2,'goals') then
    result:=result||jsonb_build_object('goals',profile_data->'goals');
  end if;
  if can_share($1,$2,'team') then
    result:=result||jsonb_build_object('team',(select t.name from teams t join members m on m.team_id=t.id
      where m.user_id=$2 and t.is_public and t.archived_at is null order by m.joined_at desc,t.id limit 1));
  end if;
  return jsonb_strip_nulls(result);
end $$;

create function aim_social.config(viewer uuid,subject uuid) returns jsonb language sql stable
set search_path=pg_catalog,aim_social,pg_temp as $$
  select jsonb_strip_nulls(jsonb_build_object('dpi',profile->'dpi','sensitivity',profile->'sensitivity',
    'edpi',case when jsonb_typeof(profile->'dpi')='number' and jsonb_typeof(profile->'sensitivity')='number'
      then (profile->>'dpi')::numeric*(profile->>'sensitivity')::numeric end,'pollingRate',profile->'pollingRate'))
  from public.aim_account_player_profiles where user_id=$2 and can_share($1,$2,'config')
$$;

-- Never return notes, mood, free-form settings, device identifiers or account labels.
-- A client-reported source is not proof of competitive verification.
create function aim_social.history(viewer uuid,subject uuid) returns jsonb
language plpgsql stable set search_path=pg_catalog,aim_social,pg_temp as $$
declare output jsonb;
begin
  if not can_share($1,$2,'training') then return '[]'; end if;
  with desktop as (
    select distinct on (r->>'id') r from aim_windows_private.devices d
    cross join lateral jsonb_array_elements(d.results) r
    where d.user_id=$2 and d.revoked_at is null and r ? 'id'
    order by r->>'id',d.updated_at desc,d.id
  ), items as (
    select jsonb_build_object('id','windows:'||(r->>'id'),'date',r->>'date','software',r->'software',
      'exercise',left(r->>'exercise',300),'durationSeconds',r->'durationSeconds','score',r->'score',
      'accuracy',r->'accuracy','source','windows','provenance',case when r->>'id' like 'vision-%' then 'automatic' else 'declared' end,
      'routineId',null) item from desktop
    union all
    select jsonb_build_object('id','web:'||s.session_id,'date',left(payload->>'date',10),
      'software',case payload->>'tool' when 'KovaaK’s' then 'Kovaak''s' when 'VALORANT' then 'Valorant' else left(payload->>'tool',32) end,
      'exercise',left(payload->>'scenario',90),
      'durationSeconds',case when payload->>'minutes' ~ '^[0-9]{1,3}$' then (payload->>'minutes')::int*60 end,
      'score',null,'accuracy',case when jsonb_typeof(payload->'accuracy')='number' then payload->'accuracy' end,
      'provenance','declared','source','web','routineId',null)
    from public.aim_sessions s where s.user_id=$2 and s.deleted_at is null
    union all
    select jsonb_build_object('id','guided:'||g.id,'date',g.day,'software',g.software,'exercise',g.exercise,
      'durationSeconds',g.seconds,'score',g.score,'accuracy',g.accuracy,'provenance','declared','source','web','routineId',g.program_id)
    from run_log g where g.player=$2
  ), recent as (
    select item from items where item->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      and pg_input_is_valid(item->>'date','date')
      and (item->>'date') <= current_date::text
      and case when item->>'durationSeconds' ~ '^[0-9]{1,5}$' then (item->>'durationSeconds')::integer between 1 and 86400 else false end
      and length(item->>'exercise')>0 and length(item->>'software')>0
      and case when jsonb_typeof(item->'accuracy')='number' then (item->>'accuracy')::numeric between 0 and 100 else item->>'accuracy' is null end
      and (item->>'score' is null or jsonb_typeof(item->'score')='number')
    order by item->>'date' desc,item->>'id' limit 1000
  ) select coalesce(jsonb_agg(item),'[]') into output from recent;
  return output;
end $$;

do $$
declare rel regclass;
begin
  for rel in select oid::regclass from pg_class where relnamespace='aim_social'::regnamespace and relkind='r' loop
    execute format('alter table %s enable row level security',rel);
  end loop;
end $$;
revoke all on all tables in schema aim_social from public,anon,authenticated,service_role;
revoke all on all functions in schema aim_social from public,anon,authenticated,service_role;

-- Friends live in a private schema. Only the authenticated dispatcher may call these functions.


create table aim_social.relations (
  sender uuid not null references auth.users(id) on delete cascade,
  recipient uuid not null references auth.users(id) on delete cascade,
  state text not null check (state in ('pending','accepted','declined','cancelled','removed')),
  created_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  check (sender <> recipient),
  primary key (sender,recipient)
);
create unique index social_relation_pair on aim_social.relations
  (least(sender,recipient), greatest(sender,recipient));
create index social_relation_sender on aim_social.relations(sender,state,changed_at desc);
create index social_relation_recipient on aim_social.relations(recipient,state,changed_at desc);

create table aim_social.friend_challenges (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references auth.users(id) on delete cascade,
  recipient uuid not null references auth.users(id) on delete cascade,
  state text not null default 'pending' check (state in ('pending','accepted','declined','cancelled')),
  metric text not null check (metric in ('score','minutes','streak','daily','weekly')),
  target numeric not null check (target > 0 and target <= 1000000000000),
  days integer not null check (days between 1 and 90),
  software text,
  exercise text,
  duration_seconds integer,
  created_at timestamptz not null default now(),
  starts_on date,
  alerted_at timestamptz,
  check (sender <> recipient),
  check (metric <> 'score' or (software is not null and length(exercise) between 1 and 300
                              and duration_seconds between 1 and 86400))
);
create index social_challenge_sender on aim_social.friend_challenges(sender,created_at desc);
create index social_challenge_recipient on aim_social.friend_challenges(recipient,created_at desc);

alter table aim_social.relations enable row level security;
alter table aim_social.friend_challenges enable row level security;
revoke all on aim_social.relations, aim_social.friend_challenges from public, anon, authenticated;

create function aim_social.are_friends(a uuid,b uuid) returns boolean
language sql stable security invoker set search_path = pg_catalog, aim_social, pg_temp as $$
  select a <> b and not aim_social.blocked(a,b) and exists(
    select 1 from relations r where least(r.sender,r.recipient)=least(a,b)
      and greatest(r.sender,r.recipient)=greatest(a,b) and r.state='accepted'
  )
$$;

-- Hidden presence is indistinguishable from being offline. Do not disclose a hidden last-seen timestamp.
create function aim_social.friend_card(viewer uuid, subject uuid) returns jsonb
language sql stable security invoker set search_path = pg_catalog, aim_social, pg_temp as $$
  select aim_social.card(viewer,subject) || jsonb_build_object(
    'status', case when p.presence='invisible' or p.last_seen is null
                       or p.last_seen < now()-interval '120 seconds'
                       or not coalesce(aim_social.can_share(viewer,subject,'presence'),false)
                   then 'offline' else p.presence end,
    'lastSeen',case when p.presence not in ('invisible','offline') and aim_social.can_share(viewer,subject,'lastSeen')
                    then p.last_seen end)
  from people p where p.user_id=subject and not aim_social.blocked(viewer,subject)
$$;

create function aim_social.friend_challenge_value(viewer uuid, challenge aim_social.friend_challenges)
returns numeric language plpgsql stable security invoker set search_path = pg_catalog, aim_social, pg_temp as $$
declare
  result numeric;
  today date := (now() at time zone 'UTC')::date;
begin
  if challenge.state <> 'accepted' or (viewer <> challenge.recipient and
      not coalesce(aim_social.can_share(viewer,challenge.recipient,'training'),false)) then return null; end if;
  if today < challenge.starts_on then return 0; end if;
  with eligible as (
    select (s->>'date')::date as day, s
    from jsonb_array_elements(aim_social.history(viewer,challenge.recipient)) s
    where s->>'date' >= to_char(challenge.starts_on,'YYYY-MM-DD')
      and s->>'date' <= to_char(least(today,challenge.starts_on+challenge.days-1),'YYYY-MM-DD')
  ), days as (
    select distinct day from eligible
  ), streaks as (
    select day - (row_number() over(order by day))::integer as first_day from days
  )
  select case challenge.metric
    when 'score' then (select max((s->>'score')::numeric) from eligible
      where s->>'software'=challenge.software and lower(btrim(s->>'exercise'))=lower(challenge.exercise)
        and (s->>'durationSeconds')::integer=challenge.duration_seconds and jsonb_typeof(s->'score')='number')
    when 'minutes' then (select trunc(sum((s->>'durationSeconds')::numeric)/60,2) from eligible)
    when 'weekly' then (select count(*) from eligible)
    when 'daily' then (select count(*) from days)
    when 'streak' then (select max(length) from (select count(*) as length from streaks group by first_day) runs)
  end into result;
  return coalesce(result,0);
end
$$;

create function aim_social.challenge_api(actor uuid, action text, payload jsonb) returns jsonb
language plpgsql security invoker set search_path = pg_catalog, aim_social, pg_temp as $$
declare
  peer uuid;
  challenge aim_social.friend_challenges%rowtype;
  metric_name text;
  challenge_target numeric;
  days_requested integer;
  tool text;
  scenario text;
  seconds integer;
  progress numeric;
  rows_json jsonb;
  page_num integer := greatest(0,least(10000,coalesce((payload->>'page')::integer,0)));
  today date := (now() at time zone 'UTC')::date;
begin
  if action='friends.challenges' then
    select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object(
      'peer',aim_social.card(actor,case when c.recipient=actor then c.sender else c.recipient end) - 'avatar'
    ) order by c.created_at desc,c.id), '[]'::jsonb) into rows_json
    from (select * from friend_challenges c where actor in (c.recipient,c.sender)
            and c.state in ('pending','accepted') and aim_social.are_friends(c.recipient,c.sender)
            and (c.state='accepted' or c.created_at >= now()-interval '14 days')
          order by c.created_at desc,c.id limit 21 offset page_num*20) c;
    return jsonb_build_object('items',rows_json-20,'more',jsonb_array_length(rows_json)>20);
  end if;
  if action='friends.challenge_create' then
    peer := (payload->>'id')::uuid;
  else
    select * into challenge from friend_challenges c where c.id=(payload->>'challengeId')::uuid
      and actor in (c.sender,c.recipient);
    if not found then raise exception 'not_allowed'; end if;
    peer := case when actor=challenge.sender then challenge.recipient else challenge.sender end;
  end if;
  if peer is null or actor=peer then raise exception 'invalid_input'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(peer,actor)::text || greatest(peer,actor)::text,14712));
  if not aim_social.are_friends(actor,peer) then raise exception 'not_allowed'; end if;
  if action='friends.challenge_create' then
    perform aim_social.rate(actor,'friend_challenges',10,3600);
    metric_name := payload->>'metric';
    days_requested := case when metric_name='weekly' then 7 else (payload->>'days')::integer end;
    challenge_target := case when metric_name='daily' then days_requested else (payload->>'target')::numeric end;
    if metric_name is null or metric_name not in ('score','minutes','streak','daily','weekly')
       or days_requested is null or days_requested not between 1 and 90 or challenge_target is null
       or challenge_target <= 0 or challenge_target > 1000000000000
       or (metric_name<>'score' and trunc(challenge_target) <> challenge_target)
       or (metric_name='streak' and challenge_target>days_requested)
       or (metric_name='minutes' and challenge_target>days_requested*1440)
       or (metric_name='weekly' and challenge_target>250) then raise exception 'invalid_input'; end if;
    if metric_name='score' then
      tool := payload->>'software';
      scenario := btrim(payload->>'exercise');
      seconds := (payload->>'durationSeconds')::integer;
      if tool is null or tool not in ('Aim Lab','Kovaak''s','Oblivity','Valorant')
         or scenario is null or length(scenario) not between 1 and 300 or scenario ~ '[[:cntrl:]]'
         or seconds is null or seconds not between 1 and 86400 then raise exception 'invalid_input'; end if;
    end if;
    if exists(select from friend_challenges c where c.sender=actor and c.recipient=peer and c.metric=metric_name
               and c.target=challenge_target and c.days=days_requested and c.exercise is not distinct from scenario
               and c.software is not distinct from tool and c.duration_seconds is not distinct from seconds
               and ((c.state='pending' and c.created_at >= now()-interval '14 days')
                 or (c.state='accepted' and c.starts_on+c.days>today)
                 or c.created_at >= now()-interval '1 hour')) then raise exception 'challenge_exists'; end if;
    insert into friend_challenges(sender,recipient,metric,target,days,software,exercise,duration_seconds)
      values(actor,peer,metric_name,challenge_target,days_requested,tool,scenario,seconds) returning * into challenge;
    perform aim_social.notify(peer,'friend_challenge',actor,null,jsonb_build_object('challengeId',challenge.id));
    return jsonb_build_object('id',challenge.id);
  end if;

  select * into challenge from friend_challenges c where c.id=challenge.id for update;
  if not found then raise exception 'not_allowed'; end if;
  if action='friends.challenge' then
    progress := aim_social.friend_challenge_value(actor,challenge);
    if progress >= challenge.target and challenge.alerted_at is null then
      update friend_challenges set alerted_at=now() where id=challenge.id;
      perform aim_social.notify(challenge.recipient,'challenge_completed',challenge.sender,null,jsonb_build_object('challengeId',challenge.id));
    end if;
    return to_jsonb(challenge) || jsonb_build_object('value',progress,'today',today);
  end if;
  if action='friends.challenge_cancel' and actor=challenge.sender and challenge.state='pending' then
    update friend_challenges set state='cancelled' where id=challenge.id;
  elsif actor=challenge.recipient and challenge.state='pending' and challenge.created_at>=now()-interval '14 days'
      and action in ('friends.challenge_decline','friends.challenge_accept') then
    if action='friends.challenge_accept' then
      update friend_challenges set state='accepted',starts_on=today+1 where id=challenge.id;
      perform aim_social.notify(peer,'friend_challenge_accepted',actor,null,jsonb_build_object('challengeId',challenge.id));
    else
      update friend_challenges set state='declined' where id=challenge.id;
    end if;
  else
    raise exception 'not_allowed';
  end if;
  return jsonb_build_object('ok',true);
end
$$;


create function aim_social.friends_api(actor uuid, action text, payload jsonb) returns jsonb
language plpgsql security invoker set search_path = pg_catalog, aim_social, pg_temp as $$
declare
  uid alias for $1;
  peer uuid;
  rel aim_social.relations%rowtype;
  self_profile aim_social.people%rowtype;
  rows_json jsonb;
  profile jsonb;
  preferences jsonb;
  field_name text;
  page_num integer := greatest(0,least(10000,coalesce((payload->>'page')::integer,0)));
  needle text := lower(btrim(coalesce(payload->>'query','')));
  match_status text := coalesce(payload->>'status','all');
  ordering text := coalesce(payload->>'sort','name');
  visible text[] := array['presence','lastSeen','team','friends','training','config','rank','avatar','goals','riot'];
begin
  if uid is null or action is null or jsonb_typeof(payload) is distinct from 'object' then
    raise exception 'invalid_input';
  end if;
  select * into self_profile from people where user_id=uid;
  if not found then raise exception 'not_allowed'; end if;
  if action like 'friends.challenge%' then return aim_social.challenge_api(uid,action,payload); end if;

  if action='friends.privacy' then
    preferences := payload->'privacy';
    if jsonb_typeof(preferences) is distinct from 'object'
      or jsonb_typeof(preferences->'discoverable') is distinct from 'boolean'
      or preferences - visible - 'discoverable' <> '{}'::jsonb then raise exception 'invalid_input'; end if;
    foreach field_name in array visible loop
      if preferences ? field_name and (jsonb_typeof(preferences->field_name) <> 'string'
         or preferences->>field_name not in ('private','friends','team','staff','public')) then
        raise exception 'invalid_input';
      end if;
    end loop;
    update people set privacy=preferences where user_id=uid
      and privacy=coalesce(payload->'previous',self_profile.privacy);
    if not found then raise exception 'privacy_changed'; end if;
    return jsonb_build_object('ok',true);
  elsif action='friends.status' then
    if coalesce(payload->>'status','') not in ('online','training','dnd','invisible','offline') then
      raise exception 'invalid_input';
    end if;
    update people set presence=payload->>'status',last_seen=now() where user_id=uid;
    return jsonb_build_object('ok',true);
  elsif action='friends.list' then
    if length(needle)>80 or match_status not in ('all','online','offline','training','dnd')
       or ordering not in ('name','recent','status') then raise exception 'invalid_input'; end if;
    with mine as (
      select case when r.sender=uid then r.recipient else r.sender end as person,
        case when r.state='accepted' then 'friends'
             when r.sender=uid then 'outgoing' else 'incoming' end as category,
        r.changed_at
      from relations r where (r.sender=uid or r.recipient=uid) and r.state in ('accepted','pending')
        and not aim_social.blocked(r.sender,r.recipient)
    ), enriched as (
      select m.*,p.public_id,aim_social.display_name(m.person) as username,
        case when p.presence='invisible' or p.last_seen is null or p.last_seen<now()-interval '120 seconds'
                  or not coalesce(aim_social.can_share(uid,m.person,'presence'),false)
             then 'offline' else p.presence end as status
      from mine m join people p on p.user_id=m.person
    ), ranked as (
      select e.*,row_number() over(partition by category order by
        case when ordering='status' then (case status when 'online' then 1 when 'training' then 2 when 'dnd' then 3 else 4 end) end,
        case when ordering='recent' or category<>'friends' then changed_at end desc,
        lower(username),person) as position
      from enriched e
      where category<>'friends' or ((needle='' or strpos(lower(username),needle)>0 or public_id::text=needle)
        and (match_status='all' or status=match_status))
    ), blocked_people as (
      select p.public_id,p.user_id,row_number() over(order by b.created_at desc,p.user_id) as position
      from blocks b join people p on p.user_id=b.target where b.actor=uid
    ), cards as (
      select category,position,aim_social.friend_card(uid,person) as profile_card
      from ranked where position between page_num*30+1 and (page_num+1)*30
      union all
      select 'blocked',position,jsonb_build_object('id',user_id,'publicId',public_id)
      from blocked_people where position between page_num*30+1 and (page_num+1)*30
    )
    select jsonb_build_object(
      'me',aim_social.card(uid,uid),'privacy',self_profile.privacy,'presence',self_profile.presence,
      'counts',jsonb_build_object('friends',(select count(*) from ranked where category='friends'),
          'incoming',(select count(*) from ranked where category='incoming'),
          'outgoing',(select count(*) from ranked where category='outgoing'),
          'blocked',(select count(*) from blocked_people)),
      'friends',coalesce(jsonb_agg(profile_card order by position) filter(where category='friends'),'[]'::jsonb),
      'incoming',coalesce(jsonb_agg(profile_card order by position) filter(where category='incoming'),'[]'::jsonb),
      'outgoing',coalesce(jsonb_agg(profile_card order by position) filter(where category='outgoing'),'[]'::jsonb),
      'blocked',coalesce(jsonb_agg(profile_card order by position) filter(where category='blocked'),'[]'::jsonb)
    ) into rows_json from cards;
    return rows_json;
  elsif action='friends.search' then
    if length(needle) not between 3 and 80 then raise exception 'invalid_input'; end if;
    perform aim_social.rate(uid,'find_people',30,60);
    with matches as (
      select p.user_id,lower(aim_social.display_name(p.user_id)) as username
      from people p where p.user_id<>uid and p.privacy->'discoverable'='true'::jsonb
        and not aim_social.blocked(uid,p.user_id)
        and (p.public_id::text=needle or strpos(lower(aim_social.display_name(p.user_id)),needle)>0)
      order by username,p.user_id limit 31 offset page_num*30
    )
    select coalesce(jsonb_agg(aim_social.friend_card(uid,m.user_id) || jsonb_build_object(
      'relationship',case when r.state='accepted' then 'friend'
        when r.state='pending' and r.sender=uid then 'outgoing'
        when r.state='pending' then 'incoming' else 'none' end)
        order by m.username,m.user_id),'[]'::jsonb) into rows_json
    from matches m left join relations r on least(r.sender,r.recipient)=least(uid,m.user_id)
       and greatest(r.sender,r.recipient)=greatest(uid,m.user_id);
    return jsonb_build_object('players',rows_json-30,'more',jsonb_array_length(rows_json)>30);
  end if;

  peer := (payload->>'id')::uuid;
  if peer is null or uid=peer then raise exception 'invalid_input'; end if;
  if not exists(select from people p where p.user_id=peer) then raise exception 'not_allowed'; end if;
  if action='friends.profile' then
    if aim_social.blocked(uid,peer) or not (aim_social.are_friends(uid,peer) or exists(
      select from people p where p.user_id=peer and p.privacy->'discoverable'='true'::jsonb
    )) then raise exception 'not_allowed'; end if;
    profile := aim_social.friend_card(uid,peer);
    if aim_social.can_share(uid,peer,'friends') then
      -- A public friend list must never reveal an undiscoverable or blocked third party.
      with shared as (
        select case when r.sender=peer then r.recipient else r.sender end as friend_id
        from relations r where (r.sender=peer or r.recipient=peer) and r.state='accepted'
      )
      select coalesce(jsonb_agg(aim_social.card(uid,x.friend_id)-'avatar' order by x.friend_id),'[]'::jsonb)
        into rows_json
        from (select s.friend_id from shared s join people p on p.user_id=s.friend_id
          where p.privacy->'discoverable'='true'::jsonb and not aim_social.blocked(s.friend_id,uid)
          order by s.friend_id limit 31 offset page_num*30) x;
      profile := profile || jsonb_build_object('friends',rows_json-30,'more',jsonb_array_length(rows_json)>30);
    end if;
    if aim_social.can_share(uid,peer,'goals') then
      profile := profile || jsonb_build_object('goals',(
        select p.profile->'goals' from public.aim_account_player_profiles p where p.user_id=peer
      ));
    end if;
    return profile || jsonb_build_object('canReadTraining',aim_social.can_share(uid,peer,'training'));
  end if;

  -- Opposite requests, removals and blocks share one lock regardless of direction.
  perform pg_advisory_xact_lock(hashtextextended(least(peer,uid)::text || greatest(peer,uid)::text,14712));
  if action='friends.unblock' then
    delete from blocks b where b.actor=uid and b.target=peer;
    return jsonb_build_object('ok',true);
  elsif action='friends.block' then
    insert into blocks(actor,target) values(uid,peer) on conflict do nothing;
    -- Keep the cooldown tombstone. Blocking then unblocking must not bypass a refusal.
    update relations r set state='removed',changed_at=now()
      where least(r.sender,r.recipient)=least(uid,peer)
        and greatest(r.sender,r.recipient)=greatest(uid,peer) and state in ('pending','accepted');
    delete from friend_challenges c where (c.sender=uid and c.recipient=peer) or (c.sender=peer and c.recipient=uid);
    delete from notifications n where n.team_id is null
      and ((n.actor=uid and n.recipient=peer) or (n.actor=peer and n.recipient=uid));
    perform aim_social.touch(peer);
    return jsonb_build_object('ok',true);
  end if;
  if aim_social.blocked(uid,peer) then raise exception 'not_allowed'; end if;
  select * into rel from relations r where least(r.sender,r.recipient)=least(uid,peer)
                                      and greatest(r.sender,r.recipient)=greatest(uid,peer) for update;
  if action='friends.request' then
    if rel.state='pending' and rel.sender=uid then return jsonb_build_object('ok',true); end if;
    if rel.state in ('pending','accepted') then raise exception 'relation_exists'; end if;
    if not exists(select from people p where p.user_id=peer and p.privacy->'discoverable'='true'::jsonb) then
      raise exception 'not_allowed';
    end if;
    if rel.changed_at > now()-interval '24 hours' and (rel.sender=uid or rel.state='removed') then
      raise exception 'request_cooldown';
    end if;
    perform aim_social.rate(uid,'friend_requests',10,3600);
    if rel.sender is not null then
      delete from relations r where r.sender=rel.sender and r.recipient=rel.recipient;
    end if;
    insert into relations(sender,recipient,state) values(uid,peer,'pending');
    perform aim_social.notify(peer,'friend_request',uid,null,'{}'::jsonb);
  elsif action in ('friends.accept','friends.decline') and rel.recipient=uid and rel.state='pending' then
    update relations r set state=case when action='friends.accept' then 'accepted' else 'declined' end,
      changed_at=now() where r.sender=peer and r.recipient=uid;
    delete from notifications n where n.recipient=uid and n.actor=peer and n.kind='friend_request';
    if action='friends.accept' then perform aim_social.notify(peer,'friend_accepted',uid,null,'{}'::jsonb);
    else perform aim_social.touch(peer); end if;
  elsif action='friends.cancel' and rel.sender=uid and rel.state='pending' then
    update relations r set state='cancelled',changed_at=now() where r.sender=uid and r.recipient=peer;
    delete from notifications n where n.recipient=peer and n.actor=uid and n.kind='friend_request';
    perform aim_social.touch(peer);
  elsif action='friends.remove' and rel.state='accepted' then
    update relations r set state='removed',changed_at=now() where r.sender=rel.sender and r.recipient=rel.recipient;
    delete from friend_challenges c where (c.sender=uid and c.recipient=peer) or (c.sender=peer and c.recipient=uid);
    perform aim_social.touch(peer);
  else
    raise exception 'not_allowed';
  end if;
  return jsonb_build_object('ok',true);
end
$$;

revoke all on function aim_social.are_friends(uuid,uuid),
  aim_social.friend_card(uuid,uuid),
  aim_social.friend_challenge_value(uuid,aim_social.friend_challenges),
  aim_social.challenge_api(uuid,text,jsonb),
  aim_social.friends_api(uuid,text,jsonb)
  from public, anon, authenticated;

-- Authenticated entry point and mutation replay protection are provided by the social dispatcher.


create table aim_social.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 64 and name !~ '[[:cntrl:]]'),
  tag text not null check (tag ~ '^[A-Z0-9_-]{2,10}$'),
  is_public boolean not null default false,
  recruiting boolean not null default false,
  settings jsonb not null default '{}' check (jsonb_typeof(settings)='object' and octet_length(settings::text)<=10000),
  logo text check (char_length(logo)<=55000),
  banner text check (char_length(banner)<=195000),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create index team_public_search on aim_social.teams (lower(name),id)
  where is_public and archived_at is null;

create table aim_social.team_roles (
  team_id uuid not null references aim_social.teams on delete cascade,
  role text not null check (role in ('owner','manager','head_coach','assistant_coach','analyst','captain','player','substitute')),
  permissions text[] not null default '{}' check (
    permissions <@ array['invite','stats','routines','calendar','reports','members','staff']::text[]
    and cardinality(permissions)<=7 and array_position(permissions,null) is null
  ),
  primary key (team_id,role)
);

create table aim_social.members (
  team_id uuid not null references aim_social.teams on delete cascade,
  user_id uuid not null references aim_social.people(user_id) on delete cascade,
  role text not null default 'player',
  joined_at timestamptz not null default now(),
  primary key (team_id,user_id),
  foreign key (team_id,role) references aim_social.team_roles(team_id,role)
);
create index team_member_user on aim_social.members(user_id,team_id);
create index team_member_role on aim_social.members(team_id,role);
create unique index team_single_owner on aim_social.members(team_id) where role='owner';

-- A link is single-use, time limited and stored as a digest. A direct invitation is bound to an account.
create table aim_social.team_invitations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null,
  sender_id uuid not null,
  recipient_id uuid references aim_social.people(user_id) on delete cascade,
  code_digest bytea unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '48 hours'),
  foreign key(team_id,sender_id) references aim_social.members(team_id,user_id) on delete cascade,
  check ((recipient_id is null) <> (code_digest is null)),
  check (sender_id <> recipient_id),
  unique(team_id,recipient_id)
);
create index team_invites_recipient on aim_social.team_invitations(recipient_id,expires_at);
create index team_invites_sender on aim_social.team_invitations(team_id,sender_id);

create table aim_social.team_applications (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references aim_social.teams on delete cascade,
  user_id uuid not null references aim_social.people(user_id) on delete cascade,
  message text not null default '' check (char_length(message)<=500),
  created_at timestamptz not null default now(),
  unique(team_id,user_id)
);
create index team_applications_user on aim_social.team_applications(user_id,created_at);

-- RLS defaults to no access. The only caller is the validated private dispatcher.
alter table aim_social.teams enable row level security;
alter table aim_social.team_roles enable row level security;
alter table aim_social.members enable row level security;
alter table aim_social.team_invitations enable row level security;
alter table aim_social.team_applications enable row level security;
revoke all on aim_social.teams,aim_social.team_roles,aim_social.members,
  aim_social.team_invitations,aim_social.team_applications from public,anon,authenticated;

create function aim_social.permitted(actor uuid,team_id uuid,permission text)
returns boolean language sql stable security invoker set search_path=pg_catalog,aim_social,pg_temp as $$
  select exists (
    select 1 from aim_social.members m join aim_social.teams t on t.id=m.team_id
    join aim_social.team_roles r on r.team_id=m.team_id and r.role=m.role
    where m.user_id=$1 and m.team_id=$2 and t.archived_at is null
      and ($3='member' or $3=any(r.permissions))
  )
$$;

-- Closing the owner's account preserves shared records while cutting off all access.
create function aim_social.archive_orphaned_team() returns trigger
language plpgsql security definer set search_path=pg_catalog,aim_social,pg_temp as $$
begin
  update aim_social.teams set archived_at=clock_timestamp(),version=version+1 where id=old.team_id;
  return old;
end
$$;
create trigger team_owner_removed after delete on aim_social.members
  for each row when (old.role='owner') execute function aim_social.archive_orphaned_team();

create function aim_social.team_emblem(image text,size_limit integer) returns text
language plpgsql immutable security invoker set search_path=pg_catalog,aim_social,pg_temp as $$
declare bytes bytea;
begin
  if image is null or image='' then return null; end if;
  if length(image)>size_limit or image !~ '^data:image/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'invalid_image';
  end if;
  bytes:=decode(split_part(image,',',2),'base64');
  if octet_length(bytes)<22 or substring(bytes from 9 for 7)<>convert_to('WEBPVP8','UTF8') then
    raise exception 'invalid_image';
  end if;
  return image;
end
$$;

create function aim_social.team_details(data jsonb) returns jsonb
language plpgsql immutable security invoker set search_path=pg_catalog,aim_social,pg_temp as $$
declare v text; k text; result jsonb:='{}'; social_link text;
begin
  foreach k in array array['description','region','language','goals','level','wanted','discord','socials'] loop
    v:=btrim(coalesce(data->>k,''));
    if length(v)>(case k when 'description' then 1000 when 'goals' then 600
      when 'wanted' then 500 when 'socials' then 800 when 'discord' then 150 else 50 end)
      or v ~ '[[:cntrl:]]' and k in ('region','language','level','discord') then
      raise exception 'invalid_team';
    end if;
    if k='discord' and v<>'' and v !~ '^https://(discord\.gg/|discord\.com/invite/)[a-zA-Z0-9_-]+$' then
      raise exception 'invalid_discord';
    end if;
    if k='socials' then
      foreach social_link in array string_to_array(v,chr(10)) loop
        if btrim(social_link) !~ '^https://[a-zA-Z0-9.-]+(/[a-zA-Z0-9_?&=/%.#~-]*)?$' then
          raise exception 'invalid_link';
        end if;
      end loop;
    end if;
    if v<>'' then result:=result||jsonb_build_object(k,v); end if;
  end loop;
  return result;
end
$$;

create function aim_social.team_summary(t aim_social.teams) returns jsonb
language sql stable security invoker set search_path=pg_catalog,aim_social,pg_temp as $$
  select jsonb_build_object('id',t.id,'name',t.name,'tag',t.tag,
    'public',t.is_public,'recruiting',t.recruiting,'version',t.version,'settings',t.settings,
    'size',(select count(*) from aim_social.members m where m.team_id=t.id))
$$;

create function aim_social.team_add_member(tid uuid,uid uuid) returns void
language plpgsql security invoker set search_path=pg_catalog,aim_social,pg_temp as $$
declare recipient uuid;
begin
  insert into aim_social.members(team_id,user_id,role) values(tid,uid,'player')
    on conflict(team_id,user_id) do nothing;
  if not found then return; end if;
  delete from aim_social.team_applications where team_id=tid and user_id=uid;
  delete from aim_social.team_invitations where team_id=tid and recipient_id=uid;
  for recipient in select user_id from aim_social.members where team_id=tid and user_id<>uid loop
    if not aim_social.blocked(recipient,uid) then perform aim_social.notify(recipient,'team_member',uid,tid); end if;
  end loop;
end
$$;

revoke all on function aim_social.permitted(uuid,uuid,text),
  aim_social.archive_orphaned_team(),aim_social.team_emblem(text,integer),
  aim_social.team_details(jsonb),aim_social.team_summary(aim_social.teams),
  aim_social.team_add_member(uuid,uuid) from public,anon,authenticated;

create function aim_social.teams_api(actor uuid,action text,payload jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,aim_social,pg_temp as $$
declare
  tid uuid:=(payload->>'teamId')::uuid;
  target uuid:=(payload->>'target')::uuid;
  page_no int:=greatest(0,least(10000,coalesce((payload->>'page')::int,0)));
  team_record aim_social.teams%rowtype;
  invitation aim_social.team_invitations%rowtype;
  application aim_social.team_applications%rowtype;
  my_role text;
  target_role text;
  new_role text:=payload->>'role';
  rights text[];
  owner_id uuid;
  query_text text:=lower(btrim(coalesce(payload->>'query','')));
  plain_code text:=payload->>'code';
  code_hash bytea;
  result jsonb;
  rows_json jsonb;
  recipient uuid;
  item_id uuid;
begin
  if actor is null or not exists(select 1 from aim_social.people p where p.user_id=actor) then
    raise exception 'not_authenticated';
  end if;

  if action='teams.list' then
    select jsonb_build_object(
      'teams',coalesce((
        select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'tag',t.tag,
          'role',m.role,'permissions',r.permissions) order by lower(t.name),t.id)
        from aim_social.members m join aim_social.teams t on t.id=m.team_id
        join aim_social.team_roles r using(team_id,role)
        where m.user_id=actor and t.archived_at is null
      ),'[]'::jsonb),
      'invitations',coalesce((
        select jsonb_agg(jsonb_build_object('id',i.id,'teamId',i.team_id,'name',t.name,
          'tag',t.tag,'from',aim_social.display_name(i.sender_id),'expiresAt',i.expires_at) order by i.created_at desc)
        from aim_social.team_invitations i join aim_social.teams t on t.id=i.team_id
        where i.recipient_id=actor and i.expires_at>now() and t.archived_at is null
          and aim_social.permitted(i.sender_id,i.team_id,'invite') and not aim_social.blocked(actor,i.sender_id)
      ),'[]'::jsonb),
      'applications',coalesce((
        select jsonb_agg(jsonb_build_object('id',a.id,'teamId',t.id,'name',t.name) order by a.created_at desc)
        from aim_social.team_applications a join aim_social.teams t on t.id=a.team_id
        where a.user_id=actor and t.archived_at is null and t.is_public and t.recruiting
      ),'[]'::jsonb)
    ) into result;
    return result;
  end if;

  if action='teams.directory' then
    if length(query_text)>64 then raise exception 'invalid_query'; end if;
    select coalesce(jsonb_agg(aim_social.team_summary(t)),'[]'::jsonb) into rows_json
      from (
        select x.* from aim_social.teams x
        where x.archived_at is null and x.is_public
          and (query_text='' or strpos(lower(x.name||' '||x.tag),query_text)>0)
          and not exists(select 1 from aim_social.members m where m.team_id=x.id and m.user_id=actor)
          and not exists(select 1 from aim_social.members m where m.team_id=x.id
            and m.role='owner' and aim_social.blocked(actor,m.user_id))
        order by x.recruiting desc,lower(x.name),x.id offset page_no*20 limit 20
      ) t;
    return jsonb_build_object('teams',rows_json);
  end if;

  if action='teams.create' then
    perform aim_social.rate(actor,'team_create',6,3600);
    insert into aim_social.teams(name,tag,is_public,recruiting,settings,logo,banner)
    values(btrim(payload->>'name'),upper(btrim(payload->>'tag')),coalesce((payload->>'public')::boolean,false),
      coalesce((payload->>'recruiting')::boolean,false),aim_social.team_details(payload),
      aim_social.team_emblem(payload->>'logo',55000),aim_social.team_emblem(payload->>'banner',195000))
    returning id into tid;
    insert into aim_social.team_roles(team_id,role,permissions) values
      (tid,'owner',array['invite','stats','routines','calendar','reports','members','staff']),
      (tid,'manager',array['invite','stats','calendar','reports','members','staff']),
      (tid,'head_coach',array['invite','stats','routines','calendar','reports','staff']),
      (tid,'assistant_coach',array['stats','routines','calendar','staff']),
      (tid,'analyst',array['stats','reports','staff']),
      (tid,'captain',array['invite','calendar']),
      (tid,'player','{}'),(tid,'substitute','{}');
    insert into aim_social.members(team_id,user_id,role) values(tid,actor,'owner');
    return jsonb_build_object('id',tid);
  end if;

  if action in ('teams.preview','teams.join') then
    if plain_code is null or plain_code !~ '^[a-f0-9]{64}$' then raise exception 'invalid_invitation'; end if;
    code_hash:=sha256(convert_to(plain_code,'UTF8'));
    select i.team_id into tid from aim_social.team_invitations i where i.code_digest=code_hash;
    if tid is null then raise exception 'invalid_invitation'; end if;
  end if;

  -- All changes to a given team serialize here, before validating membership and permissions.
  if action in ('teams.get','teams.preview') then
    select * into team_record from aim_social.teams t where t.id=tid and t.archived_at is null;
  else
    select * into team_record from aim_social.teams t where t.id=tid and t.archived_at is null for update;
  end if;
  if team_record.id is null then raise exception 'team_unavailable'; end if;
  select m.role into my_role from aim_social.members m where m.team_id=tid and m.user_id=actor;
  select m.user_id into owner_id from aim_social.members m where m.team_id=tid and m.role='owner';
  if owner_id is null then raise exception 'team_unavailable'; end if;

  if action in ('teams.accept','teams.decline','teams.preview','teams.join') then
    select * into invitation from aim_social.team_invitations i
      where i.team_id=tid and i.expires_at>clock_timestamp() and
       ((action in ('teams.accept','teams.decline') and i.recipient_id=actor and i.id=(payload->>'id')::uuid)
        or (action in ('teams.preview','teams.join') and i.code_digest=code_hash));
    if not found or not aim_social.permitted(invitation.sender_id,tid,'invite')
       or aim_social.blocked(actor,invitation.sender_id) or aim_social.blocked(actor,owner_id)
       or my_role is not null then raise exception 'invalid_invitation'; end if;
    if action='teams.preview' then
      return jsonb_build_object('team',aim_social.team_summary(team_record),'expiresAt',invitation.expires_at);
    end if;
    if action<>'teams.decline' then
      if payload->'consent' is distinct from 'true'::jsonb then raise exception 'consent_required'; end if;
      perform aim_social.team_add_member(tid,actor);
    end if;
    delete from aim_social.team_invitations where id=invitation.id;
    return jsonb_build_object('id',tid);
  end if;

  if action='teams.apply' then
    if not team_record.is_public or not team_record.recruiting or my_role is not null
      or aim_social.blocked(actor,owner_id) then raise exception 'team_unavailable'; end if;
    if payload->'consent' is distinct from 'true'::jsonb then raise exception 'consent_required'; end if;
    perform aim_social.rate(actor,'team_apply',8,900);
    insert into aim_social.team_applications(team_id,user_id,message)
      values(tid,actor,btrim(coalesce(payload->>'message','')))
      on conflict (team_id,user_id) do nothing;
    if found then
      perform aim_social.notify(owner_id,'team_application',actor,tid);
    end if;
    return jsonb_build_object('id',tid);
  end if;
  if action='teams.withdraw' then
    delete from aim_social.team_applications where team_id=tid and user_id=actor;
    return jsonb_build_object('ok',true);
  end if;

  if my_role is null then raise exception 'team_unavailable'; end if;
  if action='teams.get' then
    select jsonb_build_object(
      'team',aim_social.team_summary(team_record)||jsonb_build_object('logo',team_record.logo,'banner',team_record.banner),
      'members',coalesce((
        select jsonb_agg((aim_social.card(actor,m.user_id)-'avatar') ||
          jsonb_build_object('role',m.role,'id',m.user_id,'joinedAt',m.joined_at))
        from (
          select x.* from aim_social.members x where x.team_id=tid
            and (x.user_id=actor or not aim_social.blocked(actor,x.user_id))
          order by (x.role='owner') desc,x.joined_at,x.user_id offset page_no*40 limit 40
        ) m
      ),'[]'::jsonb),
      'roles',(select jsonb_object_agg(role,permissions) from aim_social.team_roles where team_id=tid),
      'role',my_role,
      'applications',case when aim_social.permitted(actor,tid,'invite') then coalesce((
        select jsonb_agg(jsonb_build_object('id',a.id,'name',aim_social.display_name(a.user_id),'message',a.message,
          'publicId',p.public_id,'createdAt',a.created_at) order by a.created_at)
        from aim_social.team_applications a join aim_social.people p on p.user_id=a.user_id
        where a.team_id=tid and not aim_social.blocked(actor,a.user_id)
      ),'[]'::jsonb) else '[]'::jsonb end,
      'invitations',case when aim_social.permitted(actor,tid,'invite') then coalesce((
        select jsonb_agg(jsonb_build_object('id',i.id,'expiresAt',i.expires_at,
          'to',case when i.recipient_id is not null then aim_social.display_name(i.recipient_id) end) order by i.expires_at)
        from aim_social.team_invitations i where i.team_id=tid and i.expires_at>now()
          and (i.recipient_id is null or not aim_social.blocked(actor,i.recipient_id))
      ),'[]'::jsonb) else '[]'::jsonb end
    ) into result;
    return result;
  end if;

  if action in ('teams.invite','teams.link','teams.revoke','teams.review') then
    if not aim_social.permitted(actor,tid,'invite') then raise exception 'forbidden'; end if;
    if action='teams.revoke' then
      delete from aim_social.team_invitations where team_id=tid and id=(payload->>'id')::uuid;
      return jsonb_build_object('ok',true);
    end if;
    if action='teams.review' then
      select * into application from aim_social.team_applications a
        where a.team_id=tid and a.id=(payload->>'id')::uuid;
      if not found or aim_social.blocked(actor,application.user_id)
        or aim_social.blocked(owner_id,application.user_id) or application.user_id=actor
        or coalesce(payload->>'decision','') not in ('accept','decline')
        then raise exception 'invalid_application'; end if;
      if payload->>'decision'='accept' then perform aim_social.team_add_member(tid,application.user_id); end if;
      delete from aim_social.team_applications where id=application.id;
      perform aim_social.notify(application.user_id,'team_decision',actor,tid,
        jsonb_build_object('decision',payload->>'decision','name',team_record.name));
      return jsonb_build_object('id',tid);
    end if;
    perform aim_social.rate(actor,'team_invite',20,900);
    delete from aim_social.team_invitations where team_id=tid and expires_at<=now();
    if action='teams.link' then
      plain_code:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
      insert into aim_social.team_invitations(team_id,sender_id,code_digest)
        values(tid,actor,sha256(convert_to(plain_code,'UTF8'))) returning id into item_id;
      return jsonb_build_object('id',item_id,'code',plain_code);
    end if;
    if target is null or target=actor or aim_social.blocked(actor,target) or aim_social.blocked(owner_id,target)
      or exists(select 1 from aim_social.members where team_id=tid and user_id=target)
      or not exists(select 1 from aim_social.people p where p.user_id=target
        and (p.privacy->>'discoverable'='true' or aim_social.are_friends(actor,target) or p.public_id=(payload->>'publicId')::uuid))
      then raise exception 'player_unavailable'; end if;
    insert into aim_social.team_invitations(team_id,sender_id,recipient_id)
      values(tid,actor,target) on conflict (team_id,recipient_id) do nothing returning id into item_id;
    if not found then raise exception 'already_invited'; end if;
    perform aim_social.notify(target,'team_invite',actor,tid,jsonb_build_object('name',team_record.name));
    return jsonb_build_object('id',item_id);
  end if;

  if action in ('teams.leave','teams.kick') then
    if action='teams.leave' then target:=actor; end if;
    select m.role into target_role from aim_social.members m where m.team_id=tid and m.user_id=target;
    if target_role is null or target_role='owner' then raise exception 'cannot_remove_owner'; end if;
    if action='teams.kick' and (not aim_social.permitted(actor,tid,'members') or target=actor
      or (my_role<>'owner' and (target_role not in ('player','substitute','captain') or aim_social.permitted(target,tid,'members'))))
      then raise exception 'forbidden'; end if;
    delete from aim_social.members where team_id=tid and user_id=target;
    if action='teams.kick' and not aim_social.blocked(actor,target) then
      perform aim_social.notify(target,'team_removed',actor,tid,jsonb_build_object('name',team_record.name));
    end if;
    return jsonb_build_object('ok',true);
  end if;

  if action='teams.update' then
    if my_role<>'owner' and not (my_role='manager' and aim_social.permitted(actor,tid,'members')) then
      raise exception 'forbidden';
    end if;
    if (payload->>'version')::integer is distinct from team_record.version then raise exception 'team_changed'; end if;
    update aim_social.teams set name=btrim(payload->>'name'),tag=upper(btrim(payload->>'tag')),
      settings=aim_social.team_details(payload),is_public=coalesce((payload->>'public')::boolean,false),
      recruiting=coalesce((payload->>'recruiting')::boolean,false),
      logo=case when payload?'logo' then aim_social.team_emblem(payload->>'logo',55000) else logo end,
      banner=case when payload?'banner' then aim_social.team_emblem(payload->>'banner',195000) else banner end,
      version=version+1 where id=tid returning * into team_record;
    if not team_record.is_public or not team_record.recruiting then
      delete from aim_social.team_applications where team_id=tid;
    end if;
    return jsonb_build_object('id',tid);
  end if;

  if my_role<>'owner' then raise exception 'forbidden'; end if;
  if action='teams.archive' then
    update aim_social.teams set archived_at=clock_timestamp(),version=version+1 where id=tid;
    delete from aim_social.team_applications where team_id=tid;
    delete from aim_social.team_invitations where team_id=tid;
    for recipient in select user_id from aim_social.members where team_id=tid and user_id<>actor loop
      if not aim_social.blocked(actor,recipient) then
        perform aim_social.notify(recipient,'team_archived',actor,tid,jsonb_build_object('name',team_record.name));
      end if;
    end loop;
    return jsonb_build_object('ok',true);
  end if;

  if action='teams.permissions' then
    if new_role='owner' or jsonb_typeof(payload->'permissions') is distinct from 'array' then raise exception 'invalid_role'; end if;
    if (payload->>'version')::integer is distinct from team_record.version then raise exception 'team_changed'; end if;
    select coalesce(array_agg(distinct value),'{}') into rights from jsonb_array_elements_text(payload->'permissions');
    update aim_social.team_roles set permissions=rights where team_id=tid and role=new_role;
    if not found then raise exception 'invalid_role'; end if;
    if not 'invite'=any(rights) then
      delete from aim_social.team_invitations i using aim_social.members m
        where i.team_id=tid and m.team_id=tid and m.role=new_role and i.sender_id=m.user_id;
    end if;
    update aim_social.teams set version=version+1 where id=tid;
    return jsonb_build_object('ok',true);
  end if;

  if action in ('teams.role','teams.transfer') then
    select m.role into target_role from aim_social.members m where m.team_id=tid and m.user_id=target;
    if not found or target=actor or aim_social.blocked(actor,target) then raise exception 'player_unavailable'; end if;
    if action='teams.transfer' then
      update aim_social.members set role='player' where team_id=tid and user_id=actor;
      new_role:='owner';
    elsif new_role is null or new_role='owner' then raise exception 'invalid_role';
    end if;
    update aim_social.members set role=new_role where team_id=tid and user_id=target;
    if not aim_social.permitted(target,tid,'invite') then
      delete from aim_social.team_invitations where team_id=tid and sender_id=target;
    end if;
    if action='teams.transfer' then
      delete from aim_social.team_invitations where team_id=tid and sender_id=actor;
    end if;
    update aim_social.teams set version=version+1 where id=tid;
    perform aim_social.notify(target,case when action='teams.transfer' then 'team_transfer' else 'team_role' end,actor,tid,
      jsonb_build_object('role',new_role));
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'invalid_action';
end
$$;
revoke all on function aim_social.teams_api(uuid,text,jsonb) from public,anon,authenticated;



-- One immutable plan and its selected recipients. Raw measurements stay in the
-- existing account stores. Removing a member revokes access and assignments.
create table aim_social.programs (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references aim_social.teams(id) on delete cascade,
  creator uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('routine','goal')),
  name text not null check (char_length(name) between 1 and 90),
  plan jsonb not null check (jsonb_typeof(plan)='object' and octet_length(plan::text)<=20000),
  starts date not null,
  ends date not null check (ends>=starts and ends-starts<=366),
  created_at timestamptz not null default now(),
  unique(team_id,id)
);
create index programs_by_team on aim_social.programs(team_id,created_at desc);
create index programs_by_creator on aim_social.programs(creator);

create table aim_social.assignments (
  program_id uuid not null,
  team_id uuid not null,
  player uuid not null,
  excluded text[] not null default '{}',
  notified text,
  primary key(program_id,player),
  foreign key(team_id,program_id) references aim_social.programs(team_id,id) on delete cascade,
  foreign key(team_id,player) references aim_social.members(team_id,user_id) on delete cascade
);
create index assignments_by_player on aim_social.assignments(player,team_id);

-- Revisions are append-only and all revisions inherit the original audience.
create table aim_social.feedback (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null,
  player uuid not null,
  author uuid not null references auth.users(id) on delete cascade,
  previous uuid unique references aim_social.feedback(id) on delete cascade,
  kind text not null check (kind in ('note','report')),
  audience text not null check (audience in ('staff','private','team')),
  topic text not null check (char_length(topic) between 1 and 80),
  comment text not null check (char_length(comment) between 1 and 3000),
  rating smallint,
  scale smallint not null check (scale in (10,100)),
  vod text check (vod is null or (char_length(vod)<=700 and vod ~ '^https://[^[:space:]<>]+$')),
  period_start date,
  period_end date,
  created_at timestamptz not null default now(),
  foreign key(team_id,player) references aim_social.members(team_id,user_id) on delete cascade,
  check (rating is null or rating between 0 and scale),
  check (kind='note' or (period_start is not null and period_end is not null and period_end>=period_start))
);
create index feedback_by_team on aim_social.feedback(team_id,player,created_at desc);
create index feedback_by_author on aim_social.feedback(author);
create table aim_social.coach_settings (
  team_id uuid primary key references aim_social.teams(id) on delete cascade,
  rankings boolean not null default false
);

alter table aim_social.programs enable row level security;
alter table aim_social.assignments enable row level security;
alter table aim_social.feedback enable row level security;
alter table aim_social.coach_settings enable row level security;
revoke all on aim_social.programs, aim_social.assignments, aim_social.feedback, aim_social.coach_settings from public, anon, authenticated;

-- Validate and rebuild the submitted plan to avoid storing client-supplied
-- completion, ownership, or other unrecognized fields.
create function aim_social.coach_plan(kind text, input jsonb)
returns jsonb language plpgsql immutable set search_path = pg_catalog, aim_social, pg_temp as $$
declare
  item jsonb; steps jsonb := '[]'; seconds integer; rest integer; reps integer;
  difficulty integer; frequency integer; target numeric; metric text;
  name text; software text; total_seconds integer := 0; total_steps integer := 0;
begin
  if kind not in ('routine','goal') or kind is null or jsonb_typeof(input) is distinct from 'object'
    or length(coalesce(input->>'instructions',''))>1400
    or length(coalesce(input->>'description',''))>600 then raise exception 'invalid_plan'; end if;
  if kind='goal' then
    metric := input->>'metric';
    target := (input->>'target')::numeric;
    if metric is null or metric not in ('minutes','sessions','days','streak','score','accuracy')
      or target is null or target<=0 or target>1e12 or (metric='accuracy' and target>100)
      or (metric in ('days','streak','sessions') and mod(target,1)<>0) then raise exception 'invalid_goal'; end if;
    name := btrim(input->>'exercise');
    software := input->>'software';
    if metric in ('score','accuracy') then
      if coalesce(length(name),0) not between 1 and 90 or software is null
        or software not in ('Aim Lab','Kovaak''s','Oblivity','Valorant')
        or coalesce((input->>'seconds')::integer,0) not between 1 and 7200 then raise exception 'invalid_goal'; end if;
    else name := null; software := null; end if;
    return jsonb_build_object('metric',metric,'target',target,'exercise',name,'software',software,
      'seconds',case when name is not null then (input->>'seconds')::integer end,'instructions',input->>'instructions');
  end if;
  difficulty := (input->>'difficulty')::integer;
  frequency := (input->>'frequency')::integer;
  if jsonb_typeof(input->'steps') is distinct from 'array' or jsonb_array_length(input->'steps') not between 1 and 10
    or coalesce(difficulty,0) not between 1 and 6 or coalesce(frequency,0) not between 1 and 7 then raise exception 'invalid_plan'; end if;
  for item in select value from jsonb_array_elements(input->'steps') loop
    name := btrim(item->>'exercise');
    software := item->>'software';
    seconds := (item->>'seconds')::integer;
    rest := (item->>'restSeconds')::integer;
    reps := (item->>'repetitions')::integer;
    target := (item->>'targetScore')::numeric;
    if coalesce(length(name),0) not between 1 and 90 or software is null
      or software not in ('Aim Lab','Kovaak''s','Oblivity','Valorant')
      or coalesce(seconds,0) not between 1 and 2700 or coalesce(rest,-1) not between 0 and 120
      or coalesce(reps,0) not between 1 and 30 or target<0 or target>1e12 then raise exception 'invalid_exercise'; end if;
    if exists (select 1 from jsonb_array_elements(steps) x where x->>'software'=software
      and lower(x->>'exercise')=lower(name)) then raise exception 'duplicate_exercise'; end if;
    total_seconds := total_seconds + (seconds+rest)*reps;
    total_steps := total_steps + reps * case when rest>0 then 2 else 1 end;
    steps := steps || jsonb_build_object('software',software,'exercise',name,'seconds',seconds,
      'restSeconds',rest,'repetitions',reps,'targetScore',target);
  end loop;
  if total_seconds>3600 or total_steps>100 then raise exception 'invalid_duration'; end if;
  return jsonb_build_object('steps',steps,'difficulty',difficulty,'frequency',frequency,
    'instructions',input->>'instructions','description',input->>'description');
end;
$$;

-- Score goals and routine repetitions require the exact trainer and exercise.
-- A previous record on the assignment day is excluded. No user-supplied progress
-- counters are accepted. Missing scores never satisfy a score target.
create function aim_social.coach_progress(kind text, plan jsonb, starts date, ends date, baseline text[], history jsonb)
returns jsonb language plpgsql stable set search_path = pg_catalog, aim_social, pg_temp as $$
declare
  rows_ jsonb; metric text := plan->>'metric'; target numeric := (plan->>'target')::numeric;
  measured numeric; elapsed integer; count_results integer; status_ text; details jsonb := '[]';
  frequency integer := (plan->>'frequency')::integer;
begin
  select coalesce(jsonb_agg(x),'[]'),coalesce(sum((x->>'durationSeconds')::integer),0),count(*)
    into rows_,elapsed,count_results
    from jsonb_array_elements(history) x
    where (x->>'date')::date between starts and least(current_date,ends)
      and not (md5(concat_ws('/',x->>'source',x->>'id'))=any(baseline))
      and (case when kind='routine' then exists(
        select 1 from jsonb_array_elements(plan->'steps') s
        where s->>'software'=x->>'software' and lower(s->>'exercise')=lower(btrim(x->>'exercise')))
        when metric in ('score','accuracy') then x->>'software'=plan->>'software'
          and lower(btrim(x->>'exercise'))=lower(plan->>'exercise') and x->>'durationSeconds'=plan->>'seconds'
        else true end);
  if kind='routine' then
    -- Each week has its own cap. Additional attempts cannot compensate for a
    -- missed week. A full repetition requires the prescribed time and target.
    with planned as (
      select week_no, least(frequency,ends-starts+1-week_no*7) as occurrences
      from generate_series(0,(ends-starts)/7) week_no
    ), totals as (
      select week_no, s->>'exercise' as exercise, (s->>'repetitions')::int*occurrences as expected,
        count(x) filter(where (x->>'durationSeconds')::int >= (s->>'seconds')::int
          and (s->>'targetScore' is null or (x->>'score')::numeric >= (s->>'targetScore')::numeric)) as completed
      from planned cross join jsonb_array_elements(plan->'steps') s
      left join jsonb_array_elements(rows_) x on ((x->>'date')::date-starts)/7=week_no
        and x->>'software'=s->>'software' and lower(btrim(x->>'exercise'))=lower(s->>'exercise')
      group by week_no, s, occurrences
    ) select sum(least(expected,completed)),sum(expected) into measured,target from totals;
  elsif metric='minutes' then measured := elapsed/60.0;
  elsif metric='sessions' then measured := count_results;
  elsif metric='days' then select count(distinct x->>'date') into measured from jsonb_array_elements(rows_) x;
  elsif metric='streak' then
    select coalesce(max(run),0) into measured from (
      select count(*) as run from (
        select d, d-(row_number() over(order by d))::int as grp
        from (select distinct (x->>'date')::date d from jsonb_array_elements(rows_) x) days_
      ) numbered group by grp
    ) streaks;
  elsif metric in ('score','accuracy') then select max((x->>metric)::numeric) into measured from jsonb_array_elements(rows_) x;
  end if;
  status_ := case when measured>target and kind='goal' then 'exceeded' when measured>=target then 'achieved'
    when current_date>ends then 'missed' when current_date=ends then 'overdue'
    when count_results=0 then 'assigned' else 'active' end;
  select coalesce(jsonb_agg(jsonb_build_object('date',v->>'date','exercise',v->>'exercise','software',v->>'software',
    'durationSeconds',v->'durationSeconds','score',v->'score','accuracy',v->'accuracy','provenance',v->>'provenance')),'[]')
    into details from (select x v from jsonb_array_elements(rows_) x order by x->>'date' desc limit 30) recent;
  return jsonb_build_object('value',measured,'target',target,'percent',least(100,round(coalesce(measured,0)*100/target,1)),
    'status',status_,'seconds',elapsed,'results',details);
end;
$$;


-- Reading assignments re-evaluates the source sessions and current permissions.
-- History is obtained once per player, never from a cached staff snapshot.
create function aim_social.coach_assignments(viewer uuid, subject uuid, team_filter uuid, records jsonb)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, aim_social, pg_temp as $$
declare
  row_ record; progress_ jsonb; updates jsonb := '[]'; event_ text;
begin
  if viewer<>subject and (team_filter is null or not permitted(viewer,team_filter,'stats')
    or blocked(viewer,subject) or not can_share(viewer,subject,'training')) then return updates; end if;
  for row_ in
    select p.*, a.excluded, a.notified, t.name as team_name
      from assignments a join programs p on p.id=a.program_id
      join teams t on t.id=a.team_id
      where a.player=subject and (team_filter is null or a.team_id=team_filter)
        and t.archived_at is null and not blocked(viewer,p.creator) and not blocked(subject,p.creator)
        and (p.kind<>'goal' or subject=viewer or can_share(viewer,subject,'goals'))
      order by p.created_at desc limit 60
  loop
    progress_ := coach_progress(row_.kind,row_.plan,row_.starts,row_.ends,row_.excluded,records);
    event_ := case when progress_->>'status' in ('achieved','exceeded')
      then case when row_.kind='routine' then 'routine_completed' else 'goal_achieved' end
      when progress_->>'status' in ('overdue','missed') and row_.kind='goal' then 'goal_overdue' end;
    if event_ is not null and row_.notified is distinct from event_ then
      update assignments set notified=event_ where program_id=row_.id and player=subject
        and notified is distinct from event_ and coalesce(notified,'') not in ('goal_achieved','routine_completed');
      if found then
        perform notify(subject,event_,row_.creator,row_.team_id,jsonb_build_object('id',row_.id,'player',subject));
        if row_.creator<>subject and permitted(row_.creator,row_.team_id,'stats')
          and can_share(row_.creator,subject,'training')
          and (row_.kind='routine' or can_share(row_.creator,subject,'goals')) then
          perform notify(row_.creator,event_,subject,row_.team_id,jsonb_build_object('id',row_.id,'player',subject));
        end if;
      end if;
    end if;
    updates := updates || jsonb_build_object('id',row_.id,'name',row_.name,'kind',row_.kind,'teamId',row_.team_id,
      'team',row_.team_name,'starts',row_.starts,'ends',row_.ends,'plan',row_.plan,'progress',progress_);
  end loop;
  return updates;
end;
$$;

create function aim_social.coach_api(actor uuid, action text, payload jsonb)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, aim_social, pg_temp as $$
declare
  tid uuid := (payload->>'teamId')::uuid; subject uuid; peer uuid; selected uuid[];
  item_ record; record_ jsonb; entries jsonb := '[]'; feedback_ jsonb; allowed boolean;
  id_ uuid; kind_ text; plan_ jsonb; from_ date; to_ date; subject_role text;
  previous_ aim_social.feedback%rowtype; audience_ text; ranking_ boolean := false;
  today date := current_date;
begin
  if actor is null then raise exception 'forbidden'; end if;
  if tid is not null and not permitted(actor,tid,'member') then raise exception 'forbidden'; end if;
  if action='coach.compare' or action='coach.roster' then
    if action='coach.roster' then
      if tid is null or not permitted(actor,tid,'stats') then raise exception 'forbidden'; end if;
      select rankings into ranking_ from coach_settings where team_id=tid;
      select array_agg(user_id order by user_id) into selected from (
        select user_id from members where team_id=tid and not blocked(actor,user_id) order by user_id
        offset greatest(0,coalesce((payload->>'offset')::int,0)) limit 11
      ) page;
    else
      if jsonb_typeof(payload->'ids') is distinct from 'array' or jsonb_array_length(payload->'ids') not between 1 and 9 then raise exception 'invalid_selection'; end if;
      select array_agg(distinct v::uuid) into selected from jsonb_array_elements_text(payload->'ids') v;
      selected := array_prepend(actor,array_remove(selected,actor));
    end if;
    foreach peer in array coalesce(selected[1:10],'{}') loop
      if peer is null or (action='coach.compare' and actor<>peer and not are_friends(actor,peer)) or blocked(actor,peer) then raise exception 'forbidden'; end if;
      allowed := peer=actor or coalesce(can_share(actor,peer,'training'),false);
      record_ := case when allowed then history(actor,peer) end;
      subject_role := null;
      if action='coach.roster' then select role into subject_role from members where user_id=peer and team_id=tid; end if;
      entries := entries || jsonb_build_object(
        'id',peer,'name',display_name(peer),'role',subject_role,'rank',card(actor,peer)->'rank',
        'config',case when action='coach.roster' then aim_social.config(actor,peer) end,
        'history',record_, 'assignments', case when action='coach.roster' and allowed then coach_assignments(actor,peer,tid,record_) else '[]'::jsonb end);
    end loop;
    return jsonb_build_object('players',entries,'rankings',coalesce(ranking_,false),'more',coalesce(cardinality(selected)>10,false));
  end if;
  if action='coach.list' then
    return jsonb_build_object('assignments',coach_assignments(actor,actor,tid,history(actor,actor)));
  end if;
  if action='coach.feedback' then
    -- Channel permissions and membership are rechecked on every read.
    select coalesce(jsonb_agg(to_jsonb(f) order by f.created_at desc),'[]') into feedback_ from (
      select f.id,f.team_id,f.player,display_name(f.player) as player_name,
        display_name(f.author) as author_name,f.author=actor as mine,f.previous,f.kind,f.audience,f.topic,
        f.comment,f.rating,f.scale,f.vod,f.period_start,f.period_end,f.created_at,t.name as team
      from feedback f join teams t on f.team_id=t.id join members m on m.team_id=f.team_id and m.user_id=actor
      where t.archived_at is null and (tid is null or f.team_id=tid)
        and not blocked(actor,f.author) and not blocked(actor,f.player)
        and (f.author=actor or (f.audience='private' and f.player=actor)
            or (f.audience='staff' and permitted(actor,f.team_id,'staff') and permitted(actor,f.team_id,'reports'))
            or (f.audience='team' and (f.player=actor or permitted(actor,f.team_id,'reports'))))
        and (f.audience<>'staff' or (permitted(actor,f.team_id,'staff') and permitted(actor,f.team_id,'reports')))
        and (f.player=actor or permitted(actor,f.team_id,'reports'))
        and (tid is not null or f.player=actor)
      order by f.created_at desc limit 100
    ) f;
    return jsonb_build_object('items',feedback_);
  end if;
  if tid is null then raise exception 'forbidden'; end if;
  perform 1 from teams where id=tid and archived_at is null for update;
  if not found or not permitted(actor,tid,'member') then raise exception 'forbidden'; end if;
  if action='coach.rankings' then
    if not permitted(actor,tid,'stats') or not permitted(actor,tid,'staff')
      or jsonb_typeof(payload->'enabled') is distinct from 'boolean' then raise exception 'forbidden'; end if;
    insert into coach_settings(team_id,rankings) values(tid,(payload->>'enabled')::boolean)
      on conflict(team_id) do update set rankings=excluded.rankings;
    return jsonb_build_object('ok',true);
  end if;
  if action='coach.create' then
    if not permitted(actor,tid,'routines') then raise exception 'forbidden'; end if;
    perform rate(actor,'coach_create',15,60);
    kind_ := payload->>'kind';
    plan_ := coach_plan(kind_,payload->'plan');
    from_ := (payload->>'starts')::date;
    to_ := (payload->>'ends')::date;
    if from_ is null or to_ is null or from_<today-1 or from_>today+366 or to_<today or to_<from_ or to_-from_>366 then raise exception 'invalid_date'; end if;
    if jsonb_typeof(payload->'players') is distinct from 'array' or jsonb_array_length(payload->'players') not between 1 and 100 then raise exception 'invalid_selection'; end if;
    select array_agg(distinct v::uuid) into selected from jsonb_array_elements_text(payload->'players') v;
    if exists(select from unnest(selected) p where p is null or not permitted(p,tid,'member') or blocked(actor,p)) then raise exception 'forbidden'; end if;
    insert into programs(team_id,creator,kind,name,plan,starts,ends)
      values(tid,actor,kind_,btrim(payload->>'name'),plan_,from_,to_) returning id into id_;
    foreach peer in array selected loop
      insert into assignments(team_id,program_id,player,excluded)
        select tid,id_,peer,coalesce(array_agg(md5(concat_ws('/',x->>'source',x->>'id'))),'{}')
        from jsonb_array_elements(case when from_<=today then history(peer,peer) else '[]' end) x
        where (x->>'date')::date>=from_;
      perform notify(peer,case when kind_='routine' then 'routine_assigned' else 'goal_assigned' end,actor,tid,jsonb_build_object('id',id_));
    end loop;
    return jsonb_build_object('id',id_,'assigned',cardinality(selected));
  end if;
  if action='coach.note' or action='coach.report' then
    if not permitted(actor,tid,'reports') then raise exception 'forbidden'; end if;
    perform rate(actor,'coach_feedback',30,60);
    subject := (payload->>'player')::uuid;
    audience_ := payload->>'audience';
    if subject is null or not permitted(subject,tid,'member') or blocked(actor,subject) or
      (audience_='staff' and not permitted(actor,tid,'staff')) then raise exception 'forbidden'; end if;
    kind_ := case when action='coach.note' then 'note' else 'report' end;
    if payload->>'previous' is not null then
      select * into previous_ from feedback where id=(payload->>'previous')::uuid and author=actor and team_id=tid
        and player=subject and kind=kind_ and audience=audience_ for update;
      if not found or exists(select from feedback where previous=previous_.id) then raise exception 'conflict'; end if;
    end if;
    if kind_='report' then
      from_ := (payload->>'from')::date;
      to_ := (payload->>'to')::date;
      if to_>today+1 or to_<from_ or from_ is null or to_ is null then raise exception 'invalid_date'; end if;
    end if;
    insert into feedback(team_id,player,author,previous,kind,audience,topic,comment,rating,scale,vod,period_start,period_end)
      values(tid,subject,actor,previous_.id,kind_,audience_,btrim(payload->>'topic'),btrim(payload->>'comment'),
        (payload->>'rating')::smallint,(payload->>'scale')::smallint,nullif(btrim(payload->>'vod'),''),from_,to_)
      returning id into id_;
    if audience_<>'staff' then
      perform notify(subject,case when kind_='note' then 'coach_note' else 'report_shared' end,actor,tid,jsonb_build_object('id',id_));
    end if;
    return jsonb_build_object('id',id_);
  end if;
  raise exception 'invalid_action';
end;
$$;

revoke all on function aim_social.coach_api(uuid,text,jsonb), aim_social.coach_assignments(uuid,uuid,uuid,jsonb),
  aim_social.coach_plan(text,jsonb), aim_social.coach_progress(text,jsonb,date,date,text[],jsonb)
  from public, anon, authenticated;


create table aim_social.events(
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references aim_social.teams on delete cascade,
  author uuid references auth.users on delete set null,
  kind text not null check (kind in ('training','scrim','match','tournament','individual','meeting','vod','review','routine','rest')),
  title text not null check(length(btrim(title)) between 1 and 120),
  starts timestamptz not null,
  minutes int not null check(minutes between 1 and 1440),
  details text not null default '' check(length(details)<=1400),
  created_at timestamptz not null default now(),
  unique(team_id,id)
);
create index social_events_schedule on aim_social.events(team_id,starts);
create index social_events_author on aim_social.events(author);
create table aim_social.attendance(
  event_id uuid, team_id uuid not null, person uuid,
  response text not null check(response in ('yes','no','maybe')),
  primary key(event_id,person),
  foreign key(team_id,event_id) references aim_social.events(team_id,id) on delete cascade,
  foreign key(team_id,person) references aim_social.members(team_id,user_id) on delete cascade
);
create index social_attendance_member on aim_social.attendance(team_id,person);
create table aim_social.reminders(
  event_id uuid references aim_social.events on delete cascade,
  person uuid references auth.users on delete cascade,
  primary key(event_id,person)
);
create index social_reminders_person on aim_social.reminders(person);
create table aim_social.messages(
  id bigint primary key generated always as identity,
  channel text not null,
  team_id uuid references aim_social.teams on delete cascade,
  sender uuid not null references auth.users on delete cascade,
  peer uuid references auth.users on delete cascade,
  sent_at timestamptz not null default clock_timestamp(),
  body text not null check(length(btrim(body)) between 1 and 2400),
  kind text not null check(kind in ('text','announcement','vod','report','routine','result'))
);
create index social_thread_idx on aim_social.messages(channel,id desc);
create index social_msg_team on aim_social.messages(team_id);
create index social_msg_sender on aim_social.messages(sender);
create index social_msg_peer on aim_social.messages(peer);
create table aim_social.receipts(
  person uuid references auth.users on delete cascade,
  channel text, last_id bigint not null, primary key(person,channel)
);
create table aim_social.flags(
  message_id bigint references aim_social.messages on delete cascade,
  reporter uuid references auth.users on delete cascade,
  reason text not null check(length(btrim(reason)) between 1 and 600),
  created_at timestamptz not null default now(),
  primary key(message_id,reporter)
);
create index flags_by_reporter on aim_social.flags(reporter);

create function aim_social.chat_api(actor uuid,action text,payload jsonb)
returns jsonb language plpgsql set search_path=pg_catalog,aim_social,pg_temp as $$
declare
  tid uuid:=(payload->>'teamId')::uuid; peer_id uuid:=(payload->>'peer')::uuid;
  scope text:=payload->>'scope'; thread text; who uuid; msg bigint; output jsonb;
  msg_type text:=coalesce(payload->>'kind','text'); content text:=btrim(payload->>'body');
begin
  if scope is null or scope not in ('dm','team','staff','coach') then raise exception 'invalid_input'; end if;
  if scope='dm' then
    if tid is not null or peer_id is null or not are_friends(actor,peer_id) then raise exception 'forbidden'; end if;
  else
    if not permitted(actor,tid,'member') then raise exception 'forbidden'; end if;
    if scope='staff' and not permitted(actor,tid,'staff') then raise exception 'forbidden'; end if;
    if scope='coach' and (not permitted(peer_id,tid,'member') or
        not (permitted(actor,tid,'staff') or permitted(peer_id,tid,'staff'))) then raise exception 'forbidden'; end if;
    if scope in ('team','staff') then peer_id:=null; end if;
  end if;
  if peer_id is not null and (actor=peer_id or blocked(actor,peer_id)) then raise exception 'forbidden'; end if;
  thread:=concat_ws(':',scope,tid,case when peer_id is not null then least(actor,peer_id) end,
    case when peer_id is not null then greatest(actor,peer_id) end);
  if action='chat.send' then
    if msg_type='announcement' and (scope<>'team' or not permitted(actor,tid,'staff')) then raise exception 'forbidden'; end if;
    if content is null or length(content) not between 1 and 2400 or
       (msg_type='vod' and content !~ '^https://[^[:space:]<>]+$') then raise exception 'invalid_input'; end if;
    perform rate(actor,'chat',18,60);
    if exists(select from messages m where m.channel=thread and m.sender=actor and m.body=content and m.sent_at>now()-interval '10 seconds') then
      raise exception 'rate_limited';
    end if;
    insert into messages(channel,team_id,sender,peer,kind,body) values(thread,tid,actor,peer_id,msg_type,content) returning id into msg;
    for who in select peer_id where peer_id is not null union all
      select m.user_id from members m where peer_id is null and m.team_id=tid and m.user_id<>actor
      and (scope<>'staff' or permitted(m.user_id,tid,'staff')) order by 1
    loop
      perform notify(who,case when msg_type='announcement' then 'announcement' else 'message' end,actor,tid,
        jsonb_build_object('scope',scope,'peer',case when peer_id is not null then actor end,'message',msg::text));
    end loop;
    return jsonb_build_object('id',msg::text);
  elsif action in ('chat.flag','chat.read') then
    select m.id into msg from messages m where m.channel=thread and m.id=(payload->>'id')::bigint and not blocked(actor,m.sender);
    if not found then raise exception 'forbidden'; end if;
    if action='chat.flag' then
      perform rate(actor,'flag',10,3600);
      insert into flags(message_id,reporter,reason) values(msg,actor,btrim(payload->>'reason')) on conflict do nothing;
    else
      insert into receipts as r(person,channel,last_id) values(actor,thread,msg)
        on conflict(person,channel) do update set last_id=excluded.last_id where r.last_id<excluded.last_id;
      if found and peer_id is not null then perform touch(peer_id); end if;
      update notifications n set read_at=now() where n.recipient=$1 and n.read_at is null and n.kind in ('message','announcement')
        and n.data->>'scope'=scope and n.team_id is not distinct from tid
        and (peer_id is null or n.actor=peer_id) and (n.data->>'message')::bigint<=msg;
      if found then perform touch(actor); end if;
    end if;
    return jsonb_build_object('ok',true);
  elsif action='chat.list' then
    select coalesce(jsonb_agg(q.item order by q.id),'[]') into output from (
      select m.id,jsonb_build_object('id',m.id::text,'sender',m.sender,'name',display_name(m.sender),'kind',m.kind,
        'body',m.body,'date',m.sent_at,'read',case when m.sender=actor and peer_id is not null then exists(
          select from receipts r where r.person=peer_id and r.channel=thread and r.last_id>=m.id) end) as item
      from messages m where m.channel=thread and not blocked(actor,m.sender)
        and m.id<coalesce((payload->>'before')::bigint,9223372036854775807)
      order by m.id desc limit 40
    ) q;
    return jsonb_build_object('messages',output);
  end if;
  raise exception 'unknown_action';
end $$;

create function aim_social.calendar_api(actor uuid,action text,payload jsonb)
returns jsonb language plpgsql set search_path=pg_catalog,aim_social,pg_temp as $$
declare
  tid uuid:=(payload->>'teamId')::uuid; eid uuid:=(payload->>'id')::uuid;
  who uuid; output jsonb; start_time timestamptz;
begin
  if not permitted(actor,tid,'member') then raise exception 'forbidden'; end if;
  if action='calendar.list' then
    select coalesce(jsonb_agg(to_jsonb(q) order by q.starts),'[]') into output from (
      select e.id,e.kind,e.title,e.details,e.starts,e.minutes,
        (select coalesce(jsonb_agg(jsonb_build_object('person',a.person,'name',display_name(a.person),'response',a.response)),'[]')
          from attendance a where a.event_id=e.id and not blocked(actor,a.person)) as attendance
      from events e where e.team_id=tid and not blocked(actor,e.author)
        and e.starts>=coalesce((payload->>'from')::timestamptz,now()-interval '1 day')
      order by e.starts,e.id limit 50 offset least(2000,greatest(0,coalesce((payload->>'offset')::int,0)))
    ) q;
    return jsonb_build_object('events',output);
  end if;
  if action='calendar.respond' then
    if not exists(select from events e where e.team_id=tid and e.id=eid and not blocked(actor,e.author)) then raise exception 'forbidden'; end if;
    insert into attendance(team_id,event_id,person,response) values(tid,eid,actor,payload->>'response')
      on conflict(event_id,person) do update set response=excluded.response where attendance.response<>excluded.response;
    if found then
      for who in select user_id from members where team_id=tid and user_id<>actor and not blocked(user_id,actor) order by user_id loop
        perform touch(who);
      end loop;
    end if;
    return jsonb_build_object('ok',true);
  end if;
  if not permitted(actor,tid,'calendar') then raise exception 'forbidden'; end if;
  if action='calendar.create' then
    perform rate(actor,'calendar',12,600);
    start_time:=(payload->>'starts')::timestamptz;
    if start_time<now()-interval '5 minutes' or start_time>now()+interval '3 years' then raise exception 'invalid_date'; end if;
    insert into events(team_id,author,kind,title,details,starts,minutes)
      values(tid,actor,payload->>'kind',btrim(payload->>'title'),coalesce(payload->>'details',''),start_time,(payload->>'minutes')::int)
      returning id into eid;
  elsif action='calendar.cancel' then
    delete from events where id=eid and team_id=tid;
    if not found then raise exception 'not_found'; end if;
    delete from notifications n where n.team_id=tid and n.kind in ('event','reminder') and n.data->>'id'=eid::text;
  else raise exception 'unknown_action';
  end if;
  for who in select user_id from members where team_id=tid and user_id<>actor order by user_id loop
    perform notify(who,case when action='calendar.create' then 'event' else 'event_cancelled' end,actor,tid,jsonb_build_object('id',eid));
  end loop;
  return jsonb_build_object('id',eid);
end $$;

create function aim_social.inbox(actor uuid,action text,payload jsonb)
returns jsonb language plpgsql set search_path=pg_catalog,aim_social,pg_temp as $$
declare preference record; prefs jsonb; items jsonb;
begin
  if action='inbox.settings' then
    if jsonb_typeof(payload->'preferences') is distinct from 'object' then raise exception 'invalid_input'; end if;
    for preference in select * from jsonb_each(payload->'preferences') loop
      if preference.key !~ '^[a-z_]{1,48}$' or jsonb_typeof(preference.value)<>'boolean' then raise exception 'invalid_input'; end if;
      insert into notification_preferences(user_id,kind,enabled) values($1,preference.key,preference.value::boolean)
        on conflict(user_id,kind) do update set enabled=excluded.enabled;
    end loop;
  elsif action='inbox.read' then
    update notifications n set read_at=now() where n.recipient=$1 and n.read_at is null
      and ((payload->'all')='true'::jsonb or n.id=(payload->>'id')::uuid);
  elsif action<>'inbox.list' then raise exception 'unknown_action'; end if;
  select coalesce(jsonb_object_agg(kind,enabled),'{}') into prefs from notification_preferences where user_id=actor;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc),'[]') into items from (
    select n.id,n.kind,n.created_at,n.read_at,n.team_id,n.data,n.actor,display_name(n.actor) as name
    from notifications n where n.recipient=$1 and not blocked(n.actor,$1)
      and (n.team_id is null or n.kind in ('team_invite','team_decision','team_removed','team_archived') or permitted($1,n.team_id,'member'))
      and (n.data->>'scope' is distinct from 'staff' or permitted($1,n.team_id,'staff'))
    order by n.created_at desc,n.id limit 50 offset least(5000,greatest(0,coalesce((payload->>'offset')::int,0)))
  ) q;
  return jsonb_build_object('items',items,'preferences',prefs);
end $$;

create function aim_social.overview(person uuid) returns jsonb language plpgsql
set search_path=pg_catalog,aim_social,pg_temp as $$
declare upcoming record; unread int; version bigint;
begin
  update people set last_seen=now() where user_id=person and last_seen<now()-interval '40 seconds';
  for upcoming in select e.id,e.author,e.team_id from events e join members m on m.team_id=e.team_id
    where m.user_id=$1 and permitted($1,e.team_id,'member') and not blocked($1,e.author)
      and e.starts between now() and now()+interval '30 minutes'
      and not exists(select from attendance a where a.event_id=e.id and a.person=$1 and a.response='no')
    limit 25
  loop
    insert into reminders(event_id,person) values(upcoming.id,$1) on conflict do nothing;
    if found then perform notify($1,'reminder',upcoming.author,upcoming.team_id,jsonb_build_object('id',upcoming.id)); end if;
  end loop;
  select count(*) into unread from notifications n where n.recipient=$1 and n.read_at is null and not blocked(n.actor,$1)
    and (n.team_id is null or n.kind in ('team_invite','team_removed','team_decision','team_archived') or permitted($1,n.team_id,'member'))
    and (n.data->>'scope' is distinct from 'staff' or permitted($1,n.team_id,'staff'));
  select revision into version from public.aim_social_signal where user_id=$1;
  return jsonb_build_object('me',card(person,person),'unread',unread,'revision',coalesce(version,0),'teams',(
    select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'tag',t.tag,'role',m.role,'permissions',r.permissions)
      order by lower(t.name),t.id),'[]') from teams t join members m on m.team_id=t.id join team_roles r on r.role=m.role and r.team_id=t.id
    where m.user_id=$1 and t.archived_at is null));
end $$;



-- A guided attempt is timed by the server, but its score is always self-reported.
create table aim_social.attempts (
  player uuid primary key references auth.users on delete cascade,
  id uuid not null,
  program_id uuid not null references aim_social.programs on delete cascade,
  step int not null, started timestamptz not null default clock_timestamp()
);
create index social_attempt_program on aim_social.attempts(program_id);
create table aim_social.run_log (
  id uuid primary key,
  player uuid not null references auth.users on delete cascade,
  program_id uuid references aim_social.programs on delete set null,
  day date not null default current_date,
  software text not null, exercise text not null, seconds int not null,
  score numeric check(score between 0 and 1e12), accuracy numeric check(accuracy between 0 and 100)
);
create index social_recent_guided on aim_social.run_log(player,day desc);
create index social_guided_program on aim_social.run_log(program_id);

create function aim_social.guided(person uuid,action text,payload jsonb,request_id uuid) returns jsonb
language plpgsql set search_path=pg_catalog,aim_social,pg_temp as $$
declare
  program uuid:=(payload->>'id')::uuid; idx int:=(payload->>'step')::int;
  exercise_ jsonb; prior numeric; score_ numeric; coach uuid; tid uuid; attempt_ attempts%rowtype;
begin
  select p.plan->'steps'->idx,p.creator,p.team_id into exercise_,coach,tid from programs p
    join assignments a on p.id=a.program_id
    where p.id=program and a.player=person and p.kind='routine' and current_date between p.starts and p.ends
      and permitted(person,p.team_id,'member') and not blocked(person,p.creator);
  if idx<0 or exercise_ is null then raise exception 'forbidden'; end if;
  if action='coach.start' then
    insert into attempts(player,id,program_id,step) values(person,request_id,program,idx)
      on conflict(player) do update set id=excluded.id,program_id=excluded.program_id,step=excluded.step,started=excluded.started;
    return jsonb_build_object('ok',true);
  end if;
  delete from attempts where player=person and id=(payload->>'attempt')::uuid
    and program_id=program and step=idx returning * into attempt_;
  if not found or clock_timestamp()-attempt_.started not between make_interval(secs=>(exercise_->>'seconds')::int) and interval '3 hours'
    then raise exception 'invalid_attempt'; end if;
  score_:=(payload->>'score')::numeric;
  if score_ is not null then
    select max((r->>'score')::numeric) into prior from jsonb_array_elements(history(person,person)) r
      where r->>'software'=exercise_->>'software' and lower(r->>'exercise')=lower(exercise_->>'exercise')
        and r->>'durationSeconds'=exercise_->>'seconds';
  end if;
  insert into run_log(id,player,program_id,software,exercise,seconds,score,accuracy)
    values(request_id,person,program,exercise_->>'software',exercise_->>'exercise',(exercise_->>'seconds')::int,
      score_,(payload->>'accuracy')::numeric);
  if score_>prior then perform notify(person,'personal_record',person,null,jsonb_build_object('id',program)); end if;
  perform coach_assignments(person,person,tid,history(person,person));
  if coach<>person and permitted(coach,tid,'stats') and can_share(coach,person,'training') then perform touch(coach); end if;
  return jsonb_build_object('ok',true);
end $$;

-- Only the caller's own contributions. Never export secrets, device digests or staff material authored by others.
create function aim_social.portability(person uuid) returns jsonb language sql stable
set search_path=pg_catalog,aim_social,pg_temp as $$
  select jsonb_build_object('profile',(select to_jsonb(p) from people p where user_id=$1),
    'memberships',(select coalesce(jsonb_agg(to_jsonb(m)),'[]') from members m where user_id=$1),
    'preferences',(select coalesce(jsonb_object_agg(kind,enabled),'{}') from notification_preferences where user_id=$1),
    'friends',(select coalesce(jsonb_agg(jsonb_build_object('publicId',p.public_id,'state',r.state)),'[]')
       from relations r join people p on p.user_id=case when r.sender=$1 then r.recipient else r.sender end
       where $1 in (r.sender,r.recipient)),
    'messages',(select coalesce(jsonb_agg(to_jsonb(m)-'channel'-'peer'),'[]') from messages m where sender=$1),
    'attendance',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from attendance a where a.person=$1),
    'events',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from events e where author=$1),
    'feedback',(select coalesce(jsonb_agg(to_jsonb(f)-'player'),'[]') from feedback f where author=$1),
    'programs',(select coalesce(jsonb_agg(to_jsonb(p)),'[]') from programs p where creator=$1),
    'challenges',(select coalesce(jsonb_agg(to_jsonb(c)-'recipient'),'[]') from friend_challenges c where sender=$1),
    'guidedResults',(select coalesce(jsonb_agg(to_jsonb(g)),'[]') from run_log g where player=$1))
$$;

do $$
declare rel regclass;
begin
  for rel in select oid::regclass from pg_class where relnamespace='aim_social'::regnamespace and relkind='r' loop
    execute format('alter table %s enable row level security',rel);
  end loop;
end $$;
revoke all on all tables in schema aim_social from public,anon,authenticated,service_role;
revoke all on all sequences in schema aim_social from public,anon,authenticated,service_role;
revoke all on all functions in schema aim_social from public,anon,authenticated,service_role;

create function public.aim_social_api(verified_owner uuid, device_digest text, action text, payload jsonb, request_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,aim_social,pg_temp as $$
declare
  who uuid; result jsonb; changed boolean; watcher uuid;
begin
  if (verified_owner is null)=(device_digest is null) then raise exception 'not_authenticated'; end if;
  if verified_owner is null then
    select d.user_id into who from aim_windows_private.devices d where d.digest=device_digest and d.revoked_at is null for share;
  else who:=verified_owner; end if;
  if who is null or not exists(select from auth.users where id=who) then raise exception 'not_authenticated'; end if;
  if request_id is null or action is null or action !~ '^[a-z]{3,12}[.][a-z_]{2,30}$'
    or jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>327680 then raise exception 'invalid_input'; end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text,391));
  insert into people(user_id) values(who) on conflict do nothing;
  perform rate(who,'global',120,60);
  changed:=action not in ('social.overview','social.export','friends.list','friends.profile','friends.search',
    'friends.challenges','friends.challenge','teams.list','teams.directory','teams.get','teams.preview',
    'coach.list','coach.compare','coach.roster','coach.feedback','calendar.list','chat.list','inbox.list');
  if changed then
    insert into activity(actor,request_id,action,team_id,subject)
    values(who,$5,$3,(payload->>'teamId')::uuid,case when $3 like 'teams.%' then (payload->>'target')::uuid
      when $3 like 'chat.%' then (payload->>'peer')::uuid end)
    on conflict on constraint activity_pkey do nothing;
    if not found then
      if not exists(select from activity a where a.actor=who and a.request_id=$5 and a.action=$3) then raise exception 'conflict'; end if;
      return '{"ok":true,"replayed":true}'::jsonb;
    end if;
    perform rate(who,'mutations',60,60);
  end if;
  case
    when action='social.overview' then return overview(who);
    when action='social.export' then perform rate(who,'export',3,300); return portability(who);
    when action like 'friends.%' then result:=friends_api(who,action,payload);
    when action like 'teams.%' then result:=teams_api(who,action,payload);
    when action in ('coach.start','coach.log') then result:=guided(who,action,payload,$5);
    when action like 'coach.%' then result:=coach_api(who,action,payload);
    when action like 'calendar.%' then result:=calendar_api(who,action,payload);
    when action like 'chat.%' then result:=chat_api(who,action,payload);
    when action like 'inbox.%' then result:=inbox(who,action,payload);
    else raise exception 'unknown_action';
  end case;
  if changed then
    perform touch(who);
    if action in ('friends.privacy','friends.status') then
      for watcher in select case when r.sender=who then r.recipient else r.sender end from relations r
         where r.state='accepted' and who in (r.sender,r.recipient)
        union select b.user_id from members a join members b using(team_id) where a.user_id=who and b.user_id<>who
        order by 1
      loop perform touch(watcher); end loop;
    elsif action in ('teams.permissions','teams.update','teams.role','teams.leave','teams.kick','teams.archive') then
      for watcher in select user_id from members where team_id=(payload->>'teamId')::uuid and user_id<>who order by 1
      loop perform touch(watcher); end loop;
    end if;
  end if;
  return coalesce(result,'{}');
end $$;
revoke all on function public.aim_social_api(uuid,text,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.aim_social_api(uuid,text,text,jsonb,uuid) to service_role;
