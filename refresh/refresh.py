#!/usr/bin/env python3
"""Portfolio refresh: fetch live prices + news candidates.
Usage: python3 -I refresh.py holdings.json out.json
holdings.json: list of {id, name, type, symbol, qty, invested, ccy, price, priceDate, manual}
Writes out.json: {fx, prices:{id:{...}}, resolved:{id:{...}}, news:{id:[...]}, market:{...}, trending:[...], errors:[...]}
"""
import json, sys, re, time, urllib.request, urllib.parse, xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
UA = {"User-Agent": "Mozilla/5.0"}
errors = []
def get(url, timeout=20):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")
def jget(url):
    return json.loads(get(url))

def yahoo(sym):
    d = jget(f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}?range=1d&interval=1d")
    m = d["chart"]["result"][0]["meta"]
    return {"price": m["regularMarketPrice"], "prevClose": m.get("chartPreviousClose") or m.get("previousClose"),
            "priceTime": m.get("regularMarketTime"), "ccy": m.get("currency")}

def yahoo_search(q, want):
    d = jget("https://query2.finance.yahoo.com/v1/finance/search?" + urllib.parse.urlencode({"q": q, "quotesCount": 8, "newsCount": 0}))
    qs = [x for x in d.get("quotes", []) if x.get("quoteType") in ("EQUITY", "ETF")]
    if want == "IN":
        qs = [x for x in qs if x["symbol"].endswith((".NS", ".BO"))]
        qs.sort(key=lambda x: 0 if x["symbol"].endswith(".NS") else 1)
    else:
        qs = [x for x in qs if "." not in x["symbol"]]
    return qs[0]["symbol"] if qs else None

def gnews(q, n=6):
    url = "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q, "hl": "en-IN", "gl": "IN", "ceid": "IN:en"})
    for a in range(4):
        try:
            time.sleep(1.2 + a * 3)
            root = ET.fromstring(get(url)); break
        except Exception:
            if a == 3: raise
    out = []
    for it in root.findall(".//item")[:n]:
        t = it.findtext("title") or ""
        src = it.findtext("source") or ""
        if src and t.endswith(" - " + src): t = t[: -len(src) - 3]
        try: ts = int(parsedate_to_datetime(it.findtext("pubDate")).timestamp())
        except Exception: ts = None
        out.append({"title": t.strip(), "url": it.findtext("link"), "source": src, "time": ts})
    return out

