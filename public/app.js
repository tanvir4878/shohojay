import { MIN_AGE, BATCH_VIEWS, MIN_WITHDRAW, PREMIUM_PRICE, PREMIUM_DAYS, CONTACT_EMAIL, SOCIAL, RATE_HINT_MIN, RATE_HINT_MAX } from "./site-config.js";
import { SEED, art } from "./seed.js";
import { CATS, catEn, catBn, SECQ, t } from "./i18n.js";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* Earning wording: the site never states a fixed payout. A batch of BATCH_VIEWS valid
   views is shown as an approximate range (RATE_HINT_MIN–RATE_HINT_MAX taka), so the real
   rate stays private while readers still get a rough idea. All amounts below are display
   only — the server alone decides what is credited. */
const RATE_LO = Math.round(RATE_HINT_MIN * 100), RATE_HI = Math.round(RATE_HINT_MAX * 100); // paisa
const rangeTk = (lo, hi) => "৳ " + num(money(lo)) + "–" + num(money(hi));
const batchRange = () => rangeTk(RATE_LO, RATE_HI);
const approxEarn = views => rangeTk(Math.round(views * RATE_LO / BATCH_VIEWS), Math.round(views * RATE_HI / BATCH_VIEWS));
const bdDay = (d = new Date()) => new Date(d.getTime() + 6 * 36e5).toISOString().slice(0, 10);
const money = p => ((p || 0) / 100).toFixed(2);
// Bangla digits (০১২৩...) everywhere in Bangla mode, in the normal Bangla font — easy to read
const bnNum = v => String(v).replace(/[0-9]/g, d => "০১২৩৪৫৬৭৮৯"[+d]);
const num = v => (lang === "bn" ? bnNum(v) : String(v));
const tk = p => "৳ " + num(money(p));
const thumb = p => p.image || art(p.category);
// Every post image falls back to category artwork; a broken hero slide simply hides
// itself so the purple banner background shows instead of a broken-image icon.
function bindImages(root) {
  root.querySelectorAll("img[data-fb]").forEach(i => i.onerror = () => { i.onerror = null; i.src = art(i.dataset.fb); });
  root.querySelectorAll("img.simg").forEach(i => i.onerror = () => { i.onerror = null; i.style.display = "none"; });
}
// A corrupt/legacy avatar data URL must not show a broken-image icon in the circle:
// swap it for the initial-letter avatar.
function bindAvatar(root, name) {
  root.querySelectorAll("img.avatar, img.d-av").forEach(i => i.onerror = () => {
    i.onerror = null;
    const s = document.createElement("span");
    s.className = i.className + " letter";
    s.textContent = (name || "?").trim()[0] || "?";
    i.replaceWith(s);
  });
}
const mailIcon = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4.5 7 7.5 6 7.5-6"/></svg>`;
const phoneIcon = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.13.96.36 1.9.7 2.8a2 2 0 0 1-.45 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.45c.9.34 1.84.57 2.8.7A2 2 0 0 1 22 16.9z"/></svg>`;
const calIcon = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M8 2.5v4M16 2.5v4M3 9.5h18"/></svg>`;
const eyeIcon = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 12S5 5 12 5s10.5 7 10.5 7-3.5 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/></svg>`;
const PER_HOME = 10, PER_CAT = 20;

let user = null, profile = null, posts = [], views = {}, pageViews = {}, banners = [];
let lang = (document.documentElement.getAttribute("lang") || localStorage.getItem("sh_lang") || "bn");
let theme = localStorage.getItem("sh_theme") || (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
let timer = null, openId = 0, capToken = "", chart = null, carouselTimer = null, premiumTimer = null, homeRandom = [], booted = false;
let forgotEmail = "", forgotTicket = "";
const viewState = { homePage: 0, catName: "all", catPage: 0 };

const sleepMs = ms => new Promise(r => setTimeout(r, ms));
// One network attempt with a hard timeout, so a stalled request can never leave the UI
// spinning forever (mobile networks drop requests silently all the time).
async function apiOnce(path, o) {
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const t = ctl ? setTimeout(() => { try { ctl.abort(); } catch { } }, o.timeout || 20000) : null;
  try {
    const r = await fetch("/api" + path, { method: o.method || "GET", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: o.body ? JSON.stringify(o.body) : undefined, signal: ctl ? ctl.signal : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || "error"), { code: j.error || "error", status: r.status });
    return j;
  } catch (e) {
    // network failure / timeout / offline: mark it so the caller can decide to retry
    if (!e.status) throw Object.assign(new Error("network_error"), { code: "network_error", status: 0 });
    throw e;
  } finally { if (t) clearTimeout(t); }
}
// Safe reads are retried twice with a short backoff. Writes are never repeated, so a
// retry can never submit a withdrawal or a purchase twice.
async function api(path, o = {}) {
  const safe = !o.method || o.method === "GET";
  const tries = o.retries ?? (safe ? 3 : 1);
  let last;
  for (let i = 0; i < tries; i++) {
    try { return await apiOnce(path, o); }
    catch (e) {
      last = e;
      const transient = !e.status || e.status === 429 || e.status >= 500;
      if (i === tries - 1 || !transient) throw e;
      await sleepMs(300 * (i + 1));
    }
  }
  throw last;
}
function toast(t, k = "ok") { const d = document.createElement("div"); d.className = "toast " + k; d.textContent = t; $("toasts").append(d); setTimeout(() => d.remove(), 3600); }
const T = k => t(k, lang);
const cEn = c => (lang === "en" ? catEn(c) : c);
const crownIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 7 4 4 5-7 5 7 4-4-2 11H5L3 7Z"/><path d="M5 21h14"/></svg>`;
const freeIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>`;
const planBadge = p => `<span class="plan-badge ${p.isPremium ? "premium" : "free"}">${p.isPremium ? crownIcon : freeIcon}<span>${esc(T(p.isPremium ? "premium" : "free"))}</span></span>`;
const premiumDate = p => p.premiumExpires ? num(bdDay(new Date(p.premiumExpires))) : "-";
const premiumPriceText = () => { const duration = lang === "bn" ? "১ বছর" : `${PREMIUM_DAYS / 365} year`; return `${tk(PREMIUM_PRICE * 100)} · ${duration}`; };
const statusText = s => T(`status${s}`);

/* ---------------- theme & language ---------------- */
function applyTheme() {
  document.documentElement.setAttribute("data-theme", theme === "dark" ? "dark" : "light");
  /* keep the browser/status-bar chrome colour in sync with the active theme */
  const meta = document.querySelector('meta[name="theme-color"]');
  const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  if (meta && bg) meta.setAttribute("content", bg);
  $("themeBtn").innerHTML = theme === "dark"
    ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>'
    : '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A8 8 0 1 1 11.2 3a6.2 6.2 0 0 0 9.8 9.8z"/></svg>';
}
function applyLang() {
  document.documentElement.setAttribute("lang", lang === "en" ? "en" : "bn");
  document.querySelectorAll("[data-i18n]").forEach(el => { if (!el.dataset.dyn) el.textContent = T(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-ph]").forEach(el => { el.placeholder = T(el.dataset.i18nPh); });
  document.querySelectorAll("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", T(el.dataset.i18nAria)); });
  updateLangSwitch();
  fillSecQSelect("rSecQSel");
  fillSecQSelect("sqSel");
  refreshUI();
  if (booted) router(true); // re-render the current page so dynamic text/digits switch language too
}
function updateLangSwitch() { document.querySelectorAll(".langswitch .ls").forEach(b => b.classList.toggle("on", b.dataset.lang === lang)); }

/* ---------------- security question (password recovery) ---------------- */
// option values are indexes into SECQ (plus "__own"), so switching the language re-labels
// the list without losing what the visitor picked
function fillSecQSelect(selId, preset) {
  const sel = $(selId); if (!sel) return;
  const idx = preset ? SECQ.findIndex(q => q.bn === preset || q.en === preset) : -1;
  const prev = sel.value || (idx >= 0 ? String(idx) : "");
  sel.innerHTML = SECQ.map((q, i) => `<option value="${i}">${esc(lang === "en" ? q.en : q.bn)}</option>`).join("")
    + `<option value="__own">${esc(T("secQOwn"))}</option>`;
  sel.value = [...sel.options].some(o => o.value === prev) ? prev : "0";
}
function secQValue(selId, ownId) {
  const sel = $(selId); if (!sel) return "";
  if (sel.value === "__own") { const own = $(ownId); return own ? own.value.trim() : ""; }
  const q = SECQ[+sel.value]; return q ? (lang === "en" ? q.en : q.bn) : "";
}
function bindSecQToggle(selId, ownId) {
  const sel = $(selId), own = $(ownId); if (!sel || !own) return;
  const upd = () => own.classList.toggle("hide", sel.value !== "__own");
  sel.addEventListener("change", upd); upd();
}
$("themeBtn").onclick = () => { theme = theme === "dark" ? "light" : "dark"; localStorage.setItem("sh_theme", theme); applyTheme(); };
document.querySelectorAll(".langswitch .ls").forEach(b => b.onclick = () => { lang = b.dataset.lang; localStorage.setItem("sh_lang", lang); applyLang(); });

/* ---------------- drawer (mobile, slides from right) ---------------- */
const navEl = $("nav"), burgerEl = $("burger"), bbMenuEl = $("bbMenu"), scrimEl = $("drawerBg");
const navOpen = () => navEl.classList.contains("open");
const MQ_MOBILE = window.matchMedia("(max-width:860px)");
function setMenuTab(on) {
  if (!bbMenuEl) return;
  bbMenuEl.classList.toggle("on", on);
  bbMenuEl.setAttribute("aria-expanded", on ? "true" : "false");
}
function openNav() {
  if (!MQ_MOBILE.matches) return;                 // desktop keeps the inline nav
  navEl.classList.add("open");
  scrimEl.classList.add("show");
  burgerEl.setAttribute("aria-expanded", "true");
  document.documentElement.classList.add("nav-open");
  document.body.classList.add("nav-open");
  setMenuTab(true);
  if ($("navClose")) $("navClose").focus({ preventScroll: true });
}
function closeNav(restoreFocus) {
  const wasOpen = navOpen();
  navEl.classList.remove("open");
  scrimEl.classList.remove("show");
  burgerEl.setAttribute("aria-expanded", "false");
  document.documentElement.classList.remove("nav-open");
  document.body.classList.remove("nav-open");
  setMenuTab(false);
  if (wasOpen && restoreFocus && MQ_MOBILE.matches) burgerEl.focus({ preventScroll: true });
}
burgerEl.onclick = () => (navOpen() ? closeNav(true) : openNav());
scrimEl.onclick = () => closeNav(true);
$("navClose").onclick = () => closeNav(true);
document.querySelectorAll("nav.nav > a[href]").forEach(a => a.onclick = () => closeNav());
bbMenuEl && (bbMenuEl.onclick = () => (navOpen() ? closeNav(true) : openNav()));
document.addEventListener("keydown", e => { if (e.key === "Escape" && navOpen()) closeNav(true); });
// leaving mobile width while the drawer is open used to leave the page scroll locked
const onBreakpoint = () => { if (!MQ_MOBILE.matches) closeNav(); };
MQ_MOBILE.addEventListener ? MQ_MOBILE.addEventListener("change", onBreakpoint) : MQ_MOBILE.addListener(onBreakpoint);
window.addEventListener("orientationchange", () => setTimeout(() => { if (!MQ_MOBILE.matches) closeNav(); }, 120));

/* ---------------- modals ---------------- */
const show = id => $(id).classList.add("show"), hide = id => $(id).classList.remove("show");
document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => { b.closest(".modal").classList.remove("show"); stopTimer(); });
document.querySelectorAll(".modal").forEach(m => m.addEventListener("mousedown", e => { if (e.target === m) { m.classList.remove("show"); stopTimer(); } }));

/* ---------------- links & router ---------------- */
document.addEventListener("click", e => {
  const wallet = e.target.closest('#bottomBar [data-bb="dash"]');
  if (wallet && !user) { e.preventDefault(); openAuth("login"); return; }   // wallet needs an account
  // re-tapping the bottom-bar tab you are already on should scroll back to the top
  const bb = e.target.closest("#bottomBar a[data-link]");
  if (bb && bb.getAttribute("href") === (location.hash || "#/")) { e.preventDefault(); closeNav(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  const a = e.target.closest("[data-link]");
  if (a) {
    // Links inside the login/sign-up dialog (terms, privacy) must close the modal
    // so the visitor actually sees the page they tapped.
    const modal = a.closest(".modal");
    if (modal) { modal.classList.remove("show"); stopTimer(); }
    closeNav();
  }
});
window.addEventListener("hashchange", () => router());
$("yr").textContent = new Date().getFullYear();
$("soc").innerHTML = Object.entries(SOCIAL).map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${n}</a>`).join("");

