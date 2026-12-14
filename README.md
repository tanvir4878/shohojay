# Shohojay (shohojay.com)

Content-view reward website. **No Firebase.** Everything is on GitHub + Cloudflare:
- Code: GitHub
- Website + server: Cloudflare Worker (`src/worker.js`, files in `public/`)
- All data (visitor accounts, passwords (hashed), articles, views, wallets, withdrawals): Cloudflare D1 database
- Admin ID/password: Cloudflare secrets

## Folder
```
wrangler.jsonc     (Cloudflare settings: edit name + database_id)
schema.sql         (database tables)
00-reset-old.sql   (only if you ran an older schema before)
src/worker.js      (server / API)
public/            (index.html, admin.html, style.css, app.js, admin.js, seed.js, site-config.js)
```

## Setup (short)
1. D1: create `shohojay-db`; Console: (optional `00-reset-old.sql`), then `schema.sql` > Execute.
2. `wrangler.jsonc`: set `name` (your Worker's name) and `database_id`.
3. Upload everything to the TOP of your GitHub repo (delete old files).
4. Cloudflare builds automatically. Then Worker > Settings > Variables and secrets > add Secrets: `ADMIN_USER`, `ADMIN_PASS`, `SESSION_SECRET`.
5. Open `/admin` to manage content, withdrawals, users.

## How it works
- Sign up needs: name, mobile, gender, birthday (age auto), email, password (8+ chars, letters + numbers), image captcha (checked on the server, single use), terms.
- Minimum age 18 (`MIN_AGE` in `src/worker.js` and `public/site-config.js`).
- Passwords are hashed (PBKDF2-SHA256). Login sessions are HttpOnly cookies (30 days). 8 wrong logins lock that email for 15 minutes. Changing/resetting a password logs out old sessions.
- A view counts only when the server confirms 8 seconds passed (signed ticket), one view per article per day. Every 200 views adds 0.15 BDT.
- Withdrawals: min 10 BDT, needs a saved bKash number. Balance is deducted at request; Reject refunds; Approve means you sent the bKash payment manually.
- Forgot password: there is no email service, so the visitor emails you and you set a new password in Admin > Users > "পাসওয়ার্ড".
- Sample articles: 10 are built in. Admin > Content > "১০টি নমুনা কনটেন্ট ডেটাবেসে লোড করুন" copies them to the database so you can edit/delete them.

## Backup
D1 > your database > Time Travel (restore recent states), or run `wrangler d1 export shohojay-db --remote --output=backup.sql`.
