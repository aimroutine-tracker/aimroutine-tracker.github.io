-- Run only against the isolated, seeded social test database. Always roll back.
begin;
do $friends$
declare
  alice uuid := '10000000-0000-4000-8000-000000000001';
  bob uuid := '10000000-0000-4000-8000-000000000002';
  carol uuid := '10000000-0000-4000-8000-000000000003';
  nobody uuid := '10000000-0000-4000-8000-000000000004';
  choice uuid;
  reply jsonb;
  cid uuid;
  key uuid;
  rejection text;
begin
  foreach choice in array array[alice,bob,carol,nobody] loop
    insert into aim_social.people(user_id) values(choice) on conflict (user_id) do nothing;
  end loop;
  if has_table_privilege('authenticated','aim_social.relations','select')
     or has_table_privilege('anon','aim_social.friend_challenges','insert')
     or has_function_privilege('authenticated','aim_social.friends_api(uuid,text,jsonb)','execute')
    then raise exception 'Direct graph access was granted'; end if;

  update aim_social.people set privacy='{}'::jsonb where user_id in (alice,bob,carol,nobody);
  select public_id into key from aim_social.people where user_id=bob;
  reply:=aim_social.friends_api(alice,'friends.search',jsonb_build_object('query',key));
  if reply->'players'<>'[]'::jsonb then raise exception 'Undiscoverable player appeared in search'; end if;

  perform aim_social.friends_api(bob,'friends.privacy','{"privacy":{"discoverable":true,"presence":"friends","lastSeen":"friends"}}');
  perform aim_social.friends_api(alice,'friends.privacy','{"privacy":{"discoverable":true}}');
  perform aim_social.friends_api(carol,'friends.privacy','{"privacy":{"discoverable":true}}');
  perform aim_social.friends_api(bob,'friends.status','{"status":"training"}');
  reply:=aim_social.friends_api(alice,'friends.search',jsonb_build_object('query',key));
  if reply#>>'{players,0,status}' is distinct from 'offline' or reply#>>'{players,0,lastSeen}' is not null then
    raise exception 'Search leaked presence'; end if;

  begin
    perform aim_social.friends_api(alice,'friends.request',jsonb_build_object('id',alice));
    raise exception 'No rejection for self-request';
  exception when others then if sqlerrm<>'invalid_input' then raise; end if; end;

  perform aim_social.friends_api(alice,'friends.request',jsonb_build_object('id',bob));
  perform aim_social.friends_api(alice,'friends.request',jsonb_build_object('id',bob));
  if (aim_social.friends_api(bob,'friends.list','{}')#>>'{counts,incoming}')::int<>1
     or (aim_social.friends_api(alice,'friends.list','{}')#>>'{counts,outgoing}')::int<>1 then
    raise exception 'Duplicate request or missing inbox'; end if;
  begin
    perform aim_social.friends_api(alice,'friends.accept',jsonb_build_object('id',bob));
    raise exception 'Sender accepted its own request';
  exception when others then if sqlerrm<>'not_allowed' then raise; end if; end;
  perform aim_social.friends_api(bob,'friends.decline',jsonb_build_object('id',alice));
  begin
    perform aim_social.friends_api(alice,'friends.request',jsonb_build_object('id',bob));
    raise exception 'Cooldown did not apply';
  exception when others then if sqlerrm<>'request_cooldown' then raise; end if; end;

  perform aim_social.friends_api(bob,'friends.request',jsonb_build_object('id',alice));
  perform aim_social.friends_api(alice,'friends.accept',jsonb_build_object('id',bob));
  if not aim_social.are_friends(alice,bob) or not aim_social.are_friends(bob,alice) then
    raise exception 'Accepted friendship must be symmetric'; end if;
  reply := aim_social.friends_api(alice,'friends.list','{"status":"training","sort":"status"}');
  if reply#>>'{friends,0,status}' is distinct from 'training' then raise exception 'Training presence absent'; end if;
  perform aim_social.friends_api(bob,'friends.status','{"status":"invisible"}');
  reply := aim_social.friends_api(alice,'friends.profile',jsonb_build_object('id',bob));
  if reply ? 'friends' or reply->>'status' is distinct from 'offline' or reply->>'lastSeen' is not null then
    raise exception 'A friendship must not leak invisible presence or concealed friend lists'; end if;
  perform aim_social.friends_api(bob,'friends.privacy','{"privacy":{"discoverable":true,"friends":"friends"}}');
  if not (aim_social.friends_api(alice,'friends.profile',jsonb_build_object('id',bob)) ? 'friends')
     or (aim_social.friends_api(carol,'friends.profile',jsonb_build_object('id',bob)) ? 'friends') then
    raise exception 'Wrong audience for a friend list'; end if;

  perform aim_social.friends_api(alice,'friends.request',jsonb_build_object('id',carol));
  perform aim_social.friends_api(alice,'friends.cancel',jsonb_build_object('id',carol));
  if (aim_social.friends_api(carol,'friends.list','{}')#>>'{counts,incoming}')::int<>0 then
    raise exception 'Cancelled request still pending'; end if;
  cid := (aim_social.friends_api(alice,'friends.challenge_create',
    jsonb_build_object('id',bob,'metric','score','target',700,'days',14,
      'exercise','Smoothbot','software','Kovaak''s','durationSeconds',60))->>'id')::uuid;
  begin
    perform aim_social.friends_api(carol,'friends.challenge_accept',jsonb_build_object('challengeId',cid));
    raise exception 'A third party accepted a challenge';
  exception when others then if sqlerrm<>'not_allowed' then raise; end if; end;
  perform aim_social.friends_api(bob,'friends.challenge_accept',jsonb_build_object('challengeId',cid));
  reply := aim_social.friends_api(alice,'friends.challenge',jsonb_build_object('challengeId',cid));
  if reply->>'value' is not null then raise exception 'Private training leaked through challenge'; end if;
  reply := aim_social.friends_api(bob,'friends.challenge',jsonb_build_object('challengeId',cid));
  if reply->>'value' is distinct from '0' then raise exception 'Challenge includes historical attempts'; end if;

  perform aim_social.friends_api(alice,'friends.block',jsonb_build_object('id',bob));
  if aim_social.are_friends(bob,alice) or not aim_social.blocked(bob,alice)
    or exists(select from aim_social.friend_challenges where id=cid) then raise exception 'Block did not revoke links'; end if;
  foreach rejection in array array['friends.request','friends.profile'] loop
    begin
      perform aim_social.friends_api(bob,rejection,jsonb_build_object('id',alice));
      raise exception 'Blocked interaction succeeded';
    exception when others then if sqlerrm<>'not_allowed' then raise; end if; end;
  end loop;
  perform aim_social.friends_api(bob,'friends.unblock',jsonb_build_object('id',alice));
  if not aim_social.blocked(bob,alice) then raise exception 'Block was cleared by its target'; end if;
  perform aim_social.friends_api(alice,'friends.unblock',jsonb_build_object('id',bob));
  begin
    perform aim_social.friends_api(alice,'friends.request',jsonb_build_object('id',bob));
    raise exception 'A block must not reset cooldown';
  exception when others then if sqlerrm<>'request_cooldown' then raise; end if; end;
  update aim_social.relations set changed_at=now()-interval '25 hours' where sender=bob and recipient=alice;
  if aim_social.blocked(bob,alice) or aim_social.are_friends(bob,alice) then raise exception 'Unexpected unblock state'; end if;
  perform aim_social.friends_api(alice,'friends.request',jsonb_build_object('id',bob));
  perform aim_social.friends_api(bob,'friends.accept',jsonb_build_object('id',alice));
  perform aim_social.friends_api(bob,'friends.remove',jsonb_build_object('id',alice));
  if aim_social.are_friends(alice,bob) then raise exception 'Friend removal failed'; end if;
end
$friends$;
rollback;
