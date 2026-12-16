import { SEED } from "./seed.js";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = p => ((p || 0) / 100).toFixed(2);
let D = { users: [], posts: [], withdrawals: [], banners: [], totalViews: 0 }, editId = null, bannerEdit = null;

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
  $("ov").innerHTML = [["মোট ইউজার", D.users.length], ["মোট কনটেন্ট (ডেটাবেস)", D.posts.length], ["সাইটের মোট ভিউ", D.totalViews], ["পেন্ডিং উইথড্র", "৳ " + money(pend)]].map(([l, v]) => `<div class="card stat"><small>${l}</small><b>${v}</b></div>`).join("");
  $("bB").innerHTML = (D.banners || []).map(b => `<tr><td>${esc(b.title)}</td><td>${b.ord || 0}</td><td>${b.active ? "সক্রিয়" : "বন্ধ"}</td><td><button class="btn sm" data-be="${esc(b.id)}">এডিট</button> <button class="btn sm red" data-bd="${esc(b.id)}">ডিলিট</button></td></tr>`).join("") || `<tr><td colspan="4">কোনো ব্যানার নেই।</td></tr>`;
  bind("be", id => { const b = (D.banners || []).find(x => x.id === id); bannerEdit = id; $("bT").value = b.title; $("bS").value = b.subtitle || ""; $("bI").value = b.image || ""; $("bC").value = b.cta_label || ""; $("bL").value = b.cta_target || ""; $("bActive").checked = !!b.active; $("bOrd").value = b.ord || 0; $("bTitle").textContent = "ব্যানার এডিট"; $("bCancel").classList.remove("hide"); scrollTo(0, 0); });
  bind("bd", id => { if (confirm("এই ব্যানার ডিলিট করবেন?")) run(() => api("/admin/banner?id=" + encodeURIComponent(id), { method: "DELETE" })); });
  $("cB").innerHTML = D.posts.map(p => `<tr><td>${esc(p.title)}</td><td>${esc(p.category)}</td><td>${p.views}</td><td><button class="btn sm" data-e="${esc(p.id)}">এডিট</button> <button class="btn sm red" data-d="${esc(p.id)}">ডিলিট</button></td></tr>`).join("") || `<tr><td colspan="4">ডেটাবেসে কনটেন্ট নেই (নমুনা ১০টি সাইটে এমনিতেই দেখা যায়)।</td></tr>`;
  $("wB").innerHTML = D.withdrawals.map(w => `<tr><td>${esc((w.created_at || "").slice(0, 10))}</td><td>${esc(w.email)}</td><td>${esc(w.bkash)}</td><td>৳ ${money(w.amount)}</td><td><span class="st ${esc(w.status)}">${esc(w.status)}</span></td><td>${w.status === "Pending" ? `<button class="btn sm" data-a="${esc(w.id)}">Approve</button> <button class="btn sm red" data-r="${esc(w.id)}">Reject</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="6">কোনো রিকোয়েস্ট নেই।</td></tr>`;
  $("uB").innerHTML = D.users.map(u => `<tr><td>${esc(u.name || "-")}</td><td>${esc(u.email)}</td><td>${esc(u.mobile || "-")}</td><td>${u.age || "-"}</td><td>${esc(u.bkash || "-")}</td><td>${u.total_views}</td><td>৳ ${money(u.balance)}</td><td>${u.banned ? "Banned" : "Active"}</td><td><button class="btn sm" data-b="${esc(u.id)}">ব্যালেন্স</button> <button class="btn sm" data-pw="${esc(u.id)}">পাসওয়ার্ড</button> <button class="btn sm ${u.banned ? "" : "red"}" data-x="${esc(u.id)}">${u.banned ? "Unban" : "Ban"}</button></td></tr>`).join("");
  bind("e", id => { const p = D.posts.find(x => x.id === id); editId = id; $("cT").value = p.title; $("cC").value = p.category; $("cI").value = p.image || ""; $("cD").value = p.content; $("fTitle").textContent = "কনটেন্ট এডিট"; $("cCancel").classList.remove("hide"); scrollTo(0, 0); });
  bind("d", id => { if (confirm("এই কনটেন্ট ডিলিট করবেন?")) run(() => api("/admin/post?id=" + encodeURIComponent(id), { method: "DELETE" })); });
  bind("a", id => run(() => api("/admin/withdraw", { method: "POST", body: { id, action: "approve" } })));
  bind("r", id => { if (confirm("রিজেক্ট করলে টাকা ইউজারের ওয়ালেটে ফেরত যাবে। নিশ্চিত?")) run(() => api("/admin/withdraw", { method: "POST", body: { id, action: "reject" } })); });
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
}
function bind(k, fn) { document.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = () => fn(b.dataset[k])); }

function resetForm() { editId = null; ["cT", "cI", "cD"].forEach(i => $(i).value = ""); $("fTitle").textContent = "নতুন কনটেন্ট"; $("cCancel").classList.add("hide"); }
$("cCancel").onclick = resetForm;
$("cSave").onclick = async () => {
  const body = { id: editId, title: $("cT").value.trim(), category: $("cC").value, image: $("cI").value.trim(), content: $("cD").value.trim() }, m = $("cM");
  if (!body.title || !body.content) { m.className = "msg err"; m.textContent = "শিরোনাম ও বিবরণ দিন।"; return; }
  try { await api("/admin/post", { method: "POST", body }); m.className = "msg ok"; m.textContent = "সেভ হয়েছে।"; resetForm(); await loadAll(); }
  catch (e) { m.className = "msg err"; m.textContent = e.code === "bad_image" ? "ইমেজ URL http:// বা https:// দিয়ে শুরু হতে হবে।" : "সেভ করা যায়নি।"; }
};
async function readBannerImage(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => { const img = new Image(); img.onload = () => {
      const max = 1600; let w = img.width, h = img.height;
      if (w > max || h > max) { const r = Math.min(max / w, max / h); w = Math.round(w * r); h = Math.round(h * r); }
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d").drawImage(img, 0, 0, w, h);
      res(c.toDataURL("image/jpeg", 0.85));
    }; img.onerror = rej; img.src = fr.result; };
    fr.onerror = rej; fr.readAsDataURL(file);
  });
}
function resetBanner() { bannerEdit = null; ["bT", "bS", "bI", "bC", "bL"].forEach(i => $(i).value = ""); $("bFile").value = ""; $("bActive").checked = true; $("bOrd").value = 0; $("bTitle").textContent = "নতুন হিরো ব্যানার"; $("bCancel").classList.add("hide"); }
$("bCancel").onclick = resetBanner;
$("bSave").onclick = async () => {
  const m = $("bM");
  if (!$("bT").value.trim()) { m.className = "msg err"; m.textContent = "শিরোনাম দিন।"; return; }
  let image = $("bI").value.trim();
  const file = $("bFile").files[0];
  if (file) {
    if (file.size > 2500000) { m.className = "msg err"; m.textContent = "ছবি খুব বড় (সর্বোচ্চ ~২.৫ এমবি)।"; return; }
    try { image = await readBannerImage(file); } catch (e) { m.className = "msg err"; m.textContent = "ছবি পড়া যায়নি।"; return; }
  }
  const body = { id: bannerEdit, title: $("bT").value.trim(), subtitle: $("bS").value.trim(), image, cta_label: $("bC").value.trim(), cta_target: $("bL").value.trim(), active: $("bActive").checked ? 1 : 0, ord: parseInt($("bOrd").value, 10) || 0 };
  try { await api("/admin/banner", { method: "POST", body }); m.className = "msg ok"; m.textContent = "সেভ হয়েছে।"; resetBanner(); await loadAll(); }
  catch (e) { m.className = "msg err"; m.textContent = e.code === "bad_image" ? "ইমেজ URL http:// বা https:// দিয়ে শুরু হতে হবে, অথবা ছবি আপলোড করুন।" : "সেভ করা যায়নি।"; }
};
$("seedBtn").onclick = async () => {
  const m = $("cM");
  try { const r = await api("/admin/seed", { method: "POST", body: { posts: SEED.map(({ title, category, content }) => ({ title, category, content })) } }); m.className = "msg ok"; m.textContent = r.added ? `${r.added}টি নমুনা কনটেন্ট লোড হয়েছে। এখন এডিট বা ডিলিট করতে পারবেন।` : "সব নমুনা কনটেন্ট আগেই লোড করা আছে।"; await loadAll(); }
  catch (e) { m.className = "msg err"; m.textContent = "লোড করা যায়নি।"; }
};
init();
