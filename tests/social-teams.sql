-- Four dedicated fixtures populated by the local social test harness.
begin;
do $$
declare
  alice uuid:='10000000-0000-4000-8000-000000000001';
  bob uuid:='10000000-0000-4000-8000-000000000002';
  carol uuid:='10000000-0000-4000-8000-000000000003';
  dan uuid:='10000000-0000-4000-8000-000000000004';
  t uuid; other uuid; data jsonb; item jsonb; code text; v int;
begin
  insert into aim_social.people(user_id) values(alice),(bob),(carol),(dan) on conflict do nothing;
  update aim_social.people set privacy='{"discoverable":true}' where user_id in (alice,bob,carol,dan);
  if has_table_privilege('authenticated','aim_social.members','UPDATE')
    or has_function_privilege('authenticated','aim_social.teams_api(uuid,text,jsonb)','EXECUTE') then
    raise exception 'direct access should be denied';
  end if;
  t:=(aim_social.teams_api(alice,'teams.create','{"name":"Cloud A","tag":"clda","public":true,"recruiting":true,"wanted":"Controller"}')->>'id')::uuid;
  other:=(aim_social.teams_api(carol,'teams.create','{"name":"Cloud B","tag":"CLDB"}')->>'id')::uuid;
  data:=jsonb_build_object('teamId',t);
  if jsonb_array_length(aim_social.teams_api(alice,'teams.list','{}')->'teams')<>1
    or jsonb_array_length(aim_social.teams_api(bob,'teams.directory','{}')->'teams')<>1 then raise exception 'bad team directory'; end if;
  if not aim_social.permitted(alice,t,'members') or aim_social.permitted(alice,other,'stats')
    then raise exception 'cross-team permission error'; end if;
  begin
    perform aim_social.teams_api(carol,'teams.get',data);
    raise exception 'private roster exposed';
  exception when others then if sqlerrm<>'team_unavailable' then raise; end if; end;
  item:=aim_social.teams_api(alice,'teams.invite',data||jsonb_build_object('target',bob));
  begin
    perform aim_social.teams_api(dan,'teams.accept',data||item||'{"consent":true}');
    raise exception 'stolen invite';
  exception when others then if sqlerrm<>'invalid_invitation' then raise; end if; end;
  perform aim_social.teams_api(bob,'teams.decline',data||item);
  item:=aim_social.teams_api(alice,'teams.invite',data||jsonb_build_object('target',bob));
  begin
    perform aim_social.teams_api(bob,'teams.accept',data||item);
    raise exception 'consent bypass';
  exception when others then if sqlerrm<>'consent_required' then raise; end if; end;
  perform aim_social.teams_api(bob,'teams.accept',data||item||'{"consent":true,"role":"owner"}');
  if aim_social.permitted(bob,t,'staff') then raise exception 'join role escalation'; end if;
  begin
    perform aim_social.teams_api(bob,'teams.role',data||jsonb_build_object('target',bob,'role','head_coach'));
    raise exception 'role escalation';
  exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
  perform aim_social.teams_api(alice,'teams.role',data||jsonb_build_object('target',bob,'role','head_coach'));
  if not aim_social.permitted(bob,t,'stats') or aim_social.permitted(bob,other,'stats') then raise exception 'coach scope'; end if;
  code:=aim_social.teams_api(bob,'teams.link',data)->>'code';
  if aim_social.teams_api(carol,'teams.preview',jsonb_build_object('code',code))#>>'{team,name}'<>'Cloud A'
    then raise exception 'missing link preview'; end if;
  perform aim_social.teams_api(carol,'teams.join',jsonb_build_object('code',code,'consent',true));
  begin
    perform aim_social.teams_api(dan,'teams.join',jsonb_build_object('code',code,'consent',true));
    raise exception 'link replay';
  exception when others then if sqlerrm<>'invalid_invitation' then raise; end if; end;
  code:=aim_social.teams_api(bob,'teams.link',data)->>'code';
  item:=aim_social.teams_api(alice,'teams.get',data);
  v:=(item#>>'{team,version}')::int;
  if jsonb_array_length(item->'members')<>3 then raise exception 'missing members'; end if;
  perform aim_social.teams_api(alice,'teams.permissions',data||jsonb_build_object('role','head_coach','permissions',array['reports'],'version',v));
  if aim_social.permitted(bob,t,'stats') or not aim_social.permitted(bob,t,'reports') then raise exception 'permission update'; end if;
  begin
    perform aim_social.teams_api(dan,'teams.join',jsonb_build_object('code',code,'consent',true));
    raise exception 'revoked permission still valid';
  exception when others then if sqlerrm<>'invalid_invitation' then raise; end if; end;
  perform aim_social.teams_api(dan,'teams.apply',data||'{"message":"Ready","consent":true}');
  item:=aim_social.teams_api(alice,'teams.get',data)#>'{applications,0}';
  perform aim_social.teams_api(alice,'teams.review',data||jsonb_build_object('id',item->>'id','decision','accept'));
  if not aim_social.permitted(dan,t,'member') then raise exception 'application rejected'; end if;
  perform aim_social.teams_api(alice,'teams.kick',data||jsonb_build_object('target',dan));
  if aim_social.permitted(dan,t,'member') then raise exception 'kick failed'; end if;
  perform aim_social.teams_api(alice,'teams.transfer',data||jsonb_build_object('target',bob));
  if not aim_social.permitted(bob,t,'members') or aim_social.permitted(alice,t,'members') then raise exception 'ownership not transferred'; end if;
  perform aim_social.teams_api(alice,'teams.leave',data);
  if aim_social.permitted(alice,t,'member') then raise exception 'leave failed'; end if;
  perform aim_social.teams_api(bob,'teams.archive',data);
  if aim_social.permitted(bob,t,'staff') or aim_social.permitted(carol,t,'member') then raise exception 'archived access'; end if;
  if not aim_social.permitted(carol,other,'member') then raise exception 'cross-team mutation'; end if;

  data:=jsonb_build_object('teamId',other);
  perform aim_social.team_add_member(other,alice);
  begin
    perform public.aim_social_api(alice,null,'teams.delete',data,gen_random_uuid());
    raise exception 'non-owner deleted team';
  exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
  item:=public.aim_social_api(carol,null,'teams.delete',data,gen_random_uuid());
  if item->>'ok'<>'true'
    or exists(select from aim_social.teams where id=other)
    or exists(select from aim_social.members where team_id=other)
    or not exists(select from aim_social.teams where id=t) then
    raise exception 'team deletion did not remove only the selected team and its memberships';
  end if;
end
$$;
rollback;
