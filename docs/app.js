"use strict";
{
const CLS={IN:"Indian stocks",MF:"Mutual funds",US:"US stocks",CR:"Crypto",OT:"Other"};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeUrl=u=>typeof u==="string"&&u.startsWith("https://")?esc(u):"#";
const inr=v=>"₹"+Math.round(v).toLocaleString("en-IN");
const sgn=v=>(v>=0?"+":"−")+inr(Math.abs(v));
const pc=v=>(v>=0?"+":"−")+Math.abs(v).toFixed(1)+"%";
const ud=v=>v>=0?"up":"dn";
const money=(v,usd)=>usd?"$"+(+v).toLocaleString("en-US",{maximumFractionDigits:2}):"₹"+(+v).toLocaleString("en-IN",{maximumFractionDigits:v<10?4:2});
const sum=(xs,f)=>xs.reduce((a,h)=>a+f(h),0);
const ago=t=>{if(!t)return"";const m=(Date.now()-t)/60000;return m<60?Math.max(1,Math.round(m))+"m ago":m<1440?Math.round(m/60)+"h ago":Math.round(m/1440)+"d ago"};
const $=id=>document.getElementById(id);

let H=[],LIVE={},tab="ALL",open=null,mkt="india",loaded=false;
const FX=()=>LIVE.fx||90;
const R=h=>h.ccy==="USD"?FX():1;
const px=h=>{const p=(LIVE.prices||{})[h.id];return p&&p.price?p.price:(h.price||(h.qty?h.invested/h.qty:0))};
const prev=h=>{const p=(LIVE.prices||{})[h.id];return p&&p.prevClose?p.prevClose:px(h)};
const V=h=>px(h)*h.qty*R(h),I=h=>h.invested*R(h),D=h=>(px(h)-prev(h))*h.qty*R(h);
const P=h=>I(h)?(V(h)/I(h)-1)*100:0,DP=h=>prev(h)?(px(h)/prev(h)-1)*100:0;
const used=()=>Object.keys(CLS).filter(k=>H.some(h=>h.k===k));
const stamp=()=>LIVE.updatedAt?"Prices updated "+new Date(LIVE.updatedAt).toLocaleString([], {day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):"Waiting for first price update";

function head(xs,label){
  const c=sum(xs,V),i=sum(xs,I),p=c-i,d=sum(xs,D);
  return`<section class="card hero"><div class="lbl">${esc(label)}</div><div class="big">${inr(c)}</div>
  <div class="pills"><span class="pill ${ud(p)}">${sgn(p)} ${pc(i?p/i*100:0)} <span>all time</span></span><span class="pill ${ud(d)}">${sgn(d)} <span>today</span></span></div>
  <div class="lbl" style="margin-top:12px">Invested ${inr(i)} · ${esc(stamp().replace("Prices updated ","Updated "))}</div></section>`;
}
function overview(){
  if(!H.length)return`<section class="card"><h2>No holdings yet</h2><p class="empty">Add them on the Claude page. They appear here after the next refresh.</p></section>`;
  const c=sum(H,V),ks=used(),s=[...H].sort((a,b)=>P(b)-P(a));
  return head(H,"Total portfolio")+
  `<section class="card"><h2>Breakdown</h2><div class="strip">${ks.map(k=>`<div style="width:${sum(H.filter(h=>h.k===k),V)/c*100}%;background:var(--${k})"></div>`).join("")}</div>`+
  ks.map(k=>{const xs=H.filter(h=>h.k===k),v=sum(xs,V),i=sum(xs,I),d=sum(xs,D);return`<button class="cls" data-tab="${k}"><span class="dot" style="background:var(--${k})"></span><span>${CLS[k]}<br><small class="lbl">${(v/c*100).toFixed(0)}% of portfolio</small></span><span class="r"><b>${inr(v)}</b><small class="${ud(v-i)}">${pc((v/i-1)*100)}</small></span></button>`}).join("")+`</section>`+
  `<section class="card mv"><div><h2>Top gainers</h2>${s.slice(0,3).map(h=>`<p><span>${esc(h.name)}</span><span class="up">${pc(P(h))}</span></p>`).join("")}</div><div><h2>Top losers</h2>${s.slice(-3).reverse().map(h=>`<p><span>${esc(h.name)}</span><span class="dn">${pc(P(h))}</span></p>`).join("")}</div></section>`;
}
const newsItem=n=>`<a class="nw" href="${safeUrl(n.url)}" target="_blank" rel="noopener">${esc(n.title)}<small>${esc(n.source)}${n.time?" · "+ago(n.time*1000):""}</small></a>`;
function details(h){
  const p=P(h),news=(LIVE.news||{})[h.id]||[],sym=h.symbol||((LIVE.resolved||{})[h.id]||{}).symbol,live=(LIVE.prices||{})[h.id];
  let x=`<div class="det"><div class="trio"><div><span class="lbl">Avg buy</span><b>${h.qty?money(h.invested/h.qty,h.ccy==="USD"):"—"}</b></div><div><span class="lbl">Price now</span><b>${money(px(h),h.ccy==="USD")}</b></div><div><span class="lbl">Gain</span><b class="${ud(p)}">${sgn(V(h)-I(h))}</b></div></div>`;
  x+=`<span class="tag">${+h.qty.toFixed(6)} units${h.unitsEstimated?" (estimated)":""}</span>`+(sym?`<span class="tag">${esc(sym)}</span>`:"")+(live?`<span class="tag">Today <span class="${ud(DP(h))}">${pc(DP(h))}</span></span>`:`<span class="tag">Live price on next refresh</span>`);
  x+=`<h4>Latest news</h4>`+(news.length?news.map(newsItem).join(""):`<p class="empty">No fresh news in the last few days.</p>`);
  x+=`</div>`;
  return x;
}
function classPage(k){
  const xs=H.filter(h=>h.k===k).sort((a,b)=>V(b)-V(a));
  if(!xs.length)return overview();
  const m=Math.max(...xs.map(h=>Math.abs(P(h))),10);
  return head(xs,CLS[k])+`<section class="card"><h2>Holdings</h2>`+xs.map(h=>{
    const p=P(h),w=Math.abs(p)/m*50,isO=open===h.id,dp=DP(h);
    return`<div class="row"><button data-i="${esc(h.id)}" aria-expanded="${isO}"><span class="n">${esc(h.name)}</span><span class="v">${inr(V(h))}</span><span class="sub">today <span class="${ud(dp)}">${pc(dp)}</span></span><span class="pc ${ud(p)}">${pc(p)} total</span><span class="track"><i style="${p>=0?"left":"right"}:50%;width:${w}%;background:var(--${ud(p)})"></i></span></button>${isO?details(h):""}</div>`}).join("")+`</section>`;
}
function newsPage(){
  const byId=Object.fromEntries(H.map(h=>[h.id,h]));
  const brief=LIVE.brief||[];
  let x=`<section class="card"><div class="lbl">What matters today${LIVE.updatedAt?" · "+ago(LIVE.updatedAt):""}</div>`;
  x+=LIVE.briefSummary?`<p class="summary" style="margin-top:4px">${esc(LIVE.briefSummary)}</p>`:`<p class="empty">The brief appears after the first refresh.</p>`;
  x+=brief.map((b,i)=>`<div class="brief ${b.signal==="up"?"up":b.signal==="down"?"down":"watch"}"><b>${i+1}. ${esc(b.title)}</b><p>${esc(b.why)}</p><div class="meta">${(b.holdings||[]).map(id=>byId[id]?`<span class="tag">${esc(byId[id].name)}</span>`:"").join("")}${b.move?` <span class="mvv ${b.signal==="down"?"dn":b.signal==="up"?"up":""}">${esc(b.move)}</span>`:""}</div>${(b.links||[]).map(l=>`<a href="${safeUrl(l.url)}" target="_blank" rel="noopener">${esc(l.source||"Source")}: ${esc(l.title)}</a>`).join("<br>")}</div>`).join("")+`</section>`;
  const mv=[...H].filter(h=>(LIVE.prices||{})[h.id]).sort((a,b)=>Math.abs(D(b))-Math.abs(D(a))).slice(0,4);
  if(mv.length)x+=`<section class="card"><h2>Biggest moves today, and why</h2>`+mv.map(h=>{const n=((LIVE.news||{})[h.id]||[])[0];return`<div style="margin-top:12px"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(h.name)}</b><span class="${ud(D(h))}" style="font-weight:600;white-space:nowrap">${pc(DP(h))} · ${sgn(D(h))}</span></div>${n?newsItem(n):`<p class="empty" style="margin:0">No headline yet.</p>`}</div>`}).join("")+`</section>`;
  const M=LIVE.market||{},names={india:"India",us:"US",crypto:"Crypto",macro:"Rates & macro"};
  const ks=Object.keys(names).filter(k=>(M[k]||[]).length);
  if(ks.length){if(!ks.includes(mkt))mkt=ks[0];x+=`<section class="card"><h2>Markets</h2><div class="seg">${ks.map(k=>`<button data-mkt="${k}" aria-pressed="${mkt===k}">${names[k]}</button>`).join("")}</div>${(M[mkt]||[]).slice(0,5).map(newsItem).join("")}`+(mkt==="crypto"&&(LIVE.trending||[]).length?`<h4 class="lbl" style="margin:14px 0 4px;font-weight:500">Trending on CoinGecko</h4><div>${LIVE.trending.map(t=>`<span class="tag">${esc(t.name)}${typeof t.chg24h==="number"?` <span class="${ud(t.chg24h)}">${pc(t.chg24h)}</span>`:""}</span>`).join("")}</div>`:"")+`</section>`;}
  return x;
}
function render(){
  if(!loaded)return;
  const SHORT={IN:"India",MF:"Funds",US:"US",CR:"Crypto",OT:"Other"};
  const tabs=[["ALL","Overview"],...used().map(k=>[k,SHORT[k]]),["NEWS","News"]];
  if(!tabs.some(t=>t[0]===tab))tab="ALL";
  $("tabs").innerHTML=tabs.map(([k,n])=>`<button role="tab" aria-selected="${tab===k}" data-tab="${k}">${n}</button>`).join("");
  $("page").innerHTML=tab==="ALL"?overview():tab==="NEWS"?newsPage():classPage(tab);
}
function go(k){tab=k;open=null;render();window.scrollTo({top:0});const t=$("tabs").querySelector('[aria-selected=true]');t&&t.scrollIntoView({inline:"center",block:"nearest"})}


document.addEventListener("click",e=>{
  const t=e.target.closest("[data-tab]");if(t){go(t.dataset.tab);return}
  const r=e.target.closest(".row>button");if(r){open=open===r.dataset.i?null:r.dataset.i;render();return}
  const m=e.target.closest("[data-mkt]");if(m){mkt=m.dataset.mkt;render()}
});
const ICON={dark:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/></svg>',light:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'};
const isDark=()=>{const t=document.documentElement.dataset.theme;return t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches};
const paintTheme=()=>{$("theme").innerHTML=isDark()?ICON.light:ICON.dark};
try{const t=localStorage.getItem("theme");if(t)document.documentElement.dataset.theme=t}catch(e){}
paintTheme();
$("theme").addEventListener("click",()=>{const t=isDark()?"light":"dark";document.documentElement.dataset.theme=t;try{localStorage.setItem("theme",t)}catch(e){}paintTheme()});

// ---- Lock: data.json holds only ciphertext. The password unlocks a private key, which unlocks the data.
const un=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0));
const S=crypto.subtle;
async function passKey(user,pass,k){
  const raw=new TextEncoder().encode(user.trim().toLowerCase().normalize("NFKC")+"\u0000"+pass.normalize("NFKC"));
  const m=await S.importKey("raw",raw,"PBKDF2",false,["deriveKey"]);
  return S.deriveKey({name:"PBKDF2",hash:"SHA-256",salt:un(k.salt),iterations:k.iter},m,{name:"AES-GCM",length:256},false,["decrypt"]);
}
async function unlockKey(user,pass,k){
  const pk=await S.decrypt({name:"AES-GCM",iv:un(k.iv)},await passKey(user,pass,k),un(k.wrapped));
  return S.importKey("pkcs8",pk,{name:"RSA-OAEP",hash:"SHA-256"},false,["decrypt"]);
}
async function openData(d,priv){
  const raw=await S.decrypt({name:"RSA-OAEP"},priv,un(d.ek));
  const aes=await S.importKey("raw",raw,"AES-GCM",false,["decrypt"]);
  return JSON.parse(new TextDecoder().decode(await S.decrypt({name:"AES-GCM",iv:un(d.iv)},aes,un(d.ct))));
}
// "Stay signed in" keeps a key that the browser won't export, never the password.
function store(mode,val){return new Promise(res=>{
  const done=v=>res(v??null);let q;
  try{q=indexedDB.open("portfolio-tracker",1)}catch(e){return done()}
  q.onupgradeneeded=()=>q.result.createObjectStore("k");q.onerror=()=>done();
  q.onsuccess=()=>{try{const o=q.result.transaction("k",mode==="get"?"readonly":"readwrite").objectStore("k");
    const r=mode==="get"?o.get("key"):mode==="put"?o.put(val,"key"):o.delete("key");r.onsuccess=()=>done(r.result);r.onerror=()=>done()}catch(e){done()}};
})}
const fetchData=async()=>{const r=await fetch("data.json?t="+Date.now(),{cache:"no-store"});if(r.status===404)return null;if(!r.ok)throw Error("http");return r.json()};
let DATA=null,PRIV=null;
function show(p){
  H=(p.holdings||[]).map(x=>({...x,k:CLS[x.type]?x.type:"OT",qty:+x.qty||0,invested:+x.invested||0})).sort((a,b)=>(a.order??0)-(b.order??0));
  LIVE=p.live||{};loaded=true;
  $("login").hidden=true;for(const i of["tabs","page","foot","bar","lock"])$(i).hidden=false;
  const m=$("manage");m.hidden=!/^https:\/\/claude\.ai\//.test(p.manageUrl||"");if(!m.hidden)m.href=p.manageUrl;
  render();
}
function gate(text,form){
  loaded=false;H=[];LIVE={};$("page").textContent="";$("tabs").textContent="";
  for(const i of["tabs","page","foot","bar","lock"])$(i).hidden=true;
  $("login").hidden=false;$("fields").hidden=!form;$("say").textContent=text;
}
$("login").addEventListener("submit",async e=>{
  e.preventDefault();const b=$("go");b.disabled=true;b.textContent="Unlocking…";$("say").textContent="";
  await new Promise(r=>setTimeout(r,30));
  try{
    PRIV=await unlockKey($("user").value,$("pass").value,DATA.key);
    const p=await openData(DATA,PRIV);
    if($("stay").checked)await store("put",{pub:DATA.key.pub,priv:PRIV});
    $("pass").value="";show(p);
  }catch(err){PRIV=null;$("say").textContent="That username and password don't match."}
  b.disabled=false;b.textContent="Sign in";
});
$("lock").addEventListener("click",async()=>{await store("del");PRIV=null;$("pass").value="";gate("",true)});
$("refresh").addEventListener("click",async()=>{
  const b=$("refresh");b.disabled=true;$("status").textContent="Checking…";
  try{
    const d=await fetchData();if(!d)throw Error("none");
    if(d.key.pub!==DATA.key.pub){DATA=d;PRIV=null;await store("del");gate("The password was changed. Sign in again.",true)}
    else{const was=LIVE.updatedAt;DATA=d;show(await openData(d,PRIV));$("status").textContent=LIVE.updatedAt===was?"You already have the latest prices.":"Updated."}
  }catch(e){$("status").textContent="Couldn't check. Try again when you're online."}
  b.disabled=false;
});
(async()=>{
  try{DATA=await fetchData()}catch(e){gate("Couldn't load. Check your connection and reload.",false);return}
  if(!DATA){gate("This site isn't set up yet.",false);return}
  const k=await store("get");
  if(k&&k.pub===DATA.key.pub){try{const p=await openData(DATA,k.priv);PRIV=k.priv;show(p);return}catch(e){}}
  gate("",true);
})();
}
