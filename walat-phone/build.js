// build.js — ژ فایلێ ئەسلی (original.html) دوو ڤەرژنان چێدکەت:
//   public/customer.html  = مالپەری کڕیاری (تنێ مالپەر + نوی + بکار هاتی، بێ حسابات)
//   owner/وەلات_فون.html   = بەرنامێ ئوفلاین یێ خودان (حسابات + بلاوکرن بو سێرڤەری)
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "original.html"), "utf8");

function patch(text, find, repl, label) {
  const i = text.indexOf(find);
  if (i < 0) throw new Error("نەهاتە دیتن: " + label);
  return text.slice(0, i) + repl + text.slice(i + find.length);
}
function cut(text, from, to, repl, label) {
  const a = text.indexOf(from), b = text.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error("نەهاتە دیتن: " + label);
  return text.slice(0, a) + repl + text.slice(b + to.length);
}

/* ---------- گوهۆڕینێن هەردوو ڤەرژنان ---------- */
let common = src;
// نیشانا «تازە» بو ئیتمێن 7 رۆژێن دویماهیێ
common = patch(common, ".pbadge.out{",
  ".pbadge.fresh{top:auto;bottom:12px;background:#22c55e;color:#fff}\n.pbadge.out{", "css");
common = patch(common,
  "+(it.avail===false?'<span class=\"pbadge out\">نەمایە</span>':'')\n  +'</div><div class=\"pbody\">",
  "+(it.avail===false?'<span class=\"pbadge out\">نەمایە</span>':'')\n  +((Date.now()-(it.added||0)<6048e5)?'<span class=\"pbadge fresh\">✨ تازە</span>':'')\n  +'</div><div class=\"pbody\">", "card");
// دوگمەیا ڕێکخستنا سێرڤەری ل تەنشت پەیامێ بلاوکرنێ
common = patch(common,
  '<div class="sub" id="pubState" style="margin-bottom:14px"></div>',
  '<div class="sub" id="pubState" style="margin-bottom:6px"></div>\n <div class="sub" style="margin-bottom:14px"><button class="btn" id="srvBtn" type="button">🌐 ڕێکخستنا سێرڤەرێ بلاوکرنێ</button> <span id="srvInfo"></span></div>', "pubState");

