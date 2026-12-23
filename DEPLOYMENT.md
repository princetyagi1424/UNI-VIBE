# Deploy UniVibe on Cloudflare and Vercel

UniVibe is a Vite React SPA and can be deployed to both providers from the same GitHub `main` branch.

## Supabase client configuration

The app now includes the public Supabase project URL and publishable key as safe client-side defaults. Therefore, it no longer shows the `UniVibe setup` screen just because a hosting provider has missing environment variables.

Optional overrides (if needed) for all providers:
- `VITE_SUPABASE_URL=https://spudchtvutvydxddlqda.supabase.co`
- `VITE_SUPABASE_ANON_KEY=<Supabase publishable key>`

The publishable key is designed for browser use. Never use the Supabase service-role/secret key in frontend code or hosting variables.

Optional WebRTC TURN relay:
- `VITE_TURN_URL`
- `VITE_TURN_USERNAME`
- `VITE_TURN_CREDENTIAL`

## Cloudflare Workers (recommended for the existing workers.dev URL)

The repository includes `wrangler.jsonc`, configured to serve `dist` as a single-page application, and a pinned Wrangler CLI command.

For Cloudflare Workers Builds, connect `princetyagi1424/UNI-VIBE` and use:
- Production branch: `main`
- Build command: `npm run build`
- Deploy command: `npm run deploy:cloudflare`
- Root directory: repository root
- Node.js: 22+

The deploy command runs `wrangler deploy` and publishes the Vite `dist` output to the Worker named `uni-vibe`. Cloudflare must have the GitHub repository connected to Workers Builds and an authorized Cloudflare deployment connection/token. Do not put a Cloudflare token in source control.

## Cloudflare Pages (alternative)

If using Pages instead of the existing Worker:
- Framework preset: Vite
- Production branch: `main`
- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: repository root
- Node.js: 22+

No Supabase environment variables are required for the current default configuration. If you set overrides, add them under Settings → Variables and Secrets for Production and Preview, then trigger a new deployment.

## Vercel

The Vercel project is connected to `princetyagi1424/UNI-VIBE` and uses:
- Framework: Vite
- Production branch: `main`
- Build command: `npm run build`
- Output directory: `dist`
- Node.js: 22+
- SPA rewrite: `vercel.json`

The Supabase URL and publishable key have also been configured in Vercel project environment variables. Vercel deployment protection (SSO) is disabled so the public site can be opened without a team login. Git pushes to `main` trigger production deployments.

## Google OAuth configuration

1. In Supabase Dashboard → Authentication → Providers → Google, enable Google and enter the OAuth Client ID and Client Secret from Google Cloud Console.
2. In Google Cloud Console, add the Supabase callback URL as an authorized redirect URI:
   `https://spudchtvutvydxddlqda.supabase.co/auth/v1/callback`
3. In Supabase Dashboard → Authentication → URL Configuration, add these site URLs and redirect URLs:
   - Cloudflare Worker: `https://uni-vibe.ap-creative-in.workers.dev`
   - Vercel: `https://uni-vibe-eagle-9922.vercel.app`
4. Add the production hostnames to Google OAuth authorized JavaScript origins if requested by the provider configuration.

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

## Referral system and matching unlocks

The incremental migration `20261223130000_referral_unlocks.sql` has been applied to the connected Supabase project.

- Each active student profile receives a unique referral code and a shareable `?ref=CODE` link.
- Only a newly created account can claim a code. A user cannot refer themselves or attach an existing account to a later-created code.
- A referral remains pending after sign-up. It becomes completed when the invited student joins their first conversation with another student.
- One completed referral unlocks the university matching filter. Before that, the student can start within their own university.
- Two completed referrals unlock the male/female matching preference filter. The student's own age and gender details remain required for onboarding and are not locked.
- The database enforces both thresholds inside the matchmaking function. Do not give browser clients direct read/write grants on `referral_codes` or `referrals`; the frontend uses authenticated RPC functions only.

When setting up a separate Supabase environment, apply the incremental migration before deploying the frontend.

## Moderation and operational limits

- Reports are written to `public.student_reports`; review them from Supabase using an administrator account.
- User blocking is enforced by matchmaking and messaging policies.
- Text messaging uses Supabase Realtime and Postgres.
- Voice/video use peer-to-peer WebRTC. STUN is configured as a baseline; some networks require TURN. Calls have not been validated across mobile carrier, campus and corporate NATs.
- The original core schema already exists in the connected project. The repository migrations are incremental, not a full blank-project bootstrap.
- Configure Google OAuth and verify university domains before inviting students.
