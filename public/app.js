import { MIN_AGE, RATE_PER_BATCH, BATCH_VIEWS, MIN_WITHDRAW, CONTACT_EMAIL, SOCIAL } from "./site-config.js";
import { SEED, art } from "./seed.js";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CATS = ["টেকনোলজি", "স্বাস্থ্য ও লাইফস্টাইল", "ইসলামিক", "সাধারণ জ্ঞান", "গল্প"];
const PER_VIEW = RATE_PER_BATCH / BATCH_VIEWS;
const bdDay = (d = new Date()) => new Date(d.getTime() + 6 * 36e5).toISOString().slice(0, 10);
const money = p => ((p || 0) / 100).toFixed(2);
let user = null, profile = null, posts = [], vmap = {}, cat = "সব", timer = null, chart = null, openId = 0, capToken = "";
async function api(path, o = {}) {
  const r = await fetch("/api" + path, { method: o.method || "GET", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: o.body ? JSON.stringify(o.body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || "error"), { code: j.error || "error", status: r.status }); return j;
}

function toast(t, k = "ok") { const d = document.createElement("div"); d.className = "toast " + k; d.textContent = t; $("toasts").append(d); setTimeout(() => d.remove(), 3600); }

// ---------- modals, header, footer ----------
const show = id => $(id).classList.add("show"), hide = id => $(id).classList.remove("show");
document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => { b.closest(".modal").classList.remove("show"); stopTimer(); });
document.querySelectorAll(".modal").forEach(m => m.addEventListener("mousedown", e => { if (e.target === m) { m.classList.remove("show"); stopTimer(); } }));
$("burger").onclick = () => { const o = $("nav").classList.toggle("open"); $("burger").setAttribute("aria-expanded", o); };
const closeNav = () => { $("nav").classList.remove("open"); $("burger").setAttribute("aria-expanded", "false"); };
$("yr").textContent = new Date().getFullYear();
$("soc").innerHTML = Object.entries(SOCIAL).map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${n}</a>`).join("");

const INFO = {
  about: ["আমাদের সম্পর্কে", "Shohojay একটি বাংলা কনটেন্ট প্ল্যাটফর্ম। এখানে প্রযুক্তি, স্বাস্থ্য, ইসলামিক শিক্ষা, সাধারণ জ্ঞান ও গল্প পড়ে আপনি ভিউ রিওয়ার্ড অর্জন করতে পারেন।\n\nআমাদের লক্ষ্য হলো ভালো বাংলা কনটেন্ট ছড়িয়ে দেওয়া এবং পাঠকদের ছোট আয়ের সুযোগ দেওয়া।"],
  contact: ["যোগাযোগ", `যেকোনো সমস্যা বা প্রশ্নে ইমেইল করুন:\n${CONTACT_EMAIL}\n\nউইথড্র সংক্রান্ত অভিযোগে আপনার ইমেইল ও বিকাশ নম্বর উল্লেখ করুন।`],
  payment: ["পেমেন্ট নীতি", `• প্রতি ${BATCH_VIEWS}টি বৈধ ভিউতে ৳${RATE_PER_BATCH} যোগ হয়।\n• ন্যূনতম উইথড্র ৳${MIN_WITHDRAW}।\n• পেমেন্ট বিকাশ পার্সোনাল নম্বরে পাঠানো হয়।\n• রিকোয়েস্ট যাচাইয়ের পর ম্যানুয়ালি পেমেন্ট করা হয়, তাই কিছু সময় লাগতে পারে।\n• রিজেক্ট হলে টাকা আপনার ওয়ালেটে ফেরত যায়।`],
  terms: ["শর্তাবলি", `• নিবন্ধনের জন্য বয়স কমপক্ষে ${MIN_AGE} বছর।\n• একজন ব্যক্তি একটির বেশি অ্যাকাউন্ট খুলতে পারবেন না।\n• বট, স্ক্রিপ্ট বা কৃত্রিম উপায়ে ভিউ বাড়ানো নিষিদ্ধ। প্রমাণ পেলে অ্যাকাউন্ট ব্যান ও ব্যালেন্স বাতিল হতে পারে।\n• একই লেখা থেকে দিনে একটি ভিউই গণনা হয়।\n• প্রয়োজনে নীতিমালা পরিবর্তনের অধিকার সাইট কর্তৃপক্ষের থাকবে।`],
  reset: ["পাসওয়ার্ড ভুলে গেলে", `ইমেইলে রিসেট লিংক পাঠানোর ব্যবস্থা নেই। পাসওয়ার্ড ভুলে গেলে আপনার নিবন্ধিত ইমেইল ও মোবাইল নম্বর দিয়ে ${CONTACT_EMAIL} ঠিকানায় ইমেইল করুন। যাচাইয়ের পর অ্যাডমিন নতুন পাসওয়ার্ড সেট করে দেবেন।`],
  privacy: ["গোপনীয়তা নীতি", "আমরা আপনার নাম, মোবাইল নম্বর, জন্ম তারিখ, ইমেইল ও বিকাশ নম্বর শুধু অ্যাকাউন্ট পরিচালনা ও পেমেন্টের জন্য ব্যবহার করি।\n\nআপনার তথ্য তৃতীয় পক্ষের কাছে বিক্রি করা হয় না। পাসওয়ার্ড হ্যাশ করা অবস্থায় সংরক্ষিত থাকে, তাই কেউ আসল পাসওয়ার্ড দেখতে পারে না।"]
};
function showInfo(k) { $("iTitle").textContent = INFO[k][0]; $("iBody").textContent = INFO[k][1]; closeNav(); show("infoModal"); }
const view = v => { $("home").classList.toggle("hide", v === "dash"); $("dash").classList.toggle("hide", v !== "dash"); if (v === "dash") loadDash(); scrollTo(0, 0); };
function go(k) {
  closeNav(); document.querySelectorAll(".modal").forEach(m => m.classList.remove("show"));
  if (k === "dash") { if (!user) { openAuth("login"); return; } view("dash"); return; }
  view("home"); if (k !== "home") setTimeout(() => $(k)?.scrollIntoView({ behavior: "smooth" }), 30);
}
document.addEventListener("click", e => {
  const g = e.target.closest("[data-go]"), i = e.target.closest("[data-info]"), c = e.target.closest("[data-cat]");
  if (g) { e.preventDefault(); go(g.dataset.go); } else if (i) { e.preventDefault(); document.querySelectorAll(".modal").forEach(m => m.classList.remove("show")); showInfo(i.dataset.info); }
  else if (c) { e.preventDefault(); cat = c.dataset.cat; view("home"); renderChips(); renderPosts(); setTimeout(() => $("feed").scrollIntoView({ behavior: "smooth" }), 30); }
});
$("toDash").onclick = () => { hide("profModal"); view("dash"); };
$("profileBtn").onclick = () => { closeNav(); show("profModal"); };
$("loginBtn").onclick = () => openAuth("login");

// ---------- auth UI (accounts are stored in Cloudflare D1) ----------
function openAuth(tab) { closeNav(); setTab(tab); show("authModal"); }
function setTab(t) {
  document.querySelectorAll("[data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === t));
  $("pLogin").classList.toggle("hide", t !== "login"); $("pReg").classList.toggle("hide", t !== "reg"); if (t === "reg") newCaptcha();
}
document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => setTab(b.dataset.tab));
async function newCaptcha() {
  $("rCap").value = ""; try { const r = await api("/captcha"); capToken = r.token; $("capImg").src = "data:image/svg+xml;utf8," + encodeURIComponent(r.svg); } catch (e) { toast("ক্যাপচা লোড হয়নি, নতুন কোড চাপুন।", "err"); }
}
$("capNew").onclick = newCaptcha;
function calcAge(s) { if (!s) return null; const b = new Date(s), t = new Date(); if (isNaN(b) || b > t) return null; let a = t.getFullYear() - b.getFullYear(); if (t < new Date(t.getFullYear(), b.getMonth(), b.getDate())) a--; return a; }
$("rDob").onchange = () => { const a = calcAge($("rDob").value); $("rAge").value = a === null ? "" : a + " বছর"; };
const SRV = { bad_name: "পুরো নাম লিখুন।", bad_mobile: "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।", bad_gender: "লিঙ্গ বাছাই করুন।", bad_birthday: "সঠিক জন্ম তারিখ দিন।", underage: `নিবন্ধনের জন্য বয়স কমপক্ষে ${MIN_AGE} বছর হতে হবে।`, mobile_used: "এই মোবাইল নম্বর দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে।", email_used: "এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে।", bad_email: "ইমেইল সঠিক নয়।", weak_password: "পাসওয়ার্ড ৮-৭২ অক্ষরের হতে হবে এবং অক্ষর ও সংখ্যা দুটোই থাকতে হবে।", bad_captcha: "ক্যাপচা ভুল হয়েছে, নতুন কোড দেখে আবার লিখুন।", bad_credentials: "ইমেইল বা পাসওয়ার্ড ভুল।", too_many: "অনেকবার ভুল হয়েছে। ১৫ মিনিট পরে আবার চেষ্টা করুন।", wrong_password: "বর্তমান পাসওয়ার্ড ভুল।", banned: "আপনার অ্যাকাউন্ট ব্যান করা হয়েছে।", bad_bkash: "১১ ডিজিটের সঠিক নম্বর দিন (01 দিয়ে শুরু)।", min_amount: `ন্যূনতম উইথড্র ${MIN_WITHDRAW} টাকা।`, no_bkash: "আগে বিকাশ নম্বর সেভ করুন।", low_balance: "ব্যালেন্স যথেষ্ট নয়।", not_configured: "সার্ভার সেটিং অসম্পূর্ণ (README ধাপ ৬ দেখুন)।", login_required: "আবার লগইন করুন।", too_fast: "আরও কিছুক্ষণ পড়ুন।", bad_ticket: "আবার চেষ্টা করুন।", expired: "আবার চেষ্টা করুন।" };
const msgOf = c => SRV[c] || "কিছু একটা সমস্যা হয়েছে, আবার চেষ্টা করুন।";
function refreshUI() {
  $("loginBtn").classList.toggle("hide", !!user); $("profileBtn").classList.toggle("hide", !user); $("navDash").classList.toggle("hide", !user);
  if (user && profile) {
    $("profileBtn").textContent = (profile.name || user.email).split(" ")[0]; $("profName").textContent = profile.name || "প্রোফাইল"; $("profEmail").textContent = user.email;
    $("profMore").textContent = `বয়স ${profile.age || "-"} • মোবাইল ${profile.mobile || "-"}` + (profile.banned ? " • অ্যাকাউন্ট ব্যান করা" : "");
  } else if (!$("dash").classList.contains("hide")) view("home");
}
function setMe(me) { profile = me; user = me ? { email: me.email } : null; refreshUI(); }
$("loginGo").onclick = async () => {
  const m = $("loginMsg"); m.className = "msg"; m.textContent = "অপেক্ষা করুন...";
  try { const r = await api("/login", { method: "POST", body: { email: $("lEmail").value.trim(), password: $("lPass").value } }); setMe(r.me); hide("authModal"); $("lPass").value = ""; m.textContent = ""; toast("স্বাগতম!"); }
  catch (e) { m.className = "msg err"; m.textContent = msgOf(e.code); }
};
$("forgot").onclick = e => { e.preventDefault(); hide("authModal"); showInfo("reset"); };
$("regGo").onclick = async () => {
  const m = $("regMsg"), err = t => { m.className = "msg err"; m.textContent = t; };
  const d = { name: $("rName").value.trim(), mobile: $("rMobile").value.trim(), gender: $("rGender").value, birthday: $("rDob").value }, pass = $("rPass").value;
  if (d.name.length < 3) return err("পুরো নাম লিখুন।");
  if (!/^01[3-9]\d{8}$/.test(d.mobile)) return err(SRV.bad_mobile);
  if (!d.gender) return err(SRV.bad_gender);
  const age = calcAge(d.birthday); if (age === null || age > 100) return err(SRV.bad_birthday);
  if (age < MIN_AGE) return err(SRV.underage);
  if (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/\d/.test(pass)) return err(SRV.weak_password);
  if (pass !== $("rPass2").value) return err("পাসওয়ার্ড দুটি মেলেনি।");
  if (!$("rCap").value.trim()) return err("ক্যাপচা কোড লিখুন।");
  if (!$("rTerms").checked) return err("শর্তাবলিতে সম্মতি দিন।");
  m.className = "msg"; m.textContent = "অপেক্ষা করুন...";
  try { const r = await api("/register", { method: "POST", body: { ...d, email: $("rEmail").value.trim(), password: pass, captchaToken: capToken, captcha: $("rCap").value.trim() } }); setMe(r.me); hide("authModal"); m.textContent = ""; toast("অ্যাকাউন্ট তৈরি হয়েছে। স্বাগতম!"); }
  catch (e) { newCaptcha(); err(msgOf(e.code)); }
};
$("logoutBtn").onclick = async () => { try { await api("/logout", { method: "POST" }); } catch { } setMe(null); hide("profModal"); view("home"); toast("লগআউট হয়েছে।"); };
$("cpGo").onclick = async () => {
  const m = $("cpMsg");
  try { await api("/password", { method: "POST", body: { old: $("cpOld").value, new: $("cpNew").value } }); m.className = "msg ok"; m.textContent = "পাসওয়ার্ড বদলানো হয়েছে।"; $("cpOld").value = $("cpNew").value = ""; }
  catch (e) { m.className = "msg err"; m.textContent = msgOf(e.code); }
};
async function init() { try { setMe((await api("/me")).me); } catch { setMe(null); } }

// ---------- posts ----------
const thumb = p => p.image || art(p.category);
async function loadPosts() {
  let dbp = []; try { const r = await api("/posts"); dbp = r.posts; vmap = r.views || {}; } catch (e) { console.warn("posts:", e.message); }
  posts = [...dbp, ...SEED.filter(s => !dbp.some(p => p.title === s.title))].map(p => ({ ...p, views: vmap[p.id] || 0 })); renderChips(); renderPosts();
}
function renderChips() {
  const all = ["সব", ...new Set([...CATS, ...posts.map(p => p.category)])];
  $("chips").innerHTML = all.map(c => `<button class="chip ${c === cat ? "on" : ""}" data-c="${esc(c)}">${esc(c)}</button>`).join("");
  $("chips").querySelectorAll(".chip").forEach(b => b.onclick = () => { cat = b.dataset.c; renderChips(); renderPosts(); });
}
$("q").oninput = renderPosts;
function renderPosts() {
  const k = $("q").value.trim().toLowerCase();
  const list = posts.filter(p => (cat === "সব" || p.category === cat) && (!k || (p.title + p.content).toLowerCase().includes(k)));
  $("emptyPosts").classList.toggle("hide", list.length > 0);
  $("posts").innerHTML = list.map(p => `<article class="card post"><img src="${esc(thumb(p))}" alt="" loading="lazy" data-fb="${esc(p.category)}">
    <div class="in"><span class="badge">${esc(p.category)}</span><h3>${esc(p.title)}</h3><p>${esc((p.content || "").replace(/\n+/g, " ").slice(0, 85))}...</p>
    <div class="meta"><span class="num">👁 ${p.views || 0}</span><button class="btn sm or" data-id="${esc(p.id)}">পড়ুন</button></div></div></article>`).join("");
  $("posts").querySelectorAll("img").forEach(i => i.onerror = () => { i.onerror = null; i.src = art(i.dataset.fb); });
  $("posts").querySelectorAll("button[data-id]").forEach(b => b.onclick = () => openPost(posts.find(p => p.id === b.dataset.id)));
}

// ---------- reader + server-checked timer ----------
function stopTimer() { clearInterval(timer); timer = null; openId++; }
function openPost(p) {
  stopTimer(); const my = openId; $("rCat").textContent = p.category; $("rTitle").textContent = p.title; $("rBody").textContent = p.content;
  const im = $("rImg"); im.onerror = () => { im.onerror = null; im.src = art(p.category); }; im.src = thumb(p);
  $("rBar").style.width = "0"; const m = $("rMsg"); m.className = "msg"; m.textContent = ""; show("readerModal");
  if (!user) { m.textContent = "ভিউয়ের আয় পেতে লগইন করুন।"; return; }
  if (profile && profile.banned) { m.className = "msg err"; m.textContent = SRV.banned; return; }
  m.textContent = "অপেক্ষা করুন...";
  api("/view/start", { method: "POST", body: { postId: p.id } }).then(r => {
    if (my !== openId) return; const total = r.seconds; let left = total; m.textContent = `ভিউ গণনার জন্য আর ${left} সেকেন্ড পড়ুন...`;
    timer = setInterval(async () => {
      if (document.hidden) return;
      left--; $("rBar").style.width = ((total - left) / total * 100) + "%";
      if (left > 0) { m.textContent = `ভিউ গণনার জন্য আর ${left} সেকেন্ড পড়ুন...`; return; }
      clearInterval(timer); timer = null;
      try {
        const c = await api("/view/claim", { method: "POST", body: { ticket: r.ticket } }); profile = c.me; m.className = "msg ok";
        if (c.counted) { m.textContent = "✅ ভিউ গণনা হয়েছে!"; p.views = (p.views || 0) + 1; renderPosts(); toast("ভিউ যোগ হয়েছে"); } else { m.className = "msg"; m.textContent = "আজ এই লেখার ভিউ আপনি আগেই পেয়েছেন। অন্য লেখা পড়ুন।"; }
      } catch (e) { m.className = "msg err"; m.textContent = msgOf(e.code); }
    }, 1000);
  }).catch(e => { m.className = "msg err"; m.textContent = msgOf(e.code); });
}

// ---------- dashboard ----------
async function loadDash() {
  if (!user) return;
  const [a, s] = await Promise.all([api("/me"), api("/stats")]); profile = a.me; if (!profile) return;
  $("hi").textContent = `স্বাগতম, ${profile.name || "বন্ধু"}!`;
  $("wBal").textContent = "৳ " + money(profile.balance); $("wEarn").textContent = money(profile.totalEarned); $("wViews").textContent = profile.totalViews || 0;
  const un = profile.unclaimed || 0; $("progBar").style.width = (un / BATCH_VIEWS * 100) + "%"; $("progTxt").textContent = `${un} / ${BATCH_VIEWS} ভিউ`;
  $("bk").value = profile.bkash || "";
  const map = {}; s.days.forEach(d => map[d.day] = d.v);
  const sum = n => { let t = 0; for (let i = 0; i < n; i++) { const d = new Date(); d.setDate(d.getDate() - i); t += map[bdDay(d)] || 0; } return t; };
  $("stats").innerHTML = [["আজকের", sum(1)], ["সাপ্তাহিক (৭ দিন)", sum(7)], ["মাসিক (৩০ দিন)", sum(30)]].map(([l, v]) => `<div class="card stat"><small>${l} ভিউ</small><b>${v}</b><small>আয় ≈ ৳ <span class="num">${(v * PER_VIEW).toFixed(2)}</span></small></div>`).join("");
  const labels = [], data = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); labels.push(bdDay(d).slice(5)); data.push(map[bdDay(d)] || 0); }
  if (chart) chart.destroy();
  chart = new Chart($("chart"), { type: "bar", data: { labels, datasets: [{ label: "ভিউ", data, backgroundColor: "#0E7C7B", borderRadius: 6 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
  loadWd();
}
$("saveBk").onclick = async () => {
  const m = $("bkMsg");
  try { const r = await api("/bkash", { method: "POST", body: { number: $("bk").value.trim() } }); profile = r.me; m.className = "msg ok"; m.textContent = "বিকাশ নম্বর সেভ হয়েছে।"; toast("বিকাশ নম্বর সেভ হয়েছে"); }
  catch (e) { m.className = "msg err"; m.textContent = msgOf(e.code); }
};
$("wdBtn").onclick = async () => {
  const m = $("wdMsg"); m.className = "msg err";
  try { await api("/withdraw", { method: "POST", body: { amount: parseFloat($("wAmt").value) } }); m.className = "msg ok"; m.textContent = "রিকোয়েস্ট জমা হয়েছে।"; $("wAmt").value = ""; toast("উইথড্র রিকোয়েস্ট জমা হয়েছে"); loadDash(); }
  catch (e) { m.textContent = msgOf(e.code); }
};
async function loadWd() {
  const rows = (await api("/withdrawals")).rows;
  $("wdBody").innerHTML = rows.length ? rows.map(r => `<tr><td>${esc((r.created_at || "").slice(0, 10))}</td><td>৳ ${money(r.amount)}</td><td>${esc(r.bkash)}</td><td><span class="st ${esc(r.status)}">${esc(r.status)}</span></td></tr>`).join("") : `<tr><td colspan="4">এখনো কোনো উইথড্র নেই।</td></tr>`;
}
loadPosts();
init();
