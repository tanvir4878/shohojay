// Shohojay: Cloudflare Worker. Serves the site (public/) and all /api/* routes. Everything is stored in D1 (binding "DB").
// Money is stored in paisa (integers). Keep these numbers in sync with public/site-config.js.
const RATE = 15, BATCH = 200, MIN_WD = 1000, READ_MS = 8000, MIN_AGE = 18;
const PREMIUM_PRICE = 650, PREMIUM_DAYS = 365, PREMIUM_MS = PREMIUM_DAYS * 864e5;
const te = new TextEncoder(), td = new TextDecoder();
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const ub64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...h } });
class HttpErr extends Error { constructor(s, m) { super(m); this.s = s; } }
const fail = (s, m) => { throw new HttpErr(s, m); };
const today = () => new Date(Date.now() + 6 * 36e5).toISOString().slice(0, 10); // Bangladesh day (UTC+6)
// ---------------------------- resilience helpers ----------------------------
// D1/network blips are transient and worth one silent retry. Validation, auth and
// business errors never are — retrying those could double-charge a wallet.
const sleep = ms => new Promise(r => setTimeout(r, ms));
const isTransient = e => {
  const msg = String((e && (e.message || e.code)) || e);
  return /D1_ERROR|network|fetch|internal error|timed? ?out|locked|overloaded|too many|1101|1102|ECONN|socket|reset/i.test(msg);
};
async function withRetry(fn, tries = 2, wait = 60) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); } catch (e) {
      last = e;
      if (i === tries - 1 || !isTransient(e)) throw e;
      await sleep(wait * (i + 1));
    }
  }
  throw last;
}
// One round trip instead of N: batched reads are the cheapest way to make the site
// feel fast on a cold connection.
const dbBatch = (db, stmts) => withRetry(() => db.batch(stmts));
// Read-through edge cache for anonymous GET payloads (content + banners). Keeps the
// site usable and fast even if D1 is momentarily saturated; admin writes purge it.
const EDGE_TTL = 45;
const cacheRequest = (request, path) => {
  const u = new URL(request.url); u.pathname = path; u.search = "";
  return new Request(u.toString(), { method: "GET" });
};
async function edgeCached(request, path, build) {
  let cache = null;
  try { cache = caches.default; } catch { cache = null; }
  const key = cacheRequest(request, path);
  if (cache) { try { const hit = await cache.match(key); if (hit) return hit; } catch { } }
  const res = await build();
  if (cache && res && res.status === 200) {
    try {
      const copy = res.clone();
      copy.headers.set("Cache-Control", `public, max-age=${EDGE_TTL}`);
      copy.headers.delete("Set-Cookie");
      await cache.put(key, copy);
    } catch { }
  }
  return res;
}
async function purgeEdgeCache(request, paths) {
  try {
    const cache = caches.default;
    for (const p of paths) await cache.delete(cacheRequest(request, p));
  } catch { }
}
const isPremium = u => !!(u && u.plan === "premium" && Number(u.premium_expires || 0) > Date.now());
let lastExpirySweep = 0;
const EXPIRY_SWEEP_MS = 5 * 60e3;
async function expirePremium(db) {
  // Expiry is decided by isPremium() on every read, so this sweep is only cosmetic
  // cleanup (plan column). It used to run on EVERY request, which turned every page
  // load into a D1 write; now it runs at most once per 5 minutes per isolate and can
  // never fail a request.
  const now = Date.now();
  if (now - lastExpirySweep < EXPIRY_SWEEP_MS) return;
  lastExpirySweep = now;
  try {
    await db.prepare("UPDATE users SET plan='free',premium_expires=NULL WHERE plan='premium' AND (premium_expires IS NULL OR premium_expires<=?)").bind(now).run();
  } catch (e) { console.warn("premium sweep skipped:", e.message); }
}
// Housekeeping keeps the hot tables small so queries stay fast for years: expired view
// tickets and captcha tokens, stale throttle rows and very old per-day counters.
let lastTidy = 0;
const TIDY_MS = 60 * 60e3;
async function tidyUp(db) {
  const now = Date.now();
  if (now - lastTidy < TIDY_MS) return;
  lastTidy = now;
  const old = new Date(now - 400 * 864e5).toISOString().slice(0, 10);
  try {
    await db.batch([
      db.prepare("DELETE FROM view_tickets WHERE expires < ?").bind(now - 864e5),
      db.prepare("DELETE FROM captcha_used WHERE exp < ?").bind(now - 864e5),
      db.prepare("DELETE FROM login_fails WHERE ts < ?").bind(now - 7 * 864e5),
      db.prepare("DELETE FROM reset_fails WHERE ts < ?").bind(now - 7 * 864e5),
      db.prepare("DELETE FROM daily_views WHERE day < ?").bind(old),
      db.prepare("DELETE FROM premium_views WHERE day < ?").bind(old)
    ]);
  } catch (e) { console.warn("housekeeping skipped:", e.message); }
}
async function newUniqueId(db) {
  for (let i = 0; i < 50; i++) {
    const n = 10000000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90000000);
    const id = `SH-${n}`;
    if (!(await db.prepare("SELECT 1 FROM users WHERE unique_id=?").bind(id).first())) return id;
  }
  throw new Error("unique_id_generation_failed");
}

