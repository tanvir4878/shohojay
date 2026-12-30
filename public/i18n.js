// i18n: UI strings in Bangla (bn) and English (en). Content (posts) stays as authored.
export const CATS = [
  { bn: "টেকনোলজি", en: "Technology" },
  { bn: "স্বাস্থ্য ও লাইফস্টাইল", en: "Health & Lifestyle" },
  { bn: "ইসলামিক", en: "Islamic" },
  { bn: "সাধারণ জ্ঞান", en: "General Knowledge" },
  { bn: "গল্প", en: "Stories" }
];
export const catEn = bn => (CATS.find(c => c.bn === bn) || {}).en || bn;
export const catBn = en => (CATS.find(c => c.en === en) || {}).bn || en;

const S = {
  bn: {
    menu: "মেনু", openMenu: "মেনু খুলুন", close: "বন্ধ করুন", navLabel: "নেভিগেশন",
    home: "হোম", content: "কনটেন্ট", how: "কীভাবে কাজ করে", about: "আমাদের সম্পর্কে", contact: "যোগাযোগ",
    dash: "ড্যাশবোর্ড", login: "লগইন / সাইন আপ", profile: "প্রোফাইল", logout: "লগআউট", reg: "নতুন অ্যাকাউন্ট",
    slogan: "লেখা পড়ুন, ভিউ করুন, আয় করুন বিকাশে", sloganSub: "প্রতিদিন নতুন নতুন লেখা পড়ুন। প্রতিটি বৈধ ভিউ আপনার ওয়ালেটে জমা হবে, ১০ টাকা হলেই টাকা তুলতে পারবেন।",
    start: "পড়া শুরু করুন", learn: "কীভাবে কাজ করে",
    per200: "প্রতি ২০০ ভিউতে", minwd: "ন্যূনতম উইথড্র", bkashPay: "bKash পার্সোনাল নম্বরে পেমেন্ট", read8: "৮ সেকেন্ড পড়লেই ভিউ গণনা",
    howTitle: "কীভাবে আয় করবেন", step1t: "অ্যাকাউন্ট খুলুন", step1d: "নাম, জন্ম তারিখ ও ইমেইল দিয়ে বিনামূল্যে সাইন আপ করুন।",
    step2t: "লেখা পড়ুন", step2d: "পছন্দের লেখা খুলে কয়েক সেকেন্ড পড়লেই বৈধ ভিউ যোগ হবে।",
    step3t: "টাকা তুলুন", step3d: "ব্যালেন্স ১০ টাকা হলে বিকাশ নম্বর দিয়ে উইথড্র রিকোয়েস্ট করুন।",
    allContent: "সব কনটেন্ট", searchPh: "লেখা খুঁজুন...", noPosts: "কোনো লেখা পাওয়া যায়নি।", read: "পড়ুন",
    catTitle: "ক্যাটেগরি", recentTitle: "সাম্প্রতিক কনটেন্ট", randomTitle: "র‍্যান্ডম কনটেন্ট", theme: "থিম", lang: "ভাষা",
    page: "পাতা", prev: "আগে", next: "পরে", of: "এর", posts: "টি কনটেন্ট", views: "ভিউ",
    quickLinks: "দ্রুত লিংক", category: "ক্যাটেগরি", support: "সহায়তা", payment: "পেমেন্ট নীতি", terms: "শর্তাবলি", privacy: "গোপনীয়তা নীতি",
    aboutSite: "লেখা পড়ার মাধ্যমে সহজে আয়ের বাংলা প্ল্যাটফর্ম।", loading: "লোড হচ্ছে...",
    welcome: "স্বাগতম", balance: "বর্তমান ব্যালেন্স", totalEarned: "মোট আয়", totalViews: "মোট ভিউ",
    nextEarn: "পরবর্তী ০.১৫ ৳ পর্যন্ত", weekViews: "গত ৭ দিনের ভিউ", bkashNum: "বিকাশ নম্বর", save: "সেভ করুন",
    withdraw: "টাকা তুলুন", amt: "পরিমাণ (৳)", wdReq: "উইথড্র রিকোয়েস্ট", wdHist: "উইথড্র হিস্ট্রি", date: "তারিখ", amount: "পরিমাণ", status: "স্ট্যাটাস",
    cp: "পাসওয়ার্ড পরিবর্তন", curPass: "বর্তমান পাসওয়ার্ড", newPass: "নতুন পাসওয়ার্ড", change: "পরিবর্তন করুন",
    toDash: "ড্যাশবোর্ড", uploadPhoto: "ছবি আপলোড", photo: "আপনার ছবি", details: "আপনার তথ্য", personalInfo: "নিবন্ধনকালীন ব্যক্তিগত তথ্য",
    todayV: "আজকের ভিউ", weekV: "সাপ্তাহিক (৭ দিন)", monthV: "মাসিক (৩০ দিন)", accAge: "অ্যাকাউন্ট তৈরি", banned: "অ্যাকাউন্ট ব্যান করা",
    back: "ফিরে যান", backHome: "হোমে ফিরুন", notFound: "পাতা পাওয়া যায়নি", goHome: "হোমে যান",
    all: "সব", pContent: "পূর্ণ কনটেন্ট", loginToEarn: "ভিউয়ের আয় পেতে লগইন করুন।", wait: "অপেক্ষা করুন...",
    counted: "✅ ভিউ গণনা হয়েছে!", already: "আজ এই লেখার ভিউ আপনি আগেই পেয়েছেন। অন্য লেখা পড়ুন।",
    wallet: "ওয়ালেট", quickAct: "কুইক অ্যাকশন", memberSince: "সদস্য হয়েছেন", acctSet: "অ্যাকাউন্ট সেটিংস", approx: "প্রায়",
    photoSaved: "ছবি সেভ হয়েছে।", wdNone: "এখনো কোনো উইথড্র নেই।",
    light: "লাইট", dark: "ডার্ক", bnName: "বাংলা", enName: "English"
  },
  en: {
    menu: "Menu", openMenu: "Open menu", close: "Close", navLabel: "Navigation",
    home: "Home", content: "Content", how: "How it works", about: "About us", contact: "Contact",
    dash: "Dashboard", login: "Login / Sign up", profile: "Profile", logout: "Logout", reg: "New account",
    slogan: "Read articles, view them, earn in bKash", sloganSub: "Read fresh articles every day. Every valid view adds to your wallet — withdraw once you reach 10 Taka.",
    start: "Start reading", learn: "How it works",
    per200: "Per 200 views", minwd: "Min withdrawal", bkashPay: "Paid to your bKash number", read8: "Read 8 seconds to count a view",
    howTitle: "How you earn", step1t: "Create an account", step1d: "Sign up free with your name, birth date and email.",
    step2t: "Read articles", step2d: "Open any article and read a few seconds to earn a valid view.",
    step3t: "Withdraw money", step3d: "When balance reaches 10 Taka, request a withdrawal to your bKash number.",
    allContent: "All content", searchPh: "Search articles...", noPosts: "No articles found.", read: "Read",
    catTitle: "Categories", recentTitle: "Recent content", randomTitle: "Random content", theme: "Theme", lang: "Language",
    page: "Page", prev: "Prev", next: "Next", of: "of", posts: "articles", views: "views",
    quickLinks: "Quick links", category: "Category", support: "Support", payment: "Payment policy", terms: "Terms", privacy: "Privacy policy",
    aboutSite: "A Bangla platform to earn easily by reading articles.", loading: "Loading...",
    welcome: "Welcome", balance: "Current balance", totalEarned: "Total earned", totalViews: "Total views",
    nextEarn: "Until next 0.15 ৳", weekViews: "Last 7 days views", bkashNum: "bKash number", save: "Save",
    withdraw: "Withdraw", amt: "Amount (৳)", wdReq: "Withdrawal request", wdHist: "Withdrawal history", date: "Date", amount: "Amount", status: "Status",
    cp: "Change password", curPass: "Current password", newPass: "New password", change: "Change",
    toDash: "Dashboard", uploadPhoto: "Upload photo", photo: "Your photo", details: "Your details", personalInfo: "Personal info from sign-up",
    todayV: "Today's views", weekV: "Weekly (7 days)", monthV: "Monthly (30 days)", accAge: "Account created", banned: "Account banned",
    back: "Go back", backHome: "Back home", notFound: "Page not found", goHome: "Go home",
    all: "All", pContent: "Full content", loginToEarn: "Login to earn from views.", wait: "Please wait...",
    counted: "✅ View counted!", already: "You already earned from this article today. Read another one.",
    wallet: "Wallet", quickAct: "Quick actions", memberSince: "Member since", acctSet: "Account settings", approx: "approx.",
    photoSaved: "Photo saved.", wdNone: "No withdrawals yet.",
    light: "Light", dark: "Dark", bnName: "বাংলা", enName: "English"
  }
};
export const STR = S;
export const t = (k, lang) => (S[lang] && S[lang][k] != null ? S[lang][k] : (S.bn[k] != null ? S.bn[k] : k));
