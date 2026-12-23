-- Referral links and unlocks for UniVibe.
-- A referral becomes complete only when the invited student is part of their first conversation.

create table public.referral_codes (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  code text not null unique check (code ~ '^[A-F0-9]{10}$'),
  created_at timestamptz not null default now()
);

create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references public.profiles(user_id) on delete cascade,
  invitee_id uuid not null unique references public.profiles(user_id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','completed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint referrals_no_self_referral check (inviter_id <> invitee_id),
  constraint referrals_completion_timestamp check (
    (status = 'pending' and completed_at is null)
    or (status = 'completed' and completed_at is not null)
  )
);

create index referrals_inviter_status_idx
  on public.referrals(inviter_id, status);

alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;

-- Referral data is read and changed only through the guarded RPC functions below.
revoke all on public.referral_codes from public, anon, authenticated;
revoke all on public.referrals from public, anon, authenticated;

create or replace function private.create_referral_code_for_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text || new.user_id::text), 1, 10));
    begin
      insert into public.referral_codes(user_id, code)
      values (new.user_id, v_code);
      return new;
    exception when unique_violation then
      if exists (select 1 from public.referral_codes rc where rc.user_id = new.user_id) then
        return new;
      end if;
    end;
  end loop;
end;
$$;

revoke all on function private.create_referral_code_for_profile() from public, anon, authenticated;

drop trigger if exists create_referral_code_after_profile_insert on public.profiles;
create trigger create_referral_code_after_profile_insert
after insert on public.profiles
for each row execute function private.create_referral_code_for_profile();

-- Give existing students an invite code too.
do $$
declare
  v_profile record;
  v_code text;
begin
  for v_profile in
    select p.user_id
    from public.profiles p
    left join public.referral_codes rc on rc.user_id = p.user_id
    where rc.user_id is null
  loop
    loop
      v_code := upper(substr(md5(random()::text || clock_timestamp()::text || v_profile.user_id::text), 1, 10));
      begin
        insert into public.referral_codes(user_id, code)
        values (v_profile.user_id, v_code);
        exit;
      exception when unique_violation then
        if exists (select 1 from public.referral_codes rc where rc.user_id = v_profile.user_id) then
          exit;
        end if;
      end;
    end loop;
  end loop;
end $$;

create or replace function private.claim_referral_code(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_inviter uuid;
  v_code_created_at timestamptz;
  v_user_created_at timestamptz;
begin
  if v_uid is null or nullif(trim(coalesce(p_code, '')), '') is null then
    return false;
  end if;

  select rc.user_id, rc.created_at
    into v_inviter, v_code_created_at
    from public.referral_codes rc
    where rc.code = upper(trim(p_code));

  if not found or v_inviter = v_uid then
    return false;
  end if;

  select u.created_at
    into v_user_created_at
    from auth.users u
    where u.id = v_uid;

  -- Existing accounts cannot attach themselves to a newly generated invite link.
  if v_user_created_at is null or v_user_created_at <= v_code_created_at then
    return false;
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.user_id = v_uid and p.is_active = true
  ) or not exists (
    select 1 from public.profiles p
    where p.user_id = v_inviter and p.is_active = true
  ) then
    return false;
  end if;

  insert into public.referrals(inviter_id, invitee_id)
  values (v_inviter, v_uid)
  on conflict (invitee_id) do nothing;

  return found;
end;
$$;