// CREATE TABLE IF NOT EXISTS does not add columns to an existing table. Inspect
// the actual legacy schema before adding only the columns the APIs require.
async function ensureColumns(db, table, columns) {
  const info = await db.prepare(`PRAGMA table_info(${table})`).all();
  const existing = new Set(info.results.map(c => c.name));
  for (const [name, definition] of Object.entries(columns)) {
    if (!existing.has(name)) await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`).run();
  }
}
const columnMigrations = {
  users: {
    unique_id: "TEXT", name: "TEXT DEFAULT ''", mobile: "TEXT DEFAULT ''", gender: "TEXT DEFAULT ''",
    birthday: "TEXT DEFAULT ''", age: "INTEGER", bkash: "TEXT DEFAULT ''", balance: "INTEGER DEFAULT 0",
    total_earned: "INTEGER DEFAULT 0", total_views: "INTEGER DEFAULT 0", unclaimed_views: "INTEGER DEFAULT 0",
    banned: "INTEGER DEFAULT 0", avatar: "TEXT DEFAULT ''", sec_question: "TEXT DEFAULT ''",
    sec_answer: "TEXT DEFAULT ''", plan: "TEXT DEFAULT 'free'", premium_expires: "INTEGER", created_at: "TEXT"
  },
  hero_banners: {
    title: "TEXT DEFAULT ''", subtitle: "TEXT DEFAULT ''", image: "TEXT DEFAULT ''", mobile_image: "TEXT DEFAULT ''",
    cta_label: "TEXT DEFAULT ''", cta_target: "TEXT DEFAULT ''", active: "INTEGER DEFAULT 1", ord: "INTEGER DEFAULT 0", created_at: "TEXT"
  },
  posts: {
    title: "TEXT DEFAULT ''", category: "TEXT DEFAULT ''", image: "TEXT DEFAULT ''", content: "TEXT DEFAULT ''", created_at: "TEXT"
  },
  // Every column read by the APIs is declared here so an older D1 table can never
  // turn /api/posts, /api/asset/<id>, /api/withdrawals or /api/me into a 500.
  post_views: { views: "INTEGER DEFAULT 0" },
  page_views: { views: "INTEGER DEFAULT 0" },
  daily_views: { uid: "TEXT DEFAULT ''", day: "TEXT DEFAULT ''", post_id: "TEXT DEFAULT ''" },
  withdrawals: { uid: "TEXT DEFAULT ''", email: "TEXT DEFAULT ''", amount: "INTEGER DEFAULT 0", bkash: "TEXT DEFAULT ''", status: "TEXT DEFAULT 'Pending'", created_at: "TEXT" },
  uploads: { mime: "TEXT DEFAULT ''", data: "TEXT DEFAULT ''", created_at: "TEXT" },
  subscriptions: {
    uid: "TEXT DEFAULT ''", email: "TEXT DEFAULT ''", unique_id: "TEXT DEFAULT ''", amount: "INTEGER DEFAULT 0",
    duration_days: "INTEGER DEFAULT 365", bkash_number: "TEXT DEFAULT ''", transaction_id: "TEXT DEFAULT ''",
    status: "TEXT DEFAULT 'Pending'", created_at: "TEXT", reviewed_at: "TEXT"
  },
  view_tickets: { uid: "TEXT DEFAULT ''", post_id: "TEXT DEFAULT ''", expires: "INTEGER DEFAULT 0", used: "INTEGER DEFAULT 0", created_at: "TEXT" },
  premium_views: { uid: "TEXT DEFAULT ''", day: "TEXT DEFAULT ''", post_id: "TEXT DEFAULT ''", created_at: "TEXT" },
  captcha_used: { exp: "INTEGER DEFAULT 0" },
  login_fails: { n: "INTEGER DEFAULT 0", ts: "INTEGER DEFAULT 0" },
  reset_fails: { n: "INTEGER DEFAULT 0", ts: "INTEGER DEFAULT 0" },
  site_settings: { value: "TEXT DEFAULT ''" }
};
// Once an admin adds, edits, deletes or loads content, built-in sample posts must not
// reappear as undeletable ghosts (especially when an admin deletes a sample post).
const markContentManaged = db => db.prepare("INSERT OR REPLACE INTO site_settings(key,value) VALUES('seeds_loaded','1')").run();

// Idempotent schema bootstrap: guarantees every D1 instance (fresh, restored or local)
// has the tables the app needs, so visitor stats (views/cash/reward) are always stored
// and never silently reset because of missing tables. Runs at most once per cold start.
let schemaReady = null;
// Bump this whenever the bootstrap below changes so deployed databases re-run it once.
const SCHEMA_VERSION = "2027-01-02";
// The heavy bootstrap (tables, ALTERs, index rebuilds, unique-id repair) used to run on
// every Worker cold start, i.e. again and again under load, fighting user writes for the
// single D1 writer. A version flag in site_settings makes it run ONCE per database.
async function schemaUpToDate(db) {
  try {
    const row = await db.prepare("SELECT value FROM site_settings WHERE key='schema_version'").first();
    return !!row && row.value === SCHEMA_VERSION;
  } catch { return false; }
}
async function ensureSchema(db) {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    if (await schemaUpToDate(db)) return;
    const stmts = [
      `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, unique_id TEXT, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, name TEXT, mobile TEXT, gender TEXT, birthday TEXT, age INTEGER, bkash TEXT DEFAULT '', balance INTEGER DEFAULT 0, total_earned INTEGER DEFAULT 0, total_views INTEGER DEFAULT 0, unclaimed_views INTEGER DEFAULT 0, banned INTEGER DEFAULT 0, avatar TEXT DEFAULT '', sec_question TEXT DEFAULT '', sec_answer TEXT DEFAULT '', plan TEXT DEFAULT 'free', premium_expires INTEGER, created_at TEXT DEFAULT (datetime('now')))`,
      `CREATE TABLE IF NOT EXISTS posts (id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, image TEXT DEFAULT '', content TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')))`,
      `CREATE TABLE IF NOT EXISTS post_views (post_id TEXT PRIMARY KEY, views INTEGER DEFAULT 0)`,
      `CREATE TABLE IF NOT EXISTS page_views (post_id TEXT PRIMARY KEY, views INTEGER DEFAULT 0)`,
      `CREATE TABLE IF NOT EXISTS daily_views (uid TEXT, day TEXT, post_id TEXT, PRIMARY KEY (uid, day, post_id))`,
      `CREATE TABLE IF NOT EXISTS hero_banners (id TEXT PRIMARY KEY, title TEXT NOT NULL, subtitle TEXT DEFAULT '', image TEXT DEFAULT '', mobile_image TEXT DEFAULT '', cta_label TEXT DEFAULT '', cta_target TEXT DEFAULT '', active INTEGER DEFAULT 1, ord INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')))`,
      `CREATE TABLE IF NOT EXISTS withdrawals (id TEXT PRIMARY KEY, uid TEXT, email TEXT, amount INTEGER, bkash TEXT, status TEXT DEFAULT 'Pending', created_at TEXT DEFAULT (datetime('now')))`,
      `CREATE INDEX IF NOT EXISTS idx_wd_uid ON withdrawals(uid)`,
      `CREATE INDEX IF NOT EXISTS idx_users_plan ON users(plan)`,
      `CREATE INDEX IF NOT EXISTS idx_daily_views_day ON daily_views(day)`,
      `CREATE TABLE IF NOT EXISTS captcha_used (id TEXT PRIMARY KEY, exp INTEGER)`,
      `CREATE TABLE IF NOT EXISTS login_fails (email TEXT PRIMARY KEY, n INTEGER, ts INTEGER)`,
      // throttles wrong security-question answers (forgot password)
      `CREATE TABLE IF NOT EXISTS reset_fails (email TEXT PRIMARY KEY, n INTEGER, ts INTEGER)`,
      // uploaded images (admin panel upload buttons) are stored straight in D1 and served via /api/asset/<id>
      `CREATE TABLE IF NOT EXISTS uploads (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')))`,
      `CREATE TABLE IF NOT EXISTS subscriptions (id TEXT PRIMARY KEY, uid TEXT NOT NULL, email TEXT NOT NULL, unique_id TEXT NOT NULL, amount INTEGER NOT NULL, duration_days INTEGER DEFAULT 365, bkash_number TEXT NOT NULL, transaction_id TEXT NOT NULL, status TEXT DEFAULT 'Pending', created_at TEXT DEFAULT (datetime('now')), reviewed_at TEXT)`,
      `CREATE INDEX IF NOT EXISTS idx_subscriptions_uid ON subscriptions(uid)`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_transaction ON subscriptions(transaction_id)`,
      `CREATE TABLE IF NOT EXISTS view_tickets (id TEXT PRIMARY KEY, uid TEXT NOT NULL, post_id TEXT NOT NULL, expires INTEGER NOT NULL, used INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')))`,
      `CREATE INDEX IF NOT EXISTS idx_view_tickets_uid ON view_tickets(uid)`,
      `CREATE TABLE IF NOT EXISTS premium_views (id TEXT PRIMARY KEY, uid TEXT NOT NULL, day TEXT NOT NULL, post_id TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')))`,
      `CREATE INDEX IF NOT EXISTS idx_premium_views_uid_day ON premium_views(uid, day)`,
      `CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value TEXT DEFAULT '')`
    ];
    for (const s of stmts) await db.prepare(s).run();
    // Add every column used by the current APIs before running queries that
    // depend on it. This covers old users/banner/post tables as well as newly
    // created ones, without changing existing values.
    for (const [table, columns] of Object.entries(columnMigrations)) await ensureColumns(db, table, columns);
    for (const table of ["users", "hero_banners", "posts", "uploads", "withdrawals", "subscriptions"]) {
      await db.prepare(`UPDATE ${table} SET created_at=datetime('now') WHERE created_at IS NULL OR created_at=''`).run();
    }
    // Legacy banner rows predate the active/ord columns; their natural default
    // is visible at the first position.
    await db.prepare("UPDATE hero_banners SET active=1 WHERE active IS NULL").run();
    // Older databases used a global unique index on mobile. Rebuild it as a
    // partial index without changing any user data. Some imported/legacy rows
    // already contain duplicate numbers; in that case leave the index absent
    // rather than making every API fail during bootstrap. Registration below
    // still rejects a duplicate number explicitly.
    try {
      const index = await db.prepare("SELECT sql FROM sqlite_master WHERE type='index' AND name='idx_users_mobile'").first();
      const isPartial = index && /\bWHERE\b/i.test(index.sql || "");
      if (!isPartial) {
        const duplicate = await db.prepare("SELECT mobile FROM users WHERE mobile IS NOT NULL AND mobile <> '' GROUP BY mobile HAVING COUNT(*) > 1 LIMIT 1").first();
        await db.prepare("DROP INDEX IF EXISTS idx_users_mobile").run();
        if (!duplicate) await db.prepare("CREATE UNIQUE INDEX idx_users_mobile ON users(mobile) WHERE mobile IS NOT NULL AND mobile <> ''").run();
      }
    } catch (e) {
      // An optional uniqueness constraint must not take down login, banners, or
      // uploaded images when an old database cannot satisfy it.
      console.warn("mobile index migration skipped:", e.message);
    }
    const profiles = await db.prepare("SELECT id,unique_id FROM users ORDER BY rowid").all();
    const seenIds = new Set();
    for (const row of profiles.results) {
      if (!/^SH-\d{8}$/.test(row.unique_id || "") || seenIds.has(row.unique_id)) {
        const code = await newUniqueId(db);
        await db.prepare("UPDATE users SET unique_id=? WHERE id=?").bind(code, row.id).run();
        seenIds.add(code);
      } else seenIds.add(row.unique_id);
    }
    await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_unique_id ON users(unique_id)").run();
    // Mark this database as fully migrated so later cold starts skip all of the above.
    await db.prepare("INSERT OR REPLACE INTO site_settings(key,value) VALUES('schema_version',?)").bind(SCHEMA_VERSION).run();
  })();
  try { await schemaReady; } catch (e) { schemaReady = null; throw e; }
  return schemaReady;
}

