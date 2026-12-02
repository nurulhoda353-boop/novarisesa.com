# Worker Complaint Portal (complaints.novarisesa.com)

A direct, confidential line from every NOVARISE worker to management. It has two halves on two domains:

* **novarisesa.com/complain** (main website, `src/views/ComplainView.tsx`, `src/components/complain/`): the worker
  form, the QR code and the tracking page (`/complain/track`). Styled with the site's own header, footer and hero.
* **complaints.novarisesa.com** (`complaints/`): sign in, then the management dashboard (the root opens the
  staff sign-in; the old `/submit` and `/track` redirect to the main site).

## Pieces

| Part | Where |
| --- | --- |
| Management dashboard (Next.js, port 3004 in Docker, 4004 for dev) | `complaints/` |
| Worker form and tracking on the main site | `app/complain/`, `src/components/complain/`, scoped styles `src/styles/complain.css` (generated: every rule is prefixed `.cx` so nothing leaks into the site) |
| Public API (no sign-in) | `backend/app/api/routes/complaints_public.py`, prefix `/complaints/public` |
| Staff API (cookie auth, permission checked) | `backend/app/api/routes/complaints.py`, `complaints_team.py` |
| Rules (SLA clocks, statuses, statistics) | `backend/app/services/complaints_core.py` |
| Seed topics and sites | `backend/app/services/complaints_seed.py` (run by `python -m app.bootstrap`) |
| Tables | migration `20261202_0033` |
| Printable posters and QR | `complaints/posters/` (regenerate from `/poster?lang=bn&site=madina`) |

## Public flow

`novarisesa.com/complain` five-step form (English, Bangla, Hindi, Urdu, Arabic; RTL for the last two, applied only
inside the form block), `?src=qr&site=<code>` pre-selects a site, `/complain/track` follow-up by code. The homepage
has a "Submit a Complaint" button in the hero that opens `/complain`. The poster QR codes encode
`https://novarisesa.com/complain?src=qr`.

Privacy choices a worker makes: **named**, **confidential** (only complaints admins see who), **anonymous**
(no name, phone or ID is stored). No IP address or device detail is stored on a complaint. Evidence is kept in
the database (not under `/media`) and is only served to signed-in staff.

## Staff levels

Viewer (reads, identity hidden) < Handler (works cases) < Admin (restricted cases, identities, reports,
sites, topics) < Super Admin (team). Global dashboard Super Admin = Super Admin here, dashboard Admin = Admin.
Sensitive topics (harassment, discrimination, bribery) are *restricted*: invisible to everyone but admins and
the handler the case is assigned to. Opening a confidential identity is logged on the case.

## Deploying (one time)

1. Cloudflare: A record `complaints` -> 152.239.127.8 (same as `muqeem`).
2. Coolify: new application, public repo `nurulhoda353-boop/novarisesa.com`, branch `main`, build pack
   Dockerfile, base directory `/complaints`, port `3004`, domain `https://complaints.novarisesa.com`,
   health check `/api/health` on host `127.0.0.1` port `3004`.
3. API (`novarise-api`) environment: `CORS_ORIGINS` must contain `https://complaints.novarisesa.com` (staff
   sign-in, shared `.novarisesa.com` cookie) and `https://novarisesa.com` (the public form; already there).
4. Redeploy the API (runs the migration and `app.bootstrap`, which creates the roles, permissions, topics
   and starter sites) and then the new app. Redeploy the main site for the homepage button.
5. Give people access: Settings -> Team in the portal (Super Admin), or any dashboard Super Admin/Admin
   already has access.

Without step 3 the public form cannot reach the API from the browser (CORS), so do it before announcing.

## Tests

`backend/tests/test_complaints.py` (rules and levels). The end-to-end flow (submit, track, reply, restricted
cases, identity rules, workflow, actions, team) was exercised against a real local database.