function router(silent = false) {
  clearInterval(carouselTimer);
  const raw = location.hash.replace(/^#\/?/, "");
  const parts = raw.split("/").filter(Boolean);
  const sec = parts[0] || "home";
  const param = decodeURIComponent(parts.slice(1).join("/"));
  if (sec === "cat") {
    if (param !== viewState.catName) { viewState.catName = param || "all"; viewState.catPage = 0; }
    renderCategory();
  } else if (sec === "post") renderPost(param, !silent);
  else if (sec === "info") renderInfo(param);
  else if (sec === "how") renderHow();
  else if (sec === "dash") renderDash();
  else if (sec === "profile") renderProfile();
  else renderHome();
  highlightNav();
  if (!silent) window.scrollTo(0, 0);
}
function highlightNav() {
  const h = location.hash || "#/";
  document.querySelectorAll("nav.nav > a[href]").forEach(a => a.classList.toggle("active", a.getAttribute("href") === h));
  const bb = $("bottomBar");
  if (bb) {
    const on = (k, yes) => bb.querySelectorAll(`[data-bb="${k}"]`).forEach(el => el.classList.toggle("on", yes));
    on("home", h === "#/" || h === "" || h === "#");
    on("content", h.startsWith("#/cat") || h.startsWith("#/post") || h.startsWith("#/info") || h.startsWith("#/how"));
    on("dash", h.startsWith("#/dash") || h.startsWith("#/profile"));
  }
}

/* ---------------- auth UI ---------------- */
const SRV = { bad_name: "পুরো নাম লিখুন।", bad_mobile: "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।", bad_gender: "লিঙ্গ বাছাই করুন।", bad_birthday: "সঠিক জন্ম তারিখ দিন।", underage: `নিবন্ধনের জন্য বয়স কমপক্ষে ${MIN_AGE} বছর হতে হবে।`, mobile_used: "এই মোবাইল নম্বর দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে।", email_used: "এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে।", bad_email: "ইমেইল সঠিক নয়।", weak_password: "পাসওয়ার্ড ৮-৭২ অক্ষরের হতে হবে এবং অক্ষর ও সংখ্যা দুটোই থাকতে হবে।", bad_captcha: "ক্যাপচা ভুল হয়েছে, নতুন কোড দেখে আবার লিখুন।", bad_credentials: "ইমেইল বা পাসওয়ার্ড ভুল।", too_many: "অনেকবার ভুল হয়েছে। ১৫ মিনিট পরে আবার চেষ্টা করুন।", wrong_password: "বর্তমান পাসওয়ার্ড ভুল।", banned: "আপনার অ্যাকাউন্ট ব্যান করা হয়েছে।", bad_bkash: "১১ ডিজিটের সঠিক নম্বর দিন (01 দিয়ে শুরু)।", min_amount: `ন্যূনতম উইথড্র ${MIN_WITHDRAW} টাকা।`, no_bkash: "আগে বিকাশ নম্বর সেভ করুন।", low_balance: "ব্যালেন্স যথেষ্ট নয়।", not_configured: "সার্ভার সেটিং অসম্পূর্ণ (README ধাপ ৬ দেখুন)।", login_required: "আবার লগইন করুন।", too_fast: "আরও কিছুক্ষণ পড়ুন।", bad_ticket: "আবার চেষ্টা করুন।", expired: "আবার চেষ্টা করুন।", bad_image: "ছবি সঠিক নয়।", image_too_big: "ছবি খুব বড়। ছোট ছবি ব্যবহার করুন।",
  no_account: "এই ইমেইলে কোনো অ্যাকাউন্ট নেই।", no_question: "এই অ্যাকাউন্টে সিকিউরিটি প্রশ্ন সেট করা নেই।",
  bad_answer: "উত্তর মিলেনি। আবার চেষ্টা করুন।", bad_question: "সিকিউরিটি প্রশ্ন লিখুন (কমপক্ষে ৫ অক্ষর)।",
  bad_sec_answer: "উত্তর ২ থেকে ১২০ অক্ষরের মধ্যে হতে হবে।", reset_expired: "সময় শেষ হয়েছে, আবার শুরু করুন।" };
const msgOf = c => { const key = `err_${c}`, translated = T(key); return translated !== key ? translated : (SRV[c] || "কিছু একটা সমস্যা হয়েছে, আবার চেষ্টা করুন।"); };
function schedulePremiumRefresh() {
  clearTimeout(premiumTimer); premiumTimer = null;
  if (!profile?.isPremium || !profile.premiumExpires) return;
  const delay = Math.max(1000, Number(profile.premiumExpires) - Date.now());
  // setTimeout has a ~24.8 day limit; refresh daily for longer subscriptions.
  premiumTimer = setTimeout(async () => {
    premiumTimer = null;
    try {
      const r = await api("/me"); profile = r.me;
      if (location.hash === "#/profile" || location.hash === "#/dash") router(); else refreshUI();
    } catch { }
    schedulePremiumRefresh();
  }, Math.min(delay, 86400000));
}
function setMe(me) { profile = me; user = me ? { email: me.email } : null; refreshUI(); }
function refreshUI() {
  schedulePremiumRefresh();
  $("loginBtn").classList.toggle("hide", !!user); $("profileBtn").classList.toggle("hide", !user); $("navDash").classList.toggle("hide", !user);
  if (user && profile) {
    $("profileBtn").innerHTML = '<svg class="uic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/></svg><span class="pn">' + esc((profile.name || user.email).split(" ")[0]) + '</span>'; $("profileBtn").dataset.dyn = "1";
    $("profileBtn").onclick = () => { closeNav(); location.hash = "#/profile"; };
  } else if (!user) { $("profileBtn").dataset.dyn = ""; }
  const nu = $("navUser");
  if (nu) {
    if (user && profile) {
      const av = profile.avatar ? `<img class="nu-av" src="${esc(profile.avatar)}" alt="">` : `<span class="nu-av letter">${esc((profile.name || "?").trim()[0] || "?")}</span>`;
      nu.innerHTML = `<a class="nu-card" id="nuGo" href="#/dash">${av}<span class="nut"><b>${esc(profile.name || "—")}</b><small class="num">${esc(profile.email || "")}</small></span><span class="nua">›</span></a>`;
      $("nuGo").onclick = () => closeNav();
    } else nu.innerHTML = `<button type="button" class="btn block" id="nuLogin">${esc(T("login"))}</button>`;
    $("nuLogin") && ($("nuLogin").onclick = () => openAuth("login"));
  }
  if (!user && (location.hash === "#/dash" || location.hash === "#/profile")) location.hash = "#/";
}
function openAuth(tab) { closeNav(); setTab(tab); show("authModal"); }
function setTab(tab) {
  document.querySelectorAll("[data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  $("pLogin").classList.toggle("hide", tab !== "login");
  $("pReg").classList.toggle("hide", tab !== "reg");
  $("pForgot").classList.toggle("hide", tab !== "forgot");
  const ts = document.querySelector("#authModal .tabsw"); if (ts) ts.classList.toggle("hide", tab === "forgot");
  if (tab !== "login") { const lm = $("loginMsg"); if (lm) { lm.className = "msg"; lm.textContent = ""; } }
  if (tab !== "reg") { const rm = $("regMsg"); if (rm) { rm.className = "msg"; rm.textContent = ""; } }
  if (tab === "reg") { newCaptcha(); fillSecQSelect("rSecQSel"); }
  if (tab === "forgot") forgotStep(1);
}
document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => setTab(b.dataset.tab));
/* The captcha image must appear on every phone browser/WebView. Deliver the SVG
   as a Blob URL (some mobile browsers silently leave the old
   "data:image/svg+xml;utf8,..." form blank), fall back to a properly encoded
   data URL when Blob URLs are unavailable, auto-retry a failed fetch once, and
   refetch automatically if the image itself fails to render — instead of
   leaving a permanently blank captcha the visitor has to notice and retry. */
let capBlobUrl = "";
function setCapImage(svg) {
  const img = $("capImg"), old = capBlobUrl;
  capBlobUrl = "";
  if (window.URL && URL.createObjectURL) {
    try { capBlobUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" })); img.src = capBlobUrl; }
    catch { img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); }
  } else img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  if (old) URL.revokeObjectURL(old);
}
async function newCaptcha(manual = false) {
  $("rCap").value = "";
  if (manual) delete $("capImg").dataset.retry; // a fresh user action may auto-repair once again
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await api("/captcha");
      if (!r || !r.svg || !r.token) throw new Error("bad_captcha_response");
      capToken = r.token;
      setCapImage(r.svg);
      return;
    } catch (e) { if (attempt === 0) await new Promise(res => setTimeout(res, 600)); } // one silent retry for flaky mobile networks
  }
  toast(T("capLoadErr"), "err");
}
$("capImg").onerror = () => {
  const img = $("capImg");
  if (!img.dataset.retry) { img.dataset.retry = "1"; newCaptcha(); } // browser refused that image: fetch a fresh code once
  else toast(T("capLoadErr"), "err");
};
$("capNew").onclick = () => newCaptcha(true);
function calcAge(s) { if (!s) return null; const b = new Date(s), tt = new Date(); if (isNaN(b) || b > tt) return null; let a = tt.getFullYear() - b.getFullYear(); if (tt < new Date(tt.getFullYear(), b.getMonth(), b.getDate())) a--; return a; }
bindSecQToggle("rSecQSel", "rSecQ");
$("rDob").onchange = () => { const a = calcAge($("rDob").value); $("rAge").value = a === null ? "" : a + (lang === "en" ? " years" : " বছর"); };
$("loginBtn").onclick = () => openAuth("login");
$("loginForm").onsubmit = async e => {
  e.preventDefault(); // Enter in the email/password field submits the login too
  const m = $("loginMsg"); m.className = "msg"; m.textContent = T("wait");
  try { const r = await api("/login", { method: "POST", body: { email: $("lEmail").value.trim(), password: $("lPass").value } }); setMe(r.me); hide("authModal"); $("lPass").value = ""; m.textContent = ""; toast(T("welcomeMsg")); }
  catch (err) { m.className = "msg err"; m.textContent = msgOf(err.code); }
};
$("regForm").onsubmit = async e => {
  e.preventDefault();
  const m = $("regMsg"), err = tx => { m.className = "msg err"; m.textContent = tx; };
  const d = { name: $("rName").value.trim(), mobile: $("rMobile").value.trim(), gender: $("rGender").value, birthday: $("rDob").value }, pass = $("rPass").value;
  if (d.name.length < 3) return err(T("nameRequired"));
  if (!/^01[3-9]\d{8}$/.test(d.mobile)) return err(SRV.bad_mobile);
  if (!d.gender) return err(SRV.bad_gender);
  const age = calcAge(d.birthday); if (age === null || age > 100) return err(SRV.bad_birthday);
  if (age < MIN_AGE) return err(SRV.underage);
  if (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/\d/.test(pass)) return err(SRV.weak_password);
  if (pass !== $("rPass2").value) return err(T("passMismatch"));
  if (!$("rCap").value.trim()) return err(T("captchaRequired"));
  if (!$("rTerms").checked) return err(T("termsRequired"));
  const secQ = secQValue("rSecQSel", "rSecQ"), secA = $("rSecA").value.trim();
  if (secQ.length < 5 || secA.length < 2) return err(T("secQNeeded"));
  m.className = "msg"; m.textContent = T("wait");
  try { const r = await api("/register", { method: "POST", body: { ...d, email: $("rEmail").value.trim(), password: pass, captchaToken: capToken, captcha: $("rCap").value.trim(), secQuestion: secQ, secAnswer: secA } }); setMe(r.me); hide("authModal"); m.textContent = ""; toast(T("regDone")); }
  catch (e) { newCaptcha(true); err(msgOf(e.code)); }
};
/* --- forgot password: email -> security answer -> new password --- */
function forgotStep(n) {
  ["fStep1", "fStep2", "fStep3"].forEach((id, i) => { const el = $(id); if (el) el.classList.toggle("hide", i !== n - 1); });
  const m = $("fMsg"); if (m) { m.className = "msg"; m.textContent = ""; }
  if (n === 1) { forgotEmail = ""; forgotTicket = ""; $("fQuestion").textContent = ""; }
  if (n === 3) { $("fNew").value = ""; $("fNew2").value = ""; }
}
$("forgotLink").onclick = () => setTab("forgot");
$("forgotBack").onclick = () => setTab("login");
$("fStep1").onsubmit = async e => {
  e.preventDefault();
  const m = $("fMsg"), email = $("fEmail").value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { m.className = "msg err"; m.textContent = SRV.bad_email; return; }
  m.className = "msg"; m.textContent = T("wait");
  try {
    const r = await api("/forgot/question", { method: "POST", body: { email } });
    forgotEmail = email; $("fQuestion").textContent = r.question; $("fAnswer").value = "";
    forgotStep(2); $("fAnswer").focus();
  } catch (e) { m.className = "msg err"; m.textContent = e.code === "no_question" ? T("secQMissing") : msgOf(e.code); }
};
$("fStep2").onsubmit = async e => {
  e.preventDefault();
  const m = $("fMsg"), answer = $("fAnswer").value.trim();
  if (!answer) { m.className = "msg err"; m.textContent = SRV.bad_sec_answer; return; }
  m.className = "msg"; m.textContent = T("wait");
  try {
    const r = await api("/forgot/verify", { method: "POST", body: { email: forgotEmail, answer } });
    forgotTicket = r.ticket; forgotStep(3); $("fNew").focus();
  } catch (e) { m.className = "msg err"; m.textContent = e.code === "too_many" ? SRV.too_many : msgOf(e.code); }
};
$("fStep3").onsubmit = async e => {
  e.preventDefault();
  const m = $("fMsg"), p1 = $("fNew").value, p2 = $("fNew2").value;
  if (p1.length < 8 || !/[A-Za-z]/.test(p1) || !/\d/.test(p1)) { m.className = "msg err"; m.textContent = SRV.weak_password; return; }
  if (p1 !== p2) { m.className = "msg err"; m.textContent = T("passMismatch"); return; }
  m.className = "msg"; m.textContent = T("wait");
  try {
    const r = await api("/forgot/reset", { method: "POST", body: { email: forgotEmail, ticket: forgotTicket, password: p1 } });
    setMe(r.me); hide("authModal"); toast(T("passReset"));
    if (location.hash === "#/dash") router(); else location.hash = "#/dash";
  } catch (e) { m.className = "msg err"; m.textContent = msgOf(e.code); }
};