const hkey = (env, use) => crypto.subtle.importKey("raw", te.encode(env.SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, use);
async function makeTok(env, obj) { const p = b64u(te.encode(JSON.stringify(obj))); return p + "." + b64u(await crypto.subtle.sign("HMAC", await hkey(env, ["sign"]), te.encode(p))); }
async function readTok(env, t) {
  if (!t || !t.includes(".")) return null; const [p, s] = t.split("."); let ok = false;
  try { ok = await crypto.subtle.verify("HMAC", await hkey(env, ["verify"]), ub64(s), te.encode(p)); } catch { }
  if (!ok) return null; try { return JSON.parse(td.decode(ub64(p))); } catch { return null; }
}
async function same(a, b) { const h = async s => new Uint8Array(await crypto.subtle.digest("SHA-256", te.encode(s))); const x = await h(a), y = await h(b); let d = 0; for (let i = 0; i < 32; i++) d |= x[i] ^ y[i]; return d === 0; }

// ----- passwords (PBKDF2), cookies, captcha, visitor sessions -----
const PBK_ITER = 100000; // Cloudflare Workers allow at most 100,000 PBKDF2 iterations
async function hashPw(pw, saltB64) {
  const salt = saltB64 ? ub64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBK_ITER }, key, 256);
  return b64u(salt) + "." + b64u(bits);
}
// A legacy/imported row may carry a NULL or non-PBKDF2 hash. Treat it as an
// invalid password instead of crashing login with a 500 server_error.
const checkPw = async (pw, stored) => {
  if (typeof stored !== "string" || !stored.includes(".")) return false;
  try { return await same(await hashPw(pw, stored.split(".")[0]), stored); } catch { return false; }
};
const pwOk = p => p.length >= 8 && p.length <= 72 && /[A-Za-z]/.test(p) && /\d/.test(p);
// security answers are normalised (trim, collapse spaces, lowercase) so a small typo in
// spacing/case does not lock the owner out, then hashed with the same PBKDF2 as passwords
const normAns = a => String(a || "").trim().replace(/\s+/g, " ").toLowerCase();
const secOk = (q, a) => {
  const Q = String(q || "").trim().replace(/\s+/g, " "), A = normAns(a);
  if (Q.length < 5 || Q.length > 160) fail(400, "bad_question");
  if (A.length < 2 || A.length > 120) fail(400, "bad_sec_answer");
  return { Q, A };
};
const mac = async (env, d) => b64u(await crypto.subtle.sign("HMAC", await hkey(env, ["sign"]), te.encode(d)));
// Lax (not Strict) keeps the login cookie when a visitor arrives from an external
// link (Facebook, Google, email) while still protecting state-changing requests.
const setCookie = (n, v, age) => `${n}=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
const hashTail = u => (typeof u?.password_hash === "string" ? u.password_hash.slice(-10) : "");
const startSession = async (env, u) => setCookie("sid", await makeTok(env, { u: u.id, p: hashTail(u), e: Date.now() + 2592e6 }), 2592000);
async function sessUser(req, env) {
  const ck = (req.headers.get("Cookie") || "").match(/(?:^|; )sid=([^;]+)/), s = await readTok(env, ck && ck[1]);
  if (!s || s.e < Date.now()) return null;
  const u = await withRetry(() => env.DB.prepare("SELECT * FROM users WHERE id=?").bind(s.u).first(), 3, 40);
  const tail = hashTail(u);
  return u && tail && tail === s.p ? u : null; // changing the password logs out old sessions
}
async function newCaptcha(env) {
  const ch = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", rb = n => crypto.getRandomValues(new Uint8Array(n)), rnd = () => rb(1)[0] / 255;
  const code = [...rb(5)].map(x => ch[x % ch.length]).join("");
  let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="150" height="46" viewBox="0 0 150 46"><rect width="150" height="46" fill="#f6f0f0"/>';
  for (let i = 0; i < 6; i++) svg += `<line x1="${rnd() * 150 | 0}" y1="${rnd() * 46 | 0}" x2="${rnd() * 150 | 0}" y2="${rnd() * 46 | 0}" stroke="hsl(${rnd() * 360 | 0},50%,60%)" stroke-width="1.5"/>`;
  [...code].forEach((c, i) => { const x = 18 + i * 26; svg += `<text x="${x}" y="31" font-size="26" font-weight="bold" font-family="Arial,sans-serif" fill="hsl(${rnd() * 360 | 0},60%,30%)" transform="rotate(${(rnd() - .5) * 34 | 0} ${x} 25)">${c}</text>`; });
  return { svg: svg + "</svg>", token: await makeTok(env, { i: crypto.randomUUID(), h: await mac(env, "cap:" + code), e: Date.now() + 6e5 }) }; // 10 minutes to fill the form
}
function checkProfile(body) {
  const name = String(body.name || "").trim().slice(0, 80), mobile = String(body.mobile || "").trim(), gender = String(body.gender || ""), bd = String(body.birthday || "");
  if (name.length < 3) fail(400, "bad_name"); if (!/^01[3-9]\d{8}$/.test(mobile)) fail(400, "bad_mobile");
  if (!["পুরুষ", "মহিলা", "অন্যান্য"].includes(gender)) fail(400, "bad_gender");
  const b = new Date(bd); if (!/^\d{4}-\d{2}-\d{2}$/.test(bd) || isNaN(b) || b > new Date()) fail(400, "bad_birthday");
  const t = new Date(); let age = t.getUTCFullYear() - b.getUTCFullYear(); if (t < Date.UTC(t.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate())) age--;
  if (age > 100) fail(400, "bad_birthday"); if (age < MIN_AGE) fail(400, "underage");
  return { name, mobile, gender, bd, age };
}
async function authApi(req, env, path, m, body) {
  const db = env.DB;
  if (path === "/captcha" && m === "GET") return json(await newCaptcha(env));
  if (path === "/logout") return json({ ok: true }, 200, { "Set-Cookie": setCookie("sid", "", 0) });
  if (path === "/login" && m === "POST") {
    const email = String(body.email || "").trim().toLowerCase(), now = Date.now();
    const fl = await db.prepare("SELECT n,ts FROM login_fails WHERE email=?").bind(email).first();
    if (fl && fl.n >= 8 && now - fl.ts < 9e5) fail(429, "too_many");
    const u = await db.prepare("SELECT * FROM users WHERE email=?").bind(email).first();
    const ok = u ? await checkPw(String(body.password || ""), u.password_hash) : (await hashPw("x"), false);
    if (!ok) {
      await db.prepare("INSERT INTO login_fails(email,n,ts) VALUES(?1,1,?2) ON CONFLICT(email) DO UPDATE SET n=CASE WHEN ?2-ts>900000 THEN 1 ELSE n+1 END, ts=?2").bind(email, now).run();
      await new Promise(r => setTimeout(r, 500)); fail(401, "bad_credentials");
    }
    await db.prepare("DELETE FROM login_fails WHERE email=?").bind(email).run();
    await tidyUp(db);
    return json({ me: pub(u) }, 200, { "Set-Cookie": await startSession(env, u) });
  }
  if (path === "/register" && m === "POST") {
    const tk = await readTok(env, String(body.captchaToken || ""));
    if (!tk || tk.e < Date.now()) fail(400, "bad_captcha");
    await db.prepare("DELETE FROM captcha_used WHERE exp<?").bind(Date.now()).run();
    const used = await db.prepare("INSERT OR IGNORE INTO captcha_used(id,exp) VALUES(?,?)").bind(tk.i, tk.e).run();
    if (!used.meta.changes) fail(400, "bad_captcha"); // each captcha works for ONE attempt only
    const ans = String(body.captcha || "").trim().toUpperCase();
    if (!ans || tk.h !== await mac(env, "cap:" + ans)) fail(400, "bad_captcha");
    const email = String(body.email || "").trim().toLowerCase(), pw = String(body.password || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) fail(400, "bad_email");
    if (!pwOk(pw)) fail(400, "weak_password");
    const p = checkProfile(body), id = crypto.randomUUID(), hash = await hashPw(pw), uniqueId = await newUniqueId(db);
    const sec = secOk(body.secQuestion, body.secAnswer);   // required: needed for password recovery
    let inserted;
    try {
      // The conditional insert keeps mobile unique even when a legacy database
      // has duplicates and therefore cannot have a unique mobile index.
      inserted = await db.prepare(`INSERT INTO users(id,unique_id,email,password_hash,name,mobile,gender,birthday,age,sec_question,sec_answer)
        SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM users WHERE mobile=?)`)
        .bind(id, uniqueId, email, hash, p.name, p.mobile, p.gender, p.bd, p.age, sec.Q, await hashPw(sec.A), p.mobile).run();
    } catch (e) {
      fail(409, (await db.prepare("SELECT 1 FROM users WHERE email=?").bind(email).first()) ? "email_used" : "mobile_used");
    }
    if (!inserted.meta.changes) fail(409, "mobile_used");
    const u = await db.prepare("SELECT * FROM users WHERE id=?").bind(id).first();
    return json({ me: pub(u) }, 200, { "Set-Cookie": await startSession(env, u) });
  }
  // ---- forgot password: 1) show the account's security question -------------------------
  if (path === "/forgot/question" && m === "POST") {
    const email = String(body.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, "bad_email");
    const u = await db.prepare("SELECT id,sec_question FROM users WHERE email=?").bind(email).first();
    if (!u) { await new Promise(r => setTimeout(r, 400)); fail(404, "no_account"); }
    if (!u.sec_question) fail(400, "no_question");
    return json({ question: u.sec_question });
  }
  // ---- forgot password: 2) verify the answer, hand out a short-lived reset ticket --------
  if (path === "/forgot/verify" && m === "POST") {
    const email = String(body.email || "").trim().toLowerCase(), now = Date.now();
    const fl = await db.prepare("SELECT n,ts FROM reset_fails WHERE email=?").bind(email).first();
    if (fl && fl.n >= 5 && now - fl.ts < 9e5) fail(429, "too_many");   // 5 tries / 15 min
    const u = await db.prepare("SELECT * FROM users WHERE email=?").bind(email).first();
    if (!u) { await new Promise(r => setTimeout(r, 400)); fail(404, "no_account"); }
    if (!u.sec_answer) fail(400, "no_question");
    const ok = await checkPw(normAns(body.answer), u.sec_answer);
    if (!ok) {
      await db.prepare("INSERT INTO reset_fails(email,n,ts) VALUES(?1,1,?2) ON CONFLICT(email) DO UPDATE SET n=CASE WHEN ?2-ts>900000 THEN 1 ELSE n+1 END, ts=?2").bind(email, now).run();
      await new Promise(r => setTimeout(r, 500));
      fail(401, "bad_answer");
    }
    await db.prepare("DELETE FROM reset_fails WHERE email=?").bind(email).run();
    // ticket is bound to the current password hash, so it dies once the password changes (single use)
    return json({ ticket: await makeTok(env, { u: u.id, t: "reset", p: u.password_hash.slice(-10), e: Date.now() + 9e5 }) });
  }
  // ---- forgot password: 3) set the new password with that ticket -------------------------
  if (path === "/forgot/reset" && m === "POST") {
    const email = String(body.email || "").trim().toLowerCase();
    const tk = await readTok(env, String(body.ticket || ""));
    if (!tk || tk.t !== "reset" || tk.e < Date.now()) fail(400, "reset_expired");
    const u = await db.prepare("SELECT * FROM users WHERE id=?").bind(tk.u).first();
    if (!u || u.email !== email || u.password_hash.slice(-10) !== tk.p) fail(400, "reset_expired");
    const np = String(body.password || ""); if (!pwOk(np)) fail(400, "weak_password");
    const h = await hashPw(np);
    await db.prepare("UPDATE users SET password_hash=? WHERE id=?").bind(h, u.id).run();
    const fresh = await db.prepare("SELECT * FROM users WHERE id=?").bind(u.id).first();
    // log them straight in (this also invalidates every older session)
    return json({ me: pub(fresh) }, 200, { "Set-Cookie": await startSession(env, fresh) });
  }
  fail(404, "not_found");
}
const pub = u => {
  const premium = isPremium(u);
  return { hasSecQ: !!(u.sec_question && u.sec_answer), secQ: u.sec_question || "", uniqueId: u.unique_id || "", plan: premium ? "premium" : "free", isPremium: premium, premiumExpires: premium ? Number(u.premium_expires) : null, name: u.name, email: u.email, mobile: u.mobile, age: u.age, bkash: u.bkash, balance: u.balance, totalEarned: u.total_earned, totalViews: u.total_views, unclaimed: u.unclaimed_views, banned: !!u.banned, avatar: u.avatar || "", gender: u.gender, birthday: u.birthday, created_at: u.created_at };
};

async function handle(request, env, path) {
  const m = request.method;
  try {
    // diagnostics: tells you exactly which binding/secret is missing (no values leaked)
    if (path === "/ping" && m === "GET") return json({ ok: true, db: !!env.DB, assets: !!env.ASSETS, session: !!env.SESSION_SECRET, adminUser: !!env.ADMIN_USER, adminPass: !!env.ADMIN_PASS });
    if (!env.DB) fail(500, "no_db");
    // uploaded images: public, immutable, cached forever (ids are random UUIDs).
    // Served before the schema bootstrap: images are the heaviest traffic and never
    // need a migration or a write.
    if (path.startsWith("/asset/") && m === "GET") {
      const id = path.slice(7);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) fail(404, "not_found");
      const row = await withRetry(() => env.DB.prepare("SELECT mime,data FROM uploads WHERE id=?").bind(id).first()).catch(() => null);
      if (!row || typeof row.data !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(row.data)) fail(404, "not_found");
      let bytes;
      try { bytes = ub64(row.data); } catch { fail(404, "not_found"); }
      const mime = /^image\/(png|jpeg|jpg|webp|gif)$/.test(row.mime || "") ? row.mime : "image/jpeg";
      return new Response(bytes, { headers: { "Content-Type": mime, "Cache-Control": "public, max-age=31536000, immutable" } });
    }
    await ensureSchema(env.DB);
    if (!env.SESSION_SECRET) fail(500, "no_secret");
    const body = m === "GET" || m === "DELETE" ? {} : await request.json().catch(() => ({}));
    if (path === "/posts" && m === "GET") {
      // 4 reads in ONE round trip, served from the edge cache for 45s. Admin edits and
      // resets purge the cache, so content never stays stale for long.
      return edgeCached(request, "/api/posts", async () => {
        const [p, v, pv, managed] = await dbBatch(env.DB, [
          env.DB.prepare("SELECT id,title,category,image,content,created_at FROM posts ORDER BY rowid DESC"),
          env.DB.prepare("SELECT post_id,views FROM post_views"),
          env.DB.prepare("SELECT post_id,views AS pviews FROM page_views"),
          env.DB.prepare("SELECT 1 AS hit FROM site_settings WHERE key='seeds_loaded'")
        ]);
        return json({
          posts: p.results,
          views: Object.fromEntries(v.results.map(r => [r.post_id, r.views])),
          pageViews: Object.fromEntries(pv.results.map(r => [r.post_id, r.pviews])),
          hideSeed: !!(managed.results && managed.results.length)
        });
      });
    }
    // public hero banners (controlled from the admin panel)
    if (path === "/banners" && m === "GET") {
      return edgeCached(request, "/api/banners", async () => {
        const b = (await withRetry(() => env.DB.prepare("SELECT id,title,subtitle,image,mobile_image,cta_label,cta_target FROM hero_banners WHERE active=1 ORDER BY ord ASC, rowid DESC").all())).results;
        return json({ banners: b });
      });
    }
    // raw page-view counter: counts EVERY open of a content page, no daily limit (separate from earnings)
    if (path === "/view/page" && m === "POST") {
      const id = String(body.postId || "");
      if (!/^seed-([1-9]|10)$/.test(id) && !(await env.DB.prepare("SELECT 1 FROM posts WHERE id=?").bind(id).first())) fail(404, "no_post");
      await env.DB.prepare("INSERT INTO page_views(post_id,views) VALUES(?1,1) ON CONFLICT(post_id) DO UPDATE SET views=views+1").bind(id).run();
      const row = await env.DB.prepare("SELECT views FROM page_views WHERE post_id=?").bind(id).first();
      return json({ ok: true, views: row ? row.views : 0 });
    }
    if (["/captcha", "/register", "/login", "/logout", "/forgot/question", "/forgot/verify", "/forgot/reset"].includes(path)) return await authApi(request, env, path, m, body);
    if (path.startsWith("/admin")) return await adminApi(request, env, path, m, body, new URL(request.url));
    return await userApi(request, env, path, m, body);
  } catch (e) {
    if (e instanceof HttpErr) return json({ error: e.message }, e.s);
    console.error(e); return json({ error: "server_error" }, 500);
  }
}

async function userApi(req, env, path, m, body) {
  const db = env.DB, me = await sessUser(req, env);
  if (me) await expirePremium(db); // throttled sweep (cosmetic only — isPremium() is authoritative)
  if (path === "/me") return json({ me: me ? pub(me) : null });
  if (!me) fail(401, "login_required");
  const f = { uid: me.id, email: me.email }, getMe = async () => { await expirePremium(db); return db.prepare("SELECT * FROM users WHERE id=?").bind(me.id).first(); };
    if (path === "/password" && m === "POST") {
    if (!(await checkPw(String(body.old || ""), me.password_hash))) fail(400, "wrong_password");
    const np = String(body.new || ""); if (!pwOk(np)) fail(400, "weak_password");
    const h = await hashPw(np); await db.prepare("UPDATE users SET password_hash=? WHERE id=?").bind(h, me.id).run();
    return json({ ok: true }, 200, { "Set-Cookie": await startSession(env, { id: me.id, password_hash: h }) });
  }
  if (path === "/security-question" && m === "POST") {
    // current password required: otherwise a stolen session could plant a question and
    // then reset the password through the public "forgot password" flow
    if (!(await checkPw(String(body.password || ""), me.password_hash))) fail(400, "wrong_password");
    const sec = secOk(body.question, body.answer);
    await db.prepare("UPDATE users SET sec_question=?, sec_answer=? WHERE id=?").bind(sec.Q, await hashPw(sec.A), me.id).run();
    return json({ me: pub(await getMe()) });
  }
  if (path === "/avatar" && m === "POST") {
    const a = String(body.avatar || "");
    if (a && !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(a)) fail(400, "bad_image");
    if (a && a.length > 1500000) fail(400, "image_too_big");
    await db.prepare("UPDATE users SET avatar=? WHERE id=?").bind(a, f.uid).run();
    return json({ me: pub(await getMe()) });
  }
  if (path === "/subscription" && m === "GET") {
    const rows = await db.prepare("SELECT id,amount,duration_days,bkash_number,transaction_id,status,created_at,reviewed_at FROM subscriptions WHERE uid=? ORDER BY rowid DESC LIMIT 20").bind(f.uid).all();
    return json({ rows: rows.results });
  }
  if (path === "/subscription" && m === "POST") {
    const trx = String(body.transactionId || body.transaction_id || "").trim().toUpperCase();
    const number = String(body.bkashNumber || body.bkash_number || body.number || "").trim();
    const amount = Number(body.amount);
    if (!/^[A-Z0-9_-]{3,100}$/.test(trx)) fail(400, "bad_transaction");
    if (!/^01\d{9}$/.test(number)) fail(400, "bad_bkash");
    if (!Number.isFinite(amount) || amount !== PREMIUM_PRICE) fail(400, "bad_subscription_amount");
    if (me.banned) fail(403, "banned");
    if (await db.prepare("SELECT 1 FROM subscriptions WHERE uid=? AND status='Pending'").bind(f.uid).first()) fail(409, "subscription_pending");
    if (await db.prepare("SELECT 1 FROM subscriptions WHERE transaction_id=?").bind(trx).first()) fail(409, "transaction_used");
    const id = crypto.randomUUID();
    let inserted;
    try {
      inserted = await db.prepare(`INSERT INTO subscriptions(id,uid,email,unique_id,amount,duration_days,bkash_number,transaction_id)
        SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM subscriptions WHERE uid=? AND status='Pending')`)
        .bind(id, f.uid, me.email, me.unique_id || "", PREMIUM_PRICE * 100, PREMIUM_DAYS, number, trx, f.uid).run();
    } catch (e) {
      if (String(e.message || e).includes("UNIQUE constraint failed")) {
        if (await db.prepare("SELECT 1 FROM subscriptions WHERE transaction_id=?").bind(trx).first()) fail(409, "transaction_used");
        fail(409, "subscription_pending");
      }
      throw e;
    }
    if (!inserted.meta.changes) fail(409, "subscription_pending");
    const subscription = await db.prepare("SELECT id,amount,duration_days,bkash_number,transaction_id,status,created_at,reviewed_at FROM subscriptions WHERE id=?").bind(id).first();
    return json({ subscription, me: pub(await getMe()) }, 201);
  }
  if (path === "/view/start" && m === "POST") {
    if (me.banned) fail(403, "banned");
    const postId = String(body.postId || "");
    if (!/^seed-([1-9]|10)$/.test(postId) && !(await db.prepare("SELECT 1 FROM posts WHERE id=?").bind(postId).first())) fail(404, "no_post");
    const id = crypto.randomUUID(), started = Date.now(), expires = started + 36e5;
    await tidyUp(db);
    await db.prepare("INSERT INTO view_tickets(id,uid,post_id,expires) VALUES(?,?,?,?)").bind(id, f.uid, postId, expires).run();
    return json({ ticket: await makeTok(env, { u: f.uid, p: postId, t: started, i: id, e: expires }), seconds: READ_MS / 1000 });
  }
  if (path === "/view/claim" && m === "POST") {
    const tk = await readTok(env, String(body.ticket || ""));
    if (!tk || tk.u !== f.uid || !tk.i || !Number.isFinite(tk.t)) fail(400, "bad_ticket");
    const el = Date.now() - tk.t; if (el < READ_MS - 300) fail(400, "too_fast"); if (el > 36e5 || (tk.e && tk.e < Date.now())) fail(400, "expired");
    if (me.banned) fail(403, "banned");
    if (!/^seed-([1-9]|10)$/.test(tk.p) && !(await db.prepare("SELECT 1 FROM posts WHERE id=?").bind(tk.p).first())) fail(404, "no_post");
    const ticket = await db.prepare("SELECT id,post_id,expires,used FROM view_tickets WHERE id=? AND uid=?").bind(tk.i, f.uid).first();
    if (!ticket || ticket.post_id !== tk.p || ticket.expires < Date.now()) fail(400, "bad_ticket");
    // A replay is not a new reading session. Keep the original free-plan response.
    if (ticket.used) return json({ counted: false, me: pub(await getMe()) });
    const used = await db.prepare("UPDATE view_tickets SET used=1 WHERE id=? AND used=0").bind(tk.i).run();
    if (!used.meta.changes) return json({ counted: false, me: pub(await getMe()) });
    const premium = isPremium(me), day = today();
    const ins = await db.prepare("INSERT OR IGNORE INTO daily_views(uid,day,post_id) VALUES(?,?,?)").bind(f.uid, day, tk.p).run();
    // Free: one earning view per content per day. Premium: every valid reading session counts.
    if (!premium && !ins.meta.changes) return json({ counted: false, me: pub(await getMe()) });
    if (premium && !ins.meta.changes) await db.prepare("INSERT INTO premium_views(id,uid,day,post_id) VALUES(?,?,?,?)").bind(tk.i, f.uid, day, tk.p).run();
    await db.batch([
      db.prepare("UPDATE users SET balance=balance+CASE WHEN unclaimed_views+1>=?1 THEN ?2 ELSE 0 END, total_earned=total_earned+CASE WHEN unclaimed_views+1>=?1 THEN ?2 ELSE 0 END, unclaimed_views=(unclaimed_views+1)%?1, total_views=total_views+1 WHERE id=?3").bind(BATCH, RATE, f.uid),
      db.prepare("INSERT INTO post_views(post_id,views) VALUES(?,1) ON CONFLICT(post_id) DO UPDATE SET views=views+1").bind(tk.p)]);
    return json({ counted: true, me: pub(await getMe()) });
  }
  if (path === "/bkash" && m === "POST") {
    const n = String(body.number || "").trim(); if (!/^01\d{9}$/.test(n)) fail(400, "bad_bkash");
    await db.prepare("UPDATE users SET bkash=? WHERE id=?").bind(n, f.uid).run(); return json({ me: pub(await getMe()) });
  }
  if (path === "/withdraw" && m === "POST") {
    const premium = isPremium(me), amt = Math.round(Number(body.amount) * 100);
    // Keep the original free-plan validation response; premium only removes the minimum.
    if (!Number.isFinite(amt)) fail(400, premium ? "bad_amount" : "min_amount");
    if (!premium && amt < MIN_WD) fail(400, "min_amount");
    if (premium && (!Number.isSafeInteger(amt) || amt <= 0)) fail(400, "bad_amount");
    if (me.banned) fail(403, "banned"); if (!/^01\d{9}$/.test(me.bkash || "")) fail(400, "no_bkash");
    const r = await db.batch([
      db.prepare("UPDATE users SET balance=balance-?1 WHERE id=?2 AND balance>=?1 AND banned=0").bind(amt, f.uid),
      db.prepare("INSERT INTO withdrawals(id,uid,email,amount,bkash) SELECT ?1,?2,?3,?4,?5 WHERE (SELECT changes())>0").bind(crypto.randomUUID(), f.uid, me.email, amt, me.bkash)]);
    if (!r[0].meta.changes) fail(400, "low_balance");
    if (!r[1].meta.changes) { await db.prepare("UPDATE users SET balance=balance+? WHERE id=?").bind(amt, f.uid).run(); fail(500, "server_error"); }
    return json({ me: pub(await getMe()) });
  }
  if (path === "/stats") {
    const from = new Date(Date.now() + 6 * 36e5 - 29 * 864e5).toISOString().slice(0, 10);
    const [daily, repeats] = await Promise.all([
      db.prepare("SELECT day, COUNT(*) AS v FROM daily_views WHERE uid=? AND day>=? GROUP BY day").bind(f.uid, from).all(),
      db.prepare("SELECT day, COUNT(*) AS v FROM premium_views WHERE uid=? AND day>=? GROUP BY day").bind(f.uid, from).all()
    ]);
    const counts = new Map();
    for (const r of [...daily.results, ...repeats.results]) counts.set(r.day, (counts.get(r.day) || 0) + r.v);
    return json({ days: [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, v]) => ({ day, v })) });
  }
  if (path === "/withdrawals") return json({ rows: (await db.prepare("SELECT amount,bkash,status,created_at FROM withdrawals WHERE uid=? ORDER BY rowid DESC LIMIT 50").bind(f.uid).all()).results });
  fail(404, "not_found");
}

async function adminApi(req, env, path, m, body, url) {
  const db = env.DB, cookie = (n, v, age) => `${n}=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
  if (path === "/admin/login" && m === "POST") {
    if (!env.ADMIN_USER || !env.ADMIN_PASS) fail(500, "no_admin");
    const u = await same(String(body.username || "").trim(), String(env.ADMIN_USER || "").trim()), p = await same(String(body.password || "").trim(), String(env.ADMIN_PASS || "").trim());
    if (!(u && p)) { await new Promise(r => setTimeout(r, 800)); fail(401, "invalid"); }
    return json({ ok: true }, 200, { "Set-Cookie": cookie("adm", await makeTok(env, { e: Date.now() + 432e5 }), 43200) });
  }
  if (path === "/admin/logout") return json({ ok: true }, 200, { "Set-Cookie": cookie("adm", "", 0) });
  const ck = (req.headers.get("Cookie") || "").match(/(?:^|; )adm=([^;]+)/), s = await readTok(env, ck && ck[1]);
  if (!s || s.e < Date.now()) fail(401, "admin_required");

  if (path === "/admin/data") {
    await expirePremium(db);
    const q = async sql => (await db.prepare(sql).all()).results;
    return json({
      users: await q("SELECT id,unique_id,email,name,mobile,age,bkash,balance,total_views,banned,sec_question,plan,premium_expires FROM users ORDER BY rowid DESC"),
      subscriptions: await q("SELECT s.id,s.uid,s.email,s.amount,s.duration_days,s.bkash_number,s.transaction_id,s.status,s.created_at,s.reviewed_at,u.name AS user_name,u.mobile AS user_mobile,COALESCE(NULLIF(s.unique_id,''),u.unique_id) AS unique_id FROM subscriptions s LEFT JOIN users u ON u.id=s.uid ORDER BY s.rowid DESC LIMIT 300"),
      posts: await q("SELECT p.id,p.title,p.category,p.image,p.content,COALESCE(v.views,0) AS views FROM posts p LEFT JOIN post_views v ON v.post_id=p.id ORDER BY p.rowid DESC"),
      withdrawals: await q("SELECT id,email,bkash,amount,status,created_at FROM withdrawals ORDER BY rowid DESC LIMIT 300"),
      banners: await q("SELECT id,title,subtitle,image,mobile_image,cta_label,cta_target,active,ord FROM hero_banners ORDER BY ord ASC, rowid DESC"),
      totalViews: (await db.prepare("SELECT COALESCE(SUM(views),0) AS t FROM post_views").first()).t
    });
  }
  // Factory-reset tools (admin only — the `adm` guard above has already passed).
  // Admin login itself is env-based (ADMIN_USER/ADMIN_PASS) and never stored in D1,
  // so wiping every table here can never lock the admin out.
  const wipe = async tables => {
    let removed = 0;
    for (const t of tables) { const r = await db.prepare(`DELETE FROM ${t}`).run(); removed += (r.meta && r.meta.changes) || 0; }
    return removed;
  };
  if (path === "/admin/reset-users" && m === "POST") {
    // Every profile/account plus the data tied to users. Content, banners and
    // uploaded images stay. Existing session cookies stop working immediately
    // because sessUser() can no longer find the deleted user row.
    const removed = await wipe(["users", "daily_views", "premium_views", "view_tickets", "withdrawals", "subscriptions", "login_fails", "reset_fails"]);
    return json({ ok: true, removed });
  }
  if (path === "/admin/reset-all" && m === "POST") {
    // Complete fresh start: accounts, content, banners, uploads, view counters
    // and settings. Clearing site_settings also clears the seeds_loaded flag,
    // so the built-in sample posts show again exactly like a brand-new site.
    await wipe(["users", "daily_views", "premium_views", "view_tickets", "withdrawals", "subscriptions", "login_fails", "reset_fails",
      "posts", "post_views", "page_views", "hero_banners", "uploads", "captcha_used"]);
    // NOTE: site_settings is kept so the schema_version flag survives a factory reset
    // (wipe the flag and every cold start would re-run the whole migration again).
    await db.prepare("DELETE FROM site_settings WHERE key='seeds_loaded'").run();
    await purgeEdgeCache(req, ["/api/posts", "/api/banners"]);
    return json({ ok: true });
  }
  // store an uploaded image in D1, return its serving URL (used by the admin upload buttons)
  if (path === "/admin/upload" && m === "POST") {
    const d = String(body.data || ""), mt = d.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!mt) fail(400, "bad_image");
    if (mt[2].length > 1400000) fail(400, "image_too_big"); // ~1 MB binary, under the 2 MB D1 row limit
    const id = crypto.randomUUID();
    await db.prepare("INSERT INTO uploads(id,mime,data) VALUES(?,?,?)").bind(id, mt[1] === "image/jpg" ? "image/jpeg" : mt[1], mt[2]).run();
    return json({ url: "/api/asset/" + id });
  }
  if (path === "/admin/post" && m === "POST") {
    const t = String(body.title || "").trim(), c = String(body.category || "").trim(), ct = String(body.content || "").trim(), im = String(body.image || "").trim();
    if (!t || !c || !ct) fail(400, "missing"); if (im && !/^(https?:\/\/|\/api\/asset\/|data:image\/)/.test(im)) fail(400, "bad_image");
    if (body.id) await db.prepare("UPDATE posts SET title=?,category=?,image=?,content=? WHERE id=?").bind(t, c, im, ct, String(body.id)).run();
    else await db.prepare("INSERT INTO posts(id,title,category,image,content) VALUES(?,?,?,?,?)").bind(crypto.randomUUID(), t, c, im, ct).run();
    await markContentManaged(db);
    await purgeEdgeCache(req, ["/api/posts"]);
    return json({ ok: true });
  }
  if (path === "/admin/post" && m === "DELETE") {
    await db.prepare("DELETE FROM posts WHERE id=?").bind(url.searchParams.get("id") || "").run();
    await markContentManaged(db);
    await purgeEdgeCache(req, ["/api/posts"]);
    return json({ ok: true });
  }
  if (path === "/admin/banner" && m === "POST") {
    // banners are image-only now (no headline), so the title column is left empty
    const t = String(body.title || "").trim(), sub = String(body.subtitle || "").trim(), im = String(body.image || "").trim(), mim = String(body.mobile_image || "").trim(), cta = String(body.cta_label || "").trim(), tgt = String(body.cta_target || "").trim();
    const okImg = u => !u || /^(https?:\/\/|\/api\/asset\/|data:image\/)/.test(u);
    if (!okImg(im) || !okImg(mim)) fail(400, "bad_image");
    // Default to visible (like the schema and the admin checkbox): omitting `active`
    // must never silently create a banner that /api/banners then filters out.
    const ord = parseInt(body.ord, 10) || 0, active = body.active === undefined || body.active === null ? 1 : (body.active ? 1 : 0);
    if (body.id) await db.prepare("UPDATE hero_banners SET title=?,subtitle=?,image=?,mobile_image=?,cta_label=?,cta_target=?,active=?,ord=? WHERE id=?").bind(t, sub, im, mim, cta, tgt, active, ord, String(body.id)).run();
    else await db.prepare("INSERT INTO hero_banners(id,title,subtitle,image,mobile_image,cta_label,cta_target,active,ord) VALUES(?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(), t, sub, im, mim, cta, tgt, active, ord).run();
    await purgeEdgeCache(req, ["/api/banners"]);
    return json({ ok: true });
  }
  if (path === "/admin/banner" && m === "DELETE") { await db.prepare("DELETE FROM hero_banners WHERE id=?").bind(url.searchParams.get("id") || "").run(); await purgeEdgeCache(req, ["/api/banners"]); return json({ ok: true }); }
  if (path === "/admin/seed" && m === "POST") {
    let n = 0;
    for (const p of (Array.isArray(body.posts) ? body.posts : []).slice(0, 20)) {
      if (await db.prepare("SELECT 1 FROM posts WHERE title=?").bind(p.title).first()) continue;
      await db.prepare("INSERT INTO posts(id,title,category,image,content) VALUES(?,?,?,?,?)").bind(crypto.randomUUID(), String(p.title), String(p.category), "", String(p.content)).run(); n++;
    }
    await markContentManaged(db);
    await purgeEdgeCache(req, ["/api/posts"]);
    return json({ added: n });
  }
  if (path === "/admin/subscription" && m === "POST") {
    const id = String(body.id || "");
    const sub = await db.prepare("SELECT * FROM subscriptions WHERE id=?").bind(id).first();
    if (!sub || sub.status !== "Pending") fail(400, "subscription_not_pending");
    if (body.action === "approve") {
      const u = await db.prepare("SELECT * FROM users WHERE id=?").bind(sub.uid).first();
      if (!u) fail(404, "no_account");
      const now = Date.now();
      // Change the plan and review status together. The expiry expression reads the
      // current row at execution time so concurrent renewals cannot both reuse an old base.
      const reviewed = new Date(now).toISOString();
      const review = await db.batch([
        db.prepare("UPDATE subscriptions SET status='Approved',reviewed_at=? WHERE id=? AND status='Pending' AND EXISTS (SELECT 1 FROM users WHERE id=?)").bind(reviewed, id, sub.uid),
        db.prepare(`UPDATE users SET plan='premium',premium_expires=CASE
          WHEN plan='premium' AND premium_expires>? THEN premium_expires+?
          ELSE ?+? END WHERE id=? AND (SELECT changes())>0`)
          .bind(now, PREMIUM_MS, now, PREMIUM_MS, sub.uid)
      ]);
      if (!review[0].meta.changes || !review[1].meta.changes) fail(400, "subscription_not_pending");
      const fresh = await db.prepare("SELECT premium_expires FROM users WHERE id=?").bind(sub.uid).first();
      return json({ ok: true, premiumExpires: fresh.premium_expires });
    }
    if (body.action === "reject") {
      const r = await db.prepare("UPDATE subscriptions SET status='Rejected',reviewed_at=? WHERE id=? AND status='Pending'").bind(new Date().toISOString(), id).run();
      if (!r.meta.changes) fail(400, "subscription_not_pending");
      return json({ ok: true });
    }
    fail(400, "bad_action");
  }
  if (path === "/admin/withdraw" && m === "POST") {
    const id = String(body.id || "");
    if (body.action === "approve") await db.prepare("UPDATE withdrawals SET status='Approved' WHERE id=? AND status='Pending'").bind(id).run();
    else if (body.action === "reject") {
      const r = await db.prepare("UPDATE withdrawals SET status='Rejected' WHERE id=?1 AND status='Pending'").bind(id).run();
      if (r.meta.changes) await db.prepare("UPDATE users SET balance=balance+(SELECT amount FROM withdrawals WHERE id=?1) WHERE id=(SELECT uid FROM withdrawals WHERE id=?1)").bind(id).run();
    } else fail(400, "bad_action");
    return json({ ok: true });
  }
  if (path === "/admin/user" && m === "POST") {
    const id = String(body.id || "");
    if (body.balance !== undefined) { const b = Math.round(Number(body.balance) * 100); if (!Number.isFinite(b) || b < 0) fail(400, "bad_amount"); await db.prepare("UPDATE users SET balance=? WHERE id=?").bind(b, id).run(); }
    if (body.password !== undefined) { const np = String(body.password); if (!pwOk(np)) fail(400, "weak_password"); await db.prepare("UPDATE users SET password_hash=? WHERE id=?").bind(await hashPw(np), id).run(); }
    if (body.banned !== undefined) await db.prepare("UPDATE users SET banned=? WHERE id=?").bind(body.banned ? 1 : 0, id).run();
    if (body.plan !== undefined) {
      const target = await db.prepare("SELECT * FROM users WHERE id=?").bind(id).first();
      if (!target) fail(404, "no_account");
      if (body.plan === "free") await db.prepare("UPDATE users SET plan='free',premium_expires=NULL WHERE id=?").bind(id).run();
      else if (body.plan === "premium") {
        const now = Date.now();
        await db.prepare(`UPDATE users SET plan='premium',premium_expires=CASE
          WHEN plan='premium' AND premium_expires>? THEN premium_expires+?
          ELSE ?+? END WHERE id=?`).bind(now, PREMIUM_MS, now, PREMIUM_MS, id).run();
      } else fail(400, "bad_plan");
    }
    return json({ ok: true });
  }
  fail(404, "not_found");
}

export default {
  async fetch(request, env) {
    const u = new URL(request.url);
    if (u.pathname === "/api" || u.pathname.startsWith("/api/")) return handle(request, env, u.pathname.slice(4) || "/");
    return env.ASSETS.fetch(request);
  }
};
