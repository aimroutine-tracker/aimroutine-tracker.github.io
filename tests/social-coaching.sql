-- Run against an isolated, migrated database with the four social test users.
begin;
do $$
declare
  coach uuid := '10000000-0000-4000-8000-000000000001';
  player uuid := '10000000-0000-4000-8000-000000000002';
  outsider uuid := '10000000-0000-4000-8000-000000000003';
  staff uuid := '10000000-0000-4000-8000-000000000004';
  tid uuid; args jsonb; data jsonb; request_ jsonb; saved uuid;
begin
  insert into aim_social.people(user_id) values (coach),(player),(outsider),(staff) on conflict do nothing;
  tid := (aim_social.teams_api(coach,'teams.create','{"name":"Staff QA","tag":"CQA"}')->>'id')::uuid;
  insert into aim_social.members(team_id,user_id,role) values(tid,player,'player'),(tid,staff,'analyst');
  args := jsonb_build_object('teamId',tid);
  request_ := args || jsonb_build_object('players',jsonb_build_array(player),'name','Contrôle',
    'starts',current_date,'ends',current_date+6,'kind','routine',
    'plan','{"difficulty":2,"frequency":1,"steps":[{"software":"Aim Lab","exercise":"Micro","seconds":60,"repetitions":1,"restSeconds":10}]}'::jsonb);
  begin
    perform aim_social.coach_api(player,'coach.create',request_);
    raise exception 'unprivileged player created program';
  exception when raise_exception then if sqlerrm<>'forbidden' then raise; end if; end;
  begin
    perform aim_social.coach_api(outsider,'coach.roster',args);
    raise exception 'outsider read roster';
  exception when raise_exception then if sqlerrm<>'forbidden' then raise; end if; end;
  insert into public.aim_sessions(user_id,session_id,payload) values(player,'coaching-earlier',
    jsonb_build_object('id','coaching-earlier','date',current_date,'tool','Aim Lab','scenario','Micro','minutes',1,'accuracy',76));
  perform aim_social.coach_api(coach,'coach.create',request_);
  data := aim_social.coach_api(player,'coach.list',args);
  assert data#>>'{assignments,0,progress,status}'='assigned','historical session must not count';
  insert into public.aim_sessions(user_id,session_id,payload) values(player,'coaching-after',
    jsonb_build_object('id','coaching-after','date',current_date,'tool','Aim Lab','scenario','Micro','minutes',1,'accuracy',80));
  data := aim_social.coach_api(player,'coach.list',args);
  assert data#>>'{assignments,0,progress,status}'='achieved','new session should complete routine';
  assert (data#>>'{assignments,0,progress,seconds}')::int=60;
  perform aim_social.coach_api(player,'coach.list',args);
  assert (select count(*)=1 from aim_social.notifications where recipient=player and team_id=tid and kind='routine_completed');
  select v into data from jsonb_array_elements(aim_social.coach_api(coach,'coach.roster',args)->'players') v where v->>'id'=player::text;
  assert data->'history'='null'::jsonb,'private by default';
  update aim_social.people set privacy='{"training":"staff","goals":"staff"}' where user_id=player;
  select v into data from jsonb_array_elements(aim_social.coach_api(coach,'coach.roster',args)->'players') v where v->>'id'=player::text;
  assert data#>>'{assignments,0,progress,status}'='achieved','authorized staff';
  request_ := args || jsonb_build_object('player',player,'audience','staff','rating',8,'scale',10,'topic','Timing','comment','Text');
  saved := (aim_social.coach_api(coach,'coach.note',request_)->>'id')::uuid;
  perform aim_social.coach_api(coach,'coach.note',request_||jsonb_build_object('previous',saved,'rating',9));
  assert jsonb_array_length(aim_social.coach_api(player,'coach.feedback',args)->'items')=0;
  assert jsonb_array_length(aim_social.coach_api(staff,'coach.feedback',args)->'items')=2;
  perform aim_social.coach_api(coach,'coach.report',request_||jsonb_build_object('audience','private','from',current_date-6,'to',current_date));
  assert jsonb_array_length(aim_social.coach_api(player,'coach.feedback',args)->'items')=1;
  update aim_social.people set privacy='{}' where user_id=player;
  select v into data from jsonb_array_elements(aim_social.coach_api(coach,'coach.roster',args)->'players') v where v->>'id'=player::text;
  assert data->'history'='null'::jsonb;
  delete from aim_social.members where team_id=tid and user_id=player;
  assert not exists (select from aim_social.assignments where team_id=tid);
end;
$$;
rollback;