def main():
    H = json.load(open(sys.argv[1]))
    only = sys.argv[3].split(",") if len(sys.argv) > 3 else None  # e.g. CR on weekends
    if only: H = [h for h in H if h["type"] in only]
    res = {"fx": None, "prices": {}, "resolved": {}, "news": {}, "market": {}, "trending": [], "errors": errors, "at": int(time.time())}
    try: res["fx"] = jget("https://open.er-api.com/v6/latest/USD")["rates"]["INR"]
    except Exception as e: errors.append(f"fx: {e}")
    nav = None
    cg_ids = []
    for h in H:
        if h.get("manual"): continue
        t, sym = h["type"], h.get("symbol")
        try:
            if not sym:
                if t in ("IN", "US"): sym = yahoo_search(h["name"], t)
                elif t == "CR":
                    c = jget("https://api.coingecko.com/api/v3/search?query=" + urllib.parse.quote(h["name"]))["coins"]
                    sym = c[0]["id"] if c else None
                elif t == "MF":
                    if nav is None: nav = get("https://portal.amfiindia.com/spages/NAVAll.txt")
                    words = [w for w in re.findall(r"[a-z]+", h["name"].lower()) if w not in ("fund", "plan", "growth", "direct")]
                    for line in nav.splitlines():
                        p = line.split(";")
                        if len(p) == 6 + 2 and all(w in p[3].lower() for w in words) and "direct" in (p[3] + p[4]).lower() and "growth" in (p[3] + p[5]).lower():
                            sym = p[0]; break
                if sym: res["resolved"][h["id"]] = {"symbol": sym}
            if not sym: errors.append(f"{h['name']}: no symbol found"); continue
            if t in ("IN", "US", "OT") and not sym.isdigit():
                res["prices"][h["id"]] = yahoo(sym)
            elif t == "MF":
                if nav is None: nav = get("https://portal.amfiindia.com/spages/NAVAll.txt")
                for line in nav.splitlines():
                    p = line.split(";")
                    if p[0] == str(sym) and len(p) >= 6:
                        price, d = float(p[-2]), p[-1]
                        prev = h.get("prevClose")
                        if h.get("priceDate") and h.get("priceDate") != d: prev = h.get("price")
                        res["prices"][h["id"]] = {"price": price, "priceDate": d, "prevClose": prev}
                        break
            elif t == "CR":
                cg_ids.append((h["id"], sym))
        except Exception as e:
            errors.append(f"{h['name']}: {e}")
    # Crypto: CoinDCX first (Veer's exchange, INR prices incl. local premium), CoinGecko as fallback
    dcx = {}
    try: dcx = {t["market"]: t for t in jget("https://api.coindcx.com/exchange/ticker")}
    except Exception as e: errors.append(f"coindcx: {e}")
    usdt = float(dcx["USDTINR"]["last_price"]) if "USDTINR" in dcx else None
    rest = []
    for hid, s in cg_ids:
        h = next(x for x in H if x["id"] == hid)
        tk = (h.get("ticker") or "").upper()
        if not tk:
            try:
                c = jget("https://api.coingecko.com/api/v3/search?query=" + urllib.parse.quote(h["name"]))["coins"]
                tk = c[0]["symbol"].upper() if c else ""
                if tk: res["resolved"].setdefault(hid, {})["ticker"] = tk
            except Exception: pass
        t, mult = dcx.get(tk + "INR"), 1.0
        if not t and usdt and (tk + "USDT") in dcx: t, mult = dcx[tk + "USDT"], usdt
        if t:
            p = float(t["last_price"]) * mult
            ch = float(t.get("change_24_hour") or 0)
            res["prices"][hid] = {"price": p, "prevClose": p / (1 + ch / 100), "priceTime": int(t.get("timestamp") or time.time()), "source": "CoinDCX"}
        else:
            rest.append((hid, s))
    cg_ids = rest
    if cg_ids:
        try:
            d = jget("https://api.coingecko.com/api/v3/simple/price?" + urllib.parse.urlencode({"ids": ",".join(s for _, s in cg_ids), "vs_currencies": "inr", "include_24hr_change": "true"}))
            for hid, s in cg_ids:
                if s in d:
                    adj = next((float(h.get("priceAdj") or 1) for h in H if h["id"] == hid), 1.0)  # Indian-exchange INR premium
                    p, ch = d[s]["inr"] * adj, d[s].get("inr_24h_change") or 0
                    res["prices"][hid] = {"price": p, "prevClose": p / (1 + ch / 100), "priceTime": int(time.time()), "adj": adj}
        except Exception as e: errors.append(f"coingecko: {e}")
    # news per holding
    for h in H:
        t = h["type"]
        q = {"IN": f'"{h["name"]}" (share OR stock OR shares) when:3d',
             "US": f'"{h["name"]}" stock when:3d',
             "CR": f'{h["name"]} crypto when:2d',
             "MF": f'"{h["name"]}" when:14d'}.get(t, f'"{h["name"]}" when:3d')
        try: res["news"][h["id"]] = gnews(q, 6)
        except Exception as e: errors.append(f"news {h['name']}: {e}")
    feeds = {
        "india": "(sensex OR nifty OR markets) (site:economictimes.indiatimes.com OR site:moneycontrol.com OR site:livemint.com OR site:business-standard.com) when:1d",
        "us": "(stocks OR \"wall street\" OR fed OR nasdaq) (site:reuters.com OR site:cnbc.com OR site:bloomberg.com OR site:wsj.com) when:1d",
        "crypto": "(bitcoin OR crypto OR ethereum OR XRP OR solana) (site:coindesk.com OR site:cointelegraph.com OR site:decrypt.co OR site:theblock.co) when:1d",
        "macro": "(RBI OR \"rupee\" OR \"US Fed\" OR inflation OR \"rate cut\") when:1d",
    }
    if only: feeds = {k: v for k, v in feeds.items() if k == "crypto"}
    for k, q in feeds.items():
        try: res["market"][k] = gnews(q, 12)
        except Exception as e: errors.append(f"feed {k}: {e}")
    try:
        res["trending"] = [{"name": c["item"]["name"], "symbol": c["item"]["symbol"], "rank": c["item"].get("market_cap_rank"),
                            "chg24h": (c["item"].get("data") or {}).get("price_change_percentage_24h", {}).get("inr")}
                           for c in jget("https://api.coingecko.com/api/v3/search/trending")["coins"][:7]]
    except Exception as e: errors.append(f"trending: {e}")
    json.dump(res, open(sys.argv[2], "w"), indent=1)
    print(f"prices {len(res['prices'])}/{len(H)}, resolved {len(res['resolved'])}, errors {len(errors)}")
    for e in errors: print("  !", e)
main()
