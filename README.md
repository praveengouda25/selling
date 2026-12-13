# V9 Properties

The existing V9 Properties website uses the Next.js 16 Pages Router. Its original pages, design system, branding, navigation, imagery and public routes remain in place. Property, account, submission, inquiry and admin data now flow through same-origin Next.js API endpoints backed by Supabase.

## Run locally

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Set the Supabase values in `.env.local` before exercising data-backed flows. Never expose `SUPABASE_SERVICE_ROLE_KEY` to browser code or commit a populated environment file.

## Supabase setup

1. Create a Supabase project and copy its project URL, publishable (or legacy anon) key, and secret (or legacy service_role) key into the local environment and later into Hostinger's server environment settings. The server helper supports both key formats; opaque `sb_secret_...` keys are sent only in `apikey`, while legacy JWT service-role keys also use `Authorization`.
2. Run `supabase/migrations/202612130001_initial_schema.sql` in the Supabase SQL Editor (or apply it with the Supabase CLI). It creates the normalized tables, indexes, triggers, RLS policies and `property-images` storage bucket.
3. In Authentication settings, configure the site URL and allowed redirect URL `https://YOUR_DOMAIN/login?recovery=1` for email verification and password recovery.
4. Create the first account with `/signup`, then promote that account from the Supabase SQL Editor:

   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```

   Role assignment is intentionally unavailable to public signup and self-service profile updates.
5. Optional: set `OPENAI_API_KEY` and `OPENAI_MODEL` for the existing chat assistant.

Environment variables:

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: public anon/publishable key, protected by RLS.
- `SUPABASE_SERVICE_ROLE_KEY`: private server-only legacy `service_role` or new secret key used by Next.js API endpoints.
- `NEXT_PUBLIC_SITE_URL`: canonical production URL and password recovery redirect.
- `OPENAI_API_KEY`, `OPENAI_MODEL`: optional server-side assistant configuration.

The migration does not import data from the old FastAPI/PostgreSQL database. Export and review any existing production records before a planned data migration; development demo rows are not copied or substituted.

## Hostinger and GitHub deployment

The project includes `npm run build` and `npm run start` and targets Node.js 20.19+, 22.13+, or 24+. Select Hostinger's **Node.js Web App / Next.js** deployment path for server rendering, API routes, cookies and dynamic property pages. Use:

- Build command: `npm ci && npm run build` (or Hostinger's detected install command plus `npm run build`).
- Start command: `npm run start`.
- Runtime: Node.js 22.x at 22.13+ (Node.js 20.x at 20.19+ or 24.x is also supported).
- Environment: set the variables above in the Hostinger app's server-side environment configuration, then redeploy.

In Hostinger hPanel, choose **Create site → Web App → Import your Git repository**, authorize Hostinger in GitHub, select this repository and the production branch (currently `main`), check the build/start settings, set environment values, and deploy. Enable automatic deployment for `main`. Add the domain in the app's domain settings, point its DNS as instructed by hPanel, and enable SSL there. Do not create a PHP/static deployment for this Next.js application. Hostinger VPS is an alternative when more server control is needed; it requires manual Node.js, process manager, reverse proxy, TLS and CI/CD setup.

The workspace has no access to the Hostinger account or GitHub app authorization, so repository authorization, secret entry, DNS/SSL and the first deployment must be completed in those account dashboards. Do not push a production deployment until the Supabase migration and server environment values are configured.

## Project verification

```powershell
npm run lint
npm run build
```

Supabase-backed behavior requires a configured project and an administrator profile. Without live Supabase credentials, local compilation can be checked, but sign-in, writes, storage and production deployment cannot be claimed as verified.

## Legacy backend

`backend/` retains the earlier FastAPI/PostgreSQL implementation for reference and possible one-time data export. The Next.js website no longer calls its endpoints. Do not deploy both as competing write paths.
