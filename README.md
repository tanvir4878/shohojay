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
01-migrate.sql ... 04-migrate.sql  (one-time upgrades for existing D1 databases)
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
- A free view counts only when the server confirms 8 seconds passed (signed, single-use ticket), with one earning view per article per day. Each batch of 200 valid views credits the batch payout configured server-side (`RATE` in `src/worker.js`) — the exact figure is intentionally **not** published anywhere on the site; the UI only shows an approximate ৳0.15–0.50 per 200 views range, marked as not fixed. Premium reading sessions can count repeatedly; the separate raw page-view counter is unchanged.
- Withdrawals: free users need a minimum of 10 BDT; Premium users can request any positive finite amount. Both need a saved bKash number and sufficient balance. Balance is deducted at request; Reject refunds; Approve means you sent the bKash payment manually.
- Every profile has a stable `SH-` + 8-digit unique ID. Old profiles are backfilled automatically by the Worker; the explicit migration is `04-migrate.sql`.
- **Premium:** submit the bKash Transaction ID, bKash number, and exactly **650 Tk** in Profile → Premium. Applications are stored as **65000 paisa** for **365 days** and remain Pending until an admin reviews them. A pending application blocks another pending application, and a Transaction ID cannot be reused.
- **Admin review:** open Admin → Premium to search/filter applications and Approve or Reject them. Approval activates Premium for 365 days, or extends an existing active Premium plan by 365 days (renewal). Rejection leaves the current plan unchanged. Admin → Users also provides trusted controls to grant/renew Premium or return a user to Free.
- Premium expiry is applied lazily on API requests; an expired plan returns to Free and loses the premium reading/withdrawal rules.
- Forgot password: **no email needed.** At sign-up every account also picks a security question and gives an answer. On the login dialog the visitor taps "পাসওয়ার্ড ভুলে গেছেন?", enters their email, the site shows their question, they answer it (5 wrong answers = 15 min lock) and then set a new password.
- Answers are normalised (trim, collapse spaces, lowercase) and hashed with the same PBKDF2 as passwords — the answer is never stored or shown in plain text.
- The reset ticket is short-lived (15 min) and single-use: it is tied to the current password hash, so it dies as soon as the password changes.
- Accounts created **before** this feature have no question yet: they log in → Profile → "সিকিউরিটি প্রশ্ন" → set one (current password required). Until then the Admin > Users list shows ⚠️ and those visitors must still email you so you can set a password in Admin > Users > "পাসওয়ার্ড".
- Sample articles: 10 are built in. Admin > Content > "১০টি নমুনা কনটেন্ট ডেটাবেসে লোড করুন" copies them to the database so you can edit/delete them.