async function logout() { try { await api("/logout", { method: "POST" }); } catch { } setMe(null); location.hash = "#/"; toast(T("loggedOut")); }
$("logoutBtn") && ($("logoutBtn").onclick = logout);

/* ---------------- posts ---------------- */
async function loadPosts() {
  let dbp = [], hideSeed = false;
  try { const r = await api("/posts"); dbp = r.posts || []; views = r.views || {}; pageViews = r.pageViews || {}; hideSeed = !!r.hideSeed; }
  catch (e) { console.warn("posts:", e.message); }
  const fallback = hideSeed ? [] : SEED.filter(s => !dbp.some(p => p.title === s.title));
  posts = [...dbp, ...fallback].map(p => ({ ...p, views: views[p.id] || 0, pviews: pageViews[p.id] || 0 }));
}
async function loadBanners() { try { const r = await api("/banners"); banners = r.banners || []; } catch (e) { banners = []; } }

function pager(cur, total, key) {
  if (total <= 1) return "";
  let b = `<div class="pager">`;
  b += `<button class="pg" data-page="${Math.max(0, cur - 1)}" ${cur === 0 ? "disabled" : ""}>‹ ${esc(T("prev"))}</button>`;
  for (let i = 0; i < total; i++) b += `<button class="pg ${i === cur ? "on" : ""}" data-page="${i}">${num(i + 1)}</button>`;
  b += `<button class="pg" data-page="${Math.min(total - 1, cur + 1)}" ${cur === total - 1 ? "disabled" : ""}>${esc(T("next"))} ›</button>`;
  return b + `</div>`;
}
function bindPager() {
  $("view").querySelectorAll("[data-page]").forEach(b => b.onclick = () => {
    const p = +b.dataset.page;
    if (location.hash.startsWith("#/cat")) viewState.catPage = p; else viewState.homePage = p;
    router();
  });
}
function postCard(p) {
  const v = p.pviews || pageViews[p.id] || 0;
  return `<article class="card post"><a href="#/post/${encodeURIComponent(p.id)}" data-link="post"><img src="${esc(thumb(p))}" alt="${esc(p.title)}" loading="lazy" data-fb="${esc(p.category)}"></a>
    <div class="in"><span class="badge">${esc(cEn(p.category))}</span>
    <h3><a href="#/post/${encodeURIComponent(p.id)}" data-link="post">${esc(p.title)}</a></h3>
    <p>${esc((p.content || "").replace(/\n+/g, " ").slice(0, 90))}...</p>
    <div class="meta"><span class="num ict">${eyeIcon}<span>${num(v || 0)}</span></span><a class="btn sm or" href="#/post/${encodeURIComponent(p.id)}" data-link="post">${esc(T("read"))}</a></div></div></article>`;
}
function chipsHTML(active) {
  const all = ["all", ...CATS.map(c => c.bn)];
  return `<div class="chips">` + all.map(c => `<a class="chip ${c === active ? "on" : ""}" href="#/cat/${encodeURIComponent(c)}" data-link="cat">${esc(c === "all" ? T("all") : cEn(c))}</a>`).join("") + `</div>`;
}

/* ---------------- animated how-to-earn steps ---------------- */
const EARN_SCENES = {
  account: `<svg viewBox="0 0 240 130" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false">
    <rect class="scene-shell" x="70" y="7" width="100" height="116" rx="18"/>
    <rect class="scene-screen" x="80" y="17" width="80" height="94" rx="11"/>
    <circle class="scene-avatar-bg" cx="120" cy="38" r="14"/>
    <circle class="scene-avatar" cx="120" cy="34" r="5"/>
    <path class="scene-avatar-body" d="M109 49c2-8 20-8 22 0"/>
    <rect class="scene-field field-a" x="91" y="61" width="58" height="6" rx="3"/>
    <rect class="scene-field field-b" x="91" y="74" width="45" height="6" rx="3"/>
    <rect class="scene-field field-c" x="91" y="87" width="52" height="6" rx="3"/>
    <circle class="scene-check-bg" cx="177" cy="99" r="14"/>
    <path class="scene-check" d="m170 99 5 5 10-11"/>
    <path class="scene-cursor" d="m164 73 3 15 4-6 7 2z"/>
  </svg>`,
  reading: `<svg viewBox="0 0 240 130" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false">
    <rect class="scene-shell" x="31" y="9" width="137" height="112" rx="13"/>
    <rect class="scene-page-head" x="46" y="24" width="66" height="8" rx="4"/>
    <rect class="scene-line line-a" x="46" y="43" width="103" height="5" rx="2.5"/>
    <rect class="scene-line line-b" x="46" y="56" width="88" height="5" rx="2.5"/>
    <rect class="scene-line line-c" x="46" y="69" width="98" height="5" rx="2.5"/>
    <rect class="scene-line line-d" x="46" y="82" width="72" height="5" rx="2.5"/>
    <rect class="scene-progress-bg" x="46" y="101" width="103" height="6" rx="3"/>
    <rect class="scene-progress-fill" x="46" y="101" width="103" height="6" rx="3"/>
    <circle class="scene-eye-bg" cx="194" cy="38" r="22"/>
    <path class="scene-eye" d="M174 38s7-11 20-11 20 11 20 11-7 11-20 11-20-11-20-11z"/>
    <circle class="scene-pupil" cx="194" cy="38" r="5"/>
    <g class="scene-earn-coin"><circle class="scene-coin-bg" cx="194" cy="91" r="18"/><text class="scene-coin-text" x="194" y="98" text-anchor="middle">৳</text></g>
  </svg>`,
  withdraw: `<svg viewBox="0 0 240 130" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false">
    <rect class="scene-shell" x="24" y="27" width="82" height="76" rx="14"/>
    <rect class="scene-wallet-slot" x="38" y="41" width="54" height="7" rx="3.5"/>
    <text class="scene-wallet-text" x="65" y="84" text-anchor="middle">৳</text>
    <path class="scene-arrow" d="M113 65h48m-12-12 12 12-12 12"/>
    <rect class="scene-shell scene-phone-small" x="177" y="12" width="48" height="106" rx="13"/>
    <rect class="scene-screen" x="184" y="23" width="34" height="82" rx="8"/>
    <text class="scene-bkash-text" x="201" y="48" text-anchor="middle">bKash</text>
    <circle class="scene-check-bg" cx="201" cy="80" r="14"/>
    <path class="scene-check" d="m194 80 5 5 10-11"/>
    <g class="scene-withdraw-coin"><circle class="scene-coin-bg" cx="113" cy="65" r="12"/><text class="scene-coin-text scene-coin-small" x="113" y="70" text-anchor="middle">৳</text></g>
  </svg>`
};
function stepsHTML() {
  const items = [[1, "step1t", "step1d", "account"], [2, "step2t", "step2d", "reading"], [3, "step3t", "step3d", "withdraw"]];
  return `<div class="steps earn-steps">${items.map(([n, title, desc, scene], i) => `<div class="card step earn-step" style="--enter-delay:${i * .16}s;--cycle-delay:${i * 1.6}s">
    <div class="step-head"><div class="n">${num(n)}</div></div>
    <div class="step-scene scene-${scene}" aria-hidden="true">${EARN_SCENES[scene]}</div>
    <b>${esc(T(title))}</b><p>${esc(T(desc))}</p>
  </div>`).join("")}</div>`;
}

