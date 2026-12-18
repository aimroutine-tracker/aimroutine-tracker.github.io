-- Isolated accounts only. Web and device identities resolve to the same owner.
begin;
do $$
declare
  owner_ uuid := '10000000-0000-4000-8000-000000000001';
  player uuid := '10000000-0000-4000-8000-000000000002';
  outsider uuid := '10000000-0000-4000-8000-000000000003';
  req uuid := gen_random_uuid(); tid uuid; body jsonb; ans jsonb; plan uuid;
  device text:=repeat('a',64);
begin
  assert not has_function_privilege('authenticated','public.aim_social_api(uuid,text,text,jsonb,uuid)','execute');
  assert not has_function_privilege('anon','public.aim_social_api(uuid,text,text,jsonb,uuid)','execute');
  assert has_function_privilege('service_role','public.aim_social_api(uuid,text,text,jsonb,uuid)','execute');
  assert not exists(select from pg_class where relnamespace='aim_social'::regnamespace and relkind='r' and not relrowsecurity);
  insert into aim_windows_private.devices(user_id,digest,account_label) values(player,device,'isolated');
  ans:=public.aim_social_api(null,device,'social.overview',jsonb_build_object('actor',outsider),gen_random_uuid());
  assert (ans#>>'{me,id}')::uuid=player;
  begin
    perform public.aim_social_api(outsider,device,'social.overview','{}',gen_random_uuid());
    raise exception 'ambiguous identity accepted';
  exception when others then if sqlerrm<>'not_authenticated' then raise; end if; end;
  perform public.aim_social_api(player,null,'friends.privacy','{"privacy":{"discoverable":true,"training":"staff"}}',gen_random_uuid());
  body:='{"name":"Cross device","tag":"QA"}';
  tid:=(public.aim_social_api(owner_,null,'teams.create',body,req)->>'id')::uuid;
  assert (public.aim_social_api(owner_,null,'teams.create',body,req)->>'replayed')::boolean;
  assert (select count(*)=1 from aim_social.teams where tag='QA');
  body:=jsonb_build_object('teamId',tid);
  perform public.aim_social_api(owner_,null,'teams.invite',body||jsonb_build_object('target',player),gen_random_uuid());
  ans:=public.aim_social_api(null,device,'teams.list','{}',gen_random_uuid());
  perform public.aim_social_api(null,device,'teams.accept',body||jsonb_build_object('id',ans#>>'{invitations,0,id}','consent',true),gen_random_uuid());
  ans:=public.aim_social_api(owner_,null,'coach.create',body||jsonb_build_object(
    'players',jsonb_build_array(player),'kind','routine','name','Flick','starts',current_date,'ends',current_date+6,
    'plan','{"difficulty":2,"frequency":1,"steps":[{"software":"Aim Lab","exercise":"Flick","seconds":60,"repetitions":1,"restSeconds":0}]}'::jsonb),gen_random_uuid());
  ans:=public.aim_social_api(null,device,'coach.list',body,gen_random_uuid());
  plan:=(ans#>>'{assignments,0,id}')::uuid;
  assert plan is not null;
  -- The same score synchronized by two bound devices counts once, without private notes.
  update aim_windows_private.devices set results=jsonb_build_array(jsonb_build_object('id','vision-qa','date',current_date,
    'software','Aim Lab','exercise','Flick','durationSeconds',60,'score',123,'notes','private fixture'))
    where digest=device;
  insert into aim_windows_private.devices(user_id,digest,account_label,results)
    select player,repeat('b',64),'second',results from aim_windows_private.devices where digest=device;
  select r into ans from jsonb_array_elements(public.aim_social_api(owner_,null,'coach.roster',body,gen_random_uuid())->'players') r where r->>'id'=player::text;
  assert jsonb_array_length(ans->'history')=1 and ans::text not like '%private fixture%';
  assert ans#>>'{assignments,0,progress,status}'='achieved';
  perform public.aim_social_api(player,null,'inbox.read','{"all":true}',gen_random_uuid());
  assert public.aim_social_api(null,device,'social.overview','{}',gen_random_uuid())->>'unread'='0';
  begin
    perform public.aim_social_api(outsider,null,'coach.roster',body,gen_random_uuid());
    raise exception 'outside access';
  exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
  perform public.aim_social_api(player,null,'friends.privacy','{"privacy":{"discoverable":false}}',gen_random_uuid());
  select r into ans from jsonb_array_elements(public.aim_social_api(owner_,null,'coach.roster',body,gen_random_uuid())->'players') r where r->>'id'=player::text;
  assert ans->'history'='null'::jsonb;
  req:=gen_random_uuid();
  perform public.aim_social_api(player,null,'coach.start',jsonb_build_object('id',plan,'step',0),req);
  begin
    perform public.aim_social_api(player,null,'coach.log',jsonb_build_object('id',plan,'step',0,'attempt',req),gen_random_uuid());
    raise exception 'early completion allowed';
  exception when others then if sqlerrm<>'invalid_attempt' then raise; end if; end;
  update aim_social.attempts set started=clock_timestamp()-interval '61 seconds';
  perform public.aim_social_api(player,null,'coach.log',jsonb_build_object('id',plan,'step',0,'attempt',req,'score',157),gen_random_uuid());
  assert public.aim_social_api(null,device,'social.export','{}',gen_random_uuid())#>>'{guidedResults,0,score}'='157';
  update aim_windows_private.devices set revoked_at=now() where digest=device;
  begin
    perform public.aim_social_api(null,device,'teams.list','{}',gen_random_uuid());
    raise exception 'revoked device';
  exception when others then if sqlerrm<>'not_authenticated' then raise; end if; end;
  perform public.aim_social_api(player,null,'teams.leave',body,gen_random_uuid());
  assert not aim_social.permitted(player,tid,'member');
  delete from auth.users where id=player;
  assert not exists(select from aim_social.run_log g where g.player='10000000-0000-4000-8000-000000000002');
  assert not exists(select from aim_social.people where user_id=player);
  delete from auth.users where id=owner_;
  assert exists(select from aim_social.teams where id=tid and archived_at is not null);
end $$;
rollback;
