-- Expire abandoned waiting queue rows and heartbeat active waiters.
create or replace function private.touch_match_queue()
returns void language sql security definer set search_path = '' as $$
  update public.match_queue
  set updated_at = now()
  where user_id = auth.uid() and status = 'waiting';
$$;
grant execute on function private.touch_match_queue() to authenticated;

create or replace function public.touch_student_match_queue()
returns void language sql set search_path = '' as $$
  select private.touch_match_queue();
$$;
revoke all on function public.touch_student_match_queue() from public, anon;
grant execute on function public.touch_student_match_queue() to authenticated;

create or replace function private.join_match_queue(p_chat_mode text, p_interests text[] default '{}')
returns table(queue_status text, new_conversation_id uuid, other_user_id uuid)
language plpgsql security definer set search_path = '' as $function$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_candidate public.match_queue%rowtype;
  v_conversation_id uuid;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_chat_mode not in ('video','voice','text') then raise exception 'Invalid chat mode'; end if;
  select * into v_profile from public.profiles where user_id = v_uid and is_active = true;
  if not found then raise exception 'Active verified student profile required'; end if;

  insert into public.match_queue (user_id, university_domain, chat_mode, interests, status, matched_user_id, conversation_id, updated_at)
  values (v_uid, v_profile.university_domain, p_chat_mode, coalesce(p_interests, '{}'), 'waiting', null, null, now())
  on conflict (user_id) do update set university_domain = excluded.university_domain, chat_mode = excluded.chat_mode,
    interests = excluded.interests, status = 'waiting', matched_user_id = null, conversation_id = null, updated_at = now();

  select q.* into v_candidate
  from public.match_queue q
  join public.profiles p on p.user_id = q.user_id and p.is_active = true
  where q.user_id <> v_uid and q.status = 'waiting'
    and q.updated_at > now() - interval '45 seconds'
    and q.university_domain = v_profile.university_domain and q.chat_mode = p_chat_mode
    and not exists (select 1 from public.student_blocks b
      where (b.blocker_id = v_uid and b.blocked_id = q.user_id)
         or (b.blocker_id = q.user_id and b.blocked_id = v_uid))
  order by q.updated_at
  for update of q skip locked limit 1;

  if not found then return query select 'waiting'::text, null::uuid, null::uuid; return; end if;
  insert into public.conversations (user_a, user_b) values (v_uid, v_candidate.user_id) returning id into v_conversation_id;
  update public.match_queue set status='matched', matched_user_id=v_candidate.user_id, conversation_id=v_conversation_id, updated_at=now() where user_id=v_uid;
  update public.match_queue set status='matched', matched_user_id=v_uid, conversation_id=v_conversation_id, updated_at=now() where user_id=v_candidate.user_id;
  return query select 'matched'::text, v_conversation_id, v_candidate.user_id;
end;
$function$;
