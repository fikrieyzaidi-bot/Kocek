# Kocek — personal money app (Black & Gold)

A mobile-first web app you install on your phone (Add to Home Screen). No server, no sign-up:
your data stays on your phone. Everything is free; the only optional paid part is receipt
scanning with your own Anthropic API key.

## What it does
- **Wallets & activity** — banks, e-wallets, cash and credit cards; income, spending, transfers.
- **Import e-statement** — upload a bank (savings/current) or **credit card** e-statement PDF,
  or a CSV/Excel download. It's read on your phone (PDF.js), password-protected PDFs are fine,
  you review every line, duplicates are skipped, and the balance can be set to the statement's
  closing balance.
- **Stocks (no API keys)** — Bursa Malaysia and US prices, charts (line / candlestick + volume),
  key stats, dividend yield and a simple screener. Prices are delayed public data collected by a
  free GitHub Action (see below). Not financial advice.
- **Documents** — MyKad, licence, passport and a Doc Center for tenancy agreements, insurance,
  certificates or any file, all encrypted with a 6-digit PIN (AES-256) with expiry reminders.
- **Plan** — budgets, pockets (savings goals), bills, repeating items, tax estimate, loan planner,
  split bill, IOUs, trips, price watch, net worth, financial health, insights.
- **Scan receipt (optional)** — photo or screenshot → amount, shop, date and category filled in
  by Claude, using your own Anthropic API key (Settings → AI key). Skip it and everything else
  still works.

## Put it online (free, GitHub Pages)
1. Repository **Settings → Pages → Build and deployment → Deploy from a branch → `main` / root**.
2. Open the address GitHub shows (e.g. `https://<you>.github.io/<repo>/`) on your phone →
   Share / menu → **Add to Home Screen**.

## Put it online with Netlify (free)
- **Best:** Netlify → Add new site → Import an existing project → GitHub → pick **Kocek**. No build
  settings needed (`netlify.toml` handles it). Every time the price updater commits new prices,
  Netlify republishes automatically.
- **Quick test:** Netlify → Add new site → Deploy manually → drag the unzipped folder in. Prices
  won't update on their own this way — use the GitHub link above for that.

## Free stock prices (GitHub Actions, no API keys)
`.github/workflows/prices.yml` runs `scripts/fetch_prices.py` on GitHub's servers about
9:40am, 12:40pm and 4:40pm Malaysia time (Bursa) and after the US close, Monday–Friday.
It downloads delayed public prices (Yahoo Finance, with Stooq as a US backup) and commits
`data/prices.json` plus `data/hist/*.json`, which the app reads.
- First run: **Actions → Update stock prices → Run workflow**.
- Track more stocks: edit `data/symbols.json` (Bursa = stock code like `7277`, US = ticker).
- If Actions can't push, allow it under **Settings → Actions → General → Workflow permissions →
  Read and write permissions**.

## Privacy
Data lives in the browser storage of the phone you use. Documents are encrypted with your PIN.
Use **Settings → Export backup** regularly — it includes your encrypted documents and files.

## Folder layout
| Path | What |
|---|---|
| `index.html` | the app |
| `statement.js` | e-statement reader (bank & credit card) |
| `scripts/fetch_prices.py`, `.github/workflows/prices.yml`, `data/` | free stock price updater |
| `vendor/` | PDF.js, SheetJS and the Anthropic SDK (bundled, so nothing loads from other sites) |
| `parser.js`, `backend/` | groundwork for reading bank alerts (not switched on yet) |
| `tests/` | `node tests/statement.test.js`, `node tests/parser.test.js`, `python3 tests/fetch_prices_test.py` |
