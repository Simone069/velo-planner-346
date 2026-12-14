# Veloroute Planner

Plan a cycling loop of the length you want (5 to 100 km) from any start point, see it on a dark map, save it and share it by link.

Next.js 16, TypeScript, MapLibre GL, Supabase, openrouteservice, OpenFreeMap.

## Setup

Requires Node.js 22 or newer.

### 1. openrouteservice key

Create a free account at <https://account.heigit.org> and copy your API key. It is used for routing and address search.

### 2. Supabase project

1. Create a project at <https://supabase.com>.
2. Open **SQL Editor**, paste `supabase/migrations/20261214000000_routes.sql` and run it (or `supabase db push` with the Supabase CLI).
3. Under **Authentication > URL Configuration**, set the Site URL to where the app runs and add `http://localhost:3000/auth/confirm` (plus your production equivalent) to the redirect URLs.
4. Copy the project URL and the publishable (anon) key.

Supabase's built-in email sender is heavily rate limited. Configure your own SMTP before real users sign up.

### 3. Run

```bash
cp .env.example .env.local   # then fill in the values
npm install
npm run dev                  # http://localhost:3000
```

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `ORS_API_KEY` | yes | openrouteservice key. Server only. |
| `NEXT_PUBLIC_SUPABASE_URL` | for saving and sharing | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | for saving and sharing | Publishable (anon) key. Never use the service role key. |
| `ORS_BASE_URL`, `ORS_GEOCODE_URL` | no | Override the routing and geocoding endpoints |

`NEXT_PUBLIC_` values are built into the app, so rebuild after changing them. Without Supabase, route generation still works and saving is switched off.

## Deploy

Any Node host works; on Vercel, import the repository and add the variables above.

## Checks

```bash
npm test           # routing logic, and the SQL policies in an embedded Postgres
npm run typecheck
npm run build
```

## How it works

- `/api/route` asks openrouteservice for a `cycling-regular` round trip, avoiding ferries, steps and fords. The requested length is only a preference for the service, so the server retries with a corrected length (up to 4 requests) and keeps the closest result.
- Routes are readable only by their owner. A share link calls `get_shared_route`, which returns the single route with that unguessable id, so saved routes cannot be listed by others.
- The map style is defined in `src/lib/map-style.ts`.

## Limits

- The routing profile favours bike-friendly ways. openrouteservice has no "scenic" option for cycling, so scenery is not optimised.
- Each generated route uses up to 4 requests of your openrouteservice quota.
- The built-in rate limit is per server instance.
- A shared route shows its exact start point.
