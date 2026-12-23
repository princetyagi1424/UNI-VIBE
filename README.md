# UniVibe

UniVibe is a university-only random chat app. Students authenticate with Google and are admitted only when their email domain is in the administrator-verified university registry.

## Features
- Google OAuth sign-in
- University-domain restricted student profiles
- Same-university random matching in video, voice or text mode
- Realtime text chat
- Peer-to-peer WebRTC voice/video signalling
- Student profile editing (display name and HTTPS avatar URL)
- Incoming voice/video call consent before camera or microphone access
- Report and block controls
- Friend referral links with one-time attribution and progress tracking
- First completed referral unlocks university selection; the second unlocks male/female matching preferences
- A referral completes only after the invited new student starts a conversation with another student
- Supabase Row Level Security and protected profile fields

## Deployment
- Cloudflare Workers: `npm run build` then `npm run deploy:cloudflare` (Wrangler config is included).
- Cloudflare Pages: Vite build command `npm run build`, output directory `dist`.
- Vercel: connected to `main`, Vite build command `npm run build`, output directory `dist`.
- Supabase public client settings have safe defaults, so hosting environment variables are optional.

See [DEPLOYMENT.md](./DEPLOYMENT.md) for provider settings, OAuth, university-domain approval and referral unlock rules.

## Local development
```bash
cp .env.example .env.local
npm install
npm run dev
```

## Supabase
Connected project: `spudchtvutvydxddlqda`.

The original core schema and Google signup trigger are already deployed in this project. The migrations in `supabase/migrations` add protected WebRTC signalling, harden queue/conversation/profile access, expire abandoned matchmaking entries using a lightweight queue heartbeat, and enforce referral-based matching unlocks. They are incremental migrations, not a blank-project bootstrap.

The referral migration is applied to the connected Supabase project. Do not grant browser clients direct table access to referral records; the UI uses authenticated RPC functions.

## Before public launch
- Configure Google OAuth Client ID/Secret in Supabase.
- Add the final Cloudflare Pages URL to Supabase Auth URL Configuration.
- Verify university domain ownership before setting `is_verified=true` and `is_active=true`. `gla.ac.in` is currently pending/inactive.
- Configure and test a TURN relay for reliable calls.
- Set up a trusted moderation process to review `student_reports`.

Never expose a Supabase service-role key in the frontend. Do not bypass university-domain verification.
