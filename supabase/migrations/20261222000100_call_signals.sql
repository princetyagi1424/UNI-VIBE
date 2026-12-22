create table if not exists public.call_signals (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(user_id) on delete cascade,
  recipient_id uuid not null references public.profiles(user_id) on delete cascade,
  kind text not null check (kind in ('offer','answer','ice','end')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists call_signals_recipient_created_idx on public.call_signals(recipient_id, created_at);
create index if not exists call_signals_conversation_idx on public.call_signals(conversation_id);
create index if not exists call_signals_sender_idx on public.call_signals(sender_id);
alter table public.call_signals enable row level security;
drop policy if exists "Conversation participants can read call signals" on public.call_signals;
create policy "Conversation participants can read call signals" on public.call_signals
for select to authenticated
using (
  (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()))
  and exists (
    select 1 from public.conversations c
    where c.id = call_signals.conversation_id and c.status = 'active'
      and ((c.user_a = (select auth.uid()) and c.user_b in (sender_id,recipient_id))
        or (c.user_b = (select auth.uid()) and c.user_a in (sender_id,recipient_id)))
  )
);
drop policy if exists "Participants can send call signals" on public.call_signals;
create policy "Participants can send call signals" on public.call_signals
for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.conversations c
    where c.id = call_signals.conversation_id and c.status = 'active'
      and ((c.user_a = sender_id and c.user_b = recipient_id)
        or (c.user_b = sender_id and c.user_a = recipient_id))
  )
  and not exists (
    select 1 from public.student_blocks b
    where (b.blocker_id = sender_id and b.blocked_id = recipient_id)
       or (b.blocker_id = recipient_id and b.blocked_id = sender_id)
  )
);
grant select, insert on public.call_signals to authenticated;
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='call_signals') then
    alter publication supabase_realtime add table public.call_signals;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='conversations') then
    alter publication supabase_realtime add table public.conversations;
  end if;
end $$;
