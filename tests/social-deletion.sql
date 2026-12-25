-- Isolated social database only. Exercise deletion through the shared site / desktop API.
begin;
create function pg_temp.expect_social_error(person uuid,action text,body jsonb,expected text)
returns void language plpgsql as $$
begin
  perform public.aim_social_api(person,null,action,body,gen_random_uuid());
  raise exception 'Unexpected success for % (expected %)',action,expected;
exception when others then
  if sqlerrm<>expected then raise; end if;
end $$;

do $deletion$
declare
  owner_ uuid:='10000000-0000-4000-8000-000000000001';
  manager uuid:='10000000-0000-4000-8000-000000000002';
  guest uuid:='10000000-0000-4000-8000-000000000003';
  applicant uuid:='10000000-0000-4000-8000-000000000004';
  tid uuid; other uuid; team jsonb; keep jsonb; version_ int; link_ text;
  token uuid:=gen_random_uuid(); run_ uuid:=gen_random_uuid(); program_ uuid;
  channel_ text; chat jsonb; msg jsonb; revisions jsonb; person uuid;
begin
  update aim_social.people set privacy='{"discoverable":true}' where user_id in (owner_,manager,guest,applicant);
  tid:=(aim_social.teams_api(owner_,'teams.create','{"name":"Team A","tag":"TMA","public":true,"recruiting":true}')->>'id')::uuid;
  other:=(aim_social.teams_api(owner_,'teams.create','{"name":"Team B","tag":"TMB"}')->>'id')::uuid;
  team:=jsonb_build_object('teamId',tid);
  keep:=jsonb_build_object('teamId',other);
  perform aim_social.team_add_member(tid,manager);
  perform aim_social.team_add_member(other,manager);
  perform aim_social.teams_api(owner_,'teams.role',team||jsonb_build_object('target',manager,'role','manager'));
  version_:=(aim_social.teams_api(owner_,'teams.get',team)#>>'{team,version}')::int;
  perform aim_social.teams_api(owner_,'teams.lineup',team||jsonb_build_object('target',manager,'position','sub','version',version_));
  perform aim_social.teams_api(owner_,'teams.invite',team||jsonb_build_object('target',guest));
  perform aim_social.teams_api(owner_,'teams.invite',keep||jsonb_build_object('target',guest));
  link_:=aim_social.teams_api(owner_,'teams.link',team)->>'code';
  perform public.aim_social_api(applicant,null,'teams.apply',team||'{"consent":true,"message":"Ready"}',gen_random_uuid());
  assert (select count(*)=2 from aim_social.team_invitations where team_id=tid);
  assert (select count(*)=1 from aim_social.team_applications where team_id=tid);
  assert aim_social.overview(guest)->>'unread'='2';

  program_:=(aim_social.coach_api(owner_,'coach.create',team||jsonb_build_object(
    'players',jsonb_build_array(manager),'name','Test','starts',current_date,'ends',current_date+6,'kind','routine',
    'plan','{"difficulty":2,"frequency":1,"steps":[{"software":"Aim Lab","exercise":"Micro","seconds":60,"repetitions":1,"restSeconds":10}]}'::jsonb
  ))->>'id')::uuid;
  insert into aim_social.run_log(id,player,program_id,software,exercise,seconds,score)
    values(run_,manager,program_,'Aim Lab','Micro',60,250);
  assert exists(select from aim_social.assignments where team_id=tid and player=manager);
  perform aim_social.calendar_api(owner_,'calendar.create',team||jsonb_build_object(
    'starts',now()+interval '1 day','kind','training','title','Team session','minutes',45));

  perform aim_social.friends_api(owner_,'friends.request',jsonb_build_object('id',manager));
  perform aim_social.friends_api(manager,'friends.accept',jsonb_build_object('id',owner_));
  foreach channel_ in array array['team','staff','coach','dm'] loop
    chat:=case when channel_='dm' then '{}'::jsonb else team end || jsonb_build_object('scope',channel_);
    msg:=aim_social.chat_api(owner_,'chat.send',chat||jsonb_build_object('peer',manager,'body','Hello'));
    perform aim_social.chat_api(manager,'chat.read',chat||msg||jsonb_build_object('peer',owner_));
  end loop;
  assert (select count(*)=3 from aim_social.receipts where split_part(channel,':',2)=tid::text);
  select jsonb_object_agg(user_id,revision) into revisions from public.aim_social_signal;

  perform pg_temp.expect_social_error(manager,'teams.delete',team,'forbidden');
  perform pg_temp.expect_social_error(guest,'teams.delete',team,'team_unavailable');
  perform pg_temp.expect_social_error(owner_,'teams.delete',team||jsonb_build_object('version',version_),'team_changed');
  assert exists(select from aim_social.members where team_id=tid and user_id=manager and lineup_slot='sub');
  version_:=(aim_social.teams_api(owner_,'teams.get',team)#>>'{team,version}')::int;
  team:=team||jsonb_build_object('version',version_);
  msg:=public.aim_social_api(owner_,null,'teams.delete',team,token);
  assert msg->>'ok'='true';
  msg:=public.aim_social_api(owner_,null,'teams.delete',team,token);
  assert msg->>'replayed'='true';
  perform pg_temp.expect_social_error(owner_,'teams.delete',team,'team_unavailable');

  assert not exists(select from aim_social.teams where id=tid);
  assert not exists(select from aim_social.members where team_id=tid);
  assert not exists(select from aim_social.team_roles where team_id=tid);
  assert not exists(select from aim_social.team_invitations where team_id=tid);
  assert not exists(select from aim_social.team_applications where team_id=tid);
  assert not exists(select from aim_social.programs where team_id=tid);
  assert not exists(select from aim_social.assignments where team_id=tid);
  assert not exists(select from aim_social.events where team_id=tid);
  assert not exists(select from aim_social.messages where team_id=tid);
  assert not exists(select from aim_social.receipts where split_part(channel,':',2)=tid::text);
  assert not exists(select from aim_social.notifications where team_id=tid);
  foreach person in array array[owner_,manager,guest,applicant] loop
    assert exists(select from auth.users u join aim_social.people p on p.user_id=u.id where u.id=person);
    assert (aim_social.overview(person)->>'revision')::bigint>(revisions->>person::text)::bigint, 'missing refresh';
  end loop;
  perform pg_temp.expect_social_error(manager,'teams.get',team,'team_unavailable');
  perform pg_temp.expect_social_error(manager,'chat.list',team||'{"scope":"team"}','forbidden');
  perform pg_temp.expect_social_error(owner_,'coach.roster',team,'forbidden');
  perform pg_temp.expect_social_error(guest,'teams.preview',jsonb_build_object('code',link_),'invalid_invitation');
  assert jsonb_array_length(aim_social.teams_api(guest,'teams.directory','{}')->'teams')=0;

  -- The second team, private messages, and the player's own score survive.
  assert jsonb_array_length(aim_social.teams_api(manager,'teams.get',keep)->'members')=2;
  assert exists(select from aim_social.team_invitations where team_id=other);
  assert aim_social.overview(guest)->>'unread'='1';
  assert aim_social.chat_api(owner_,'chat.list',jsonb_build_object('scope','dm','peer',manager))#>>'{messages,0,read}'='true';
  assert exists(select from aim_social.run_log where id=run_ and player=manager and score=250 and program_id is null);

  -- The creator loses deletion rights on transfer. Even a former member with only
  -- a removal notice and a muted invitee should refresh when this team disappears.
  perform aim_social.teams_api(owner_,'teams.transfer',keep||jsonb_build_object('target',manager));
  perform pg_temp.expect_social_error(owner_,'teams.delete',keep,'forbidden');
  perform aim_social.teams_api(manager,'teams.kick',keep||jsonb_build_object('target',owner_));
  assert exists(select from aim_social.notifications where recipient=owner_ and team_id=other and kind='team_removed');
  insert into aim_social.notification_preferences(user_id,kind,enabled) values(applicant,'team_invite',false);
  perform aim_social.teams_api(manager,'teams.invite',keep||jsonb_build_object('target',applicant));
  assert not exists(select from aim_social.notifications where recipient=applicant and team_id=other);
  select jsonb_object_agg(user_id,revision) into revisions from public.aim_social_signal;
  perform public.aim_social_api(manager,null,'teams.delete',keep,gen_random_uuid());
  assert not exists(select from aim_social.notifications where team_id=other);
  foreach person in array array[owner_,applicant] loop
    assert (aim_social.overview(person)->>'revision')::bigint>(revisions->>person::text)::bigint, 'missing nonmember refresh';
  end loop;
end $deletion$;
rollback;