/* ---------- نوی بلاوکرن ب جهێ claude artifact ---------- */
const NEW_PUBLISH = `/* ---- publishing: ناردنا داتایان بو سێرڤەرێ node.js ---- */
const SRV_K="walatServer",KEY_K="walatKey",LAST_K="walatLastPub";
function diffSummary(){
 const a=new Map((PUB.catalog||[]).map(x=>[x.id,x])),b=db.catalog;let add=0,ed=0,del=0;
 b.forEach(x=>{const o=a.get(x.id);if(!o)add++;else if(pubJSON(o)!==pubJSON(x))ed++});
 a.forEach((v,id)=>{if(!b.some(x=>x.id===id))del++});
 return{add,ed,del};
}
function askServer(url,key){
 return dialog('<h3>🌐 سێرڤەرێ بلاوکرنێ</h3><p class="sub" style="margin:8px 0 10px">ناڤنیشانا سێرڤەری (وەک https://xxx.onrender.com) و پاسوۆردێ بلاوکرنێ بنڤیسە.</p>'
  +'<input id="srvUrl" placeholder="https://..." dir="ltr" autocomplete="off" style="margin-bottom:8px"><input id="srvKey" type="password" placeholder="پاسوۆردێ بلاوکرنێ" dir="ltr" autocomplete="off">'
  +'<div class="acts"><button class="btn" data-a="no">هەلوەشاندن</button><button class="btn p" data-a="yes">پاشەکەفت</button></div>',(ov,done)=>{
  ov.querySelector("#srvUrl").value=url||"";ov.querySelector("#srvKey").value=key||"";
  ov.querySelector('[data-a=no]').onclick=()=>done(null);
  ov.querySelector('[data-a=yes]').onclick=()=>{
   let u=ov.querySelector("#srvUrl").value.trim().replace(/\\/+$/,""),k=ov.querySelector("#srvKey").value;
   if(u&&!/^https?:\\/\\//i.test(u))u="http://"+u;
   if(!u||!k){toast("هەردوو خانان پڕ بکە");return}
   done({url:u,key:k});
  };
 });
}
function srvInfo(){const u=ls.get(SRV_K);$("srvInfo").innerHTML=u?'لینکێ کڕیاری: <a href="'+esc(u)+'" target="_blank" rel="noopener" dir="ltr">'+esc(u)+'</a>':"هێشتا سێرڤەر نەهاتییە دیارکرن."}
async function setupServer(){
 const r=await askServer(ls.get(SRV_K),ls.get(KEY_K));
 if(r){ls.set(SRV_K,r.url);ls.set(KEY_K,r.key);srvInfo();toast("هاتە پاشەکەفتکرن ✔")}
 return r;
}
async function publishSite(){
 if(!ls.get(SRV_K)||!ls.get(KEY_K)){if(!await setupServer())return}
 const url=ls.get(SRV_K),key=ls.get(KEY_K),btn=$("pubBtn"),d=diffSummary();
 btn.disabled=true;toast("دهێتە بلاوکرن...");
 try{
  const body=JSON.stringify(makePub());
  const res=await fetch(url+"/api/publish",{method:"POST",headers:{"Content-Type":"application/json","X-Publish-Key":key},body});
  if(res.status===401){toast("پاسوۆرد خەلەتە — دووبارە بنڤیسە");await setupServer();return}
  if(res.status===413){toast("داتا گەلەک مەزنە — وێنەیان کێم بکە");return}
  if(!res.ok)throw new Error("HTTP "+res.status);
  PUB=JSON.parse(body);ls.set(LAST_K,body);
  toast("✅ هاتە بلاوکرن — زێدە: "+d.add+" | دەستکاری: "+d.ed+" | سڕین: "+d.del);
  updPub();
 }catch(e){toast("ناگەهیتە سێرڤەری — ئینتەرنێتێ و ناڤنیشانێ بپشکنە")}
 finally{btn.disabled=false}
}
$("pubBtn").onclick=publishSite;$("srvBtn").onclick=setupServer;srvInfo();`;

/* ---------- ڤەرژنا ئوفلاین (خودان) ---------- */
let owner = cut(common, "async function publishSite(){", '$("pubBtn").onclick=publishSite;', NEW_PUBLISH, "publishSite");
owner = patch(owner,
  'let PUB={};try{PUB=JSON.parse($("pubdata").textContent)||{}}catch(e){PUB={}}',
  'let PUB={};try{PUB=JSON.parse($("pubdata").textContent)||{}}catch(e){PUB={}}\ntry{const lp=JSON.parse(ls.get("walatLastPub")||"null");if(lp&&lp.config)PUB=lp}catch(e){}', "PUB");
owner = patch(owner,
  'catch(e){PUB={}}', 'catch(e){PUB={}}', "noop");
fs.mkdirSync(path.join(__dirname, "owner"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "owner", "وەلات_فون.html"), owner);

/* ---------- ڤەرژنا کڕیاری (بێ حسابات) ---------- */
let cust = common;
cust = cut(cust, 'let ADMIN=true;ls.set("jwanAdmin","1");', 'try{history.replaceState(null,"","#dash")}catch(e){}}', "let ADMIN=false;", "ADMIN");
cust = patch(cust, ".pbadge.out{", ".adm{display:none!important}\n.pbadge.out{", "hide-adm");
// ئەگەر کەسەک #admin / #dash ڤەکەت، ئەو دێ بەرەڤ مالپەری چیت (show() هەر ژ بەر ADMIN=false پانێلان ڤەدشێریت)
fs.mkdirSync(path.join(__dirname, "public"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "public", "customer.html"), cust);
console.log("✔ build تەمام بوو:", { customer: cust.length, owner: owner.length });
