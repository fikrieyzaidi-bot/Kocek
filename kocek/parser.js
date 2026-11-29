// Kocek bank-alert parser: turns a bank/e-wallet notification, SMS or email into a transaction.
// Used by the app (browser) and by node tests. Returns null for anything that isn't a money movement.
(function (root) {
  "use strict";
  const BANKS = [
    ["CIMB", /\bcimb\b|octo/i], ["Maybank", /maybank|\bmae\b|m2u/i], ["Alliance", /alliance/i],
    ["Touch 'n Go", /touch\s*'?n\s*go|\btng\b|tngdigital/i], ["GX Bank", /gx\s*bank|gxbank/i], ["Ryt Bank", /\bryt\b/i],
    ["RHB", /\brhb\b/i], ["Public Bank", /public\s*bank|\bpbe\b/i], ["Hong Leong", /hong\s*leong|\bhlb\b/i],
    ["Bank Islam", /bank\s*islam/i], ["AmBank", /ambank/i], ["BSN", /\bbsn\b/i], ["Bank Rakyat", /rakyat/i],
    ["Boost", /\bboost\b/i], ["GrabPay", /grabpay|\bgrab\b/i], ["ShopeePay", /shopee/i], ["BigPay", /bigpay/i],
    ["UOB", /\buob\b/i], ["OCBC", /\bocbc\b/i], ["Standard Chartered", /standard\s*chartered/i], ["Affin", /affin/i], ["Agrobank", /agro/i]
  ];
  const IGNORE = /\b(otp|tac|one[- ]time|verification code|kod pengesahan|promo|cashback offer|win up to|limited time|reminder to pay|due date|statement is ready)\b/i;
  const IN_RE = /\b(received|receive|credited|credit(?:ed)? to|deposit(?:ed)?|incoming|transfer(?:red)? to you|refund(?:ed)?|top[- ]?up successful|reload successful|masuk|diterima|terima|menerima|dikreditkan|money in)\b/i;
  const OUT_RE = /\b(paid|payment|debited|debit|spent|purchase|transaction of|transferred to|(?:you(?:'ve| have)?|has been) transferred|transfer of|sent|money out|withdrawal|withdrawn|charged|bayaran|dibayar|pembelian|pindahan ke|dikeluarkan)\b/i;
  const AMT_RE = /(?:RM|MYR)\s?([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i;
  const NAME_STOP = "(?=\\s+(?:via|on|at|for|ref(?:erence)?|recipient|using|with|into|to your|has|was|is|dated|pada|melalui)\\b|[.,;:!\\n]|\\s+\\d|$)";
  const FROM_RE = new RegExp("\\b(?:from|daripada|dari)\\s+([A-Za-z0-9][A-Za-z0-9 .&'@/-]{1,40}?)" + NAME_STOP, "i");
  const TO_RE = new RegExp("\\b(?:to|kepada|at|ke)\\s+([A-Za-z0-9][A-Za-z0-9 .&'@/-]{1,40}?)" + NAME_STOP, "i");
  const NOT_NAMES = /^(your|you|account|acc|a\/c|ewallet|e-wallet|wallet|savings|current|the|my|card|duitnow)\b/i;

  function detectBank(text) { for (const [n, re] of BANKS) if (re.test(text)) return n; return ""; }
  function cleanName(s) { if (!s) return ""; s = s.trim().replace(/\s{2,}/g, " ").replace(/[-/]+$/, "").trim(); return NOT_NAMES.test(s) ? "" : s; }

  function parseAlert(raw, hint) {
    if (!raw) return null;
    const text = String(raw).replace(/\s+/g, " ").trim();
    if (IGNORE.test(text)) return null;
    const m = text.match(AMT_RE);
    if (!m) return null;
    const amount = Math.round(parseFloat(m[1].replace(/,/g, "")) * 100) / 100;
    if (!(amount > 0)) return null;
    // Decide direction from the keyword nearest to the amount
    const inM = IN_RE.exec(text), outM = OUT_RE.exec(text);
    let type = null;
    if (inM && !outM) type = "income";
    else if (outM && !inM) type = "expense";
    else if (inM && outM) type = Math.abs(inM.index - m.index) <= Math.abs(outM.index - m.index) ? "income" : "expense";
    if (!type) return null;
    const who = type === "income" ? (text.match(FROM_RE) || [])[1] : (text.match(TO_RE) || [])[1];
    const bank = detectBank((hint || "") + " " + text);
    return { type, amount, counterparty: cleanName(who), bank, text };
  }
  const api = { parseAlert, detectBank };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KocekParser = api;
})(this);