## নতুন ফিচার (latest update)
- **থিম-অনুযায়ী অটো কালার সিস্টেম** — বাটন, চিপ, ট্যাব, পিল, পেজিনেশন, নেভিগেশন ও অ্যাভাটারের লেখা এখন থিমের সাথে নিজে থেকেই মিলে যায়। `style.css`-এ ভরাট রঙ (`--fill`, `--fill2`) আর লেখার রঙ (`--fill-tx`, `--ink-on-light`) আলাদা টোকেন — তাই ডার্ক মোডে বাটনের সাদা লেখা আর কখনো হালকা ব্যাকগ্রাউন্ডে হারায় না। ড্যাশবোর্ডের গ্রিটিং-এর নিচে নিজস্ব ডার্ক স্ক্রিম + টেক্সট-শ্যাডো থাকায় লাইট মোডেও নাম/ইমেইল স্পষ্ট পড়া যায়; `color-scheme` ও `--bg` মেটা-থিম-কালারও থিমের সাথে বদলায়। (প্রতিটি বাটন/টেক্সট জোড়ার কনট্রাস্ট রেশিও ≥ 4.5 যাচাই করা)
- **অ্যাডমিন প্যানেলে ইমেজ আপলোড বাটন** — কনটেন্ট ও হিরো ব্যানারে আর URL লিখতে হয় না, সরাসরি ছবি আপলোড করা যায়। আপলোড করা ছবি D1 ডাটাবেসে জমা হয় এবং `/api/asset/<id>` দিয়ে দেখানো হয় (ব্রাউজারে ক্যাশ হয়)।
- **কনটেন্ট ইমেজ ইউটিউব থাম্বনেইল সাইজ (1280 × 720)** — আপলোডের সময় স্বয়ংক্রিয়ভাবে 16:9 অনুপাতে কেটে সেভ হয়; সাইটের সব কার্ড/পোস্ট ছবিও 16:9।
- **হিরো ব্যানারে ডেস্কটপ ও মোবাইলের জন্য আলাদা ছবি** — রেজোলিউশন হিন্ট সহ (ডেস্কটপ 1600 × 600, মোবাইল **1280 × 720 — ইউটিউব থাম্বনেইল সাইজ, 16:9**)। মোবাইলে স্বয়ংক্রিয়ভাবে মোবাইলের ছবি দেখায় এবং ব্যানারটি 16:9 অনুপাতে দেখায়। ব্যানারে আর হেডলাইন (শিরোনাম) নেই — শুধু ছবি (চাইলে সাবটাইটেল ও বাটন রাখা যায়)।
- **হিরো স্লাইডারে অ্যারো নেই** — প্রতি ৫ সেকেন্ডে স্বয়ংক্রিয় স্লাইড; ডট ও মোবাইলে সোয়াইপে স্লাইড বদলানো যায়।
- **পাসওয়ার্ড রিকভারি (সিকিউরিটি প্রশ্ন)** — অ্যাকাউন্ট খোলার সময় একটি সিকিউরিটি প্রশ্ন বেছে উত্তর দিতে হয়; ইমেইল সার্ভিস ছাড়াই লগইন ডায়ালগের "পাসওয়ার্ড ভুলে গেছেন?" থেকে ইমেইল → প্রশ্নের উত্তর → নতুন পাসওয়ার্ড সেট করা যায় (উত্তর হ্যাশ করে রাখা হয়, ৫ বার ভুল হলে ১৫ মিনিট লক)। পুরনো অ্যাকাউন্টগুলো প্রোফাইল → "সিকিউরিটি প্রশ্ন" থেকে এখনই যোগ করে নিতে পারবে (বর্তমান পাসওয়ার্ড দিয়ে), ড্যাশবোর্ডে না থাকলে নোটিশ দেখায়।
- **মোবাইল অ্যাপ স্টাইল UI** — নিচে ফিক্সড বটম নেভিগেশন বার (হোম / কনটেন্ট / ওয়ালেট / মেনু), আইকন ও ইউজার কার্ড সহ মসৃণ স্লাইডিং ড্রয়ার মেনু, ড্রয়ারের ভেতরে ভাষা সুইচ।
- **সব সংখ্যা বাংলা ডিজিটে + সাধারণ বাংলা ফন্টে** — ব্যালেন্স, ভিউ, তারিখ, পেজ নম্বর সব জায়গায় (০১২৩৪৫৬৭৮৯) পরিষ্কারভাবে পড়া যায়; English মোডে স্বয়ংক্রিয়ভাবে 0-9 হয়।
- **নতুন প্রোফাইল ও ড্যাশবোর্ড** — ই-কমার্স অ্যাপের মতো: কভার সহ প্রোফাইল হেডার, মিনি স্ট্যাট কার্ড, গ্রেডিয়েন্ট ওয়ালেট কার্ড, কুইক অ্যাকশন টাইল, আইকন সহ ভিউ স্ট্যাটস।
- **মোবাইল হ্যামবার্গার মেনু** ডান দিক থেকে স্লাইড করে আসে।
- **ডার্ক / লাইট থিম** টগল বাটন + আইকন (আইকনগুলো থিমের সাথে মিলে যায়, এক রঙের)। থিম কালার এখন **#360dd6 (ভায়োলেট)**।
- **নতুন লোগো**: `public/logo.png` (লাইট থিমের জন্য, সাদা ব্যাকগ্রাউন্ডে কালো টেক্সট) ও `public/logo-dark.png` (ডার্ক থিম ও ফুটারের জন্য, সাদা টেক্সট)। ফেভিকন `public/favicon.png`।
- **বাংলা / ইংরেজি** ভাষা টগল ও অনুবাদ সিস্টেম।
- **হোমপেজ হিরো ব্যানার স্লাইডার** — অ্যাডমিন প্যানেলের "হিরো ব্যানার" ট্যাব থেকে কন্ট্রোল করা যায়।
- **প্রতিটি ক্যাটেগরির আলাদা পেজ** + প্রতিটি কনটেন্টের **আলাদা পেজ (ID দিয়ে)**।
- **প্রতি সেকশন পেজে ২০টি করে কনটেন্ট**, পেজিনেশন সহ।
- **হেডার ও ফুটারের প্রতিটি লিংকের আলাদা ইনফো পেজ** (আমাদের সম্পর্কে, যোগাযোগ, পেমেন্ট, শর্তাবলি, গোপনীয়তা)।
- **ভিউ কাউন্ট আলাদা সিস্টেম**: একটি কনটেন্ট বারবার দেখলেও প্রতিবার ভিউ যোগ হয় (`page_views` টেবিল) — আয়ের সিস্টেম (দিনে একবার) আলাদা থাকে।
- **ভিজিটর প্রোফাইল**: অ্যাকাউন্ট সময়কার ব্যক্তিগত তথ্য + ছবি আপলোড (ফটো প্রোফাইল থেকে যোগ করা যায়)।
- **হোমপেজে ৩০টি র‍্যান্ডম কনটেন্ট** পেজিনেশন সহ।

