-- Exercises the messaging, agenda and inbox contracts on four disposable accounts.
begin;
do $$
declare
  alice uuid:='10000000-0000-4000-8000-000000000001';
  bob uuid:='10000000-0000-4000-8000-000000000002';
  carol uuid:='10000000-0000-4000-8000-000000000003';
  dan uuid:='10000000-0000-4000-8000-000000000004';
  member_id uuid; team jsonb; team_chat jsonb; dm_a jsonb; dm_b jsonb;
  invite jsonb; msg jsonb; later jsonb; response jsonb; event jsonb; stamp timestamptz;
  signal_before bigint;
begin
  update aim_social.people set privacy='{"discoverable":true}' where user_id in (alice,bob,carol,dan);
  if has_table_privilege('authenticated','aim_social.messages','SELECT')
    or has_table_privilege('authenticated','aim_social.notifications','UPDATE')
    or has_table_privilege('anon','aim_social.events','INSERT')
    then raise exception 'raw activity exposed'; end if;

  dm_a:=jsonb_build_object('scope','dm','peer',bob);
  dm_b:=jsonb_build_object('scope','dm','peer',alice);
  begin
    perform aim_social.chat_api(alice,'chat.send',dm_a||'{"body":"No opt-in"}');
    raise exception 'nonfriend DM allowed';
  exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
  perform aim_social.friends_api(alice,'friends.request',jsonb_build_object('id',bob));
  perform aim_social.friends_api(bob,'friends.accept',jsonb_build_object('id',alice));
  msg:=aim_social.chat_api(alice,'chat.send',dm_a||'{"body":"Hello"}');
  begin
    perform aim_social.chat_api(alice,'chat.send',dm_a||'{"body":"Hello"}');
    raise exception 'duplicate message not throttled';
  exception when others then if sqlerrm<>'rate_limited' then raise; end if; end;
  begin
    perform aim_social.chat_api(alice,'chat.send',dm_a||'{"kind":"vod","body":"http://example.test/clip"}');
    raise exception 'unsafe VOD allowed';
  exception when others then if sqlerrm<>'invalid_input' then raise; end if; end;
  later:=aim_social.chat_api(alice,'chat.send',dm_a||'{"kind":"vod","body":"https://example.test/clip"}');
  response:=aim_social.chat_api(bob,'chat.list',dm_b||jsonb_build_object('before',later->>'id'));
  if jsonb_array_length(response->'messages')<>1 or response#>>'{messages,0,body}' is distinct from 'Hello'
    then raise exception 'invalid history cursor'; end if;
  signal_before:=(aim_social.overview(alice)->>'revision')::bigint;
  perform aim_social.chat_api(bob,'chat.read',dm_b||msg);
  if (aim_social.overview(alice)->>'revision')::bigint<=signal_before
    then raise exception 'missing receipt signal'; end if;
  response:=aim_social.chat_api(alice,'chat.list',dm_a);
  if response#>>'{messages,0,read}' is distinct from 'true'
    or response#>>'{messages,1,read}' is distinct from 'false'
    or aim_social.overview(bob)->>'unread' is distinct from '1'
    then raise exception 'receipt covers wrong messages'; end if;
  perform aim_social.chat_api(bob,'chat.read',dm_b||later);
  signal_before:=(aim_social.overview(alice)->>'revision')::bigint;
  perform aim_social.chat_api(bob,'chat.read',dm_b||msg);
  if (aim_social.overview(alice)->>'revision')::bigint<>signal_before
    then raise exception 'replayed receipt created a new signal'; end if;
  if aim_social.chat_api(alice,'chat.list',dm_a)#>>'{messages,1,read}' is distinct from 'true'
    then raise exception 'old receipt overwrote current read marker'; end if;
  perform aim_social.chat_api(bob,'chat.flag',dm_b||msg||'{"reason":"spam"}');
  if not exists(select from aim_social.flags where reporter=bob and message_id=(msg->>'id')::bigint)
    then raise exception 'missing report'; end if;

  team:=jsonb_build_object('teamId',aim_social.teams_api(alice,'teams.create','{"name":"Cloud A","tag":"clda"}')->>'id');
  foreach member_id in array array[bob,carol] loop
    invite:=aim_social.teams_api(alice,'teams.invite',team||jsonb_build_object('target',member_id));
    perform aim_social.teams_api(member_id,'teams.accept',team||invite||'{"consent":true}');
  end loop;
  team_chat:=team||'{"scope":"team"}';
  begin
    perform aim_social.chat_api(dan,'chat.list',team_chat);
    raise exception 'nonmember can read team messages';
  exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
  begin
    perform aim_social.chat_api(bob,'chat.list',team||'{"scope":"staff"}');
    raise exception 'staff messages exposed';
  exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
  begin
    perform aim_social.chat_api(bob,'chat.send',team_chat||'{"kind":"announcement","body":"Hi"}');
    raise exception 'announcement privilege';
  exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
  begin
    perform aim_social.chat_api(bob,'chat.list',team||jsonb_build_object('scope','coach','peer',carol));
    raise exception 'coach role required';
  exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
  perform aim_social.chat_api(alice,'chat.send',team||dm_a||'{"scope":"coach","kind":"report","body":"Private report"}');
  if aim_social.chat_api(bob,'chat.list',team||dm_b||'{"scope":"coach"}')#>>'{messages,0,body}' is distinct from 'Private report'
    then raise exception 'coach recipient'; end if;
  begin
    perform aim_social.chat_api(bob,'chat.flag',team_chat||msg||'{"reason":"spam"}');
    raise exception 'flag across threads';
  exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
  perform aim_social.inbox(carol,'inbox.settings','{"preferences":{"announcement":false}}');
  perform aim_social.chat_api(alice,'chat.send',team_chat||'{"kind":"announcement","body":"New schedule"}');
  if exists(select from aim_social.notifications where recipient=carol and kind='announcement')
    or aim_social.inbox(carol,'inbox.list','{}')#>>'{preferences,announcement}' is distinct from 'false'
    or jsonb_array_length(aim_social.chat_api(carol,'chat.list',team_chat)->'messages')<>1
    then raise exception 'notification preference or private chat leakage'; end if;

  stamp:=now()+interval '20 minutes';
  event:=team||jsonb_build_object('starts',stamp,'kind','training','title','Team session','minutes',45);
  begin
    perform aim_social.calendar_api(bob,'calendar.create',event);
    raise exception 'player created event';
  exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
  begin
    perform aim_social.calendar_api(dan,'calendar.list',team);
    raise exception 'outsider access to calendar';
  exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
  event:=team||aim_social.calendar_api(alice,'calendar.create',event);
  signal_before:=(aim_social.overview(alice)->>'revision')::bigint;
  perform aim_social.calendar_api(bob,'calendar.respond',event||'{"response":"maybe"}');
  if (aim_social.overview(alice)->>'revision')::bigint<=signal_before
    then raise exception 'missing attendance signal'; end if;
  perform aim_social.calendar_api(bob,'calendar.respond',event||'{"response":"yes"}');
  perform aim_social.calendar_api(carol,'calendar.respond',event||'{"response":"no"}');
  set local time zone 'Asia/Kolkata';
  response:=aim_social.calendar_api(alice,'calendar.list',team);
  if (response#>>'{events,0,starts}')::timestamptz is distinct from stamp
    or jsonb_array_length(response#>'{events,0,attendance}')<>2
    or not (response#>'{events,0,attendance}' @> jsonb_build_array(jsonb_build_object('person',bob,'response','yes')))
    then raise exception 'time or attendance not preserved'; end if;
  perform aim_social.overview(bob);
  perform aim_social.overview(bob);
  perform aim_social.overview(carol);
  if (select count(*) from aim_social.notifications where recipient=bob and kind='reminder')<>1
    or exists(select from aim_social.notifications where recipient=carol and kind='reminder')
    then raise exception 'reminder preferences'; end if;
  select jsonb_build_object('id',id) into msg from aim_social.notifications where recipient=bob and kind='reminder';
  perform aim_social.inbox(carol,'inbox.read',msg);
  if not exists(select from aim_social.notifications where id=(msg->>'id')::uuid and read_at is null)
    then raise exception 'foreign notification mutation'; end if;
  perform aim_social.inbox(bob,'inbox.read',msg);
  if not exists(select from aim_social.notifications where id=(msg->>'id')::uuid and read_at is not null)
    then raise exception 'notification still unread'; end if;
  begin
    perform aim_social.calendar_api(bob,'calendar.cancel',event);
    raise exception 'player cancelled event';
  exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
  perform aim_social.calendar_api(alice,'calendar.cancel',event);
  if jsonb_array_length(aim_social.calendar_api(bob,'calendar.list',team)->'events')<>0
    or exists(select from aim_social.notifications where kind in ('event','reminder') and data->>'id'=event->>'id')
    or not exists(select from aim_social.notifications where recipient=bob and kind='event_cancelled')
    then raise exception 'event cancellation'; end if;
  perform aim_social.inbox(bob,'inbox.read','{"all":true}');
  if aim_social.overview(bob)->>'unread' is distinct from '0' then raise exception 'read all'; end if;

  perform aim_social.friends_api(bob,'friends.block',jsonb_build_object('id',alice));
  begin
    perform aim_social.chat_api(alice,'chat.list',dm_a);
    raise exception 'blocked DM access';
  exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
  perform aim_social.chat_api(alice,'chat.send',team_chat||'{"body":"New message"}');
  if jsonb_array_length(aim_social.chat_api(bob,'chat.list',team_chat)->'messages')<>0
    or aim_social.overview(bob)->>'unread' is distinct from '0'
    then raise exception 'blocked team author exposed'; end if;
end $$;
rollback;
