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

The application is a guided registration assistant, not a generative AI assistant. The current school is fictional. School identity, contact, consent and demo-notice text lives in `data/school.ts`; typed choices and flow rules live in `lib/registration.ts`.

Courses and English goals are also listed in the `submit_registration` database function. To change them, edit `lib/registration.ts` and add a migration that replaces the function, as `supabase/migrations/20261226000200_demo_school_catalog.sql` does. Apply it right before deploying the website. `tests/catalog.test.mjs` fails when the two lists differ.

## Database deployment

The migration in `supabase/migrations/20261020000100_registration_contract.sql` adds fields without deleting legacy registrations. It defines `public.submit_registration(jsonb)` and its private implementation, validates choices, normalizes stored course names, limits submissions to five per phone per hour, and makes retries with the same request UUID idempotent. The migration was applied to the connected EducationPlatform project during the repair.

Existing rows are retained. The contact CHECK is NOT VALID to avoid rejecting old data during rollout; PostgreSQL still checks new/updated rows. No applicant data is needed for deployment verification.

Public SELECT, UPDATE, DELETE and TRUNCATE are revoked. The first migration temporarily retained a legacy direct INSERT path for the previous website. `supabase/migrations/20261226000100_close_direct_registration_insert.sql` closes it: it revokes direct INSERT from anon/authenticated, drops the legacy INSERT policy, and rolls itself back if the RPC could no longer write. Apply it once a real registration through the new website has been verified. The RPC continues to work through its narrowly scoped private definer function.

Do not run migrations blindly against a different project. Confirm project identity and migration history first. SQL smoke tests must use synthetic values in a transaction ending in ROLLBACK. Browser tests that create synthetic rows must remove only their own exact UUID/name pairs afterwards.

## Telegram notifications

The website posts to `app/api/registrations/route.ts`, which saves the registration through `submit_registration` and then sends a Telegram message. The message has the student's name, the parent's name for a child, the phone number, course, audience, child age group, preferred time and a short request number. This is personal data, including children's: use a private chat limited to administrators, remove people who leave, and delete messages that are no longer needed.

1. Create a bot with @BotFather and keep its token secret.
2. Add the bot to a private administrators' chat and find the chat ID.
3. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in Vercel for Production only, then redeploy.

Without these variables registrations are still saved and the server logs a warning. Delivery is best effort and is not retried, so check the table regularly. If a visitor retries after a lost response, the same request number may arrive twice while only one row exists.

## Hosting

Deploy the repository to the existing Vercel Education Platform project. Set both public environment variables in the intended environment before building. No private database key is needed. The only secret is the optional Telegram bot token. The existing deployment is not updated merely by changing local files.

Check: child/robotics/age/time/parent, adult/conversation practice, another language, invalid phone, double click, failed request + retry, back/change branch, and mobile viewport. A success message must appear only after the RPC succeeds.

Administrators view applications through the authenticated Supabase dashboard. This release does not introduce a public admin screen. The per-phone limiter is basic abuse protection; add CAPTCHA or a trusted server-side IP limiter before a large public advertising campaign.

For Windows sandbox builds that cannot start Turbopack workers, `npm run build` uses Webpack. If Git reports dubious ownership, a one-command exact `safe.directory` exception is sufficient for a trusted checkout; do not disable ownership checks globally. Filesystem permission errors require correcting the workspace grant, not resetting ACLs.
