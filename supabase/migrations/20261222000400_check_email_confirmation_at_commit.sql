-- Auth inserts the user first and confirms the email later in the same transaction,
-- so confirmation is checked at commit time.
create or replace function public.enforce_google_university_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  user_email text := lower(coalesce(new.email, ''));
begin
  if position('@' in user_email) = 0 then
    raise exception 'A verified university email is required';
  end if;
  if coalesce(new.raw_app_meta_data->>'provider', '') <> 'google'
     and not (coalesce(new.raw_app_meta_data->'providers', '[]'::jsonb) ? 'google') then
    raise exception 'Google sign-in is required';
  end if;
  if not exists (select 1 from public.university_domains
    where domain = split_part(user_email, '@', 2) and is_verified and is_active) then
    raise exception 'This university email domain is not yet approved';
  end if;
  return new;
end;
$$;

create or replace function public.require_confirmed_email_at_commit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users where id = new.id and email_confirmed_at is null) then
    raise exception 'Google-verified email is required';
  end if;
  return null;
end;
$$;
revoke all on function public.require_confirmed_email_at_commit() from public, anon, authenticated;

drop trigger if exists require_confirmed_email_at_commit on auth.users;
create constraint trigger require_confirmed_email_at_commit
after insert or update of email, email_confirmed_at on auth.users
deferrable initially deferred
for each row execute function public.require_confirmed_email_at_commit();
