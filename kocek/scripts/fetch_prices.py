#!/usr/bin/env python3
"""Free stock price updater for Kocek. No API keys.

Runs on GitHub Actions (see .github/workflows/prices.yml). For every stock in
data/symbols.json it downloads one year of daily prices from Yahoo Finance's
public chart data (Bursa codes get the ".KL" suffix), falls back to Stooq for
US stocks, and writes:
  data/prices.json          - latest price, change, 52-week range, 6-month return, dividend yield
  data/hist/<MKT>_<SYM>.json - daily [date, open, high, low, close, volume] for the chart
Uses only the Python standard library.
"""
import csv, io, json, os, sys, time, urllib.request
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
UA = {"User-Agent": "Mozilla/5.0 (compatible; kocek-price-updater/1.0)"}


def get(url, timeout=20):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def yahoo(symbol):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?range=1y&interval=1d&events=div"
    return parse_yahoo(json.loads(get(url)))


def parse_yahoo(j):
    res = (j.get("chart") or {}).get("result") or []
    if not res:
        raise ValueError("no result")
    r = res[0]
    ts = r.get("timestamp") or []
    q = ((r.get("indicators") or {}).get("quote") or [{}])[0]
    off = (r.get("meta") or {}).get("gmtoffset", 0) or 0
    rows = []
    for i, t in enumerate(ts):
        c = (q.get("close") or [None])[i]
        if c is None:
            continue
        o, h, l, v = (q.get(k)[i] if q.get(k) else None for k in ("open", "high", "low", "volume"))
        d = datetime.fromtimestamp(t + off, tz=timezone.utc).strftime("%Y-%m-%d")
        rows.append([d, rnd(o or c), rnd(h or c), rnd(l or c), rnd(c), int(v or 0)])
    divs = []
    for x in ((r.get("events") or {}).get("dividends") or {}).values():
        divs.append((x.get("date", 0), float(x.get("amount", 0) or 0)))
    meta = r.get("meta") or {}
    return rows, divs, meta.get("regularMarketPrice")


def stooq(symbol):
    text = get(f"https://stooq.com/q/d/l/?s={symbol.lower()}.us&i=d").decode()
    rows = []
    cut = (datetime.now(timezone.utc) - timedelta(days=372)).strftime("%Y-%m-%d")
    for r in csv.DictReader(io.StringIO(text)):
        if r.get("Date", "") >= cut and r.get("Close"):
            c = float(r["Close"])
            rows.append([r["Date"], rnd(float(r["Open"] or c)), rnd(float(r["High"] or c)), rnd(float(r["Low"] or c)), rnd(c), int(float(r.get("Volume") or 0))])
    if not rows:
        raise ValueError("no rows")
    return rows, [], None


def rnd(x):
    return round(float(x), 4)


def summarize(name, rows, divs, live):
    last = rows[-1]
    price = rnd(live) if live else last[4]
    # The last daily row is today's session (its close is the latest price), so the
    # previous close is the row before it.
    prev = rows[-2][4] if len(rows) > 1 else last[1]
    year_ago = time.time() - 365 * 86400
    div12 = sum(a for t, a in (divs or []) if t >= year_ago)
    six = [r for r in rows if r[0] >= (datetime.now(timezone.utc) - timedelta(days=183)).strftime("%Y-%m-%d")]
    return {
        "name": name, "price": price,
        "chg": rnd(price - prev), "pct": round((price - prev) / prev * 100, 2) if prev else None,
        "hi": max(r[2] for r in rows), "lo": min(r[3] for r in rows),
        "r26": round((price - six[0][4]) / six[0][4] * 100, 2) if six and six[0][4] else None,
        "dy": round(div12 / price * 100, 2) if div12 and price else (0.0 if divs is not None else None),
        "date": last[0], "open": last[1], "high": last[2], "low": last[3], "vol": last[5], "prev": rnd(prev),
    }


def main():
    cfg = json.load(open(os.path.join(DATA, "symbols.json")))
    out = {"IDX": {}, "updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "source": "Yahoo Finance / Stooq public data, delayed", "US": {}, "MY": {}}
    ok = fail = 0
    for mkt in ("US", "MY"):
        for sym, name in cfg.get(mkt, []):
            ysym = f"{sym}.KL" if mkt == "MY" else sym.replace(".", "-")
            try:
                try:
                    rows, divs, live = yahoo(ysym)
                except Exception as e:
                    if mkt != "US":
                        raise
                    print(f"  yahoo failed for {sym} ({e}); trying stooq")
                    rows, divs, live = stooq(sym)
                if len(rows) < 2:
                    raise ValueError("not enough rows")
                out[mkt][sym] = summarize(name, rows, divs, live)
                with open(os.path.join(DATA, "hist", f"{mkt}_{sym}.json"), "w") as f:
                    json.dump(rows, f, separators=(",", ":"))
                ok += 1
                print(f"ok   {mkt} {sym} {out[mkt][sym]['price']}")
            except Exception as e:
                fail += 1
                print(f"FAIL {mkt} {sym}: {e}")
            time.sleep(0.7)
    for key, ysym, name in cfg.get("INDICES", []):
        try:
            rows, divs, live = yahoo(ysym)
            out["IDX"][key] = summarize(name, rows, None, live)
            out["IDX"][key]["dy"] = None
            print(f"ok   index {name}")
        except Exception as e:
            print(f"FAIL index {name}: {e}")
        time.sleep(0.7)
    if ok == 0:
        print("Nothing fetched; keeping the old prices.json")
        sys.exit(1)
    with open(os.path.join(DATA, "prices.json"), "w") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"done: {ok} ok, {fail} failed")


if __name__ == "__main__":
    main()