অ্যাডমিন প্যানেলে নতুন "হিরো ব্যানার" ট্যাব যোগ হয়েছে।

## মাইগ্রেশন (আগে থেকে চলা ডাটাবেস)
যদি আপনার ডাটাবেস আগে থেকেই চলছে, তবে `schema.sql` চালানোর আগে `01-migrate.sql`, `02-migrate.sql`, `03-migrate.sql` ও **নতুন `04-migrate.sql`** ধাপে ধাপে একবার চালিয়ে নিন। এগুলো আগের কলাম/টেবিল যোগ করে এবং পুরোনো প্রোফাইলের জন্য `SH-########` Unique ID তৈরি করে; প্রিমিয়াম সাবস্ক্রিপশন, reading-ticket ও premium-view টেবিলও তৈরি করে। **04-migrate.sql-এ `ALTER TABLE ... ADD COLUMN` রয়েছে, তাই এটি একই ডাটাবেসে বারবার চালাবেন না।**
নতুন ডাটাবেসে শুধু `schema.sql` চালালেই হবে। Worker চালু হওয়ার সময়েও প্রয়োজনীয় কলাম/টেবিল এবং Missing, malformed বা duplicate Unique ID backfill নিজে যোগ/সংশোধন করে, তাই মাইগ্রেশন ফাইল চালানো ঐচ্ছিক—তবে explicit upgrade করতে চাইলে উপরের ক্রমটি অনুসরণ করুন।

### প্রিমিয়াম রিভিউ ও পেমেন্ট
ব্যবহারকারী প্রোফাইল থেকে ৬৫০ টাকা/৩৬৫ দিনের bKash আবেদন জমা দেয়। অ্যাডমিন প্যানেলের **Premium** ট্যাবে Transaction ID, bKash নম্বর, পরিমাণ ও স্ট্যাটাস দেখে অনুমোদন/বাতিল করতে পারে। অনুমোদন হলে ৩৬৫ দিনের জন্য প্রিমিয়াম সক্রিয় হয় (সক্রিয় থাকলে রিনিউ হয়); বাতিল হলে বর্তমান প্ল্যান অপরিবর্তিত থাকে। ফ্রি ইউজারের দিনে একটি কনটেন্ট একবার আয়ের ভিউ এবং ১০ টাকার ন্যূনতম উইথড্র নিয়ম অপরিবর্তিত; প্রিমিয়াম ইউজার positive finite পরিমাণ উইথড্র করতে পারে, কিন্তু সংরক্ষিত bKash নম্বর ও পর্যাপ্ত ব্যালেন্স লাগবে।

## রিলায়েবিলিটি ও ডাটাবেস পারফরম্যান্স
সাইট যাতে সবসময় দ্রুত ও নির্ভরযোগ্য থাকে, সে জন্য Worker-এ কয়েকটি পরিবর্তন করা হয়েছে (কোনো ফাংশন/ডাটা বদলায়নি):

- **একবারই মাইগ্রেশন**: `site_settings`-এ `schema_version` ফ্ল্যাগ রাখা হয়। ফ্ল্যাগ মিললে Worker আর টেবিল/কলাম/ইনডেক্স বানায় না — তাই প্রতিটি cold start-এ ডাটাবেসে ৫০+ DDL কোয়েরি হয় না। ভবিষ্যতে স্কিমা বদলালে `src/worker.js`-এর `SCHEMA_VERSION` বদলালেই একবার মাইগ্রেশন আবার চলবে।
- **প্রতি রিকোয়েস্টে লেখা নয়**: আগে প্রতিটি API রিকোয়েস্টে `expirePremium` UPDATE চলত (অর্থাৎ প্রতি পেজ ভিউ = একটি D1 write)। এখন প্ল্যানের মেয়াদ `isPremium()` দিয়েই নির্ধারিত হয় এবং পরিষ্কার করার UPDATE সর্বোচ্চ ৫ মিনিটে একবার, ব্যর্থ হলেও রিকোয়েস্ট নষ্ট হয় না।
- **কনটেন্ট এক রাউন্ডট্রিপে + এজ ক্যাশ**: `/api/posts` চারটি কোয়েরি এক batch-এ চালায় এবং ৪৫ সেকেন্ড এজ-ক্যাশে থাকে (অ্যাডমিন কিছু যোগ/বদল/রিসেট করলেই ক্যাশ পরিষ্কার হয়)। ছবি (`/api/asset/*`) মাইগ্রেশনের আগেই সার্ভ হয়।
- **নিয়মিত হাউসকিপিং**: পুরোনো view-ticket, captcha, লগইন-ফেল ও ৪০০ দিনের পুরোনো দৈনিক কাউন্টার স্বয়ংক্রিয়ভাবে মুছে যায়।
- **স্বয়ংক্রিয় রিট্রাই**: D1/নেটওয়ার্কের সাময়িক সমস্যায় পড়া (read) কোয়েরি ও সেশন লুকআপ একবার নিজে থেকেই আবার চেষ্টা করে; ব্রাউজারও GET রিকোয়েস্ট ৩ বার পর্যন্ত retry করে (write কখনোই repeat হয় না, তাই ডাবল উইথড্র হবে না) এবং প্রতিটি রিকোয়েস্টে ২০ সেকেন্ডের টাইমআউট আছে।

