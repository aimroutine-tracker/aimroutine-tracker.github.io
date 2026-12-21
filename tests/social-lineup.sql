-- Isolated social database only. Fixtures and temporary helpers roll back.
begin;
create function pg_temp.expect_team_error(person uuid,action text,body jsonb,expected text)
returns void language plpgsql as $$
begin
  perform public.aim_social_api(person,null,action,body,gen_random_uuid());
  raise exception 'Unexpected success for % (expected %)',action,expected;
exception when others then
  if sqlerrm<>expected then raise; end if;
end $$;

do $recruitment$
declare
  owner_ uuid:='10000000-0000-4000-8000-000000000001';
  candidate uuid:='10000000-0000-4000-8000-000000000002';
  player uuid:='10000000-0000-4000-8000-000000000003';
  guest uuid:='10000000-0000-4000-8000-000000000004';
  tid uuid; private_id uuid; req jsonb; team jsonb; reply jsonb; fields jsonb; bad jsonb; invitation jsonb;
  profile jsonb:='{"name":"Zenith","tag":"ZN","region":"EU West","language":"FR / EN","level":"Diamond",
                   "public":true,"recruiting":true}';
begin
  assert not exists(
    select from pg_proc p where p.pronamespace='aim_social'::regnamespace and
      (has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('anon',p.oid,'execute')
       or has_function_privilege('service_role',p.oid,'execute')));
  assert not has_column_privilege('authenticated','aim_social.members','lineup_slot','update');
  assert not has_column_privilege('anon','aim_social.team_applications','details','select');
  assert not has_column_privilege('service_role','aim_social.team_invitations','suggested_slot','select');
  assert not exists(select from pg_class where relnamespace='aim_social'::regnamespace and relkind='r' and not relrowsecurity);

  foreach bad in array array['{"color":"#fff"}'::jsonb,'{"color":"red"}','{"positions":"duelist,owner"}',
    '{"positions":"coach2"}','{"positions":"flex,flex"}','{"positions":["flex"]}','{"availability":123}',
    jsonb_build_object('availability',repeat('x',161))] loop
    perform pg_temp.expect_team_error(owner_,'teams.create',profile||bad,'invalid_team');
  end loop;
  fields:='{"color":"#aaccee","positions":"initiator,coach","availability":"Friday evenings"}';
  tid:=(public.aim_social_api(owner_,null,'teams.create',
    profile||fields||'{"color":"#AaCcEe","positions":"initiator, coach"}',gen_random_uuid())->>'id')::uuid;
  req:=jsonb_build_object('teamId',tid);
  team:=aim_social.teams_api(owner_,'teams.get',req)->'team';
  assert team->'settings' @> fields;
  -- Legacy editor sends none of the new keys.
  perform aim_social.teams_api(owner_,'teams.update',req||profile||'{"version":1}');
  assert aim_social.teams_api(owner_,'teams.get',req)#>'{team,settings}' @> fields;
  perform pg_temp.expect_team_error(owner_,'teams.update',req||profile||'{"version":1,"positions":"duelist"}','team_changed');
  perform pg_temp.expect_team_error(candidate,'teams.get',req,'team_unavailable');

  private_id:=(aim_social.teams_api(owner_,'teams.create','{"name":"Hidden","tag":"HI","recruiting":true}')->>'id')::uuid;
  assert (aim_social.teams_api(owner_,'teams.get',jsonb_build_object('teamId',private_id))#>>'{team,recruiting}')='false';
  perform pg_temp.expect_team_error(candidate,'teams.apply',
    jsonb_build_object('teamId',private_id,'consent',true),'team_unavailable');
  perform aim_social.teams_api(owner_,'teams.create','{"name":"Closed","tag":"CL","public":true}');
  -- Push the only matching team past the first page of the unfiltered query.
  insert into aim_social.teams(name,tag,recruiting,is_public)
    select 'Alpha '||i,'ZN',true,true from generate_series(1,21) i;
  assert jsonb_array_length(aim_social.teams_api(candidate,'teams.directory','{}')->'teams')=20;
  assert aim_social.teams_api(candidate,'teams.directory','{"query":"ZN","page":1}')#>>'{teams,1,id}'=tid::text;
  fields:='{"query":"zn","region":"EU","language":"en","level":"DIAMOND","position":"coach",
            "availability":"FRIDAY","recruiting":true}';
  reply:=aim_social.teams_api(candidate,'teams.directory',fields);
  assert jsonb_array_length(reply->'teams')=1 and reply#>>'{teams,0,id}'=tid::text;
  assert not (reply#>'{teams,0}') ?| array['lineup','members','applications','invitations'];
  assert aim_social.teams_api(candidate,'teams.directory',fields||'{"page":1}')->'teams'='[]'::jsonb;
  assert aim_social.teams_api(owner_,'teams.directory',fields)->'teams'='[]'::jsonb;
  assert aim_social.teams_api(candidate,'teams.directory','{"recruiting":false}')#>>'{teams,0,name}'='Closed';
  foreach bad in array array['{"query":"other"}'::jsonb,'{"region":"US"}','{"language":"ES"}',
      '{"level":"Gold"}','{"availability":"Sunday"}','{"position":"flex"}','{"recruiting":false}'] loop
    assert aim_social.teams_api(candidate,'teams.directory',fields||bad)->'teams'='[]'::jsonb;
  end loop;
  perform pg_temp.expect_team_error(candidate,'teams.directory','{"position":"coach2"}','invalid_query');
  perform pg_temp.expect_team_error(candidate,'teams.directory','{"recruiting":"false"}','invalid_query');
  insert into aim_social.blocks(actor,target) values(owner_,candidate);
  assert aim_social.teams_api(candidate,'teams.directory',fields)->'teams'='[]'::jsonb;
  perform pg_temp.expect_team_error(candidate,'teams.apply',req||'{"consent":true}','team_unavailable');
  delete from aim_social.blocks where actor=owner_ and target=candidate;

  -- Direct invites and one-use links suggest a slot without granting it.
  update aim_social.people set privacy='{"discoverable":true}' where user_id=player;
  perform pg_temp.expect_team_error(owner_,'teams.link',req||'{"position":"manager"}','invalid_input');
  invitation:=aim_social.teams_api(owner_,'teams.invite',req||jsonb_build_object('target',player,'position','coach3'));
  assert aim_social.teams_api(player,'teams.list','{}')#>>'{invitations,0,position}'='coach3';
  assert aim_social.teams_api(owner_,'teams.get',req)#>>'{invitations,0,position}'='coach3';
  assert aim_social.teams_api(guest,'teams.list','{}')->'invitations'='[]'::jsonb;
  perform aim_social.teams_api(player,'teams.accept',req||invitation||'{"consent":true,"role":"manager"}');
  invitation:=aim_social.teams_api(owner_,'teams.link',req||'{"position":"coach2"}');
  reply:=aim_social.teams_api(guest,'teams.preview',invitation);
  assert reply->>'position'='coach2' and not reply ? 'lineup' and not (reply->'team') ? 'lineup';
  assert aim_social.teams_api(player,'teams.get',req)->'invitations'='[]'::jsonb;
  perform aim_social.teams_api(guest,'teams.join',invitation||'{"consent":true}');
  perform pg_temp.expect_team_error(candidate,'teams.preview',invitation,'invalid_invitation');
  assert aim_social.teams_api(player,'teams.get',req)->>'role'='player';
  assert aim_social.teams_api(guest,'teams.get',req)->>'role'='player';
  assert aim_social.teams_api(owner_,'teams.get',req)->'lineup'='{}'::jsonb;

  fields:='{"position":"coach","region":"France","language":"French","availability":"After 20h","level":"Gold"}';
  perform pg_temp.expect_team_error(candidate,'teams.apply',req||fields,'consent_required');
  foreach bad in array array['{"position":"owner"}'::jsonb,'{"position":"coach3"}','{"language":true}',
    jsonb_build_object('level',repeat('x',51)),jsonb_build_object('availability',repeat('x',161))] loop
    perform pg_temp.expect_team_error(candidate,'teams.apply',req||bad||'{"consent":true}','invalid_application');
  end loop;
  perform aim_social.teams_api(candidate,'teams.apply',req||fields||'{"consent":true,"message":"Ready","role":"owner"}');
  perform aim_social.teams_api(candidate,'teams.apply',req||'{"consent":true,"message":"Duplicate","position":"sub"}');
  reply:=aim_social.teams_api(owner_,'teams.get',req)#>'{applications,0}';
  assert reply @> fields and reply->>'message'='Ready' and not reply ? 'role';
  assert aim_social.teams_api(player,'teams.get',req)->'applications'='[]'::jsonb;
  assert not exists(select from aim_social.notifications where data::text like '%After 20h%');
  insert into aim_social.blocks(actor,target) values(candidate,owner_);
  assert aim_social.teams_api(owner_,'teams.get',req)->'applications'='[]'::jsonb;
  delete from aim_social.blocks where actor=candidate and target=owner_;
  perform aim_social.teams_api(owner_,'teams.update',req||profile||
    '{"public":false,"version":2,"availability":"","color":"","positions":""}');
  team:=aim_social.teams_api(owner_,'teams.get',req)->'team';
  assert team->>'recruiting'='false' and not (team->'settings') ?| array['color','positions','availability'];
  assert not exists(select from aim_social.team_applications where team_id=tid);
end $recruitment$;

do $lineup$
declare
  owner_ uuid:='10000000-0000-4000-8000-000000000001';
  first_ uuid:='10000000-0000-4000-8000-000000000002';
  second_ uuid:='10000000-0000-4000-8000-000000000003';
  third_ uuid:='10000000-0000-4000-8000-000000000004';
  tid uuid; req jsonb; change_ jsonb; reply jsonb; token uuid:=gen_random_uuid(); rev int; slot_ text;
begin
  tid:=(aim_social.teams_api(owner_,'teams.create','{"name":"Squad","tag":"SQ","public":true}')->>'id')::uuid;
  req:=jsonb_build_object('teamId',tid);
  insert into aim_social.members(team_id,user_id) values(tid,first_),(tid,second_);
  insert into public.aim_account_player_profiles(user_id,profile) values
    (first_,'{"name":"One","rank":"Gold","division":2,"avatarDataUrl":"data:image/png;base64,QQ=="}');
  update aim_social.people set privacy='{"rank":"staff","avatar":"team"}' where user_id=first_;
  insert into aim_social.notification_preferences(user_id,kind,enabled) values(second_,'team_lineup',false);
  change_:=req||jsonb_build_object('position','coach','target',first_,'version',1,'role','owner');
  perform pg_temp.expect_team_error(first_,'teams.lineup',change_,'forbidden');
  perform pg_temp.expect_team_error(third_,'teams.lineup',change_,'team_unavailable');
  perform pg_temp.expect_team_error(owner_,'teams.lineup',change_||jsonb_build_object('target',third_),'player_unavailable');
  perform pg_temp.expect_team_error(owner_,'teams.lineup',change_-'target','invalid_input');
  perform pg_temp.expect_team_error(owner_,'teams.lineup',change_-'version','team_changed');
  perform pg_temp.expect_team_error(owner_,'teams.lineup',change_||'{"position":"manager"}','invalid_input');

  reply:=public.aim_social_api(owner_,null,'teams.lineup',change_,token);
  assert reply='{"ok":true,"version":2}'::jsonb;
  assert public.aim_social_api(owner_,null,'teams.lineup',change_,token)->>'replayed'='true';
  assert (select count(*)=1 from aim_social.activity where request_id=token and subject=first_ and team_id=tid);
  assert (select count(*)=1 from aim_social.notifications where kind='team_lineup');
  assert exists(select from aim_social.notifications where kind='team_lineup' and recipient=first_ and data='{}'::jsonb);
  assert exists(select from public.aim_social_signal where user_id=second_);
  assert not aim_social.permitted(first_,tid,'stats') and not aim_social.permitted(first_,tid,'members');
  perform pg_temp.expect_team_error(owner_,'teams.lineup',change_,'team_changed');
  perform pg_temp.expect_team_error(owner_,'teams.update',req||'{"name":"Late","tag":"LT","version":1}','team_changed');

  -- A member outside this roster page is still visible in the lineup.
  reply:=aim_social.teams_api(owner_,'teams.get',req||'{"page":1}');
  assert reply->'members'='[]'::jsonb and reply#>>'{lineup,coach,id}'=first_::text;
  assert reply#>'{lineup,coach}' @> '{"role":"player","name":"One","rank":"Gold","division":2,"avatar":"data:image/png;base64,QQ=="}';
  reply:=aim_social.teams_api(second_,'teams.get',req)#>'{lineup,coach}';
  assert reply ? 'avatar' and not reply ?| array['rank','division'];
  update aim_social.people set privacy='{}' where user_id=first_;
  assert not (aim_social.teams_api(owner_,'teams.get',req)#>'{lineup,coach}') ?| array['rank','division','avatar'];
  assert not (aim_social.teams_api(third_,'teams.directory','{"query":"Squad"}')#>'{teams,0}') ? 'lineup';

  insert into aim_social.blocks(actor,target) values(first_,owner_);
  assert aim_social.teams_api(owner_,'teams.get',req)->'lineup'='{}'::jsonb;
  perform pg_temp.expect_team_error(owner_,'teams.lineup',change_||'{"version":2,"position":"flex"}','player_unavailable');
  perform pg_temp.expect_team_error(owner_,'teams.lineup',change_||'{"version":2,"target":null}','player_unavailable');
  perform aim_social.teams_api(owner_,'teams.lineup',req||jsonb_build_object('position','coach2','target',second_,'version',2));
  assert (select count(*)=1 from aim_social.notifications where kind='team_lineup');
  delete from aim_social.blocks where actor=first_ and target=owner_;

  -- Use the same positions and permissions across the two identity paths.
  insert into aim_social.members(team_id,user_id) values(tid,third_);
  perform aim_social.teams_api(owner_,'teams.role',req||jsonb_build_object('target',third_,'role','manager'));
  insert into aim_windows_private.devices(user_id,digest,account_label) values(third_,repeat('d',64),'Manager');
  change_:=req||jsonb_build_object('position','coach3','target',third_,'version',4);
  reply:=public.aim_social_api(null,repeat('d',64),'teams.lineup',change_,gen_random_uuid());
  assert reply->>'version'='5';
  perform aim_social.teams_api(owner_,'teams.role',req||jsonb_build_object('target',first_,'role','head_coach'));
  perform aim_social.teams_api(owner_,'teams.role',req||jsonb_build_object('target',second_,'role','head_coach'));
  perform aim_social.teams_api(owner_,'teams.role',req||jsonb_build_object('target',third_,'role','assistant_coach'));
  reply:=aim_social.teams_api(owner_,'teams.get',req)->'lineup';
  assert reply#>>'{coach,id}'=first_::text and reply#>>'{coach,role}'='head_coach';
  assert reply#>>'{coach2,id}'=second_::text and reply#>>'{coach2,role}'='head_coach';
  assert reply#>>'{coach3,id}'=third_::text and reply#>>'{coach3,role}'='assistant_coach';
  assert aim_social.permitted(first_,tid,'stats') and aim_social.permitted(second_,tid,'stats')
    and aim_social.permitted(third_,tid,'stats');
  perform pg_temp.expect_team_error(third_,'teams.lineup',change_||'{"version":8,"target":null}','forbidden');

  -- Moving, replacing and clearing a slot never changes a permission role.
  change_:=req||jsonb_build_object('position','coach2','target',first_,'version',8);
  perform aim_social.teams_api(owner_,'teams.lineup',change_);
  reply:=aim_social.teams_api(owner_,'teams.get',req)->'lineup';
  assert not reply ? 'coach' and reply#>>'{coach2,id}'=first_::text and reply#>>'{coach3,id}'=third_::text;
  assert aim_social.permitted(second_,tid,'stats');
  assert aim_social.teams_api(owner_,'teams.lineup',change_||'{"version":9}')->>'version'='9';
  perform aim_social.teams_api(owner_,'teams.lineup',change_||'{"version":9,"target":null}');
  assert not (aim_social.teams_api(owner_,'teams.get',req)->'lineup') ? 'coach2';
  rev:=10;
  foreach slot_ in array array['duelist','controller','initiator','sentinel','flex','sub'] loop
    reply:=aim_social.teams_api(owner_,'teams.lineup',req||jsonb_build_object('position',slot_,'target',first_,'version',rev));
    rev:=rev+1;
    assert (reply->>'version')::int=rev;
  end loop;
  assert (select count(*)=2 from aim_social.members where team_id=tid and lineup_slot is not null);
  perform aim_social.teams_api(third_,'teams.leave',req);
  assert not (aim_social.teams_api(owner_,'teams.get',req)->'lineup') ? 'coach3';
  perform pg_temp.expect_team_error(owner_,'teams.lineup',req||jsonb_build_object('position','sub','target',null,'version',rev),'team_changed');
  perform aim_social.teams_api(owner_,'teams.kick',req||jsonb_build_object('target',first_));
  assert aim_social.teams_api(owner_,'teams.get',req)->'lineup'='{}'::jsonb;
  perform aim_social.teams_api(owner_,'teams.lineup',req||jsonb_build_object('position','coach','target',second_,'version',rev+2));
  delete from auth.users where id=second_;
  assert aim_social.teams_api(owner_,'teams.get',req)->'lineup'='{}'::jsonb;
  assert (select version=rev+4 from aim_social.teams where id=tid);
  perform aim_social.teams_api(owner_,'teams.archive',req);
  perform pg_temp.expect_team_error(owner_,'teams.lineup',req||jsonb_build_object('position','coach','target',owner_,'version',rev+5),'team_unavailable');
end $lineup$;

-- Only the public dispatcher is callable by the Edge service identity.
set local role service_role;
do $service$
declare
  person uuid:='10000000-0000-4000-8000-000000000001';
  req jsonb;
begin
  req:=jsonb_build_object('teamId',public.aim_social_api(person,null,'teams.create',
    '{"name":"Service","tag":"SV"}',gen_random_uuid())->>'id');
  perform public.aim_social_api(person,null,'teams.lineup',
    req||jsonb_build_object('position','flex','target',person,'version',1),gen_random_uuid());
  assert public.aim_social_api(person,null,'teams.get',req,gen_random_uuid())#>>'{lineup,flex,role}'='owner';
end $service$;
rollback;
