// Display settings. The real rules are enforced by the server in src/worker.js: keep the numbers in sync.
// NOTE: the exact payout per view is intentionally NOT part of the public site. The UI only
// shows an approximate range (RATE_HINT_MIN–RATE_HINT_MAX taka per BATCH_VIEWS valid views)
// so readers get a rough idea without the fixed rate being published anywhere.
export const BATCH_VIEWS = 200, MIN_WITHDRAW = 10, MIN_AGE = 18;
export const RATE_HINT_MIN = 0.15, RATE_HINT_MAX = 0.5; // display-only, approximate taka per batch
export const PREMIUM_PRICE = 650, PREMIUM_DAYS = 365;
export const CONTACT_EMAIL = "support@shohojay.com";
export const SOCIAL = { Facebook: "https://facebook.com/", YouTube: "https://youtube.com/", Telegram: "https://t.me/" };
