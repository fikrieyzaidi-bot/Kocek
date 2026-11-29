// Kocek e-statement reader: turns the text of a bank (debit) or credit-card statement into transactions.
// Runs fully on the device. PDF text comes from PDF.js as positioned text items; CSV/Excel come as rows.
// Works in the browser (window.KocekStatement) and in node (module.exports) for tests.
(function (root) {
  "use strict";
  const MONTHS = { jan: 1, feb: 2, mar: 3, mac: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, ogo: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, dis: 12 };
  const MON_RE = "(?:jan|feb|mar|mac|apr|may|mei|jun|jul|aug|ogo|sep|oct|okt|nov|dec|dis)[a-z]*";
  const DATE_START = new RegExp("^\\s*(\\d{1,2}[\\/\\-.]\\d{1,2}(?:[\\/\\-.]\\d{2,4})?|\\d{1,2}[ \\-]?" + MON_RE + "(?:[ ,]+\\d{4}|-\\d{2,4})?|\\d{4}-\\d{2}-\\d{2})(?=\\s|$)", "i");
  const FULL_DATE_G = new RegExp("\\b(\\d{1,2}[\\/\\-.]\\d{1,2}[\\/\\-.]\\d{4}|\\d{1,2}[ \\-]" + MON_RE + "[ \\-,]+\\d{4}|\\d{4}-\\d{2}-\\d{2})\\b", "gi");
  const AMT_TOKEN = /^\(?[-+]?(?:RM|MYR)?\s?\d{1,3}(?:,\d{3})*\.\d{2}\)?(?:\s?(?:CR|DR|\+|-))?$/i;
  const AMT_IN_TEXT = /\(?[-+]?(?:RM|MYR)?\s?\d{1,3}(?:,\d{3})*\.\d{2}\)?(?:\s?(?:CR|DR)\b|[+-](?=\s|$))?/gi;
  const OPEN_RE = /(opening balance|beginning balance|balance b\/?f|brought forward|balance from previous|previous (statement )?balance|baki awal|baki dibawa ke hadapan|baki terdahulu)/i;
  const CLOSE_RE = /(closing balance|ending balance|balance c\/?f|carried forward|new balance|baki akhir|baki penutup|current balance)/i;
  const TOTAL_RE = /^\s*(total|jumlah|sub ?total|grand total)\b/i;
  const NOISE_RE = /(page\s*\d|muka surat|halaman|statement date|tarikh penyata|account (no|number)|nombor akaun|continued|bersambung|www\.|https?:|pidm|perbadanan insurans|this is a computer|end of statement|important notice|notis penting)/i;
  const CARD_RE = /(credit card statement|card statement|minimum payment|minimum amount due|payment due date|credit limit|had kredit|penyata kad kredit|bayaran minimum)/i;
  const COLS = { debit: /(debit|withdrawal|withdraw|keluar|money out|paid out)/i, credit: /(credit|deposit|masuk|money in|paid in)/i, balance: /(balance|baki)/i, amount: /(amount|amaun|jumlah)/i };
  const BANKS = [["CIMB", /\bcimb\b/i], ["Maybank", /maybank|malayan banking/i], ["Alliance", /alliance/i], ["Public Bank", /public bank|\bpbe\b/i],
    ["RHB", /\brhb\b/i], ["Hong Leong", /hong leong/i], ["AmBank", /ambank/i], ["Bank Islam", /bank islam/i], ["BSN", /\bbsn\b|bank simpanan/i],
    ["UOB", /\buob\b/i], ["OCBC", /\bocbc\b/i], ["HSBC", /\bhsbc\b/i], ["Standard Chartered", /standard chartered/i], ["Affin", /affin/i],
    ["Bank Rakyat", /bank rakyat/i], ["Agrobank", /agrobank/i], ["GX Bank", /gx ?bank/i], ["Ryt Bank", /\bryt\b/i], ["Touch 'n Go", /touch ?'?n ?go|tng/i]];
  const CAT_HINTS = [
    ["Transport", /grab(?!food)|petronas|shell|petron|caltex|bhpetrol|\btoll\b|plus\b|touch ?n ?go|parking|parkir|mrt|lrt|rapid|ktm|e-?hailing|maxim/i],
    ["Food & Drink", /grabfood|foodpanda|shopeefood|mcd|mcdonald|kfc|starbucks|zus|tealive|restoran|restaurant|cafe|kopitiam|mamak|nasi|bakery|domino|pizza|secret recipe|subway|marrybrown|chagee|bask bear|kenny/i],
    ["Shopping", /shopee|lazada|zalora|aeon|lotus|mydin|giant|jaya grocer|village grocer|99 ?speedmart|kk mart|family ?mart|7-?eleven|watsons|guardian|uniqlo|ikea|mr ?diy|decathlon|apple\.com|amazon|temu/i],
    ["Bills & Utilities", /\btnb\b|tenaga|unifi|tm ?net|maxis|celcom|digi|u ?mobile|yes ?4g|astro|air selangor|syabas|indah water|iwk|time ?dotcom|hotlink|bill ?payment|jompay/i],
    ["Entertainment", /netflix|spotify|youtube|disney|viu|tgv|gsc|cinema|steam|playstation|xbox|apple\.com\/bill|google ?play/i],
    ["Health", /pharmacy|farmasi|clinic|klinik|hospital|caring|alpro|dental|medical/i],
    ["Education", /school|sekolah|university|universiti|ptptn|tuition|udemy|coursera/i],
    ["Travel", /airasia|malaysia airlines|mas\b|agoda|booking\.com|airbnb|hotel|traveloka|trip\.com|firefly|batik air/i],
    ["Housing", /rent|sewa|maintenance fee|management corp|jmb|mc fee|cukai pintu|quit rent|cukai tanah/i],
    ["Gifts & Donations", /zakat|donation|derma|sumbangan|tabung|infaq|wakaf/i],
    ["Salary", /salary|gaji|payroll|elaun|allowance/i],
    ["Refund", /refund|reversal|cashback|rebate|pembalikan/i]];

  const r2 = n => Math.round(n * 100) / 100;
  const z = n => String(n).padStart(2, "0");

  function parseDate(s, ref) {
    s = String(s || "").trim();
    let d, m, y, mm;
    if ((mm = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) { y = +mm[1]; m = +mm[2]; d = +mm[3]; }
    else if ((mm = s.match(/^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$/))) { d = +mm[1]; m = +mm[2]; y = mm[3] ? +mm[3] : null; }
    else if ((mm = s.match(new RegExp("^(\\d{1,2})[ \\-]?(" + MON_RE + ")(?:[ ,]+(\\d{4})|-(\\d{2,4}))?$", "i")))) { d = +mm[1]; m = MONTHS[mm[2].slice(0, 3).toLowerCase()]; y = mm[3] ? +mm[3] : mm[4] ? +mm[4] : null; }
    else return null;
    if (y != null && y < 100) y += 2000;
    if (y == null) { const ry = ref ? +ref.slice(0, 4) : new Date().getFullYear(), rm = ref ? +ref.slice(5, 7) : 12; y = m > rm ? ry - 1 : ry; }
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y > 1990 && y < 2100)) return null;
    return `${y}-${z(m)}-${z(d)}`;
  }
  function parseAmt(s) {
    const t = String(s).trim();
    const cr = /CR$|\+$/i.test(t), dr = /DR$|-$|^\(|^-/i.test(t);
    const v = parseFloat(t.replace(/[^\d.]/g, ""));
    return isNaN(v) ? null : { v: r2(v), cr, dr };
  }
  // Last 4 digits of the account or card number printed on the statement (masked numbers are fine).
  function findLast4(text) {
    const pats = [/(?:card\s*(?:no|number)|nombor\s*kad|card\s*ending)[^0-9X*]{0,12}([0-9X*]{2,}(?:[ \-][0-9X*]{2,}){0,5})(?![\d\/.])/i,
      /(?:account|acct|a\/c|akaun)\s*(?:no|number|nombor|num)?\.?\s*[:#]?\s*([0-9X*]{2,}(?:[ \-][0-9X*]{2,}){0,5})(?![\d\/.])/i,
      /\b(\d{4}[ -]?(?:[X*\d]{4}[ -]?){2}\d{4})\b/];
    for (const re of pats) { const m = text.match(re); if (m) { const d = m[1].replace(/[^0-9]/g, ""); if (d.length >= 4) return d.slice(-4); } }
    return "";
  }
  function detectBank(text) { for (const [n, re] of BANKS) if (re.test(text)) return n; return ""; }
  function guessCategory(desc, type) {
    for (const [name, re] of CAT_HINTS) if (re.test(desc)) { if ((type === "income") === (name === "Salary" || name === "Refund")) return name; }
    return type === "income" ? "Other" : "Other";
  }
  function refDateFrom(text) {
    const sd = text.match(new RegExp("(?:statement date|tarikh penyata|statement period|tempoh penyata)[^0-9a-z]*(\\d{1,2}[\\/\\-.]\\d{1,2}[\\/\\-.]\\d{2,4}|\\d{1,2}[ \\-]" + MON_RE + "[ \\-,]+\\d{2,4})", "i"));
    if (sd) { const d = parseDate(sd[1]); if (d) return d; }
    let best = null; for (const m of text.matchAll(FULL_DATE_G)) { const d = parseDate(m[1]); if (d && (!best || d > best)) best = d; }
    return best;
  }
  function cleanDesc(s) {
    return s.replace(AMT_IN_TEXT, " ").replace(/\b(CR|DR)\b/g, " ").replace(/\s{2,}/g, " ").replace(/^[\s\-–:|*]+|[\s\-–:|*]+$/g, "").trim();
  }

  // ---------- PDF ----------
  function toLines(items) {
    const its = items.filter(i => i.str && i.str.trim()).map(i => ({ str: i.str.trim(), x: i.x, y: i.y, w: i.w || i.str.length * 5 }))
      .sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];
    for (const it of its) {
      const L = lines.length ? lines[lines.length - 1] : null;
      if (L && Math.abs(L.y - it.y) <= 3) L.items.push(it); else lines.push({ y: it.y, items: [it] });
    }
    for (const L of lines) { L.items.sort((a, b) => a.x - b.x); L.text = L.items.map(i => i.str).join(" "); }
    return lines;
  }
  function headerCols(L) {
    const t = L.text.toLowerCase();
    if (!/(date|tarikh|trans)/.test(t)) return null;
    const found = {};
    for (const it of L.items) {
      const s = it.str.toLowerCase();
      for (const [k, re] of Object.entries(COLS)) {
        const m = s.match(re); if (!m || found[k] != null) continue;
        if (k === "amount" && (found.debit != null || found.credit != null)) continue;
        found[k] = it.x + it.w * ((m.index + m[0].length / 2) / Math.max(1, s.length));
      }
    }
    // "Credit" inside "Debit/Credit" style single column -> treat as amount column
    const n = Object.keys(found).length;
    return n >= 2 || (n === 1 && found.amount != null) ? found : null;
  }
  function fromPdfPages(pages) {
    const allText = pages.map(p => p.map(i => i.str).join(" ")).join(" ");
    const ref = refDateFrom(allText);
    const kind = CARD_RE.test(allText) ? "card" : "bank";
    const out = { rows: [], bank: detectBank(allText), kind, last4: findLast4(allText), opening: null, closing: null, warnings: [] };
    let cols = null, last = null;
    for (const page of pages) {
      for (const L of toLines(page)) {
        const hc = headerCols(L); if (hc) { cols = hc; last = null; continue; }
        const text = L.text;
        if (NOISE_RE.test(text)) { last = null; continue; }
        let amts = L.items.filter(i => AMT_TOKEN.test(i.str)).map(i => ({ ...parseAmt(i.str), c: i.x + i.w / 2, s: i.str }));
        // a separate "CR"/"DR" item right after an amount
        L.items.forEach((it, k) => { if (/^(CR|DR)$/i.test(it.str) && k > 0) { const a = amts.find(a => a.s === L.items[k - 1].str); if (a) { a.cr = /CR/i.test(it.str); a.dr = /DR/i.test(it.str); } } });
        if (!amts.length) { const found = text.match(AMT_IN_TEXT) || []; amts = found.map(s => ({ ...parseAmt(s), c: null, s })).filter(a => a.v != null); }
        if (OPEN_RE.test(text)) { if (amts.length) out.opening = amts[amts.length - 1].v * (amts[amts.length - 1].dr && kind === "bank" ? -1 : 1); last = null; continue; }
        if (CLOSE_RE.test(text)) { if (amts.length) out.closing = amts[amts.length - 1].v * (amts[amts.length - 1].dr && kind === "bank" ? -1 : 1); last = null; continue; }
        if (TOTAL_RE.test(text)) { last = null; continue; }
        const dm = text.match(DATE_START);
        const date = dm ? parseDate(dm[1], ref) : null;
        if (date && amts.length) {
          let rest = text.slice(dm[0].length);
          const d2 = rest.match(DATE_START); if (d2 && parseDate(d2[1], ref)) rest = rest.slice(d2[0].length); // card: posting date
          last = { date, desc: cleanDesc(rest), amts, extra: 0 }; out.rows.push(last);
        } else if (!date && amts.length && last && cols && cleanDesc(text).length >= 3 && amts.length <= 3) {
          last = { date: last.date, desc: cleanDesc(text), amts, extra: 0 }; out.rows.push(last);
        } else if (!amts.length && last && last.extra < 2 && text.length <= 70 && !date) {
          last.desc = (last.desc + " " + text).trim(); last.extra++;
        }
      }
    }
    classify(out, cols);
    return out;
  }
  function nearestCol(c, cols) {
    let best = null, bd = 1e9; for (const [k, x] of Object.entries(cols)) { const d = Math.abs(x - c); if (d < bd) { bd = d; best = k; } } return best;
  }
  function classify(out, cols) {
    let prevBal = out.opening;
    for (const r of out.rows) {
      let amt = null, type = null, bal = null;
      const a = r.amts;
      if (cols && a.every(x => x.c != null)) {
        for (const x of a) {
          const k = nearestCol(x.c, cols);
          if (k === "balance") bal = x.v * (x.dr && out.kind === "bank" ? -1 : 1);
          else if (k === "debit") { amt = x.v; type = "expense"; }
          else if (k === "credit") { amt = x.v; type = "income"; }
          else if (k === "amount") { amt = x.v; type = x.cr ? "income" : x.dr ? "expense" : out.kind === "card" ? "expense" : null; }
        }
      }
      if (amt == null) {
        if (a.length >= 2) { amt = a[0].v; bal = a[a.length - 1].v * (a[a.length - 1].dr && out.kind === "bank" ? -1 : 1); type = a[0].cr ? "income" : a[0].dr ? "expense" : null; }
        else { amt = a[0].v; type = a[0].cr ? "income" : a[0].dr ? "expense" : out.kind === "card" ? "expense" : null; }
      }
      // The running balance is the most reliable signal: use it to confirm or fix the direction.
      if (bal != null && prevBal != null) {
        const delta = r2(bal - prevBal);
        if (Math.abs(Math.abs(delta) - amt) < 0.011) type = delta > 0 ? "income" : "expense";
      }
      if (!type) { type = "expense"; r.guess = true; }
      if (bal != null) prevBal = bal;
      r.amount = amt; r.type = type; r.balance = bal;
      if (out.kind === "card" && type === "income" && /payment|bayaran|thank you|terima kasih|pymt/i.test(r.desc)) r.cardPayment = true;
      r.category = guessCategory(r.desc, type);
      delete r.amts; delete r.extra;
    }
    out.rows = out.rows.filter(r => r.amount > 0);
    if (out.rows.length) { const ds = out.rows.map(r => r.date).sort(); out.from = ds[0]; out.to = ds[ds.length - 1]; }
    if (out.rows.some(r => r.guess)) out.warnings.push("Some money-in/money-out directions were guessed — please check the colours.");
    return out;
  }

  // ---------- CSV / Excel ----------
  function fromTable(rows) {
    rows = rows.map(r => (r || []).map(c => c == null ? "" : c));
    const flat = rows.slice(0, 40).map(r => r.join(" ")).join(" ");
    const out = { rows: [], bank: detectBank(flat), kind: CARD_RE.test(flat) ? "card" : "bank", last4: findLast4(flat), opening: null, closing: null, warnings: [] };
    let h = -1, map = null;
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const cells = rows[i].map(c => String(c).toLowerCase().trim()), m = {};
      cells.forEach((c, j) => {
        if (m.date == null && /(^|\s)(date|tarikh)|posted|transaction date/.test(c)) m.date = j;
        else if (m.desc == null && /desc|detail|particular|narrat|remark|keterangan|butiran|merchant|reference|transaction$/.test(c)) m.desc = j;
        else if (m.debit == null && COLS.debit.test(c)) m.debit = j;
        else if (m.credit == null && COLS.credit.test(c) && !/card/.test(c)) m.credit = j;
        else if (m.balance == null && COLS.balance.test(c)) m.balance = j;
        else if (m.amount == null && COLS.amount.test(c)) m.amount = j;
      });
      if (m.date != null && (m.amount != null || m.debit != null || m.credit != null)) { h = i; map = m; break; }
    }
    if (h < 0) { out.warnings.push("Couldn't find the Date / Amount columns in this file."); return out; }
    let ref = null;
    const cellDate = v => {
      if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${z(v.getMonth() + 1)}-${z(v.getDate())}`;
      if (typeof v === "number" && v > 30000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return `${d.getUTCFullYear()}-${z(d.getUTCMonth() + 1)}-${z(d.getUTCDate())}`; }
      return parseDate(String(v).trim().split(/\s+/).slice(0, 3).join(" ").replace(/,$/, ""), ref) || parseDate(String(v).trim().split(/\s+/)[0], ref);
    };
    const num = v => { if (typeof v === "number") return { v: r2(Math.abs(v)), neg: v < 0, cr: false }; const p = String(v).trim(); if (!p || !/\d/.test(p)) return null; const a = parseAmt(p); return a && { v: a.v, neg: a.dr, cr: a.cr }; };
    for (let i = h + 1; i < rows.length; i++) {
      const r = rows[i]; const date = cellDate(r[map.date]); if (!date) continue; if (!ref || date > ref) ref = date;
      const desc = String(map.desc != null ? r[map.desc] : r.filter((c, j) => j !== map.date && typeof c === "string").join(" ")).trim();
      if (OPEN_RE.test(desc)) { const b = map.balance != null ? num(r[map.balance]) : null; if (b) out.opening = b.v; continue; }
      if (CLOSE_RE.test(desc) || TOTAL_RE.test(desc)) continue;
      let amount = null, type = null;
      const dv = map.debit != null ? num(r[map.debit]) : null, cv = map.credit != null ? num(r[map.credit]) : null;
      if (dv && dv.v > 0) { amount = dv.v; type = "expense"; }
      else if (cv && cv.v > 0) { amount = cv.v; type = "income"; }
      else if (map.amount != null) { const a = num(r[map.amount]); if (a && a.v > 0) { amount = a.v; type = a.cr ? "income" : a.neg ? "expense" : out.kind === "card" ? "expense" : "income"; } }
      if (!amount) continue;
      const bal = map.balance != null ? num(r[map.balance]) : null;
      const row = { date, desc: desc.replace(/\s{2,}/g, " "), amount, type, balance: bal ? (bal.neg ? -bal.v : bal.v) : null };
      if (out.kind === "card" && type === "income" && /payment|bayaran|thank you|terima kasih/i.test(desc)) row.cardPayment = true;
      row.category = guessCategory(row.desc, type);
      out.rows.push(row);
    }
    const last = out.rows.filter(r => r.balance != null).pop(); if (last) out.closing = last.balance;
    if (out.rows.length) { const ds = out.rows.map(r => r.date).sort(); out.from = ds[0]; out.to = ds[ds.length - 1]; }
    return out;
  }

  const api = { fromPdfPages, fromTable, parseDate, detectBank, guessCategory, findLast4 };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KocekStatement = api;
})(this);