/* ---------------- home ---------------- */
const prog = w => `<div class="prog" style="margin:10px 0"><i style="width:${Math.max(0, Math.min(100, w))}%"></i></div>`;
function heroHTML() {
  if (!banners.length) {
    return `<div class="hero"><div><h1>${esc(T("slogan"))}</h1><p>${esc(T("sloganSub"))}</p>
      <div class="cta"><a class="btn or big" href="#/cat/all" data-link="content">${esc(T("start"))}</a><a class="btn ghost big" href="#/how" data-link="how">${esc(T("learn"))}</a></div></div>
      <div class="glass"><small>${esc(T("per200"))}</small><b>${batchRange()}</b>${prog(70)}<small class="num">${num(140)} / ${num(200)} ${esc(T("views"))} (${esc(T("exampleLbl"))})</small></div></div>`;
  }
  // Use real <img> elements instead of CSS background-image:url('...'): image URLs
  // containing quotes or parentheses cannot break the CSS, and broken images can be
  // hidden cleanly so the purple banner gradient shows instead.
  const slideImg = (u, cls) => u ? `<img class="simg ${cls}" src="${esc(u)}" alt="" decoding="async">` : "";
  const slides = banners.map((b, i) => `<div class="slide ${i === 0 ? "on" : ""}">
      ${slideImg(b.image, "d")}
      ${slideImg(b.mobile_image || b.image, "m")}
      ${(b.subtitle || b.cta_label) ? `<div class="inner">${b.subtitle ? `<p>${esc(b.subtitle)}</p>` : ""}${b.cta_label ? `<a class="btn or big" href="${esc(b.cta_target || "#/cat/all")}" ${b.cta_target && /^https?:/.test(b.cta_target) ? 'target="_blank" rel="noopener"' : ""}>${esc(b.cta_label)}</a>` : ""}</div>` : ""}</div>`).join("");
  const dots = banners.map((_, i) => `<button data-dot="${i}" class="${i === 0 ? "on" : ""}" aria-label="slide ${num(i + 1)}"></button>`).join("");
  return `<div class="hero carousel" id="carousel" data-count="${banners.length}" data-idx="0" data-auto="1">${slides}
    <div class="dots" id="dots">${dots}</div></div>`;
}
function goSlide(i) {
  const c = $("carousel"); if (!c) return; const n = +c.dataset.count; i = (i + n) % n;
  c.querySelectorAll(".slide").forEach((s, idx) => s.classList.toggle("on", idx === i));
  c.dataset.idx = i; $("dots").querySelectorAll("button").forEach((d, idx) => d.classList.toggle("on", idx === i));
  startCarousel(); // manual swipe/dot tap restarts the 5s auto-slide countdown
}
function startCarousel() {
  const c = $("carousel"); if (!c || c.dataset.auto !== "1") return;
  clearInterval(carouselTimer);
  carouselTimer = setInterval(() => goSlide((+c.dataset.idx) + 1), 5000); // auto slide every 5 seconds, no arrows
}
function renderHome() {
  const list = [...posts];
  if (!list.length) { $("view").innerHTML = `<div class="hero"><div><h1>${esc(T("slogan"))}</h1><p>${esc(T("sloganSub"))}</p><div class="cta"><a class="btn or big" href="#/cat/all" data-link="content">${esc(T("start"))}</a></div></div></div><div class="skel"></div>`; return; }
  const random = homeRandom.length ? homeRandom : ([...posts].sort(() => Math.random() - 0.5));
  const total = Math.ceil(Math.min(30, random.length) / PER_HOME);
  const page = Math.min(viewState.homePage, total - 1); viewState.homePage = page;
  const slice = random.slice(page * PER_HOME, page * PER_HOME + PER_HOME);
  $("view").innerHTML = `
    ${heroHTML()}
    <div class="strip"><div><b>${batchRange()}</b><small>${esc(T("per200"))}</small></div><div><b>${tk(1000)}</b><small>${esc(T("minwd"))}</small></div><div><b>bKash</b><small>${esc(T("bkashPay"))}</small></div><div><b>${num(8)}s</b><small>${esc(T("read8"))}</small></div></div>
    <h2 class="sec" id="how">${esc(T("howTitle"))}</h2>
    ${stepsHTML()}
    <div class="secrow"><h2 class="sec">${esc(T("randomTitle"))}</h2><div class="tools"><input id="q" type="search" data-i18n-ph="searchPh" placeholder="${esc(T("searchPh"))}" aria-label="search"><div class="chips" id="chips">${chipsHTML("all")}</div></div></div>
    <div class="grid" id="posts">${slice.map(postCard).join("")}</div>
    <div id="pagerWrap">${pager(page, total)}</div>
    <p class="msg" id="emptyPosts" style="display:${slice.length ? "none" : "block"}">${esc(T("noPosts"))}</p>`;
  startCarousel();
  bindImages($("view"));
  $("q") && ($("q").oninput = () => {
    const k = $("q").value.trim().toLowerCase();
    const f = k ? posts.filter(p => (p.title + p.content + p.category).toLowerCase().includes(k)) : random.slice(0, Math.min(30, random.length));
    const tot = Math.ceil(f.length / PER_HOME);
    const pg = Math.min(viewState.homePage, Math.max(0, tot - 1));
    $("posts").innerHTML = f.length ? f.slice(pg * PER_HOME, pg * PER_HOME + PER_HOME).map(postCard).join("") : "";
    $("pagerWrap").innerHTML = pager(pg, tot);
    $("emptyPosts").style.display = f.length ? "none" : "block";
    bindImages($("posts"));
    bindPager();
  });
  const c = $("carousel");
  if (c) {
    $("dots").querySelectorAll("[data-dot]").forEach(b => b.onclick = () => goSlide(+b.dataset.dot));
    let tx = 0; // swipe left/right to change slides (mobile app feel)
    c.addEventListener("touchstart", e => { tx = e.touches[0].clientX; }, { passive: true });
    c.addEventListener("touchend", e => { const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 40) goSlide(+c.dataset.idx + (dx < 0 ? 1 : -1)); }, { passive: true });
  }
  bindPager();
}

/* ---------------- category page ---------------- */
function renderCategory() {
  const name = viewState.catName === "all" ? "all" : viewState.catName;
  const list = posts.filter(p => name === "all" || p.category === name);
  const total = Math.max(1, Math.ceil(list.length / PER_CAT));
  const page = Math.min(viewState.catPage, total - 1); viewState.catPage = page;
  const slice = list.slice(page * PER_CAT, page * PER_CAT + PER_CAT);
  $("view").innerHTML = `
    <div class="sechead"><a class="back" href="#/" data-link="home">‹ ${esc(T("backHome"))}</a>
      <h1>${esc(name === "all" ? T("allContent") : cEn(name))}</h1>
      <p class="sub">${num(list.length)} ${esc(T("posts"))}</p></div>
    <div class="tools"><input id="q" type="search" data-i18n-ph="searchPh" placeholder="${esc(T("searchPh"))}" aria-label="search"><div class="chips" id="chips">${chipsHTML(name)}</div></div>
    <div class="grid" id="posts">${slice.length ? slice.map(postCard).join("") : ""}</div>
    <div id="pagerWrap">${pager(page, total)}</div>
    <p class="msg" id="emptyPosts" style="display:${slice.length ? "none" : "block"}">${esc(T("noPosts"))}</p>`;
  bindImages($("view"));
  $("q") && ($("q").oninput = () => {
    const k = $("q").value.trim().toLowerCase();
    const f = k ? list.filter(p => (p.title + p.content + p.category).toLowerCase().includes(k)) : list;
    const tot = Math.max(1, Math.ceil(f.length / PER_CAT));
    const pg = Math.min(viewState.catPage, tot - 1);
    $("posts").innerHTML = f.length ? f.slice(pg * PER_CAT, pg * PER_CAT + PER_CAT).map(postCard).join("") : "";
    $("pagerWrap").innerHTML = pager(pg, tot);
    $("emptyPosts").style.display = f.length ? "none" : "block";
    bindImages($("posts"));
    bindPager();
  });
  bindPager();
}

/* ---------------- post page ---------------- */
function stopTimer() { clearInterval(timer); timer = null; openId++; }
function startRead(p) {
  stopTimer(); const my = openId; const m = $("rMsg"); if (!m) return;
  if (!user) { m.textContent = T("loginToEarn"); return; }
  if (profile && profile.banned) { m.className = "msg err"; m.textContent = SRV.banned; return; }
    m.textContent = T("wait");
  api("/view/start", { method: "POST", body: { postId: p.id } }).then(r => {
    if (my !== openId) return; const total = r.seconds; let left = total; m.textContent = T("readWait").replace("{n}", num(left));
    timer = setInterval(async () => {
      if (document.hidden) return;
      left--; $("rBar").style.width = ((total - left) / total * 100) + "%";
      if (left > 0) { m.textContent = T("readWait").replace("{n}", num(left)); return; }
      clearInterval(timer); timer = null;
      try { const c = await api("/view/claim", { method: "POST", body: { ticket: r.ticket } }); profile = c.me; m.className = "msg ok"; if (c.counted) { m.textContent = T("counted"); p.views = (p.views || 0) + 1; toast(T("viewAdded")); } else { m.className = "msg"; m.textContent = T("already"); } } catch (e) { m.className = "msg err"; m.textContent = msgOf(e.code); }
    }, 1000);
  }).catch(e => { m.className = "msg err"; m.textContent = msgOf(e.code); });
}
function renderPost(id, doCount = true) {
  const p = posts.find(x => x.id === id) || SEED.find(x => x.id === id);
  if (!p) { notFound(); return; }
  const v = pageViews[p.id] || p.pviews || 0;
  $("view").innerHTML = `<a class="back" href="#/cat/${encodeURIComponent(p.category)}" data-link="cat">‹ ${esc(T("back"))}</a>
    <article class="card postpage">
      <span class="badge">${esc(cEn(p.category))}</span>
      <h1>${esc(p.title)}</h1>
      ${p.image ? `<img class="full" src="${esc(p.image)}" data-fb="${esc(p.category)}" alt="${esc(p.title)}">` : ""}
      <div class="meta"><span class="num ict">${eyeIcon}<span id="pvCount">${num(v || 0)}</span> ${esc(T("views"))}</span></div>
      <div class="article">${esc(p.content)}</div>
      <div class="prog" style="margin-top:16px"><i id="rBar"></i></div><div class="msg" id="rMsg"></div>
    </article>`;
  bindImages($("view"));
  api("/view/page", { method: "POST", body: { postId: p.id } }).then(r => { const e = $("pvCount"); if (e && r.views != null) e.textContent = r.views; pageViews[p.id] = r.views; }).catch(() => { });
  // On a language switch the page is silently re-rendered: keep the running
  // read timer (and its ticket) instead of starting the countdown over.
  if (doCount) startRead(p);
}
function notFound() {
  $("view").innerHTML = `<div class="center"><h1>${esc(T("notFound"))}</h1><a class="btn or" href="#/" data-link="home">${esc(T("goHome"))}</a></div>`;
}

