// 抓 MoneyDJ 的 ETF 全部持股，存成 site/holdings.json（每週更新一次；FORCE_HOLD=1 強制更新）
// 用法：node scripts/holdings.mjs
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');const F=path.join(ROOT,'site/holdings.json');
const UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36','Accept':'text/html'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let old={at:0,e:{}};try{old=JSON.parse(fs.readFileSync(F,'utf8'))}catch(e){}
if(!process.env.FORCE_HOLD&&Date.now()/1000-old.at<6.5*86400){console.log('ETF 成分股一週內已更新，略過');process.exit(0)}
const c={window:{}};vm.runInNewContext(fs.readFileSync(path.join(ROOT,'site/data.js'),'utf8'),c);
const etf=c.window.REAL.stk.filter(s=>s[11]==='ETF');
const dec=s=>s.replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').trim();
const out={src:'MoneyDJ 理財網',at:0,e:{...old.e}};let ok=0,miss=0;
for(const s of etf){let h=null;
  for(const sfx of ['.TW','.TWO']){h=null;for(let k=0;k<2&&!h;k++){try{const r=await fetch(`https://www.moneydj.com/ETF/X/Basic/Basic0007B.xdjhtm?etfid=${s[0]}${sfx}`,{headers:UA,signal:AbortSignal.timeout(15000)});if(r.ok)h=await r.text()}catch(e){}if(!h)await sleep(2000)}if(h&&h.includes('class="col05"'))break;await sleep(800)}
  if(h){const d=(h.match(/資料日期：\s*(\d{4}\/\d{2}\/\d{2})/)||[])[1]||'';const rows=[];
    for(const m of h.matchAll(/class="col05">(?:<a[^>]*>)?([^<]+)(?:<\/a>)?<\/td>\s*<td class="col06">([\d.,-]+)<\/td>/g)){
      const nm=dec(m[1]);const cm=nm.match(/^(.*)\((\w+)\.TWO?\)$/);rows.push(cm?[cm[2],cm[1],+m[2]]:[null,nm,+m[2]])}
    if(rows.length){rows.sort((a,b)=>b[2]-a[2]);out.e[s[0]]={d,n:rows.length,h:rows.slice(0,15)};ok++}}
  if(!h)miss++;if(!ok&&miss>=6){console.log('MoneyDJ 連不上，保留舊檔');process.exit(0)}
  await sleep(1000)}
if(ok<10){console.log('成分股抓到太少（',ok,'），保留舊檔');process.exit(0)}
out.at=Math.round(Date.now()/1000);fs.writeFileSync(F,JSON.stringify(out));console.log('holdings.json',ok,'/',etf.length,'檔 ETF');
