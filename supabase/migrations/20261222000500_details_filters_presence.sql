create table public.student_details (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  age int not null check (age between 18 and 99),
  gender text not null check (gender in ('male','female','other')),
  created_at timestamptz not null default now()
);
alter table public.student_details enable row level security;
revoke all on public.student_details from anon, authenticated;
grant select, insert on public.student_details to authenticated;
create policy "Read own details" on public.student_details for select to authenticated using (user_id = (select auth.uid()));
create policy "Add own details" on public.student_details for insert to authenticated with check (user_id = (select auth.uid()));

alter table public.match_queue add column want_gender text not null default 'any' check (want_gender in ('any','male','female')), add column want_domain text;

create table private.presence (user_id uuid primary key references public.profiles(user_id) on delete cascade, seen_at timestamptz not null default now());

-- Records the caller as online and returns online counts per approved university.
create function private.university_activity()
returns table(domain text, university_name text, online int)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  insert into private.presence(user_id) select p.user_id from public.profiles p where p.user_id = auth.uid() and p.is_active
  on conflict (user_id) do update set seen_at = now();
  if not exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.is_active) then
    raise exception 'Active verified student profile required';
  end if;
  return query select d.domain::text, d.university_name::text, count(s.user_id)::int
    from public.university_domains d
    left join public.profiles p on p.university_domain = d.domain and p.is_active
    left join private.presence s on s.user_id = p.user_id and s.seen_at > now() - interval '90 seconds'
    where d.is_active and d.is_verified
    group by d.domain, d.university_name order by 3 desc, 2;
end $$;

create function private.join_filtered_queue(p_chat_mode text, p_want_gender text, p_want_domain text)
returns table(queue_status text, new_conversation_id uuid, other_user_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  my_domain text;
  my_gender text;
  mine public.match_queue%rowtype;
  other uuid;
  conv uuid;
begin
  select p.university_domain, d.gender into my_domain, my_gender
    from public.profiles p join public.student_details d on d.user_id = p.user_id
    where p.user_id = me and p.is_active;
  if not found then raise exception 'Complete your age and gender first'; end if;
  -- one matcher at a time, so two people pressing Start together cannot miss each other
  perform pg_advisory_xact_lock(hashtext('univibe_match'));
  select * into mine from public.match_queue q where q.user_id = me;
  if mine.status = 'matched' and mine.updated_at > now() - interval '20 seconds'
     and exists (select 1 from public.conversations c where c.id = mine.conversation_id and c.status = 'active') then
    return query select 'matched'::text, mine.conversation_id, mine.matched_user_id; return;
  end if;
  insert into public.match_queue as q (user_id, university_domain, chat_mode, interests, status, matched_user_id, conversation_id, updated_at, want_gender, want_domain)
  values (me, my_domain, p_chat_mode, '{}', 'waiting', null, null, now(), p_want_gender, p_want_domain)
  on conflict (user_id) do update set chat_mode = excluded.chat_mode, status = 'waiting', matched_user_id = null,
    conversation_id = null, updated_at = now(), want_gender = excluded.want_gender, want_domain = excluded.want_domain;
  select q.user_id into other
    from public.match_queue q
    join public.profiles p on p.user_id = q.user_id and p.is_active
    join public.student_details d on d.user_id = q.user_id
    where q.user_id <> me and q.status = 'waiting' and q.chat_mode = p_chat_mode
      and q.updated_at > now() - interval '45 seconds'
      and (p_want_gender = 'any' or d.gender = p_want_gender)
      and (q.want_gender = 'any' or q.want_gender = my_gender)
      and (p_want_domain is null or q.university_domain = p_want_domain)
      and (q.want_domain is null or q.want_domain = my_domain)
      and not exists (select 1 from public.student_blocks b where (b.blocker_id = me and b.blocked_id = q.user_id) or (b.blocker_id = q.user_id and b.blocked_id = me))
    order by q.updated_at limit 1 for update of q;
  if other is null then return query select 'waiting'::text, null::uuid, null::uuid; return; end if;
  insert into public.conversations (user_a, user_b) values (me, other) returning id into conv;
  update public.match_queue q set status = 'matched', matched_user_id = case when q.user_id = me then other else me end,
    conversation_id = conv, updated_at = now() where q.user_id in (me, other);
  return query select 'matched'::text, conv, other;
end $$;

create function public.university_activity() returns table(domain text, university_name text, online int)
language sql set search_path = '' as $$ select * from private.university_activity() $$;
create function public.join_filtered_queue(p_chat_mode text, p_want_gender text default 'any', p_want_domain text default null)
returns table(queue_status text, new_conversation_id uuid, other_user_id uuid)
language sql set search_path = '' as $$ select * from private.join_filtered_queue(p_chat_mode, p_want_gender, p_want_domain) $$;

revoke all on function private.university_activity(), private.join_filtered_queue(text,text,text), public.university_activity(), public.join_filtered_queue(text,text,text) from public, anon;
grant execute on function private.university_activity(), private.join_filtered_queue(text,text,text), public.university_activity(), public.join_filtered_queue(text,text,text) to authenticated;
-- the old matcher skips the age check
revoke execute on function public.join_student_match_queue(text,text[]), private.join_match_queue(text,text[]) from public, anon, authenticated;
