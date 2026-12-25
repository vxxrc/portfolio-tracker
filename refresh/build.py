#!/usr/bin/env python3
"""Helpers for the portfolio refresh.
  prep   <db_holdings_dir> <old_live.json|-> <holdings.json>   merge db holdings + last prices
  digest <out.json> <holdings.json>                           print movers + candidate headlines
  final  <out.json> <holdings.json> <brief.json> <live.json> [old_live.json]  build meta/live (old = keep unrefreshed parts)
"""
import json, sys, os, re, glob, time
JUNK = re.compile(r"live price|price quote|stock price, news|prediction market|nav, returns|smartscore|share price - live|futures –|price today|price chart|stock analysis|\(as per chatgpt\)|price prediction|current price of|\| tag \||\w\+\w", re.I)
WINDOW = {"IN": 4, "US": 4, "CR": 3, "MF": 15, "OT": 5}

def load(p):
    return json.load(open(p)) if p and p != "-" and os.path.exists(p) else {}

def prep(dbdir, oldp, outp):
    old = load(oldp); old = old.get("data", old)
    prices = old.get("prices", {}); resolved = old.get("resolved", {})
    H = []
    for f in sorted(glob.glob(os.path.join(dbdir, "**", "*.json"), recursive=True)):
        d = json.load(open(f)); d = d.get("data", d)
        d.setdefault("id", os.path.splitext(os.path.basename(f))[0])
        if not d.get("name"): continue
        r = resolved.get(d["id"], {})
        if not d.get("symbol") and r.get("symbol"): d["symbol"] = r["symbol"]
        if not d.get("ticker") and r.get("ticker"): d["ticker"] = r["ticker"]
        p = prices.get(d["id"], {})
        if not d.get("manual"):
            d["price"], d["prevClose"], d["priceDate"] = p.get("price"), p.get("prevClose"), p.get("priceDate")
        H.append(d)
    json.dump(H, open(outp, "w"), indent=1)
    print(f"{len(H)} holdings")

def clean(items, days, aliases=None, n=4):
    seen, out, now = set(), [], time.time()
    for it in sorted(items or [], key=lambda x: -(x.get("time") or 0)):
        t = it.get("title") or ""
        if not t.strip() or JUNK.search(t) or not (it.get("url") or "").startswith("https://"): continue
        if it.get("time") and now - it["time"] > days * 86400: continue
        if aliases and not any(a in t.lower() for a in aliases): continue
        k = re.sub(r"\W+", "", t.lower())[:45]
        if k in seen: continue
        seen.add(k); out.append(it)
        if len(out) >= n: break
    return out

def aliases(h):
    a = [x.lower() for x in h.get("aliases") or []]
    return a or [h["name"].lower()]

def movers(out, H):
    fx = out.get("fx") or 90
    rows = []
    for h in H:
        p = out["prices"].get(h["id"]) or {}
        price, prev = p.get("price", h.get("price")), p.get("prevClose", h.get("prevClose"))
        if not price or not h.get("qty"): continue
        f = fx if h.get("ccy") == "USD" else 1
        val = price * h["qty"] * f
        day = (price / prev - 1) * 100 if prev else 0
        rows.append({"id": h["id"], "name": h["name"], "type": h["type"], "value": round(val), "dayPct": round(day, 2),
                     "dayInr": round(val - val / (1 + day / 100)), "totalPct": round((val / (h["invested"] * f) - 1) * 100, 1)})
    return rows

def digest(outp, hp):
    out, H = load(outp), json.load(open(hp))
    rows = sorted(movers(out, H), key=lambda r: abs(r["dayInr"]), reverse=True)
    print("FX USD/INR", out.get("fx"))
    print("MOVERS by rupee impact today:")
    for r in rows[:12]: print(f"  {r['name']:<26} {r['dayPct']:+6.2f}%  {r['dayInr']:+8d} INR  (value {r['value']}, since buy {r['totalPct']:+.1f}%)")
    byid = {h["id"]: h for h in H}
    for hid, items in out.get("news", {}).items():
        h = byid.get(hid); 
        if not h: continue
        c = clean(items, WINDOW.get(h["type"], 4), aliases(h))
        if c: print(f"## {h['name']}"); [print(f"  - {i['title']} | {i['source']} | {round((time.time()-(i['time'] or time.time()))/3600)}h") for i in c]
    for k, items in out.get("market", {}).items():
        print(f"## MARKET {k}"); [print(f"  - {i['title']} | {i['source']}") for i in clean(items, 1.5, None, 8)]
    print("TRENDING crypto:", ", ".join(f"{t['name']} ({t['chg24h']:+.1f}%)" if t.get("chg24h") is not None else t["name"] for t in out.get("trending", [])))
    if out.get("errors"): print("ERRORS:", out["errors"])

def final(outp, hp, bp, livep, oldp=None):
    out, H, brief = load(outp), json.load(open(hp)), load(bp)
    old = load(oldp); old = old.get("data", old)
    byid = {h["id"]: h for h in H}
    news = {hid: clean(items, WINDOW.get(byid[hid]["type"], 4), aliases(byid[hid]))
            for hid, items in out.get("news", {}).items() if hid in byid}
    market = {k: clean(v, 1.5, None, 6) for k, v in out.get("market", {}).items()}
    live = {"updatedAt": int(time.time() * 1000), "fx": out.get("fx"), "prices": out.get("prices", {}),
            "resolved": out.get("resolved", {}), "news": news, "market": market, "trending": out.get("trending", []),
            "brief": brief.get("items", []), "briefSummary": brief.get("summary", ""), "errors": out.get("errors", [])}
    if old:  # partial run (weekend crypto-only): keep everything not refreshed
        for k in ("prices", "resolved", "news", "market"):
            live[k] = {**old.get(k, {}), **live[k]}
        if not brief: live["brief"], live["briefSummary"] = old.get("brief", []), old.get("briefSummary", "")
    json.dump(live, open(livep, "w"))
    print(f"live.json {os.path.getsize(livep)} bytes, {len(live['prices'])} prices, {len(live['brief'])} brief items")

cmd = sys.argv[1]
{"prep": lambda: prep(*sys.argv[2:5]), "digest": lambda: digest(*sys.argv[2:4]), "final": lambda: final(*sys.argv[2:7])}[cmd]()
