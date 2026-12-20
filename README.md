# Veloroute Planner

Plan a cycling route of the length you want (5 to 2000 km) as a loop or to an end point, see it on a map you can switch between dark, light, standard and 3D views, export it as GPX or CSV, save it and share it by link. The app is protected by a 6-digit access code.

Next.js 16, TypeScript, MapLibre GL, Supabase, openrouteservice, OpenFreeMap.

## Setup

Requires Node.js 22 or newer.

### 1. openrouteservice key

Create a free account at <https://account.heigit.org> and copy your API key. It is used for routing and address search.

### 2. Supabase project

1. Create a project at <https://supabase.com>.
2. Open **SQL Editor** and run the files in `supabase/migrations/` one after the other, oldest first (or `supabase db push` with the Supabase CLI).
3. Under **Authentication > URL Configuration**, set the Site URL to where the app runs and add `http://localhost:3000/auth/confirm` (plus your production equivalent) to the redirect URLs.
4. Copy the project URL and the publishable (anon) key.

5. Make the confirmation link lead to your own site. Under **Authentication > URL Configuration**, set the Site URL to your site (not a `*.vercel.app` address you do not use) and list it under Redirect URLs. Under **Authentication > Email Templates > Confirm signup**, replace the link with
   ```html
   <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Confirm your email</a>
   ```
   The link then goes straight from the email to your site. Also set `NEXT_PUBLIC_SITE_URL` (below).
6. Make the first admin. Register in the app, confirm the email, then run once in the SQL editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
   After that, admins promote other admins on the Admin page. Admins land there after signing in.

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
| `APP_ACCESS_CODE` | in production | 6-digit code for visitors. Server only. |
| `APP_ACCESS_SECRET` | in production | Long random text that signs the access cookie. Server only. Falls back to `ORS_API_KEY`. |
| `ORS_API_KEY` | yes | openrouteservice key. Server only. |
| `NEXT_PUBLIC_SITE_URL` | for accounts | Address of your site, e.g. `https://velo.example.ch`. Confirmation links in emails lead here. |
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

- Loops and detours are built from a few waypoints the app places itself. The server tries three directions, cuts dead-end spurs and small loops, keeps the tidiest shape and corrects its length up to 3 times (up to 6 requests per route). If no waypoint route works for a loop up to 100 km, it uses the openrouteservice round trip feature.
- The access code is checked for every page and API call except shared route links (`/r/…`) and email confirmation. Changing the code or `APP_ACCESS_SECRET` signs everyone out.
- After 3 wrong codes a visitor is locked out for 15 minutes, and after 30 wrong codes from all visitors together nobody can enter a code for 15 minutes. The counts live in the table `access_failures` (migration `20261215100000_access_lock.sql`), so they hold across server instances; without Supabase, or if it does not answer, each instance counts for itself. Visitors are told by a keyed hash of their address, never the address itself.
- The access cookie is signed with a server secret. It used to be a plain hash of the code, which let anyone test guesses against every page and skip the limit on the code form.
- Accounts use Supabase Auth (passwords are hashed there, never in this app). Roles and the sign-in log live in `public.profiles` and `public.login_events`. The role is read from that table, not from token metadata a user could edit. Row level security lets only admins read everyone's profile and the log, and lets them change only the `role` column of other people (never their own, so the last admin cannot lock everyone out). A database trigger writes the log on every sign-in, so a client cannot fake or skip it. The Admin page answers 404 for everyone who is not an admin.
- Routes are readable only by their owner. A share link calls `get_shared_route`, which returns the single route with that unguessable id, so saved routes cannot be listed by others.
- The first click on Plan route asks what you want to ride. A **loop** starts and ends at the start point and has the distance and climbing you choose. A **route** goes from A to B, through up to 8 stops in order, and always takes the shortest way, so distance and climbing do not apply. The panel changes with the choice and can be switched at the top; the points stay when you switch. Stops are not saved with a route, only its line, start and end.
- The climbing choice for loops (Flat, Hilly, Mountain, or a number of metres) makes the planner try 5 directions instead of 3 and keep the one whose climbing fits best, together with length and tidiness. The result comes close to the wish but cannot match it exactly.
- The map views (Dark, Light, Standard, 3D) are defined in `src/lib/map-style.ts`; the picker is at the bottom right of the map.

## Design and motion

- `/` is an editorial intro (hero, a scroll-driven "range" section, closing panel); the planner lives at `/plan`. Account, list and admin pages share the paper theme, the planner and shared routes the ink theme (`src/styles/tokens.css`).
- Smooth scrolling is Lenis, driven by GSAP's ticker; reveals, parallax and the scrubbed sections are GSAP ScrollTrigger (`src/components/motion/`, `src/components/landing/LandingScenes.tsx`). Spotlight glow and magnetic buttons are opt-in attributes (`data-spot`, `data-magnetic`) handled once in `Interactions.tsx`, modelled on React Bits' SpotlightCard and Magnet.
- With `prefers-reduced-motion: reduce` none of the scripted motion runs and the landing page lays out as a plain article.
- The elevation chart, grades, stages (days) and per-leg figures are derived in the browser from the route line (`src/lib/profile.ts`, tested in `tests/profile.test.ts`).

## Limits

- The routing profile favours bike-friendly ways. openrouteservice has no "scenic" option for cycling, so scenery is not optimised.
- Long routes are less tidy than short ones (they can contain out-and-back spurs) and can fail or time out, especially near lakes and mountains.
- Each generated route uses several requests of your openrouteservice quota.
- A 6-digit code is a light barrier. The lockout works per visitor address (behind Vercel the address header cannot be forged; on other hosts it may be), so many different addresses can still try a few guesses each. It does not protect the Supabase project itself, which relies on row level security. A longer code is the real fix if this matters.
- Google My Maps displays an exported route; it does not offer turn-by-turn navigation for it.
- The sign-in log keeps the email and the time of successful sign-ins only: no IP address, no failed attempts, and no live "who is online". Delete old rows from `public.login_events` now and then.
- Admin accounts have no second factor. Turn on a stricter password policy (minimum length, leaked password check) under Supabase **Authentication > Sign In / Providers**, and use strong, unique passwords for admins.
- The other built-in rate limits (route, geocoding) are kept in memory per server instance. On serverless hosting, instances come and go and each counts for itself, so they slow abuse down but do not stop a determined attacker. For stronger protection, add rate-limit rules in Vercel Firewall.
- A shared route shows its exact start point.
