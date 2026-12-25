# Portfolio refresh procedure

Artifact: https://claude.ai/artifact/VHe9uAs59EiRTJHza2YbLE  (Veer's Portfolio)
Scheduled tasks: trig_01QP97ifFhYrTaH1d44TaHWT = FULL refresh, Mon-Fri 8:42 AM and 3:42 PM IST, also fired by the page's Refresh button (any day).
Weekend task (Sat/Sun, its prompt says CRYPTO ONLY) = crypto prices + crypto news only; stocks, funds and US holdings stay as they were (Veer's request, 4 Dec 2026).
Comment route (phone): the page's Refresh button may instead send an artifact comment "Refresh portfolio..." to Claude. On that wake: run this full procedure, then ArtifactComments reply "Done, prices updated." in that thread and resolve it.
DB: `holdings/<id>` = what Veer owns (page + Claude write). `meta/live` = prices, news, brief (only this job writes).

Work dir: W=/tmp/portfolio-run (rm -rf then mkdir each run). Scripts: /mnt/project-files/portfolio/{refresh.py,build.py}. Run python with -I.

1. ArtifactData `list` collection `holdings` (limit 200) with out_dir $W/db. ArtifactData `get` `meta`/`live` with out_dir $W/old (may not exist yet: then pass `-`). Note its version.
2. `python3 -I build.py prep $W/db/holdings $W/old/meta/live.json $W/holdings.json`
3. `python3 -I refresh.py $W/holdings.json $W/out.json` (takes ~2 min; Google News may 503, script retries). CRYPTO ONLY run: add a third argument `CR`.
4. `python3 -I build.py digest $W/out.json $W/holdings.json` and read it.
5. Write $W/brief.json: `{"summary": "<one sentence, the single most important thing today>", "items": [...]}` with 3 to 5 items, ranked by what matters most to Veer's money:
   - Rank by rupee impact today (digest MOVERS) and by how big the news is (rate decisions, results, orders, regulation, index inclusion, security scares). A big mover with a clear cause comes first.
   - Each item: `{"title": "<plain, max 12 words>", "why": "<max 2 short sentences: what happened, and what it means for his holding or what to watch next>", "holdings": ["<holding id>", ...], "move": "<e.g. -8.6% today, or empty>", "signal": "up"|"down"|"watch", "links": [{"title","url","source"}]}` (1 to 2 links copied exactly from out.json; never invent URLs or facts).
   - Include one forward-looking "watch" item when the headlines show an upcoming catalyst (index inclusion date, results date, policy meeting, investor meet).
   - Connect themes across holdings (e.g. one cause hitting crypto and tech together). Facts only from the headlines; no buy/sell advice.
6. `python3 -I build.py final $W/out.json $W/holdings.json $W/brief.json $W/live.json` (CRYPTO ONLY run: append `$W/old/meta/live.json` so non-crypto data is kept; in step 5 rewrite the brief around crypto news and keep still-relevant earlier items).
7. ArtifactData `set` collection `meta`, doc_id `live`, file_path $W/live.json, if_version = version from step 1 (omit only if it did not exist).
8. If `resolved` in out.json found a symbol/ticker for a holding with none, also `update` that holdings doc with `symbol`/`ticker` (pin its version). Crypto prices come from CoinDCX (Veer's exchange; <TICKER>INR, else <TICKER>USDT x USDTINR), CoinGecko only as fallback.
9. Update the website https://vxxrc.github.io/portfolio-tracker/ (Veer's request, 25 Dec 2026):
   - Read `setup/key` from the sign-in artifact, slug a1503c17-ae0d-4cd9-9f8e-4794b915322c (`db_get`, as_file true). If it does not exist, skip this step: Veer has not set the sign-in yet. This document holds a public key and an encrypted key, never the password.
   - Call `add_repo` for vxxrc/portfolio-tracker with access push (once per session; harmless to repeat). The repository is PUBLIC: only the encrypted docs/data.json may be pushed.
   - `bash /mnt/project-files/portfolio/publish_site.sh <holdings> $W/live.json <key file>`, where <holdings> is $W/db/holdings or the db_list file. It encrypts, then pushes.
   - If this step fails, the artifact is still up to date: do not repeat the refresh. Post once in the thread that the website was not updated, and why.
10. End with no_reply_needed. Post in the thread only if the run fails twice, or step 9 says so.

## If ArtifactData is unavailable (claude-artifacts MCP tools)
Artifact slug: e512adee-7c27-40a3-985e-ebe4458b7deb.
- Step 1: `db_list` (collection holdings, limit 200, as_file true) and `db_get` (path meta/live, as_file true). Each saves a JSONL file (one {id,data,version} per line). Split holdings lines into $W/db/holdings/<id>.json, and write the meta/live line's `data` to $W/old/meta/live.json. Note the version from db_get.
- Step 7: copy $W/live.json into the scratchpad (files under /tmp may be refused), then `db_write_files` with op set, path meta/live, ifVersion = that version.