/* ---------------- how ---------------- */
// INFO bodies may be functions, so amounts/digits are built on every render (and therefore
// follow the language that is active right now) instead of being frozen at module load.
const infoBody = i => {
  const b = lang === "en" ? i.enBody : i.bnBody;
  return (typeof b === "function" ? b() : b).replace(/\n/g, "<br>");
};
function renderHow() {
  $("view").innerHTML = `<div class="sechead"><a class="back" href="#/" data-link="home">‹ ${esc(T("backHome"))}</a><h1>${esc(T("howTitle"))}</h1></div>
    ${stepsHTML()}
    <h2 class="sec">${esc(T("payment"))}</h2><div class="card pad info">${infoBody(INFO.payment)}</div>`;
}

/* ---------------- info pages ---------------- */
const INFO = {
  about: { bn: "আমাদের সম্পর্কে", en: "About us", bnBody: "Shohojay একটি বাংলা কনটেন্ট প্ল্যাটফর্ম। এখানে প্রযুক্তি, স্বাস্থ্য, ইসলামিক শিক্ষা, সাধারণ জ্ঞান ও গল্প পড়ে আপনি ভিউ রিওয়ার্ড অর্জন করতে পারেন।\n\nআমাদের লক্ষ্য হলো ভালো বাংলা কনটেন্ট ছড়িয়ে দেওয়া এবং পাঠকদের ছোট আয়ের সুযোগ দেওয়া।", enBody: "Shohojay is a Bangla content platform. Read technology, health, Islamic learning, general knowledge and stories to earn view rewards.\n\nOur goal is to spread good Bangla content and give readers a small earning opportunity." },
  contact: { bn: "যোগাযোগ", en: "Contact", bnBody: `যেকোনো সমস্যা বা প্রশ্নে ইমেইল করুন:\n${CONTACT_EMAIL}\n\nউইথড্র সংক্রান্ত অভিযোগে আপনার ইমেইল ও বিকাশ নম্বর উল্লেখ করুন।`, enBody: `For any problem or question, email us:\n${CONTACT_EMAIL}\n\nFor withdrawal issues, mention your email and bKash number.` },
  payment: { bn: "পেমেন্ট নীতি", en: "Payment policy", bnBody: () => `• প্রতি ${BATCH_VIEWS}টি বৈধ ভিউতে আনুমানিক ${batchRange()} পর্যন্ত যোগ হয় — পরিমাণ নির্দিষ্ট নয়।\n• ন্যূনতম উইথড্র ৳${MIN_WITHDRAW}।\n• পেমেন্ট বিকাশ পার্সোনাল নম্বরে পাঠানো হয়।\n• রিকোয়েস্ট যাচাইয়ের পর ম্যানুয়ালি পেমেন্ট করা হয়, তাই কিছু সময় লাগতে পারে।\n• রিজেক্ট হলে টাকা ওয়ালেটে ফেরত যায়।`, enBody: () => `• An approximate ${batchRange()} may be added per ${BATCH_VIEWS} valid views — the amount is not fixed.\n• Minimum withdrawal is ৳${MIN_WITHDRAW}.\n• Payment is sent to your bKash personal number.\n• Payment is made manually after verification, so it may take some time.\n• If rejected, the amount is refunded to your wallet.` },
  terms: { bn: "শর্তাবলি", en: "Terms", bnBody: `• নিবন্ধনের জন্য বয়স কমপক্ষে ${MIN_AGE} বছর।\n• একজন ব্যক্তি একটির বেশি অ্যাকাউন্ট খুলতে পারবেন না।\n• বট, স্ক্রিপ্ট বা কৃত্রিম উপায়ে ভিউ বাড়ানো নিষিদ্ধ।\n• একই লেখা থেকে দিনে একটি ভিউই গণনা হয় (আয়ের জন্য)।\n• প্রয়োজনে নীতিমালা পরিবর্তনের অধিকার সাইট কর্তৃপক্ষের থাকবে।`, enBody: `• Minimum age for registration is ${MIN_AGE} years.\n• One person may not open more than one account.\n• Bots, scripts or artificial view inflation are forbidden.\n• Only one view per article per day counts (for earnings).\n• The site reserves the right to change these rules.` },
  privacy: { bn: "গোপনীয়তা নীতি", en: "Privacy policy", bnBody: "আমরা আপনার নাম, মোবাইল নম্বর, জন্ম তারিখ, ইমেইল ও বিকাশ নম্বর শুধু অ্যাকাউন্ট পরিচালনা ও পেমেন্টের জন্য ব্যবহার করি।\n\nআপনার তথ্য তৃতীয় পক্ষের কাছে বিক্রি করা হয় না। পাসওয়ার্ড হ্যাশ করা অবস্থায় সংরক্ষিত থাকে।", enBody: "We use your name, mobile number, birth date, email and bKash number only for account management and payments.\n\nYour data is never sold to third parties. Passwords are stored hashed." }
};
function renderInfo(key) {
  const i = INFO[key]; if (!i) { notFound(); return; }
  $("view").innerHTML = `<div class="sechead"><a class="back" href="#/" data-link="home">‹ ${esc(T("backHome"))}</a><h1>${esc(lang === "en" ? i.en : i.bn)}</h1></div>
    <div class="card pad info">${infoBody(i)}</div>`;
}

/* ---------------- profile (details + photo) ---------------- */
async function readImage(file) {
  // iPhone photos are often HEIC, which most browsers cannot decode into a canvas.
  if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name || "")) throw Object.assign(new Error("heic"), { code: "heic" });
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 420; let w = img.width, h = img.height;
        if (!w || !h) { rej(new Error("bad")); return; }
        if (w > max || h > max) { const r = Math.min(max / w, max / h); w = Math.round(w * r); h = Math.round(h * r); }
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        // Keep the data URL well under the server's 1.5M-char avatar limit.
        let q = 0.82, url = c.toDataURL("image/jpeg", q);
        while (url.length > 1200000 && q > 0.4) { q -= 0.15; url = c.toDataURL("image/jpeg", q); }
        res(url);
      };
      img.onerror = () => rej(new Error("bad")); img.src = fr.result;
    };
    fr.onerror = () => rej(new Error("bad")); fr.readAsDataURL(file);
  });
}
function premiumPanelHTML(p, subscriptions) {
  const pending = subscriptions.find(s => s.status === "Pending");
  const rows = subscriptions.map(s => `<div class="sub-row"><div><b>${esc(s.transaction_id)}</b><small>${esc(s.bkash_number)} · ${esc((s.created_at || "").slice(0, 10))}</small></div><span class="num">${tk(s.amount)}</span><span class="st ${esc(s.status)}">${esc(statusText(s.status))}</span></div>`).join("");
  return `<section class="card pad premium-panel">
    <div class="premium-panel-head"><div><b class="cardtitle">${esc(T("premiumTitle"))}</b><p class="premium-price">${esc(premiumPriceText())}</p></div>${planBadge(p)}</div>
    <ul class="premium-benefits"><li>${esc(T("premiumBenefitWithdraw"))}</li><li>${esc(T("premiumBenefitViews"))}</li><li>${esc(T("premiumBenefitBadge"))}</li></ul>
    <p class="premium-status ${p.isPremium ? "on" : ""}">${p.isPremium ? `${esc(T("premiumActive"))} · ${esc(T("premiumExpiry"))}: <span class="num">${premiumDate(p)}</span>` : esc(T("freePlan"))}</p>
    <details class="cpd premium-subscribe" open><summary>${esc(T(p.isPremium ? "renewPremium" : "subscribeNow"))}</summary>
      <p class="hint">${esc(T("subscriptionNote"))}</p>
      <form id="subForm">
        <label for="subTrx">${esc(T("trxId"))}</label><input id="subTrx" name="transactionId" autocomplete="off" maxlength="100" required placeholder="bKash TrxID">
        <label for="subAmount">${esc(T("amountTk"))}</label><input id="subAmount" name="amount" type="number" value="${PREMIUM_PRICE}" min="${PREMIUM_PRICE}" max="${PREMIUM_PRICE}" step="1" readonly>
        <label for="subBkash">${esc(T("bkashNumber"))}</label><input id="subBkash" name="bkashNumber" inputmode="numeric" maxlength="11" required value="${esc(p.bkash || "")}" placeholder="01XXXXXXXXX">
        <button class="btn or" type="submit" id="subGo" ${pending ? "disabled" : ""}>${esc(pending ? T("subscriptionPending") : T("submitSubscription"))}</button>
        <div class="msg" id="subMsg"></div>
      </form>
    </details>
    <div class="sub-history"><b class="cardtitle">${esc(T("subscriptionHistory"))}</b>${rows || `<p class="hint">${esc(T("noSubscriptions"))}</p>`}</div>
  </section>`;
}

/* An illustrated Bangladeshi riverside at sunrise for the profile cover: river, boat,
   coconut palms, village huts, birds and floating light. Everything that moves is
   animated from style.css (.ph-scene …) and frozen by prefers-reduced-motion. */
