begin;
do $$
declare
  coach uuid:='10000000-0000-4000-8000-000000000001';
  athlete uuid:='10000000-0000-4000-8000-000000000002';
  third uuid:='10000000-0000-4000-8000-000000000003';
  team uuid; dev text:=repeat('b',64); version bigint; payload_ jsonb;
begin
  assert not has_function_privilege('authenticated','public.aim_social_watch(text,boolean)','execute');
  assert not has_function_privilege('anon','public.aim_social_watch(text,boolean)','execute');
  assert has_function_privilege('service_role','public.aim_social_watch(text,boolean)','execute');
  assert public.aim_social_watch(dev,true) is null;
  insert into aim_windows_private.devices(user_id,digest,account_label) values(athlete,dev,'Test');
  assert public.aim_social_watch(dev,true)->>'owner'=athlete::text;
  team:=(aim_social.teams_api(coach,'teams.create','{"name":"Suivi","tag":"QA"}')->>'id')::uuid;
  insert into aim_social.members(team_id,user_id,role)values(team,athlete,'player'),(team,third,'player');
  payload_:=jsonb_build_object('id','sw1','date',current_date,'tool','Aim Lab','scenario','Flick','minutes',1);
  insert into public.aim_sessions(user_id,session_id,payload) values(athlete,'sw1',payload_);
  assert (public.aim_social_watch(dev,false)->>'revision')::int=1;
  assert not exists(select from public.aim_social_signal where user_id=coach);
  update aim_social.people set privacy='{"training":"staff"}' where user_id=athlete;
  update aim_windows_private.devices set results='[{"id":"one"}]' where digest=dev;
  select revision into version from public.aim_social_signal where user_id=coach;
  assert version=1;
  assert not exists(select from public.aim_social_signal where user_id=third);
  update public.aim_social_signal set touched_at=now()-interval '1 minute';
  update public.aim_sessions set payload=payload_ where user_id=athlete and session_id='sw1';
  assert (select revision from public.aim_social_signal where user_id=coach)=version;
  update public.aim_sessions set payload=payload_||'{"minutes":2}' where user_id=athlete and session_id='sw1';
  assert (select revision from public.aim_social_signal where user_id=coach)=version+1;
  insert into aim_social.blocks(actor,target) values(athlete,coach);
  update public.aim_social_signal set touched_at=now()-interval '2 minutes';
  update aim_windows_private.devices set revoked_at=now() where digest=dev;
  assert public.aim_social_watch(dev,false) is null;
  assert (select revision from public.aim_social_signal where user_id=coach)=version+1;
end $$;
rollback;
