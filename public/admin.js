import { SEED } from "./seed.js";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = p => ((p || 0) / 100).toFixed(2);
let D = { users: [], posts: [], withdrawals: [], banners: [], subscriptions: [], totalViews: 0 }, editId = null, bannerEdit = null;

async function api(path, o = {}) {
  const r = await fetch("/api" + path, { method: o.method || "GET", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: o.body ? JSON.stringify(o.body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || "error"), { code: j.error || "error", status: r.status }); return j;
}
const gate = on => { $("gate").classList.toggle("hide", !on); $("panel").classList.toggle("hide", on); $("out").classList.toggle("hide", on); };
async function loadAll() { D = await api("/admin/data"); gate(false); render(); }
async function init() { try { await loadAll(); } catch (e) { gate(true); } }
const run = async fn => { try { await fn(); await loadAll(); } catch (e) { if (e.status === 401) gate(true); else alert("কাজটি করা যায়নি: " + e.message); } };

document.querySelectorAll("[data-t]").forEach(b => b.onclick = () => {
  document.querySelectorAll(".tab").forEach(t => t.classList.add("hide")); $(b.dataset.t).classList.remove("hide");
  document.querySelectorAll("[data-t]").forEach(x => x.classList.toggle("ghost", x !== b));
});
async function login() {
  const m = $("gm"); m.className = "msg"; m.textContent = "অপেক্ষা করুন...";
  try { await api("/admin/login", { method: "POST", body: { username: $("e").value.trim(), password: $("p").value.trim() } }); $("p").value = ""; m.textContent = ""; await loadAll(); }
  catch (e) { m.className = "msg err"; m.textContent = e.code === "invalid" ? "আইডি বা পাসওয়ার্ড ভুল।" : e.code === "no_db" ? "D1 ডাটাবেস বাইন্ডিং (DB) সেট করা নেই (wrangler.jsonc দেখুন)।" : e.code === "no_secret" ? "SESSION_SECRET সেক্রেট সেট করা নেই।" : e.code === "no_admin" ? "ADMIN_USER / ADMIN_PASS সেক্রেট সেট করা নেই — Cloudflare ড্যাশবোর্ড > Workers > shohojay > Settings > Variables and Secrets-এ যোগ করুন।" : "সার্ভার সেটিং অসম্পূর্ণ বা ওয়ার্কারটি চলছে না (README ধাপ ৩-৪ দেখুন)।"; }
}
$("go").onclick = login; $("p").onkeydown = e => { if (e.key === "Enter") login(); };
$("out").onclick = async () => { await api("/admin/logout", { method: "POST" }); gate(true); };

function render() {
  const pend = D.withdrawals.filter(w => w.status === "Pending").reduce((s, w) => s + w.amount, 0);
  const pendingSubs = (D.subscriptions || []).filter(s => s.status === "Pending").length;
  $("ov").innerHTML = [["মোট ইউজার", D.users.length], ["মোট কনটেন্ট (ডেটাবেস)", D.posts.length], ["সাইটের মোট ভিউ", D.totalViews], ["পেন্ডিং উইথড্র", "৳ " + money(pend)], ["পেন্ডিং প্রিমিয়াম", pendingSubs]].map(([l, v]) => `<div class="card stat"><small>${l}</small><b>${v}</b></div>`).join("");
  $("bB").innerHTML = (D.banners || []).map((b, i) => `<tr><td>ব্যানার ${i + 1}</td><td><div class="bthumbs">${b.image ? `<span class="bth"><img src="${esc(b.image)}" alt="ডেস্কটপ"><small>ডেস্কটপ</small></span>` : ""}${b.mobile_image ? `<span class="bth"><img src="${esc(b.mobile_image)}" alt="মোবাইল"><small>মোবাইল</small></span>` : ""}${!b.image && !b.mobile_image ? "—" : ""}</div></td><td>${b.ord || 0}</td><td>${b.active ? "সক্রিয়" : "বন্ধ"}</td><td><button class="btn sm" data-be="${esc(b.id)}">এডিট</button> <button class="btn sm red" data-bd="${esc(b.id)}">ডিলিট</button></td></tr>`).join("") || `<tr><td colspan="5">কোনো ব্যানার নেই।</td></tr>`;
  bind("be", id => { const b = (D.banners || []).find(x => x.id === id); bannerEdit = id; $("bS").value = b.subtitle || ""; bP.set(b.image || ""); bM.set(b.mobile_image || ""); $("bC").value = b.cta_label || ""; $("bL").value = b.cta_target || ""; $("bActive").checked = !!b.active; $("bOrd").value = b.ord || 0; $("bTitle").textContent = "ব্যানার এডিট"; $("bCancel").classList.remove("hide"); scrollTo(0, 0); });
  bind("bd", id => { if (confirm("এই ব্যানার ডিলিট করবেন?")) run(() => api("/admin/banner?id=" + encodeURIComponent(id), { method: "DELETE" })); });
  $("cB").innerHTML = D.posts.map(p => `<tr><td>${esc(p.title)}</td><td>${esc(p.category)}</td><td>${p.views}</td><td><button class="btn sm" data-e="${esc(p.id)}">এডিট</button> <button class="btn sm red" data-d="${esc(p.id)}">ডিলিট</button></td></tr>`).join("") || `<tr><td colspan="4">ডেটাবেসে কনটেন্ট নেই (নমুনা ১০টি সাইটে এমনিতেই দেখা যায়)।</td></tr>`;
  $("wB").innerHTML = D.withdrawals.map(w => `<tr><td>${esc((w.created_at || "").slice(0, 10))}</td><td>${esc(w.email)}</td><td>${esc(w.bkash)}</td><td>৳ ${money(w.amount)}</td><td><span class="st ${esc(w.status)}">${esc(w.status)}</span></td><td>${w.status === "Pending" ? `<button class="btn sm" data-a="${esc(w.id)}">Approve</button> <button class="btn sm red" data-r="${esc(w.id)}">Reject</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="6">কোনো রিকোয়েস্ট নেই।</td></tr>`;
  renderUsers();
  renderSubscriptions();
  bind("e", id => { const p = D.posts.find(x => x.id === id); editId = id; $("cT").value = p.title; $("cC").value = p.category; cP.set(p.image || ""); $("cD").value = p.content; $("fTitle").textContent = "কনটেন্ট এডিট"; $("cCancel").classList.remove("hide"); scrollTo(0, 0); });
  bind("d", id => { if (confirm("এই কনটেন্ট ডিলিট করবেন?")) run(() => api("/admin/post?id=" + encodeURIComponent(id), { method: "DELETE" })); });
  bind("a", id => run(() => api("/admin/withdraw", { method: "POST", body: { id, action: "approve" } })));
  bind("r", id => { if (confirm("রিজেক্ট করলে টাকা ইউজারের ওয়ালেটে ফেরত যাবে। নিশ্চিত?")) run(() => api("/admin/withdraw", { method: "POST", body: { id, action: "reject" } })); });
}

function renderUsers() {
  const q = ($("userSearch").value || "").trim().toLowerCase();
  const plan = $("userPlanFilter").value;
  const users = D.users.filter(u => {
    if (plan && (u.plan || "free") !== plan) return false;
    if (!q) return true;
    return [u.name, u.email, u.mobile, u.unique_id, u.id].filter(Boolean).join(" ").toLowerCase().includes(q);
  });
  $("uB").innerHTML = users.map(u => {
    const premium = u.plan === "premium" && Number(u.premium_expires || 0) > Date.now();
    const planButtons = premium
      ? `<button class="btn sm" data-plan="premium">Renew +1y</button> <button class="btn sm red" data-plan="free">Make free</button> `
      : `<button class="btn sm" data-plan="premium">Make premium</button> `;
    return `<tr><td>${esc(u.name || "-")}</td><td class="num">${esc(u.unique_id || "-")}</td><td>${esc(u.email)}</td><td class="num">${esc(u.mobile || "-")}</td><td>${u.age || "-"}</td><td class="num">${esc(u.bkash || "-")}</td><td>${u.total_views}</td><td>৳ ${money(u.balance)}</td><td>${premium ? "👑 Premium" : "Free"}${premium ? `<br><small>${esc(new Date(Number(u.premium_expires) + 6 * 36e5).toISOString().slice(0, 10))}</small>` : ""}</td><td>${u.banned ? "Banned" : "Active"}${u.sec_question ? ' <span title="সিকিউরিটি প্রশ্ন সেট আছে">🔐</span>' : ' <span title="সিকিউরিটি প্রশ্ন নেই — পাসওয়ার্ড রিকভারি করা যাবে না">⚠️</span>'}</td><td>${planButtons}<button class="btn sm" data-b="${esc(u.id)}">ব্যালেন্স</button> <button class="btn sm" data-pw="${esc(u.id)}">পাসওয়ার্ড</button> <button class="btn sm ${u.banned ? "" : "red"}" data-x="${esc(u.id)}">${u.banned ? "Unban" : "Ban"}</button></td></tr>`;
  }).join("") || `<tr><td colspan="11">কোনো ইউজার পাওয়া যায়নি।</td></tr>`;
  // Rebind the existing edit controls after filtering changes the rows.
  bind("b", id => {
    const u = D.users.find(x => x.id === id), v = prompt(`নতুন ব্যালেন্স টাকায় (বর্তমান ${money(u.balance)}):`, money(u.balance));
    if (v === null) return; const n = parseFloat(v); if (isNaN(n) || n < 0) return alert("সঠিক সংখ্যা দিন।");
    run(() => api("/admin/user", { method: "POST", body: { id, balance: n } }));
  });
  bind("pw", id => {
    const u = D.users.find(x => x.id === id), v = prompt(`${u.email} এর জন্য নতুন পাসওয়ার্ড দিন (৮+ অক্ষর, অক্ষর ও সংখ্যা):`);
    if (v) run(() => api("/admin/user", { method: "POST", body: { id, password: v } }));
  });
  bind("x", id => { const u = D.users.find(x => x.id === id); run(() => api("/admin/user", { method: "POST", body: { id, banned: !u.banned } })); });
  bind("plan", (id, button) => {
    const plan = button.dataset.plan;
    if (plan === "free" && !confirm("এই ইউজারের প্রিমিয়াম সুবিধা বন্ধ করবেন?")) return;
    run(() => api("/admin/user", { method: "POST", body: { id, plan } }));
  });
}

function renderSubscriptions() {
  const q = ($("subSearch").value || "").trim().toLowerCase();
  const status = $("subStatusFilter").value;
  const rows = (D.subscriptions || []).filter(s => {
    if (status && s.status !== status) return false;
    if (!q) return true;
    return [s.user_name, s.email, s.user_mobile, s.unique_id, s.bkash_number, s.transaction_id].filter(Boolean).join(" ").toLowerCase().includes(q);
  });
  $("sB").innerHTML = rows.map(s => `<tr><td><b>${esc(s.user_name || s.email)}</b><br><small>${esc(s.email)}<br><span class="num">${esc(s.user_mobile || "-")}</span></small></td><td class="num">${esc(s.unique_id || "-")}</td><td class="num">${esc(s.bkash_number)}</td><td>${esc(s.transaction_id)}</td><td>৳ ${money(s.amount)}</td><td>${esc((s.created_at || "").slice(0, 10))}<br><small>${esc(s.duration_days || 365)} দিন</small></td><td>${esc((s.reviewed_at || "-").slice(0, 10))}</td><td><span class="st ${esc(s.status)}">${esc(s.status)}</span></td><td>${s.status === "Pending" ? `<button class="btn sm" data-sa="${esc(s.id)}">Approve</button> <button class="btn sm red" data-sr="${esc(s.id)}">Reject</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="9">কোনো সাবস্ক্রিপশন আবেদন নেই।</td></tr>`;
  bind("sa", id => run(() => api("/admin/subscription", { method: "POST", body: { id, action: "approve" } })));
  bind("sr", id => { if (confirm("এই পেমেন্ট আবেদন রিজেক্ট করবেন?")) run(() => api("/admin/subscription", { method: "POST", body: { id, action: "reject" } })); });
}
$("userSearch").oninput = renderUsers;
$("userPlanFilter").onchange = renderUsers;
$("subSearch").oninput = renderSubscriptions;
$("subStatusFilter").onchange = renderSubscriptions;

function bind(k, fn) { document.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = () => fn(b.dataset[k], b)); }

function resetForm() { editId = null; ["cT", "cD"].forEach(i => $(i).value = ""); cP.clear(); $("fTitle").textContent = "নতুন কনটেন্ট"; $("cCancel").classList.add("hide"); }
$("cCancel").onclick = resetForm;
/* ----- image pickers: crop client-side, upload to /admin/upload, keep the returned URL ----- */
const cropTo = (file, tw, th) => new Promise((res, rej) => {
  const fr = new FileReader();
  fr.onerror = rej;
  fr.onload = () => {
    const img = new Image();
    img.onerror = rej;
    img.onload = () => {
      const ar = tw / th, w = img.width, h = img.height;
      let sw, sh; if (w / h > ar) { sh = h; sw = h * ar; } else { sw = w; sh = w / ar; } // center-crop to the target ratio
      const sx = (w - sw) / 2, sy = (h - sh) / 2;
      const ow = Math.min(tw, Math.max(320, Math.round(sw))), oh = Math.round(ow / ar);
      const c = document.createElement("canvas"); c.width = ow; c.height = oh;
      c.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, ow, oh);
      let q = 0.85, out = c.toDataURL("image/jpeg", q);
      while (out.length > 500000 && q > 0.5) { q -= 0.12; out = c.toDataURL("image/jpeg", q); } // stay well under the D1 row limit
      res(out);
    };
    img.src = fr.result;
  };
  fr.readAsDataURL(file);
});
async function uploadImage(file, tw, th) {
  const data = await cropTo(file, tw, th);
  const r = await api("/admin/upload", { method: "POST", body: { data } });
  return r.url;
}
function makePicker(f, box, prevW, prev, del, tw, th) {
  const input = $(f), bx = $(box), pw = $(prevW), pv = $(prev);
  let url = "";
  const sync = () => { bx.classList.toggle("hide", !!url); pw.classList.toggle("hide", !url); if (url) pv.src = url; };
  bx.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0]; if (!file) return;
    bx.disabled = true; bx.style.opacity = ".6";
    try { url = await uploadImage(file, tw, th); sync(); }
    catch (e) { alert("ছবি আপলোড করা যায়নি: " + (e.code === "image_too_big" ? "ছবি খুব বড়।" : e.message || "অজানা সমস্যা")); }
    bx.disabled = false; bx.style.opacity = ""; input.value = "";
  };
  $(del).onclick = () => { url = ""; sync(); };
  sync();
  return { get: () => url, set: u => { url = u || ""; sync(); }, clear: () => { url = ""; sync(); } };
}
const cP = makePicker("cImgFile", "cUpBox", "cUpPrevW", "cUpPrev", "cUpDel", 1280, 720);      // content: YouTube thumbnail size
const bP = makePicker("bImgFile", "bUpBox", "bUpPrevW", "bUpPrev", "bUpDel", 1600, 600);      // banner desktop
const bM = makePicker("bMImgFile", "bMUpBox", "bMUpPrevW", "bMUpPrev", "bMUpDel", 1280, 720);  // banner mobile: YouTube thumbnail size
$("cSave").onclick = async () => {
  const body = { id: editId, title: $("cT").value.trim(), category: $("cC").value, image: cP.get(), content: $("cD").value.trim() }, m = $("cM");
  if (!body.title || !body.content) { m.className = "msg err"; m.textContent = "শিরোনাম ও বিবরণ দিন।"; return; }
  try { await api("/admin/post", { method: "POST", body }); m.className = "msg ok"; m.textContent = "সেভ হয়েছে।"; resetForm(); await loadAll(); }
  catch (e) { m.className = "msg err"; m.textContent = "সেভ করা যায়নি।"; }
};
function resetBanner() { bannerEdit = null; ["bS", "bC", "bL"].forEach(i => $(i).value = ""); bP.clear(); bM.clear(); $("bActive").checked = true; $("bOrd").value = 0; $("bTitle").textContent = "নতুন হিরো ব্যানার"; $("bCancel").classList.add("hide"); }
$("bCancel").onclick = resetBanner;
$("bSave").onclick = async () => {
  const m = $("bM");
  const body = { id: bannerEdit, subtitle: $("bS").value.trim(), image: bP.get(), mobile_image: bM.get(), cta_label: $("bC").value.trim(), cta_target: $("bL").value.trim(), active: $("bActive").checked ? 1 : 0, ord: parseInt($("bOrd").value, 10) || 0 };
  try { await api("/admin/banner", { method: "POST", body }); m.className = "msg ok"; m.textContent = "সেভ হয়েছে।"; resetBanner(); await loadAll(); }
  catch (e) { m.className = "msg err"; m.textContent = "সেভ করা যায়নি।"; }
};
$("seedBtn").onclick = async () => {
  const m = $("cM");
  try { const r = await api("/admin/seed", { method: "POST", body: { posts: SEED.map(({ title, category, content }) => ({ title, category, content })) } }); m.className = "msg ok"; m.textContent = r.added ? `${r.added}টি নমুনা কনটেন্ট লোড হয়েছে। এখন এডিট বা ডিলিট করতে পারবেন।` : "সব নমুনা কনটেন্ট আগেই লোড করা আছে।"; await loadAll(); }
  catch (e) { m.className = "msg err"; m.textContent = "লোড করা যায়নি।"; }
};
/* ----- factory reset (Overview tab): wipe accounts, or wipe absolutely everything ----- */
const resetMsg = (ok, tx) => { const m = $("resetMsg"); if (m) { m.className = "msg " + (ok ? "ok" : "err"); m.textContent = tx; } };
$("resetUsers").onclick = async () => {
  if (!confirm("সত্যিই সব ইউজার অ্যাকাউন্ট মুছে ফেলবেন?\n\nসব প্রোফাইল, ব্যালেন্স, ভিউ, উইথড্র ও প্রিমিয়াম আবেদন চিরতরে মুছে যাবে। কনটেন্ট ও ব্যানার থাকবে। এই কাজ undo করা যাবে না।")) return;
  try { await api("/admin/reset-users", { method: "POST" }); resetMsg(true, "হয়ে গেছে — সব ইউজার অ্যাকাউন্ট মুছে ফেলা হয়েছে।"); await loadAll(); }
  catch (e) { resetMsg(false, "মুছে ফেলা যায়নি: " + (e.code || e.message)); }
};
$("resetAll").onclick = async () => {
  if (!confirm("পুরো সাইট ফ্রেশ রিসেট করবেন?\n\nসব ইউজার অ্যাকাউন্ট, কনটেন্ট, ব্যানার ও আপলোড করা ছবি মুছে যাবে। সাইটটি একদম নতুনের মতো হয়ে যাবে (নমুনা কনটেন্ট দেখাবে)। এই কাজ undo করা যাবে না।")) return;
  if (!confirm("শেষবার নিশ্চিত করুন: সত্যিই সব ডাটা মুছে ফেলবেন?")) return;
  try { await api("/admin/reset-all", { method: "POST" }); resetMsg(true, "হয়ে গেছে — পুরো সাইট ফ্রেশ রিসেট করা হয়েছে।"); await loadAll(); }
  catch (e) { resetMsg(false, "রিসেট করা যায়নি: " + (e.code || e.message)); }
};
init();
