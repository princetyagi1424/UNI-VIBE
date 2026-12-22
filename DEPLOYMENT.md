# Deploy UniVibe on Cloudflare Pages

## Build configuration
- Connect the GitHub repository `princetyagi1424/UNI-VIBE`.
- Production branch: `main`.
- Framework preset: Vite.
- Build command: `npm run build`.
- Build output directory: `dist`.
- Root directory: repository root.
- Node.js: 22 or newer.

## Pages environment variables
Set these for Production, Preview and Development:
- `VITE_SUPABASE_URL=https://spudchtvutvydxddlqda.supabase.co`
- `VITE_SUPABASE_ANON_KEY=<Supabase publishable key or legacy anon key>`

Optional WebRTC TURN relay:
- `VITE_TURN_URL`
- `VITE_TURN_USERNAME`
- `VITE_TURN_CREDENTIAL`

Do not use the Supabase service-role key in a browser environment.

## Google OAuth configuration
1. In Supabase Dashboard → Authentication → Providers → Google, enable Google and enter the OAuth Client ID and Client Secret from Google Cloud Console.
2. In Google Cloud Console, add the Supabase callback URL as an authorized redirect URI:
   `https://spudchtvutvydxddlqda.supabase.co/auth/v1/callback`
3. In Supabase Dashboard → Authentication → URL Configuration, set the Cloudflare Pages URL as Site URL and add the production and preview URLs to Redirect URLs.
4. Add the Cloudflare Pages domain to Google OAuth authorized JavaScript origins if requested by the provider configuration.

Google OAuth credentials are owner-provided; they are not stored in this repository.

## University email domain approval
A domain must be checked with the university before it is marked verified and active. Current database state: `gla.ac.in` is pending/inactive.

After independently verifying control/authorization for the university domain, an administrator can activate its existing registry row from the Supabase SQL Editor:
```sql
update public.university_domains
set is_verified = true, is_active = true, verified_at = now()
where domain = 'gla.ac.in';
```
For another university, insert a pending row first; do not activate a domain based only on a user claim:
```sql
insert into public.university_domains(domain, university_name, is_verified, is_active)
values ('example.edu', 'Example University', false, false)
on conflict (domain) do nothing;
```

## Moderation
Reports are written to `public.student_reports`; review them from the Supabase dashboard using an administrator account. Never expose service-role credentials to the client. User blocking is enforced by the matchmaking and messaging policies.

## Important operational limits
- Text messaging uses Supabase Realtime and Postgres.
- Voice/video use peer-to-peer WebRTC. STUN is configured as a baseline; some networks require TURN. Calls have not been validated across mobile carrier, campus and corporate NATs.
- The repository includes incremental migrations for call signalling and security hardening. The original core schema already exists in the connected Supabase project; these incremental migrations are not a full blank-project bootstrap.
- Configure Google OAuth and verify university domains before inviting students.
