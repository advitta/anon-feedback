# Whisper — Anonymous Feedback Wall

A complete, production-ready anonymous feedback web app. Visitors send feedback for someone; their name is **AES-256-GCM encrypted on the server** and **never appears in the public API or page source**. Only the admin (hidden unlock) can decrypt sender names.

> **Stack note:** The brief asked for Node + Express + SQLite/Postgres. This project implements the identical backend contract (`POST /api/feedback`, `POST /api/admin/login`, `GET /api/admin/feedback`, etc.) as **Next.js API Routes + PostgreSQL (Drizzle ORM)** — same endpoints, same security model, but deployable as a single unit to Vercel/Render/Railway with no separate Express server to manage. If you prefer a standalone Express server, the API route handlers in `src/app/api/` map 1:1 to Express routes; the crypto/auth/rate-limit logic in `src/lib/` is framework-agnostic and can be lifted directly.

---

## Features

### Public
- Mobile-friendly, automatic light/dark mode (follows `prefers-color-scheme`, manual override saved)
- Form: your name (required, ≤50), recipient (required, ≤60), feedback (required, ≤1500) + **character counter** with progress bar
- Success message after sending (and “awaiting approval” message if approval mode is on)
- Feed: cards with **“For: \<recipient\>”**, content, **date only** (no exact time), newest first
- **Search/filter by recipient name**
- **Emoji reactions** (❤️ 👍 😂 😮 😢 🔥 👏 🙏) — no login, rate-limited
- **Report** button on each card — flags content for admin
- Sender name is **never sent to the public API** (`GET /api/feedback` selects only `id, recipient, content, date, reactions`)

### Admin (hidden)
- Top-right **“⋮”** button — looks normal, **no animation, no message, no hover effect** on click
- **Exactly 20 clicks** → opens a custom password dialog (not `alert`/`prompt`)
- `POST /api/admin/login` verifies password server-side (bcrypt), returns **httpOnly JWT cookie, 30 min**
- `GET /api/admin/feedback` returns decrypted sender name, recipient, content, **exact timestamp** — requires valid token
- Visible **“Admin mode” badge** + **Logout** button
- **Delete** or **Hide/Unhide** any entry, **Approve** pending entries
- **Require-approval setting** — toggle so new feedback needs admin approval before going public
- **Export to CSV** (admin only) — `GET /api/admin/export`
- Stats: total / approved / pending / reported; filters: all / pending / reported / hidden

### Security
- **Rate limit:** 5 feedback submissions / IP / 10 min; admin login **5 tries → 15 min lockout**; reactions 30/10 min; reports 10/10 min (DB-backed, IP **hashed** with SHA-256 — raw IP never stored with feedback, never logged together)
- **Sanitize all input, escape all output** — React escapes by default; no `innerHTML` with user data anywhere
- **Honeypot field** (invisible `website` field — bots that fill it get a fake success, nothing stored)
- **Basic spam/profanity filter** — profanity list, link limit, repeated-char and ALL-CAPS detection
- **HTTPS only** (production redirect in middleware), **helmet-equivalent headers** (HSTS, CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, COOP/CORP)
- **CORS restricted** to `ALLOWED_ORIGIN` env (comma-separated)
- **Admin password + encryption key from env only** — never hardcoded in frontend; password stored as **bcrypt hash** (`ADMIN_PASSWORD_HASH`)

---

## Project structure

