# Education Platform demo operations

## Start and verify

Use Node.js 24 LTS. Copy `.env.example` to `.env.local` and set the project's Supabase URL and publishable key. Never put a service-role key in a NEXT_PUBLIC variable.

```sh
npm ci
npm test
npm run typecheck
npm run lint
npm run build
npm start
```

The application is a guided registration assistant, not a generative AI assistant. The current school is London School. School identity/contact text lives in `data/school.ts`; typed choices and flow rules live in `lib/registration.ts`.

## Database deployment

The migration in `supabase/migrations/20261020000100_registration_contract.sql` adds fields without deleting legacy registrations. It defines `public.submit_registration(jsonb)` and its private implementation, validates choices, normalizes stored course names, limits submissions to five per phone per hour, and makes retries with the same request UUID idempotent. The migration was applied to the connected EducationPlatform project during the repair.

Existing rows are retained. The contact CHECK is NOT VALID to avoid rejecting old data during rollout; PostgreSQL still checks new/updated rows. No applicant data is needed for deployment verification.

Public SELECT, UPDATE, DELETE and TRUNCATE are revoked. The first migration temporarily retained a legacy direct INSERT path for the previous website. `supabase/migrations/20261226000100_close_direct_registration_insert.sql` closes it: it revokes direct INSERT from anon/authenticated, drops the legacy INSERT policy, and rolls itself back if the RPC could no longer write. Apply it once a real registration through the new website has been verified. The RPC continues to work through its narrowly scoped private definer function.

Do not run migrations blindly against a different project. Confirm project identity and migration history first. SQL smoke tests must use synthetic values in a transaction ending in ROLLBACK. Browser tests that create synthetic rows must remove only their own exact UUID/name pairs afterwards.

## Hosting

Deploy the repository to the existing Vercel Education Platform project. Set both public environment variables in the intended environment before building. This repository's frontend does not need a private database key. The existing deployment is not updated merely by changing local files.

Check: child/chess/age/time/parent, adult/IELTS, another language, invalid phone, double click, failed request + retry, back/change branch, and mobile viewport. A success message must appear only after the RPC succeeds.

Administrators view applications through the authenticated Supabase dashboard. This release does not introduce a public admin screen. The per-phone limiter is basic abuse protection; add CAPTCHA or a trusted server-side IP limiter before a large public advertising campaign.

For Windows sandbox builds that cannot start Turbopack workers, `npm run build` uses Webpack. If Git reports dubious ownership, a one-command exact `safe.directory` exception is sufficient for a trusted checkout; do not disable ownership checks globally. Filesystem permission errors require correcting the workspace grant, not resetting ACLs.