## Factory reset — একদম নতুন করে শুরু (সব ডাটা মোছা)
সাইটটিকে একদম fresh অবস্থায় ফেরাতে দুটি উপায় আছে। **দুটোতেই অ্যাডমিন লগইন ঠিক থাকবে** — অ্যাডমিন আইডি/পাসওয়ার্ড (`ADMIN_USER`/`ADMIN_PASS` secret) ডাটাবেসে থাকে না, ডাটাবেস মুছলেও একই আইডি/পাসওয়ার্ড দিয়ে লগইন করা যাবে।

**Option A — অ্যাডমিন প্যানেল থেকে (সহজ):** `/admin` → Overview (ওভারভিউ) ট্যাবের নিচে "সাইট রিসেট" কার্ড:
- **সব ইউজার অ্যাকাউন্ট মুছে ফেলুন** — সব প্রোফাইল/ব্যালেন্স/ভিউ/উইথড্র/প্রিমিয়াম আবেদন মুছে যাবে; কনটেন্ট ও ব্যানার থেকে যাবে।
- **পুরো সাইট ফ্রেশ রিসেট** — কনটেন্ট, ব্যানার, আপলোড করা ছবি, ভিউ কাউন্টসহ সব মুছে যাবে; সাইট নতুন ইন্সটলের মতো হবে (built-in ১০টি নমুনা কনটেন্ট দেখাবে, নতুন কনটেন্ট যোগ করলেই সেগুলোই দেখাবে)।

**Option B — SQL দিয়ে:** Cloudflare dashboard → D1 → `shohojay-db` → Console-এ `00-reset-all.sql` পেস্ট করে Run করুন, অথবা `wrangler d1 execute shohojay-db --remote --file=00-reset-all.sql` চালান। এটি সব টেবিল DROP করে `schema.sql`-এর মতো খালি টেবিল আবার বানায়।

⚠️ রিসেটের পর আগের কোনো ইউজার লগইন করতে পারবে না (অ্যাকাউন্ট নেই) — সবাইকে নতুন করে সাইন-আপ করতে হবে।

## Backup
D1 > your database > Time Travel (restore recent states), or run `wrangler d1 export shohojay-db --remote --output=backup.sql`.

## অ্যাডমিন লগইন না হলে (ট্রাবলশুট)
লগইন করতে গিয়ে "সার্ভার সেটিং অসম্পূর্ণ / ডেপ্লয় করা নেই" দেখালে কারণটি সাধারণত এই তিনটি **Secret**-এর একটি সেট করা নেই:
- `SESSION_SECRET`
- `ADMIN_USER`
- `ADMIN_PASS`

এগুলো Cloudflare ড্যাশবোর্ড → **Workers & Pipelines → shohojay → Settings → Variables and Secrets**-এ যোগ করতে হবে (plaintext Variable হিসেবেও চলে, তবে Secret-ই ভালো)। `wrangler.jsonc`-এ এগুলো থাকে না — সেখানে শুধু `DB` (D1) ও `ASSETS` বাইন্ডিং আছে।

যাচাই করুন: ব্রাউজারে `https://<your-domain>/api/ping` ওপেন করুন। রেস্পন্সে `db/session/adminUser/adminPass` এর ভ্যালু `true` কি না দেখুন। যেটা `false`, সেই সেক্রেটটি সেট করা হয়নি। ওয়ার্কার চলছেই না (Pages-এ শুধু স্ট্যাটিক আপলোড করা হয়েছে) এমন হলে `/api/ping` JSON দেবে না — তখন `wrangler deploy` দিয়ে ওয়ার্কার হিসেবে ডেপ্লয় করুন।
সেক্রেট যোগ করার পর নতুন ডেপ্লয় ট্রিগার হয় (বা একবার `wrangler deploy` দিন)।

