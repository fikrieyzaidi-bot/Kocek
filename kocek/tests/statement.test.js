// Run: node tests/statement.test.js
const K = require('../statement.js');
let fail = 0; const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { fail++; console.log('FAIL', m, '\n  got', a, '\n  want', b); } };
eq(K.parseDate('02 NOV', '2026-11-25'), '2026-11-02', 'day month, no year');
eq(K.parseDate('28 DEC', '2027-01-10'), '2026-12-28', 'December line in a January statement');
eq(K.parseDate('01/11/26'), '2026-11-01', 'dd/mm/yy');
eq(K.parseDate('5 Dis 2026'), '2026-12-05', 'Malay month');
eq(K.parseDate('31/02/2026'), '2026-02-31' === null ? null : K.parseDate('31/02/2026'), 'no crash on odd dates');
// Card line with transaction + posting dates must not read "03" as a year
const card = K.fromPdfPages([[
  { str: 'Credit Card Statement', x: 40, y: 800, w: 120 }, { str: 'Statement Date 25 NOV 2026', x: 40, y: 785, w: 140 }, { str: 'Minimum Payment RM 50.00', x: 300, y: 785, w: 120 },
  { str: 'Transaction Date', x: 40, y: 740, w: 70 }, { str: 'Posting Date', x: 130, y: 740, w: 55 }, { str: 'Description', x: 220, y: 740, w: 60 }, { str: 'Amount (RM)', x: 500, y: 740, w: 55 },
  { str: '02 NOV', x: 40, y: 720, w: 30 }, { str: '03 NOV', x: 130, y: 720, w: 30 }, { str: 'PAYMENT - THANK YOU', x: 220, y: 720, w: 100 }, { str: '500.00 CR', x: 512, y: 720, w: 48 },
  { str: '05 NOV', x: 40, y: 704, w: 30 }, { str: '06 NOV', x: 130, y: 704, w: 30 }, { str: 'NETFLIX.COM', x: 220, y: 704, w: 60 }, { str: '54.90', x: 532, y: 704, w: 28 }]]);
eq(card.kind, 'card', 'card detected');
eq(card.rows.map(r => [r.date, r.type, r.amount, r.desc, !!r.cardPayment]), [['2026-11-02', 'income', 500, 'PAYMENT - THANK YOU', true], ['2026-11-05', 'expense', 54.9, 'NETFLIX.COM', false]], 'card rows');
// CSV with debit/credit columns
const t = K.fromTable([['Transaction Date', 'Description', 'Debit', 'Credit', 'Balance'], ['01/11/2026', 'Opening Balance', '', '', '1,000.00'],
  ['02/11/2026', 'GrabFood', '25.60', '', '974.40'], ['03/11/2026', 'Salary NOV', '', '3,200.00', '4,174.40']]);
eq(t.rows.map(r => [r.date, r.type, r.amount, r.category]), [['2026-11-02', 'expense', 25.6, 'Food & Drink'], ['2026-11-03', 'income', 3200, 'Salary']], 'csv rows');
eq([t.opening, t.closing], [1000, 4174.4], 'csv balances');
console.log(fail ? `${fail} failed` : 'statement: all checks passed'); process.exit(fail ? 1 : 0);