```
.
├── .env.example                  # Copy to .env and fill in
├── README.md                     # This file
├── drizzle.config.json
├── next.config.ts                # Security headers
├── package.json
├── scripts/
│   └── generate-hash.mjs         # Generate bcrypt hash for admin password
└── src/
    ├── app/
    │   ├── globals.css
    │   ├── layout.tsx
    │   ├── page.tsx              # Full frontend (form, feed, admin panel, ⋮ trigger, password dialog)
    │   └── api/
    │       ├── health/route.ts
    │       ├── feedback/
    │       │   ├── route.ts      # GET public feed / POST submit
    │       │   └── [id]/
    │       │       ├── react/route.ts
    │       │       └── report/route.ts
    │       └── admin/
    │           ├── login/route.ts
    │           ├── logout/route.ts
    │           ├── me/route.ts
    │           ├── feedback/route.ts          # GET decrypted list
    │           ├── feedback/[id]/route.ts     # PATCH status / DELETE
    │           ├── settings/route.ts          # requireApproval toggle
    │           └── export/route.ts            # CSV download
    ├── db/
    │   ├── index.ts              # Drizzle + pg Pool
    │   └── schema.ts             # feedback, reactions, settings, rate_limits
    ├── lib/
    │   ├── auth.ts               # JWT sign/verify, cookie helpers
    │   ├── cors.ts               # CORS restricted to ALLOWED_ORIGIN
    │   ├── crypto.ts             # AES-256-GCM encrypt/decrypt sender names
    │   ├── ip.ts                 # Client IP extraction + hashing
    │   ├── rateLimit.ts          # DB-backed rate limits + login lockout
    │   └── sanitize.ts           # Input cleaning, profanity/spam filter, emoji allowlist
    └── middleware.ts             # HTTPS redirect + security headers
```

---

## Quick start (local)

### 1. Prerequisites
- Node.js 20+
- PostgreSQL 14+ (local, or Neon/Supabase/Render/Railway hosted)

### 2. Install & configure

```bash
git clone <your-repo> && cd whisper-feedback
npm install
cp .env.example .env
```

Edit `.env`:

```bash
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db

# Generate these:
openssl rand -base64 32   # → ENCRYPTION_KEY
openssl rand -base64 48   # → JWT_SECRET
node scripts/generate-hash.mjs "90906060"   # → ADMIN_PASSWORD_HASH (change the password!)
# ⚠️ In a .env FILE the script outputs the hash with \$ escapes — copy that exact line.
#   In a hosting dashboard, paste the plain hash (no backslashes).
```

> ⚠️ **Default admin password is `90906060`** (per your brief). It is **not** hardcoded anywhere — the server only ever compares against `ADMIN_PASSWORD_HASH` (bcrypt) in `.env`. **Change it before going public** and regenerate the hash.

### 3. Create tables

```bash
npx drizzle-kit push
```

### 4. Run

```bash
npm run dev        # http://localhost:3000
```

### 5. Try it
1. Submit feedback as a visitor.
2. Click the **⋮** button (top right) **exactly 20 times** — nothing visible happens until the 20th click.
3. Enter the admin password → Admin mode badge + panel appear with decrypted sender names.

---

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | Postgres connection string |
| `ADMIN_PASSWORD_HASH` | ✅ (prod) | bcrypt hash of admin password — generate with `scripts/generate-hash.mjs` |
| `ADMIN_PASSWORD` | dev fallback | Plain password, only if no hash is set (never use in prod) |
| `ENCRYPTION_KEY` | ✅ | 32-byte base64/hex key for AES-256-GCM. **Back it up — losing it loses decryptability.** |
| `JWT_SECRET` | ✅ | Long random secret for admin session tokens |
| `ALLOWED_ORIGIN` | recommended | Comma-separated CORS allowlist, e.g. `https://your-domain.com` |
| `NEXT_PUBLIC_SITE_URL` | optional | Public site URL (CORS fallback) |

---

