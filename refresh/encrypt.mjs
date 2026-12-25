#!/usr/bin/env node
// Encrypts holdings + live data for the public site. Needs only the PUBLIC key, never the password.
// Usage: node encrypt.mjs <holdings: folder of .json, or .jsonl> <live.json|.jsonl> <key.json|.jsonl> <out data.json> [manageUrl]
import {readFileSync, writeFileSync, readdirSync, statSync} from "node:fs";
import {join, basename} from "node:path";
const S = crypto.subtle, b64 = b => Buffer.from(b).toString("base64");
const [hp, lp, kp, out, manageUrl = ""] = process.argv.slice(2);
const rows = p => { // database exports: one {id, data, version} per line
  const t = readFileSync(p, "utf8").trim();
  try { const j = JSON.parse(t); return Array.isArray(j) ? j : [j]; } catch { return t.split("\n").map(l => JSON.parse(l)); }
};
const body = r => (r && r.data && typeof r.data === "object" ? r.data : r);
const holdings = statSync(hp).isDirectory()
  ? readdirSync(hp).filter(f => f.endsWith(".json")).map(f => ({...body(rows(join(hp, f))[0]), id: basename(f, ".json")}))
  : rows(hp).map(r => ({...body(r), id: r.id}));
const live = body(rows(lp)[0]), k = body(rows(kp)[0]);
if (!holdings.length || holdings.some(h => !h.id || !h.name)) throw Error("holdings look wrong, nothing written");
if (!live.updatedAt || !live.prices) throw Error("live data looks wrong, nothing written");
for (const f of ["pub", "salt", "iv", "wrapped"]) if (typeof k[f] !== "string") throw Error("key is missing " + f);
if (!(k.iter >= 600000)) throw Error("key iterations too low");
const plain = Buffer.from(JSON.stringify({holdings, live, manageUrl}));
const padded = Buffer.alloc(Math.ceil((plain.length + 1) / 65536) * 65536, 32); // hide the exact size
plain.copy(padded);
const raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
const aes = await S.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
const pub = await S.importKey("spki", Buffer.from(k.pub, "base64"), {name: "RSA-OAEP", hash: "SHA-256"}, false, ["encrypt"]);
const {salt, iter, wrapped} = k;
writeFileSync(out, JSON.stringify({v: 1, key: {pub: k.pub, salt, iter, iv: k.iv, wrapped},
  ek: b64(await S.encrypt({name: "RSA-OAEP"}, pub, raw)), iv: b64(iv), ct: b64(await S.encrypt({name: "AES-GCM", iv}, aes, padded))}));
console.log(`encrypted ${holdings.length} holdings to ${out}`);
