# VideoSpark AI — Supabase Affiliate setup

This folder contains the database schema for the affiliate system.

## Setup (free Supabase project)

1. Create a Supabase project on the Free plan.
2. Open **SQL Editor** in the Supabase dashboard.
3. Open `affiliate-schema.sql` from this repository, copy the complete SQL, and run it once.
4. In Supabase **Project Settings → API**, copy the Project URL and the **service_role** key.
5. In Vercel → Project → Settings → Environment Variables, add:
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = your service_role key
6. Keep the service_role key server-only. Never put it in `index.html`, client-side JavaScript, GitHub, email, or chat. Do not use the anon key as a substitute for server authentication.

## Important status

The SQL creates storage tables only. It does not activate affiliate tracking, customer attribution, payment verification, commission calculation, or payouts by itself. Those require server-side API routes and verified payment events. Do not enable live affiliate earnings or payouts until those routes are implemented and tested.

No commission percentage is assumed. It remains zero until the owner chooses and approves a rate. Payouts must remain manually reviewed.
