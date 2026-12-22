# UniVibe

University-only random chat for verified students. Google sign-in only; admission is restricted by an administrator-verified university email domain.

## Cloudflare Pages
- Framework: Vite
- Build command: `npm run build`
- Build output: `dist`
- Root directory: `/`
- Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- Optional WebRTC relay: `VITE_TURN_URL`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL`

The app includes a Pages SPA fallback and baseline security headers.

## Stack
- React + TypeScript + Vite
- Supabase Auth (Google), Postgres, RLS and Realtime
- WebRTC peer-to-peer voice/video and database-backed text chat

## Supabase project
Project ref: `spudchtvutvydxddlqda`

The database foundation already exists in the connected project. The latest hardening includes private participant profile visibility, restricted profile columns, protected conversation participant IDs, RLS-protected call signalling, and invoker-security public RPC wrappers. The security advisor currently reports no findings.

## Required owner setup before launch
1. Enable Google under Supabase Authentication → Providers and add the Google OAuth Client ID/Secret.
2. Add the final Cloudflare Pages URL to Supabase Auth URL Configuration and Google OAuth authorized origins/redirects.
3. Verify university-domain ownership before activating it. `gla.ac.in` currently remains pending/inactive; do not bypass verification. Add other universities only after verification.
4. Configure a TURN relay if voice/video calls fail on restrictive networks. STUN-only WebRTC is not reliable on every network.

Never expose a Supabase service-role key in the browser. Only use the publishable/anon key as a Cloudflare Pages variable.

## Local development
```bash
cp .env.example .env.local
npm install
npm run dev
```

## Safety
Use report/block controls, do not share personal information, and do not use UniVibe for harassment, sexual content, impersonation or spam.
