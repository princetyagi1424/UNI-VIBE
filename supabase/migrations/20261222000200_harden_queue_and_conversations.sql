grant usage on schema private to authenticated;
grant execute on function private.join_match_queue(text,text[]) to authenticated;
grant execute on function private.cancel_match_queue() to authenticated;
alter function public.join_student_match_queue(text,text[]) security invoker;
alter function public.leave_student_match_queue() security invoker;
revoke all on function public.join_student_match_queue(text,text[]) from public, anon;
revoke all on function public.leave_student_match_queue() from public, anon;
grant execute on function public.join_student_match_queue(text,text[]) to authenticated;
grant execute on function public.leave_student_match_queue() to authenticated;

drop policy if exists "Conversation participants can end conversations" on public.conversations;
create policy "Conversation participants can end conversations" on public.conversations
for update to authenticated
using ((select auth.uid()) = user_a or (select auth.uid()) = user_b)
with check ((select auth.uid()) = user_a or (select auth.uid()) = user_b);

create or replace function public.guard_conversation_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_a is distinct from old.user_a or new.user_b is distinct from old.user_b then
    raise exception 'Conversation participants are immutable';
  end if;
  if new.status not in ('active','ended') then
    raise exception 'Invalid conversation status';
  end if;
  if old.status = 'ended' and new.status <> 'ended' then
    raise exception 'Ended conversations cannot be reopened';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_conversation_update_trigger on public.conversations;
create trigger guard_conversation_update_trigger before update on public.conversations
for each row execute function public.guard_conversation_update();

revoke select on public.profiles from authenticated;
grant select (user_id, display_name, avatar_url, university_domain, university_name, is_active)
on public.profiles to authenticated;
revoke update on public.profiles from authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;
drop policy if exists "Users can read active student profiles" on public.profiles;
drop policy if exists "Users can read self and active conversation partner profiles" on public.profiles;
create policy "Users can read self and active conversation partner profiles" on public.profiles
for select to authenticated
using (is_active = true and (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.conversations c
    where c.status = 'active'
      and ((c.user_a = (select auth.uid()) and c.user_b = profiles.user_id)
        or (c.user_b = (select auth.uid()) and c.user_a = profiles.user_id))
  )
));
