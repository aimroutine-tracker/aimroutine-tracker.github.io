-- A bound Windows device may watch only the revision of its account.
-- The Edge relay discards both account and device identifiers.
create function public.aim_social_watch(device_digest text, opening boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog,aim_social,pg_temp as $$
declare who uuid; current_rev bigint;
begin
  if device_digest is null or device_digest !~ '^[0-9a-f]{64}$' then return null; end if;
  select d.user_id,coalesce(s.revision,0) into who,current_rev
    from aim_windows_private.devices d
    left join public.aim_social_signal s on s.user_id=d.user_id
    where d.digest=device_digest and d.revoked_at is null;
  if who is null then return null; end if;
  if opening then perform rate(who,'watch',45,60); end if;
  return jsonb_build_object('owner',who,'revision',current_rev);
end $$;
revoke all on function public.aim_social_watch(text,boolean) from public,anon,authenticated;
grant execute on function public.aim_social_watch(text,boolean) to service_role;

-- A score may arrive through the original Windows or Web sync endpoints.
-- Mark only the owner and staff currently entitled to that player's results.
create function aim_social.training_changed() returns trigger
language plpgsql security definer set search_path=pg_catalog,aim_social,pg_temp as $$
declare subject uuid; watcher uuid;
begin
  subject:=case when tg_op='DELETE' then old.user_id else new.user_id end;
  if not exists(select from people p where p.user_id=subject) then return null; end if;
  if tg_op='UPDATE' then
    if tg_table_schema='aim_windows_private' then
      if new.results is not distinct from old.results and new.revoked_at is not distinct from old.revoked_at then return null; end if;
    elsif new.payload is not distinct from old.payload and new.deleted_at is not distinct from old.deleted_at then return null;
    end if;
  end if;
  for watcher in
    select subject
    union
    select b.user_id from members a join members b using(team_id)
      where a.user_id=subject and b.user_id<>subject
        and permitted(b.user_id,b.team_id,'stats') and can_share(b.user_id,subject,'training')
    order by 1
  loop
    -- Coalesce repeated rows and bulk imports in a single transaction.
    insert into public.aim_social_signal as s(user_id,touched_at) values(watcher,transaction_timestamp())
      on conflict(user_id) do update set revision=s.revision+1,touched_at=excluded.touched_at
      where s.touched_at is distinct from excluded.touched_at;
  end loop;
  return null;
exception when others then
  -- A failed optional wake-up must not prevent saving a workout.
  raise warning 'social training notification unavailable (%)',sqlstate;
  return null;
end $$;
revoke all on function aim_social.training_changed() from public,anon,authenticated,service_role;
create trigger social_web_result after insert or update of payload,deleted_at or delete on public.aim_sessions
  for each row execute function aim_social.training_changed();
create trigger social_windows_result after update of results,revoked_at on aim_windows_private.devices
  for each row execute function aim_social.training_changed();