const phCoverScene = () => `<svg class="ph-scene" viewBox="0 0 900 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="phsSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c0649"/><stop offset=".22" stop-color="#3b1587"/><stop offset=".4" stop-color="#6d28d9"/><stop offset=".5" stop-color="#a855f7"/><stop offset=".545" stop-color="#d97706"/><stop offset=".58" stop-color="#fcd34d"/><stop offset="1" stop-color="#fde68a"/></linearGradient>
    <linearGradient id="phsWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".12" stop-color="#fbbf24"/><stop offset=".34" stop-color="#c084fc"/><stop offset=".62" stop-color="#7c3aed"/><stop offset="1" stop-color="#2b0d78"/></linearGradient>
    <radialGradient id="phsGlow"><stop offset="0" stop-color="#fffbeb" stop-opacity=".9"/><stop offset=".38" stop-color="#fcd34d" stop-opacity=".5"/><stop offset="1" stop-color="#f59e0b" stop-opacity="0"/></radialGradient>
    <radialGradient id="phsSun"><stop offset="0" stop-color="#fffbeb"/><stop offset=".7" stop-color="#fde68a"/><stop offset="1" stop-color="#fbbf24"/></radialGradient>
    <g id="phsPalm">
      <path d="M0 0C1-26 4-54 9-78c2-8 3-13 6-18" stroke="#12052f" stroke-width="5" stroke-linecap="round" fill="none"/>
      <g fill="#12052f">
        <path d="M15-97c-13-9-30-10-41 0 14-1 26 2 37 7z"/>
        <path d="M15-97c-4-14-16-24-29-25 10 10 18 17 24 27z"/>
        <path d="M15-97c9-11 23-16 37-11-12 5-21 10-29 18z"/>
        <path d="M15-97c13-3 26 4 33 14-13-4-22-4-31 0z"/>
        <path d="M15-97c-4 12-13 21-25 23 9-9 14-19 19-25z"/>
        <path d="M15-97c9 5 16 14 16 25-6-10-10-15-19-20z"/>
      </g>
      <circle cx="20" cy="-90" r="3.4" fill="#12052f"/><circle cx="11" cy="-92" r="3.4" fill="#12052f"/>
    </g>
    <g id="phsBoat">
      <path d="M-1 0v-52" stroke="#1b0842" stroke-width="3" stroke-linecap="round"/>
      <path d="M3-54c25 9 37 31 30 47H3z" fill="#fef3c7" opacity=".93"/>
      <path d="M3-54h14l-14 7z" fill="#f59e0b"/>
      <path d="M-42 0h84l-14 13H-28z" fill="#1b0842"/>
    </g>
  </defs>
  <rect width="900" height="220" fill="url(#phsSky)"/>
  <circle cx="622" cy="84" r="70" fill="url(#phsGlow)"/>
  <g class="ph-rays" stroke="#fde68a" stroke-width="2.4" stroke-linecap="round" opacity=".45">
    <path d="M622 12v-10"/><path d="M650 84h10"/><path d="M594 84h-10"/>
    <path d="M642 64l7-7"/><path d="M602 64l-7-7"/><path d="M642 104l7 7"/><path d="M602 104l-7 7"/>
  </g>
  <circle class="ph-sun" cx="622" cy="84" r="20" fill="url(#phsSun)"/>
  <g class="ph-cloud" style="--d:0s" fill="#ffffff" opacity=".26"><ellipse cx="212" cy="52" rx="21" ry="10"/><ellipse cx="238" cy="46" rx="25" ry="13"/><ellipse cx="266" cy="53" rx="18" ry="9"/><rect x="200" y="51" width="80" height="11" rx="5.5"/></g>
  <g class="ph-cloud" style="--d:-7s" fill="#ffffff" opacity=".2"><ellipse cx="418" cy="72" rx="16" ry="8"/><ellipse cx="438" cy="67" rx="19" ry="10"/><ellipse cx="459" cy="73" rx="14" ry="7"/><rect x="409" y="71" width="62" height="9" rx="4.5"/></g>
  <g class="ph-cloud" style="--d:-14s" fill="#ffffff" opacity=".15"><ellipse cx="742" cy="38" rx="18" ry="9"/><ellipse cx="764" cy="33" rx="22" ry="11"/><ellipse cx="786" cy="39" rx="16" ry="8"/><rect x="731" y="37" width="70" height="10" rx="5"/></g>
  <g stroke="#2a1258" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7">
    <g transform="translate(268 68)"><g class="ph-bird" style="--d:0s"><path d="M0 0q6-7 12 0"/><path d="M12 0q6-7 12 0"/></g></g>
    <g transform="translate(310 52)"><g class="ph-bird" style="--d:-.4s"><path d="M0 0q5-6 10 0"/><path d="M10 0q5-6 10 0"/></g></g>
    <g transform="translate(346 72)"><g class="ph-bird" style="--d:-.8s"><path d="M0 0q4-5 9 0"/><path d="M9 0q4-5 9 0"/></g></g>
  </g>
  <rect y="116" width="900" height="30" fill="#ffca7a" opacity=".22"/>
  <path d="M0 132C62 118 112 108 172 113 232 118 258 103 318 106 378 109 416 123 472 119 522 116 562 101 622 104 682 107 722 122 782 125 832 128 870 124 900 122L900 140L0 140Z" fill="#0c6b60" opacity=".82"/>
  <path d="M0 134C120 128 210 133 320 131 430 129 520 135 640 132 760 129 830 134 900 132L900 144L0 144Z" fill="#064e3b"/>
  <g fill="#04352a">
    <path d="M156 134v-10h24v10z"/><path d="M149 124 168 113l19 11z"/>
    <path d="M540 134v-9h20v9z"/><path d="M534 125 550 115l16 10z"/>
    <path d="M226 134v-7h16v7z"/><path d="M221 127 234 119l13 8z"/>
    <circle cx="330" cy="130" r="6"/><circle cx="340" cy="128" r="7.5"/><circle cx="351" cy="131" r="5.5"/>
    <circle cx="716" cy="131" r="6"/><circle cx="726" cy="129" r="7.5"/><circle cx="737" cy="132" r="5.5"/>
  </g>
  <rect x="0" y="140" width="900" height="80" fill="url(#phsWater)"/>
  <g fill="#fffbeb">
    <rect class="ph-glint" style="--d:0s" x="588" y="145" width="62" height="3" rx="1.5" opacity=".85"/>
    <rect class="ph-glint" style="--d:-.8s" x="576" y="153" width="86" height="3" rx="1.5" opacity=".7"/>
    <rect class="ph-glint" style="--d:-1.6s" x="598" y="161" width="46" height="3" rx="1.5" opacity=".55"/>
    <rect class="ph-glint" style="--d:-2.4s" x="570" y="170" width="100" height="3" rx="1.5" opacity=".4"/>
    <rect class="ph-glint" style="--d:-3.2s" x="592" y="180" width="58" height="3" rx="1.5" opacity=".28"/>
    <rect class="ph-glint" style="--d:-4s" x="580" y="192" width="82" height="3" rx="1.5" opacity=".2"/>
  </g>
  <path class="ph-wave" d="M-40 152h1000" stroke="#fef3c7" stroke-width="1.8" stroke-linecap="round" fill="none" opacity=".26" stroke-dasharray="26 26"/>
  <path class="ph-wave" style="animation-duration:13s" d="M-40 172h1000" stroke="#fef3c7" stroke-width="1.8" stroke-linecap="round" fill="none" opacity=".18" stroke-dasharray="20 34"/>
  <path class="ph-wave" style="animation-duration:17s" d="M-40 196h1000" stroke="#fef3c7" stroke-width="1.8" stroke-linecap="round" fill="none" opacity=".18" stroke-dasharray="20 34"/>
  <path class="ph-wave" style="animation-duration:21s" d="M-40 212h1000" stroke="#e9d5ff" stroke-width="1.8" stroke-linecap="round" fill="none" opacity=".13" stroke-dasharray="14 40"/>
  <g transform="translate(318 166)"><g class="ph-boat" style="--d:0s"><use href="#phsBoat"/></g></g>
  <g transform="translate(712 190) scale(.58)"><g class="ph-boat" style="--d:-1.6s"><use href="#phsBoat"/></g></g>
  <path d="M0 220v-18c60-7 116 5 186-1s140-9 232 0 152 8 232-1 96 2 250 2v18z" fill="#0d0326"/>
  <g transform="translate(196 226) scale(.86)"><g class="ph-sway" style="--d:0s"><use href="#phsPalm"/></g></g>
  <g transform="translate(258 228) scale(.6)"><g class="ph-sway" style="--d:-1.4s"><use href="#phsPalm"/></g></g>
  <g transform="translate(700 226) scale(.9)"><g class="ph-sway" style="--d:-2.2s"><use href="#phsPalm"/></g></g>
  <g transform="translate(758 228) scale(.58)"><g class="ph-sway" style="--d:-3s"><use href="#phsPalm"/></g></g>
  <g transform="translate(56 226) scale(.72)"><g class="ph-sway" style="--d:-.7s"><use href="#phsPalm"/></g></g>
  <g transform="translate(852 226) scale(.7)"><g class="ph-sway" style="--d:-2.6s"><use href="#phsPalm"/></g></g>
  <g stroke="#0d0326" stroke-width="2.4" fill="none" stroke-linecap="round">
    <path d="M372 220c-2-11 1-18 5-24"/><path d="M382 220c1-10 4-16 10-21"/>
    <path d="M556 220c-2-10 0-18 4-24"/><path d="M570 220c1-9 5-15 11-19"/>
  </g>
  <g>
    <g transform="translate(300 40)"><circle class="ph-mote" fill="#fffbeb" style="--d:0s" r="1.8"/></g>
    <g transform="translate(372 92)"><circle class="ph-mote" fill="#fffbeb" style="--d:-2.5s" r="1.4"/></g>
    <g transform="translate(520 60)"><circle class="ph-mote" fill="#fffbeb" style="--d:-4.2s" r="1.6"/></g>
    <g transform="translate(690 74)"><circle class="ph-mote" fill="#fffbeb" style="--d:-6s" r="1.2"/></g>
    <g transform="translate(812 56)"><circle class="ph-mote" fill="#fffbeb" style="--d:-7.4s" r="1.5"/></g>
  </g>
</svg>`;