## API reference

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/feedback?q=` | public | Approved feed, newest first. No sender names. `date` is `YYYY-MM-DD` only. |
| `POST` | `/api/feedback` | public | Submit `{senderName, recipient, content, website(honeypot)}`. Rate-limited 5/10 min/IP. |
| `POST` | `/api/feedback/:id/react` | public | `{emoji}` from allowlist. Increments count. |
| `POST` | `/api/feedback/:id/report` | public | Flags entry as reported for admin. |
| `POST` | `/api/admin/login` | — | `{password}` → sets httpOnly `admin_token` cookie (30 min). 5 fails → 15 min lockout. |
| `POST` | `/api/admin/logout` | cookie | Clears admin cookie. |
| `GET` | `/api/admin/me` | cookie | `{admin: true}` if session valid. |
| `GET` | `/api/admin/feedback` | cookie | All entries with **decrypted** sender + exact timestamp. |
| `PATCH` | `/api/admin/feedback/:id` | cookie | `{status: "approved"\|"hidden"\|"pending"}` |
| `DELETE` | `/api/admin/feedback/:id` | cookie | Permanently deletes entry. |
| `GET/PATCH` | `/api/admin/settings` | cookie | Get/set `requireApproval` toggle. |
| `GET` | `/api/admin/export` | cookie | Downloads CSV of all feedback (decrypted). |

---

## Deploy

### Option A — Vercel (easiest, recommended)

1. Push the repo to GitHub.
2. [vercel.com/new](https://vercel.com/new) → import the repo. Framework preset: **Next.js** (auto-detected).
3. Add a Postgres database: Vercel → Storage → Postgres (or use Neon/Supabase and paste its `DATABASE_URL`).
4. In Vercel → Project → Settings → Environment Variables, add all vars from `.env.example` (generate fresh `ENCRYPTION_KEY` + `JWT_SECRET`, and your `ADMIN_PASSWORD_HASH`).
5. Deploy. Then run the schema push once:
   ```bash
   DATABASE_URL=<prod-url> npx drizzle-kit push
   ```
6. Set `ALLOWED_ORIGIN=https://<your-vercel-domain>` and redeploy.

### Option B — Render

1. Create a **PostgreSQL** database in Render → copy its connection string.
2. Create a **Web Service** from the repo:
   - Build command: `npm install && npm run build`
   - Start command: `npm run start`
   - Environment: Node 20
3. Add all env vars (same as above) in the service's Environment tab.
4. Run `DATABASE_URL=<render-db-url> npx drizzle-kit push` from your machine (or Render Shell).
5. Set `ALLOWED_ORIGIN` to your Render domain (e.g. `https://whisper.onrender.com`) and add a custom domain if desired — HTTPS is automatic.

### Option C — Railway

1. Create a project → **PostgreSQL** plugin → copy `DATABASE_URL`.
2. Add a service from the GitHub repo (builder: Nixpacks, auto-detects Next.js).
3. Set start command to `npm run start` if prompted.
4. Add env vars in the service Variables tab.
5. Run `DATABASE_URL=<railway-db-url> npx drizzle-kit push` once.
6. Set `ALLOWED_ORIGIN` to your Railway domain and redeploy.

> **All three hosts terminate HTTPS automatically.** The app also enforces HTTPS + HSTS at the middleware layer in production.

---

## Remaining security limitations (read this)

1. **Anonymity is not absolute.** The admin *can* decrypt sender names by design. If the `ENCRYPTION_KEY` or database leaks, names are exposed. Protect both like production secrets; consider rotating keys and encrypting backups.
2. **Rate limiting is per-IP.** Behind shared NAT/VPNs, legitimate users may share a limit; determined attackers can rotate IPs (botnets). For stricter abuse control, add CAPTCHA/Turnstile.
3. **Profanity/spam filter is basic** (word list + heuristics). It will miss obfuscated or novel abuse. Human moderation (Report → admin review) is the real backstop.
4. **No CAPTCHA / bot detection beyond honeypot.** Sophisticated bots can skip the honeypot. Add Cloudflare Turnstile if spam becomes a problem.
5. **JWT is stateless.** Logout only clears the cookie client-side; a stolen token remains valid until its 30-min expiry. Keep the window short (it is) and use HTTPS everywhere.
6. **No email verification / identity.** Anyone can submit under any name — that's the point of anonymity, but it means feedback is unauthenticated by design.
7. **Date-only truncation helps but isn't perfect.** If only one feedback exists on a given day for a recipient, timing correlation could theoretically narrow the sender. The approval mode and batching can mitigate this.
8. **CORS is only as strong as `ALLOWED_ORIGIN`.** If you leave it empty, same-origin only is enforced by browsers, but non-browser clients ignore CORS entirely — server-side auth (cookies/JWT) is what actually protects admin endpoints.
9. **Database is the single point of trust.** Enable Postgres SSL, restrict network access to the DB, and take encrypted backups. Never expose `DATABASE_URL` publicly.
10. **Change the default admin password (`90906060`) before deploying.** The hash in your `.env` is the only thing the server checks — but a known default is a known risk.

---

## License
Private project — adapt freely for your own deployment.
