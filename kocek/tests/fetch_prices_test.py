"""Offline test for scripts/fetch_prices.py using fake Yahoo/Stooq responses. Run: python3 tests/fetch_prices_test.py"""
import importlib.util, json, os, shutil, sys, tempfile, time
from datetime import datetime, timezone, timedelta
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
spec = importlib.util.spec_from_file_location("fp", os.path.join(ROOT, "scripts", "fetch_prices.py")); fp = importlib.util.module_from_spec(spec); spec.loader.exec_module(fp)
tmp = tempfile.mkdtemp(); os.makedirs(os.path.join(tmp, "hist"))
json.dump({"US": [["AAPL", "Apple"], ["KO", "Coca-Cola"]], "MY": [["1155", "Maybank"]], "INDICES": [["KLCI", "^KLSE", "FBM KLCI"]]}, open(os.path.join(tmp, "symbols.json"), "w"))
fp.DATA = tmp
now = int(time.time()); days = [now - (250 - i) * 86400 for i in range(251)]
def yjson(base, div):
    closes = [base * (1 + 0.001 * i) for i in range(len(days))]
    return json.dumps({"chart": {"result": [{"meta": {"regularMarketPrice": closes[-1], "gmtoffset": 28800},
        "timestamp": days, "indicators": {"quote": [{"open": closes, "high": [c * 1.01 for c in closes], "low": [c * .99 for c in closes], "close": closes, "volume": [1000] * len(days)}]},
        "events": {"dividends": {str(now - 100 * 86400): {"amount": div, "date": now - 100 * 86400}}}}]}}).encode()
start = (datetime.now(timezone.utc) - timedelta(days=300)).date()
stooq_csv = "Date,Open,High,Low,Close,Volume\n" + "\n".join(f"{start + timedelta(days=i)},{50+i*.1},{51+i*.1},{49+i*.1},{50+i*.1},500" for i in range(300))
def fake_get(url, timeout=20):
    if "yahoo" in url and "/KO?" in url: raise IOError("blocked")
    if "yahoo" in url: return yjson(100 if "AAPL" in url else 9, 1.0 if "AAPL" in url else 0.3)
    if "stooq" in url: return stooq_csv.encode()
    raise IOError(url)
fp.get = fake_get; fp.time.sleep = lambda s: None
fp.main()
out = json.load(open(os.path.join(tmp, "prices.json")))
a, k, m = out["US"]["AAPL"], out["US"]["KO"], out["MY"]["1155"]
assert abs(a["price"] - 100 * 1.25) < .01, a
assert a["dy"] == round(1.0 / a["price"] * 100, 2), a
assert a["r26"] > 0 and a["hi"] > a["price"] and a["lo"] < a["price"], a
assert k["price"] > 0 and len(json.load(open(os.path.join(tmp, "hist", "US_KO.json")))) > 200, k   # came from stooq fallback
assert m["name"] == "Maybank" and m["dy"] > 0, m
h = json.load(open(os.path.join(tmp, "hist", "MY_1155.json"))); assert len(h[0]) == 6 and h[0][0] < h[-1][0]
assert a["pct"] and abs(a["pct"] - 0.08) < 0.01, a
assert out["IDX"]["KLCI"]["price"] > 0 and a["vol"] == 1000 and a["prev"] > 0, out["IDX"]
print("fetch_prices: all checks passed"); shutil.rmtree(tmp)