async function renderProfile() {
  if (!user) { openAuth("login"); return; }
  let subscriptions = [];
  try {
    const meData = await api("/me");
    if (!meData.me) { setMe(null); openAuth("login"); return; }
    profile = meData.me;
    const subData = await api("/subscription");
    subscriptions = subData.rows || [];
  } catch (e) {
    if (e.status === 401) { setMe(null); openAuth("login"); return; }
  }
  if (!profile) return;
  schedulePremiumRefresh();
  const p = profile;
  const av = p.avatar || "";
  const created = (p.created_at || "").slice(0, 10) || "-";
  const avHTML = (cls) => av ? `<img class="${cls}" src="${esc(av)}" alt="">` : `<span class="${cls} letter">${esc((p.name || "?").trim()[0] || "?")}</span>`;
  const row = (label, value, cls = "") => `<div class="kv2"><span class="k">${esc(label)}</span><span class="v num ${cls}">${value}</span></div>`;
  // name is animated word by word — words (not letters) keep Bangla conjuncts shaping correctly
  const nameWords = (p.name || T("profile")).trim().split(/\s+/).filter(Boolean);
  const nameHTML = (nameWords.length ? nameWords : [T("profile")]).map((w, i) => `<span class="ph-wd" aria-hidden="true" style="--i:${i}">${esc(w)}</span>`).join("");
  const chips = [
    `<span class="flag" aria-hidden="true">🇧🇩</span>${esc(T("bangladesh"))}`,
    p.mobile ? `${phoneIcon}<span class="num">${esc(p.mobile)}</span>` : "",
    p.gender ? `${esc(p.gender)}` : "",
    p.age != null ? `${esc(T("age"))} <span class="num">${num(p.age)}</span>` : "",
    `${calIcon}${esc(T("memberSince"))}: <span class="num">${num(created)}</span>`
  ].filter(Boolean).map((c, i) => `<span class="ph-mi" style="--i:${i}">${c}</span>`).join("");
  $("view").innerHTML = `
    <div class="prof-hero">
      <div class="ph-cover">${phCoverScene()}</div>
      <div class="ph-main">
        <div class="ph-avwrap">${avHTML("avatar ph-av")}</div>
        <div class="ph-info">
          <div class="ph-namerow"><h1 class="ph-name" aria-label="${esc(nameWords.join(" "))}">${nameHTML}</h1>${planBadge(p)}${p.banned ? `<span class="ph-ban">${esc(T("banned"))}</span>` : ""}</div>
          <p class="ph-email num">${mailIcon}<span>${esc(p.email || "")}</span></p>
          <div class="ph-meta">${chips}</div>
        </div>
      </div>
    </div>
    <div class="mini-stats">
      <div class="card mst" style="--i:0"><small>${esc(T("balance"))}</small><b class="num">${tk(p.balance)}</b></div>
      <div class="card mst" style="--i:1"><small>${esc(T("totalEarned"))}</small><b class="num">${tk(p.totalEarned)}</b></div>
      <div class="card mst" style="--i:2"><small>${esc(T("totalViews"))}</small><b class="num">${num(p.totalViews || 0)}</b></div>
    </div>
    <div class="two">
      <div class="card pad">
        <b class="cardtitle">${esc(T("details"))}</b>
        ${row(T("uniqueId"), esc(p.uniqueId || "-"))}
        ${row(T("plan"), esc(p.isPremium ? T("premium") : T("free")))}
        ${p.isPremium ? row(T("premiumExpiry"), premiumDate(p)) : ""}
        ${row(T("nameLbl"), esc(p.name || "-"))}
        ${row(T("emailLbl"), esc(p.email))}
        ${row(T("mobileLbl"), esc(p.mobile || "-"))}
        ${row(T("genderLbl"), esc(p.gender || "-"))}
        ${row(T("dobLbl"), num(p.birthday || "-"))}
        ${row(T("accAge"), num(created))}
      </div>
      <div class="card pad">
        <b class="cardtitle">${esc(T("acctSet"))}</b>
        <div class="avrow">${avHTML("avatar sm-av")}
          <div><label class="btn sm" style="display:inline-block">${esc(T("uploadPhoto"))}<input id="avIn" type="file" accept="image/*" hidden></label><div class="msg" id="avMsg"></div></div>
        </div>
        <details class="cpd" id="sqBox"><summary>${esc(T("secQTitle"))}</summary>
          <div class="secstate ${p.hasSecQ ? "on" : "off"}">${esc(p.hasSecQ ? T("secQSet") : T("secQNotSet"))}</div>
          <label for="sqSel">${esc(T("secQLabel"))}</label>
          <select id="sqSel"></select>
          <input id="sqOwn" class="hide" autocomplete="off" placeholder="${esc(T("secQOwnPh"))}" style="margin-top:8px">
          <label for="sqA">${esc(T("secALabel"))}</label>
          <input id="sqA" autocomplete="off" placeholder="${esc(T("secAPh"))}">
          <div class="hint">${esc(T("secAHint"))}</div>
          <label for="sqPw">${esc(T("secPw"))}</label>
          <input id="sqPw" type="password" autocomplete="current-password">
          <button class="btn sm" style="margin-top:8px" id="sqGo">${esc(T("save"))}</button>
          <div class="msg" id="sqMsg"></div>
        </details>
        <details class="cpd"><summary>${esc(T("cp"))}</summary>
          <label for="ppOld">${esc(T("curPass"))}</label><input id="ppOld" type="password" autocomplete="current-password">
          <label for="ppNew">${esc(T("newPass"))}</label><input id="ppNew" type="password" autocomplete="new-password">
          <button class="btn sm" style="margin-top:8px" id="ppGo">${esc(T("change"))}</button><div class="msg" id="ppMsg"></div>
        </details>
        <div class="pactions"><button class="btn or" id="toDash">${esc(T("toDash"))}</button><button class="btn red" id="pLogout">${esc(T("logout"))}</button></div>
      </div>
    </div>
    ${premiumPanelHTML(p, subscriptions)}`;
  bindAvatar($("view"), p.name);
  $("toDash").onclick = () => location.hash = "#/dash";
  $("pLogout").onclick = logout;
  const subForm = $("subForm");
  if (subForm) subForm.onsubmit = async e => {
    e.preventDefault();
    const m = $("subMsg"), btn = $("subGo"); m.className = "msg"; m.textContent = T("wait"); btn.disabled = true;
    try {
      await api("/subscription", { method: "POST", body: { transactionId: $("subTrx").value.trim(), amount: Number($("subAmount").value), bkashNumber: $("subBkash").value.trim() } });
      toast(T("subscriptionPending")); await renderProfile();
    } catch (e) { btn.disabled = false; m.className = "msg err"; m.textContent = msgOf(e.code); }
  };
  $("avIn").onchange = async () => {
    const f = $("avIn").files[0]; if (!f) return; const m = $("avMsg"); m.className = "msg"; m.textContent = T("wait");
    try { const data = await readImage(f); const r = await api("/avatar", { method: "POST", body: { avatar: data } }); profile = r.me; renderProfile(); toast(T("photoSaved")); }
    catch (e) {
      m.className = "msg err";
      m.textContent = e.code === "heic" ? T("heicErr") : e.code === "bad" ? T("badImage") : msgOf(e.code);
    }
  };
  // security question: prefill what is already stored, let the owner replace it
  fillSecQSelect("sqSel", p.secQ || "");
  if (p.secQ && !SECQ.some(q => q.bn === p.secQ || q.en === p.secQ)) { $("sqSel").value = "__own"; $("sqOwn").value = p.secQ; }
  bindSecQToggle("sqSel", "sqOwn");
  $("sqGo").onclick = async () => {
    const m = $("sqMsg"), q = secQValue("sqSel", "sqOwn"), a = $("sqA").value.trim();
    if (q.length < 5 || a.length < 2) { m.className = "msg err"; m.textContent = T("secQNeeded"); return; }
    m.className = "msg"; m.textContent = T("wait");
    try {
      const r = await api("/security-question", { method: "POST", body: { question: q, answer: a, password: $("sqPw").value } });
      profile = r.me; toast(T("secQSaved")); renderProfile();
      const box = $("sqBox"); if (box) box.open = true;
      const mm = $("sqMsg"); if (mm) { mm.className = "msg ok"; mm.textContent = T("secQSaved"); }
    } catch (e) { m.className = "msg err"; m.textContent = msgOf(e.code); }
  };
  $("ppGo").onclick = async () => {
    const m = $("ppMsg");
    try { await api("/password", { method: "POST", body: { old: $("ppOld").value, new: $("ppNew").value } }); m.className = "msg ok"; m.textContent = T("pwChanged"); $("ppOld").value = $("ppNew").value = ""; }
    catch (e) { m.className = "msg err"; m.textContent = msgOf(e.code); }
  };
}

/* Dashboard hero backdrop: a Bangladeshi village night — moon, palms, huts, rising
   ৳ coins and twinkling stars. Motion lives in style.css (.dh-*) and is disabled by
   prefers-reduced-motion. Pure decoration, so it is hidden from assistive tech. */
