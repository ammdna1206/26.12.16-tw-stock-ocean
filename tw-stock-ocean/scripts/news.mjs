// 抓鉅亨網新聞（台股、國際股市、匯市等），存成 site/news.json；保留舊的新聞（約 3 週）
// 用法：node scripts/news.mjs
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');const F=path.join(ROOT,'site/news.json');
const UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36','Accept':'application/json'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const c={window:{}};vm.runInNewContext(fs.readFileSync(path.join(ROOT,'site/data.js'),'utf8'),c);const STK=c.window.REAL.stk.map(s=>[s[0],s[1]]);
const CODES=new Set(STK.map(s=>s[0]));
const NAMES=STK.filter(([,n])=>n&&n.length>=2&&!/^\d/.test(n)).map(([k,n])=>[k,n.replace(/-KY$|\*$/,'')]).filter(([,n])=>n.length>=2).sort((a,b)=>b[1].length-a[1].length);
const CATS=[['tw_stock',5,'台股'],['tw_quo',1,'台股'],['headline',2,'焦點'],['wd_stock',2,'國際'],['us_stock',1,'美股'],['cn_stock',1,'陸港股'],['forex',1,'匯市'],['future',1,'期貨商品']];
const dec=s=>String(s||'').replace(/<[^>]+>/g,'').replace(/&#(\d+);/g,(_,d)=>String.fromCharCode(+d)).replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
let old={items:[]};try{old=JSON.parse(fs.readFileSync(F,'utf8'))}catch(e){}
const M=new Map((old.items||[]).map(x=>[x.i,x]));let got=0,bad=0;
for(const [cat,pages,lab] of CATS){for(let p=1;p<=pages;p++){let j=null;
  for(let k=0;k<3&&!j;k++){try{const r=await fetch(`https://api.cnyes.com/media/api/v1/newslist/category/${cat}?limit=30&page=${p}`,{headers:UA,signal:AbortSignal.timeout(15000)});if(r.ok)j=await r.json()}catch(e){}if(!j)await sleep(2000)}
  if(!j?.items?.data){if(!got&&++bad>=2){console.log('鉅亨網連不上，保留舊檔');process.exit(0)}continue}
  for(const x of j.items.data){if(!x.newsId||!x.title)continue;got++;const t=dec(x.title),s=dec(x.summary).slice(0,110);
    const k=new Set((x.stock||[]).filter(v=>CODES.has(v)));const txt=t+' '+s;let rest=txt;
    for(const [code,n] of NAMES)if(rest.includes(n)){k.add(code);rest=rest.split(n).join('　')}
    for(const m of txt.matchAll(/[(（](\d{4,6}[A-Z]?)[)）]/g))if(CODES.has(m[1]))k.add(m[1]);
    const prev=M.get(x.newsId);const cs=new Set(prev?prev.c:[]);cs.add(lab);
    M.set(x.newsId,{i:x.newsId,t,s,p:x.publishAt,c:[...cs],k:[...k].slice(0,12)})}
  await sleep(800)}}
if(!got){console.log('沒有抓到新聞，保留舊檔');process.exit(0)}
const now=Date.now()/1000;
const items=[...M.values()].filter(x=>now-x.p<22*86400).sort((a,b)=>b.p-a.p).slice(0,2500);
fs.writeFileSync(F,JSON.stringify({src:'鉅亨網',at:Math.round(now),items}));
console.log('news.json',items.length,'則（本次抓到',got,'則）');
