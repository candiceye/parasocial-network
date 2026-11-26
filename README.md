# Parasocial Network

Invite-only habit PWA: each week you look after a friend's pixel character by
doing your own daily habits. Rules live in `SPEC.md`; hard rules for agents in
`AGENTS.md`.

## Stack

- Vite + React + TypeScript (`src/`), shared game rules in `shared/`
- Pixel engine in `src/pixel/` (grid, stamp, fillPoly, iso town, Softserve characters, pixel font, pixel check)
- Vercel functions in `api/` (`signup`, `start`, `rollover`, `cron`, `push-test`)
- Supabase (Postgres + auth). Schema and RLS in `supabase/migrations/`

## Local dev

```
npm install
npm run dev        # http://localhost:5199 (also serves /api/* from api/*.ts)
npm test           # game rules: bars, dollars, 3am game day, weeks, ring, copy
LIVE=1 npx vitest run tests/live.test.ts   # privacy (RLS) + SQL/TS parity, needs test accounts
```

Open `/dev-art.html` in dev to see every hairstyle, outfit, mood and the town.
`?town&n=8&phase=night` shows a bigger town. In dev a pixel check badge runs on every
screen (add `?pxcheck` in production to see it).

## Env vars (Vercel + `.env.local`, never in git)

`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY` (public),
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
`VAPID_SUBJECT`, `CRON_SECRET`, `CREATOR_EMAILS` (comma separated; these emails can
sign up without an invite and make a town).

## Supabase setup

- Apply `supabase/migrations/*.sql` in order (`supabase db query --remote=<ref> -f <file>`).
- Auth: email + password, public sign up OFF (the `/api/signup` route checks invites),
  email confirmation OFF.
- Scheduling: `pg_cron` runs every 10 minutes and calls `/api/cron` with the shared
  secret. The URL and secret live in Supabase Vault as `pn_tick_url` and `pn_cron_secret`.

## Icons

`npx tsx scripts/make-icons.ts` regenerates `public/icons/*` from the pixel app icon.