const dashHeroScene = () => `<svg class="dh-scene" viewBox="0 0 900 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="dhsSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#150538"/><stop offset=".55" stop-color="#2a0b6e"/><stop offset="1" stop-color="#3f1690"/></linearGradient>
    <radialGradient id="dhsGlow1"><stop offset="0" stop-color="#a855f7" stop-opacity=".45"/><stop offset="1" stop-color="#a855f7" stop-opacity="0"/></radialGradient>
    <radialGradient id="dhsGlow2"><stop offset="0" stop-color="#38bdf8" stop-opacity=".28"/><stop offset="1" stop-color="#38bdf8" stop-opacity="0"/></radialGradient>
    <radialGradient id="dhsMoon"><stop offset="0" stop-color="#fff7d6" stop-opacity=".55"/><stop offset="1" stop-color="#fff7d6" stop-opacity="0"/></radialGradient>
    <linearGradient id="dhsCoin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset="1" stop-color="#f59e0b"/></linearGradient>
    <g id="dhsPalm">
      <path d="M0 0C1-22 4-46 8-66c2-7 3-11 5-15" stroke="#0d0326" stroke-width="5" stroke-linecap="round" fill="none"/>
      <g fill="#0d0326">
        <path d="M13-82c-11-8-25-9-35 0 12-1 22 1 31 6z"/>
        <path d="M13-82c-3-12-14-20-25-21 9 8 15 14 20 23z"/>
        <path d="M13-82c8-9 19-14 31-9-10 4-18 8-25 15z"/>
        <path d="M13-82c11-2 22 3 28 12-11-3-19-3-26 0z"/>
        <path d="M13-82c-4 10-11 17-21 20 8-8 12-13 16-21z"/>
        <path d="M13-82c8 4 13 12 14 21-5-8-9-13-16-17z"/>
      </g>
    </g>
  </defs>
  <rect width="900" height="160" fill="url(#dhsSky)"/>
  <ellipse class="dh-glow" style="--d:0s" cx="720" cy="120" rx="170" ry="110" fill="url(#dhsGlow1)"/>
  <ellipse class="dh-glow" style="--d:-6s" cx="260" cy="30" rx="150" ry="100" fill="url(#dhsGlow2)"/>
  <circle cx="768" cy="38" r="46" fill="url(#dhsMoon)"/>
  <circle class="dh-moon" cx="768" cy="38" r="14" fill="#fff7d6" opacity=".92"/>
  <g fill="#ffffff">
    <circle class="dh-star" style="--d:0s" cx="180" cy="34" r="1.6" opacity=".8"/>
    <circle class="dh-star" style="--d:-1.1s" cx="248" cy="62" r="1.2" opacity=".6"/>
    <circle class="dh-star" style="--d:-2.2s" cx="330" cy="26" r="1.8" opacity=".85"/>
    <circle class="dh-star" style="--d:-.6s" cx="392" cy="70" r="1.2" opacity=".55"/>
    <circle class="dh-star" style="--d:-3.1s" cx="470" cy="30" r="1.5" opacity=".75"/>
    <circle class="dh-star" style="--d:-1.7s" cx="540" cy="58" r="1.1" opacity=".5"/>
    <circle class="dh-star" style="--d:-2.7s" cx="606" cy="22" r="1.7" opacity=".8"/>
    <circle class="dh-star" style="--d:-4s" cx="660" cy="62" r="1.2" opacity=".6"/>
    <circle class="dh-star" style="--d:-.9s" cx="712" cy="18" r="1.4" opacity=".7"/>
    <circle class="dh-star" style="--d:-3.6s" cx="836" cy="76" r="1.6" opacity=".65"/>
  </g>
  <g fill="#ffe9a8">
    <path class="dh-spark" style="--d:-.4s" d="M352 44l1.9 5.1L359 51l-5.1 1.9L352 58l-1.9-5.1L345 51l5.1-1.9z"/>
    <path class="dh-spark" style="--d:-2.4s" d="M700 34l1.9 5.1L707 41l-5.1 1.9L700 48l-1.9-5.1L693 41l5.1-1.9z"/>
    <path class="dh-spark" style="--d:-4.6s" d="M486 20l1.5 4L491 25.5l-3.5 1.5L486 31l-1.5-4L481 25.5l3.5-1.5z"/>
  </g>
  <path d="M0 160v-32c70-13 128 5 208-3s158-15 248-3 150 15 240 3 132-9 204-1v36z" fill="#1b0742"/>
  <path d="M0 160v-18c80-8 150 4 240-2s170-8 260 2 160 6 240-2 120-2 160 0v20z" fill="#0d0326"/>
  <g fill="#0d0326">
    <path d="M262 128v-9h20v9z"/><path d="M256 119 271 109l15 10z"/>
    <path d="M612 128v-8h17v8z"/><path d="M607 120 620 111l13 9z"/>
  </g>
  <g transform="translate(120 142) scale(.95)"><g class="dh-sway" style="--d:0s"><use href="#dhsPalm"/></g></g>
  <g transform="translate(184 146) scale(.66)"><g class="dh-sway" style="--d:-1.6s"><use href="#dhsPalm"/></g></g>
  <g transform="translate(846 144)"><g class="dh-sway" style="--d:-.8s"><use href="#dhsPalm"/></g></g>
  <g transform="translate(792 148) scale(.62)"><g class="dh-sway" style="--d:-2.4s"><use href="#dhsPalm"/></g></g>
  <g>
    <g transform="translate(430 104)"><g class="dh-coin" style="--d:0s"><circle r="15" fill="url(#dhsCoin)"/><circle r="15" fill="none" stroke="#b45309" stroke-opacity=".35"/><text y="6" text-anchor="middle" font-family="Inter,'Hind Siliguri',sans-serif" font-weight="700" font-size="16" fill="#7c2d12">৳</text></g></g>
    <g transform="translate(520 66)"><g class="dh-coin" style="--d:-2.2s"><circle r="11" fill="url(#dhsCoin)"/><text y="4" text-anchor="middle" font-family="Inter,'Hind Siliguri',sans-serif" font-weight="700" font-size="12" fill="#7c2d12">৳</text></g></g>
    <g transform="translate(604 112)"><g class="dh-coin" style="--d:-4.1s"><circle r="13" fill="url(#dhsCoin)"/><circle r="13" fill="none" stroke="#b45309" stroke-opacity=".3"/><text y="5" text-anchor="middle" font-family="Inter,'Hind Siliguri',sans-serif" font-weight="700" font-size="14" fill="#7c2d12">৳</text></g></g>
    <g transform="translate(672 78)"><g class="dh-coin" style="--d:-3s"><circle r="9" fill="url(#dhsCoin)"/><text y="3.5" text-anchor="middle" font-family="Inter,'Hind Siliguri',sans-serif" font-weight="700" font-size="10" fill="#7c2d12">৳</text></g></g>
  </g>
</svg>`;
const prefersReduced = () => { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
// Count a number up from zero. Purely cosmetic: the final value is set synchronously
// when motion is reduced, and the markup already contains the real number.
function countUp(el, to, fmt, ms = 850) {
  if (!el) return;
  const target = Number(to) || 0;
  if (prefersReduced() || !Number.isFinite(target) || target <= 0) { el.textContent = fmt(target); return; }
  let raf = 0;
  const t0 = performance.now();
  const tick = now => {
    const p = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3);
    el.textContent = fmt(Math.round(target * e));
    if (p < 1) raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  // guarantee the exact final value even if the last frame is dropped (background tab)
  setTimeout(() => { try { el.textContent = fmt(target); } catch { } }, ms + 80);
  return () => cancelAnimationFrame(raf);
}

/* ---------------- dashboard ---------------- */
async function renderDash() {
  if (!user) { openAuth("login"); return; }
  let a, s;
  try { [a, s] = await Promise.all([api("/me"), api("/stats")]); }
  catch (e) { if (e.status === 401) { setMe(null); openAuth("login"); } else toast(msgOf(e.code), "err"); return; }
  profile = a.me; if (!profile) { setMe(null); openAuth("login"); return; }
  schedulePremiumRefresh();
  const av = profile.avatar;
  const avHTML = av ? `<img class="d-av" src="${esc(av)}" alt="">` : `<span class="d-av letter">${esc((profile.name || "?").trim()[0] || "?")}</span>`;
  const premium = !!profile.isPremium;
  $("view").innerHTML = `
  <div class="dash">
    <section class="dash-hero">
      ${dashHeroScene()}
      <div class="dh-veil" aria-hidden="true"></div>
      <div class="dash-top">
        <div class="dt-l"><span class="dh-avwrap">${avHTML}</span><div class="dh-txt"><h1>${esc(T("welcome"))}, ${esc((profile.name || T("friend")).split(" ")[0])}!</h1><p class="sub">${esc(T("wallet"))} · <span class="num">${esc(profile.email || "")}</span></p></div></div>
        <div class="dash-actions">${planBadge(profile)}<a class="btn ghost sm dh-prof" href="#/profile" data-link="profile"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/></svg><span>${esc(T("profile"))}</span></a></div>
      </div>
    </section>
    <div class="walletx">
      <div class="wx-l">
        <small>${esc(T("balance"))}</small>
        <b class="num" id="wxBal">${tk(profile.balance)}</b>
        <div class="wx-meta"><span>${esc(T("totalEarned"))} <b class="num" id="wxEarned">${tk(profile.totalEarned)}</b></span><span>${esc(T("totalViews"))} <b class="num" id="wxViews">${num(profile.totalViews || 0)}</b></span></div>
      </div>
      <button type="button" class="btn or wx-btn" id="wxWd"><span class="wx-btn-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6.5" width="19" height="11" rx="2.6"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/></svg></span><span>${esc(T("withdraw"))}</span></button>
    </div>
    ${profile.hasSecQ ? "" : `<a class="notice" href="#/profile" data-link="profile"><div><b>${esc(T("secQTitle"))}</b><br>${esc(T("secQPrompt"))}</div><span class="narw">›</span></a>`}
    <div class="qgrid">
      <a class="card qt" style="--i:0" href="#/cat/all" data-link="content"><span class="qi"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C10.5 5 8.4 4.5 6 4.5c-1 0-2 .1-3 .4v13.6c1-.3 2-.4 3-.4 2.4 0 4.5.5 6 2 1.5-1.5 3.6-2 6-2 1 0 2 .1 3 .4V4.9c-1-.3-2-.4-3-.4-2.4 0-4.5.5-6 2Z"/><path d="M12 6.5v13.6"/></svg></span><span>${esc(T("start"))}</span></a>
      <a class="card qt" style="--i:1" href="#/how" data-link="how"><span class="qi"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.2a2.5 2.5 0 0 1 4.8.8c0 1.6-2.4 2-2.4 3.4"/><circle cx="12" cy="16.8" r=".2"/></svg></span><span>${esc(T("how"))}</span></a>
      <button type="button" class="card qt" style="--i:2" id="qaWd"><span class="qi"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M16.5 15h.01"/></svg></span><span>${esc(T("withdraw"))}</span></button>
      <a class="card qt" style="--i:3" href="#/profile" data-link="profile"><span class="qi"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/></svg></span><span>${esc(T("profile"))}</span></a>
    </div>
    <div class="stats" id="stats"></div>
    <div class="two">
      <div class="card pad"><b class="cardtitle">${esc(T("nextEarn"))}</b><div class="prog" style="margin:10px 0"><i id="progBar"></i></div><small id="progTxt" class="num"></small></div>
      <div class="card pad"><b class="cardtitle">${esc(T("weekViews"))}</b><canvas id="chart" height="110"></canvas></div>
    </div>
    <div class="two" style="margin-top:16px">
      <div class="card pad"><b class="cardtitle">${esc(T("bkashNum"))}</b><label for="bk">${esc(T("bkHint"))}</label><input id="bk" inputmode="numeric" maxlength="11" placeholder="01XXXXXXXXX"><button class="btn" style="margin-top:10px" id="saveBk">${esc(T("save"))}</button><div class="msg" id="bkMsg"></div></div>
      <div class="card pad" id="wdcard"><b class="cardtitle">${esc(T("withdraw"))}</b> <small>${premium ? esc(T("premiumBenefitWithdraw")) : `(${esc(T("minwd"))}: ${tk(MIN_WITHDRAW * 100)})`}</small><label for="wAmt">${esc(T("amt"))}</label><input id="wAmt" type="number" min="${premium ? "0.01" : "10"}" step="0.01"><button class="btn or wd-go" style="margin-top:10px" id="wdBtn">${esc(T("wdReq"))}</button><div class="msg" id="wdMsg"></div></div>
    </div>
    <h2 class="sec">${esc(T("wdHist"))}</h2>
    <div class="card tbl"><table><thead><tr><th>${esc(T("date"))}</th><th>${esc(T("amount"))}</th><th>${esc(T("bkashNum"))}</th><th>${esc(T("status"))}</th></tr></thead><tbody id="wdBody"></tbody></table></div>
  </div>`;
  bindAvatar($("view"), profile.name);
  countUp($("wxBal"), profile.balance || 0, tk);
  countUp($("wxEarned"), profile.totalEarned || 0, tk);
  countUp($("wxViews"), profile.totalViews || 0, num);
  // both withdraw entry points jump to the request form and flash it, so the user can
  // see where they landed
  const focusWithdraw = () => {
    const el = $("wdcard"); if (!el) return;
    el.scrollIntoView({ behavior: prefersReduced() ? "auto" : "smooth", block: "center" });
    el.classList.remove("wd-flash"); void el.offsetWidth; el.classList.add("wd-flash");
    setTimeout(() => el.classList.remove("wd-flash"), 2400);
    setTimeout(() => { const a = $("wAmt"); if (a) a.focus({ preventScroll: true }); }, 480);
  };
  $("wxWd").onclick = focusWithdraw;
  $("qaWd").onclick = focusWithdraw;
  const un = profile.unclaimed || 0; $("progBar").style.width = (un / BATCH_VIEWS * 100) + "%"; $("progTxt").textContent = `${num(un)} / ${num(BATCH_VIEWS)} ${esc(T("views"))}`;
  $("bk").value = profile.bkash || "";
  const map = {}; s.days.forEach(d => map[d.day] = d.v);
  const sum = n => { let tt = 0; for (let i = 0; i < n; i++) { const d = new Date(); d.setDate(d.getDate() - i); tt += map[bdDay(d)] || 0; } return tt; };
  const stIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.6"/></svg>';
  $("stats").innerHTML = [[T("todayV"), sum(1)], [T("weekV"), sum(7)], [T("monthV"), sum(30)], [T("totalViews"), profile.totalViews || 0]].map(([l, v], i) => `<div class="card stat" style="--i:${i}"><span class="stic">${stIcon}</span><small>${l}</small><b class="num" data-count="${v}">${num(v)}</b><small>${esc(T("views"))} ${esc(T("approx"))} <span class="num">${approxEarn(v)}</span></small></div>`).join("");
  $("stats").querySelectorAll("[data-count]").forEach((el, i) => countUp(el, Number(el.dataset.count) || 0, num, 700 + i * 110));
  const labels = [], data = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); labels.push(bdDay(d).slice(5)); data.push(map[bdDay(d)] || 0); }
  if (chart) chart.destroy();
  chart = new Chart($("chart"), { type: "bar", data: { labels, datasets: [{ label: T("views"), data, backgroundColor: getComputedStyle(document.documentElement).getPropertyValue("--a").trim() || "#c62828", borderRadius: 6 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
  $("saveBk").onclick = async () => { const m = $("bkMsg"); try { const r = await api("/bkash", { method: "POST", body: { number: $("bk").value.trim() } }); profile = r.me; m.className = "msg ok"; m.textContent = T("bkSaved"); toast(T("bkSaved")); } catch (e) { m.className = "msg err"; m.textContent = msgOf(e.code); } };
  $("wdBtn").onclick = async () => { const m = $("wdMsg"); m.className = "msg err"; try { await api("/withdraw", { method: "POST", body: { amount: parseFloat($("wAmt").value) } }); m.className = "msg ok"; m.textContent = T("wdDone"); $("wAmt").value = ""; toast(T("wdRequested")); renderDash(); } catch (e) { m.textContent = msgOf(e.code); } };
  let rows = [];
  try { rows = (await api("/withdrawals")).rows || []; } catch (e) { console.warn("withdrawals:", e.message); }
  $("wdBody").innerHTML = rows.length ? rows.map(r => `<tr><td>${num((r.created_at || "").slice(0, 10))}</td><td>${tk(r.amount)}</td><td>${esc(r.bkash)}</td><td><span class="st ${esc(r.status)}">${esc(r.status)}</span></td></tr>`).join("") : `<tr><td colspan="4">${esc(T("wdNone"))}</td></tr>`;
}

/* ---------------- init ---------------- */
async function init() {
  try { setMe((await api("/me")).me); } catch { setMe(null); }
  await Promise.all([loadPosts(), loadBanners()]);
  homeRandom = [...posts].sort(() => Math.random() - 0.5);
  applyTheme(); applyLang();
  router();
  booted = true;
}
applyTheme();
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