create or replace function private.my_referral_status()
returns table(
  referral_code text,
  completed_referrals integer,
  pending_referrals integer,
  university_unlocked boolean,
  gender_unlocked boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  return query
    select rc.code,
      (select count(*)::integer from public.referrals r where r.inviter_id = v_uid and r.status = 'completed'),
      (select count(*)::integer from public.referrals r where r.inviter_id = v_uid and r.status = 'pending'),
      ((select count(*) from public.referrals r where r.inviter_id = v_uid and r.status = 'completed') >= 1),
      ((select count(*) from public.referrals r where r.inviter_id = v_uid and r.status = 'completed') >= 2)
    from public.referral_codes rc
    where rc.user_id = v_uid;

  if not found then
    raise exception 'Referral profile is not ready';
  end if;
end;
$$;

-- Mark a referral complete when the invited account actually starts a conversation.
create or replace function private.complete_referrals_for_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.referrals r
  set status = 'completed',
      completed_at = now()
  where r.status = 'pending'
    and r.invitee_id in (new.user_a, new.user_b);

  return new;
end;
$$;

revoke all on function private.claim_referral_code(text) from public, anon;
revoke all on function private.my_referral_status() from public, anon;
revoke all on function private.complete_referrals_for_conversation() from public, anon, authenticated;

drop trigger if exists complete_referrals_after_conversation_insert on public.conversations;
create trigger complete_referrals_after_conversation_insert
after insert on public.conversations
for each row execute function private.complete_referrals_for_conversation();

-- Apply unlock rules inside the matcher, not only in the UI.
create or replace function private.join_filtered_queue(p_chat_mode text, p_want_gender text, p_want_domain text)
returns table(queue_status text, new_conversation_id uuid, other_user_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  my_domain text;
  my_gender text;
  mine public.match_queue%rowtype;
  other uuid;
  conv uuid;
  completed_count integer := 0;
  effective_gender text := 'any';
  stored_gender text := 'any';
  effective_domain text;
  stored_domain text;
begin
  if me is null then
    raise exception 'Authentication required';
  end if;
  if p_chat_mode not in ('video','voice','text') then
    raise exception 'Invalid chat mode';
  end if;

  select p.university_domain, d.gender
    into my_domain, my_gender
    from public.profiles p
    join public.student_details d on d.user_id = p.user_id
    where p.user_id = me and p.is_active = true;

  if not found then
    raise exception 'Complete your age and gender first';
  end if;

  select count(*)::integer
    into completed_count
    from public.referrals r
    where r.inviter_id = me and r.status = 'completed';

  if completed_count >= 1 then
    if coalesce(p_want_gender, 'any') not in ('any','male','female') then
      raise exception 'Invalid gender preference';
    end if;
    if p_want_domain is not null and not exists (
      select 1 from public.university_domains d
      where d.domain = p_want_domain and d.is_verified = true and d.is_active = true
    ) then
      raise exception 'Choose an active, verified university';
    end if;
    effective_domain := p_want_domain;
    stored_domain := p_want_domain;
  else
    -- Before the first referral, students can search only within their own university.
    -- They do not impose a reciprocal university restriction on students who select them.
    effective_domain := my_domain;
    stored_domain := null;
  end if;

  if completed_count >= 2 then
    effective_gender := coalesce(p_want_gender, 'any');
    stored_gender := coalesce(p_want_gender, 'any');
  else
    -- Personal gender remains required for safety; only the gender matching preference is locked.
    effective_gender := 'any';
    stored_gender := 'any';
  end if;

  perform pg_advisory_xact_lock(hashtext('univibe_match'));

  select * into mine
  from public.match_queue q
  where q.user_id = me;

  if mine.status = 'matched'
     and mine.updated_at > now() - interval '20 seconds'
     and exists (
       select 1 from public.conversations c
       where c.id = mine.conversation_id and c.status = 'active'
     ) then
    return query select 'matched'::text, mine.conversation_id, mine.matched_user_id;
    return;
  end if;

  insert into public.match_queue as q (
    user_id, university_domain, chat_mode, interests, status,
    matched_user_id, conversation_id, updated_at, want_gender, want_domain
  )
  values (
    me, my_domain, p_chat_mode, '{}', 'waiting',
    null, null, now(), stored_gender, stored_domain
  )
  on conflict (user_id) do update
    set chat_mode = excluded.chat_mode,
        status = 'waiting',
        matched_user_id = null,
        conversation_id = null,
        updated_at = now(),
        want_gender = excluded.want_gender,
        want_domain = excluded.want_domain;

  select q.user_id
    into other
    from public.match_queue q
    join public.profiles p on p.user_id = q.user_id and p.is_active
    join public.student_details d on d.user_id = q.user_id
    where q.user_id <> me
      and q.status = 'waiting'
      and q.chat_mode = p_chat_mode
      and q.updated_at > now() - interval '45 seconds'
      and (effective_gender = 'any' or d.gender = effective_gender)
      and (q.want_gender = 'any' or q.want_gender = my_gender)
      and (effective_domain is null or q.university_domain = effective_domain)
      and (q.want_domain is null or q.want_domain = my_domain)
      and not exists (
        select 1 from public.student_blocks b
        where (b.blocker_id = me and b.blocked_id = q.user_id)
           or (b.blocker_id = q.user_id and b.blocked_id = me)
      )
    order by q.updated_at
    limit 1
    for update of q;

  if other is null then
    return query select 'waiting'::text, null::uuid, null::uuid;
    return;
  end if;

  insert into public.conversations (user_a, user_b)
  values (me, other)
  returning id into conv;

  update public.match_queue q
    set status = 'matched',
        matched_user_id = case when q.user_id = me then other else me end,
        conversation_id = conv,
        updated_at = now()
    where q.user_id in (me, other);

  return query select 'matched'::text, conv, other;
end;
$$;

create or replace function public.claim_referral_code(p_code text)
returns boolean
language sql
security invoker
set search_path = ''
as $$ select private.claim_referral_code(p_code); $$;

create or replace function public.my_referral_status()
returns table(
  referral_code text,
  completed_referrals integer,
  pending_referrals integer,
  university_unlocked boolean,
  gender_unlocked boolean
)
language sql
security invoker
set search_path = ''
as $$ select * from private.my_referral_status(); $$;

create or replace function public.join_filtered_queue(p_chat_mode text, p_want_gender text default 'any', p_want_domain text default null)
returns table(queue_status text, new_conversation_id uuid, other_user_id uuid)
language sql
security invoker
set search_path = ''
as $$ select * from private.join_filtered_queue(p_chat_mode, p_want_gender, p_want_domain); $$;

grant usage on schema private to authenticated;
grant execute on function private.claim_referral_code(text) to authenticated;
grant execute on function private.my_referral_status() to authenticated;
grant execute on function private.join_filtered_queue(text,text,text) to authenticated;

revoke all on function public.claim_referral_code(text) from public, anon;
revoke all on function public.my_referral_status() from public, anon;
revoke all on function public.join_filtered_queue(text,text,text) from public, anon;

grant execute on function public.claim_referral_code(text) to authenticated;
grant execute on function public.my_referral_status() to authenticated;
grant execute on function public.join_filtered_queue(text,text,text) to authenticated;
