// 盤中抓證交所「基本市況報導」即時成交價，存成 site/live.json（不提交到儲存庫，只跟網站一起部署）
// 用法：node scripts/intraday.mjs
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36','Referer':'https://mis.twse.com.tw/stock/index','Accept':'application/json,text/plain,*/*'};
{const n=new Date(Date.now()+8*3600e3),hm=n.getUTCHours()*60+n.getUTCMinutes(),wd=n.getUTCDay();
  if(!process.env.FORCE&&(wd===0||wd===6||hm<535||hm>880)){console.log('非盤中時間，略過盤中抓價');process.exit(0)}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const T0=Date.now(),late=()=>Date.now()-T0>9*60e3; // 最多跑 9 分鐘，時間到就用已抓到的資料
const num=x=>{const v=parseFloat(x);return isFinite(v)&&v>0?v:null};
const c={window:{}};vm.runInNewContext(fs.readFileSync(path.join(ROOT,'site/data.js'),'utf8'),c);const R=c.window.REAL;
const keys=['tse_t00.tw','otc_o00.tw',...R.stk.map(s=>(s[11]==='上櫃'||(s[11]==='ETF'&&s[12]==='上櫃')?'otc_':'tse_')+s[0]+'.tw')];
// ① 先用鉅亨網報價（從 GitHub 連線穩定、一次可查約 250 檔；今天還沒成交的股票先用昨收）；不完整再用證交所補
{const tw=new Date(Date.now()+8*3600e3);const o={src:'鉅亨網即時報價（資料源自證交所、櫃買中心）',q:{}};let ok=0,bad=0;
  const fmt=ts=>{const d=new Date(ts*1000+8*3600e3);return [d.getUTCFullYear()+String(d.getUTCMonth()+1).padStart(2,'0')+String(d.getUTCDate()).padStart(2,'0'),[d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds()].map(x=>String(x).padStart(2,'0')).join(':')]};
  const ids=['TWS:TSE01:INDEX','TWS:OTC01:INDEX',...R.stk.map(s=>'TWS:'+s[0]+':STOCK')];
  for(let i=0;i<ids.length;i+=250){const part=ids.slice(i,i+250);let j=null;
    for(let k=0;k<3&&!j;k++){try{const r=await fetch('https://ws.api.cnyes.com/ws/api/v1/quote/quotes/'+part.join(','),{headers:{'User-Agent':UA['User-Agent'],'Accept':'application/json'},signal:AbortSignal.timeout(20000)});if(r.ok){const x=await r.json();if(x&&Array.isArray(x.data))j=x}}catch(e){}if(!j)await sleep(3000)}
    if(!j){bad++;continue}ok++;
    for(const d of j.data){const id=d['0']||'',y=num(d['21']),p=num(d['6'])??y;if(!p||!y)continue;const ts=+d['200007']||0;
      if(id==='TWS:TSE01:INDEX')o.ix={price:p,prev:y};else if(id==='TWS:OTC01:INDEX')o.oix={price:p,prev:y};else{const c=id.split(':')[1];if(c)o.q[c]=[p,y,+d['200013']||0]}
      if(ts&&(!o.tl||ts*1000>o.tl)){o.tl=ts*1000;[o.d,o.t]=fmt(ts)}}
    await sleep(800)}
  const n=Object.keys(o.q).length;
  if(o.ix&&n>=1500&&o.d){const hm=+o.t.slice(0,2)*60+ +o.t.slice(3,5);o.status=hm>=810?'收盤':'盤中';
    fs.writeFileSync(path.join(ROOT,'site/live.json'),JSON.stringify(o));console.log('live.json（鉅亨網）',o.d,o.t,o.status,'stocks',n,'ix',o.ix.price,'requests ok/fail',ok,bad);process.exit(0)}
  console.log('鉅亨網報價不完整，改用證交所',n,ok,bad)}
const out={src:'臺灣證券交易所 基本市況報導',q:{}};let ok=0,fail=0;
// 先拿一次網站 cookie；每批塞到網址長度約 1,900 字（約 130 檔，證交所上限約 2,000 字），盤中證交所回應慢，等待上限 30 秒；指數另外先抓；失敗的批次最後再補抓一輪
let cookie='';try{const r=await fetch('https://mis.twse.com.tw/stock/index.jsp',{headers:UA,signal:AbortSignal.timeout(10000)});cookie=(r.headers.getSetCookie?.()||[]).map(c=>c.split(';')[0]).join('; ')}catch(e){}
const H={...UA,...(cookie?{Cookie:cookie}:{})};
async function getBatch(batch){for(let k=0;k<2;k++){try{const r=await fetch('https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch='+encodeURIComponent(batch.join('|'))+'&json=1&delay=0&_='+Date.now(),{headers:H,signal:AbortSignal.timeout(30000)});if(r.ok){const x=await r.json();if(x.rtcode==='0000')return x}}catch(e){}await sleep(4000)}return null}
function take(j){for(const m of j.msgArray||[]){const b=num((m.b||'').split('_')[0]),a=num((m.a||'').split('_')[0]);
    const p=num(m.z)??(b&&a?+((a+b)/2).toFixed(2):b??a);const y=num(m.y);if(!p||!y)continue;
    if(m.c==='t00')out.ix={price:p,prev:y};else if(m.c==='o00')out.oix={price:p,prev:y};else out.q[m.c]=[p,y,+m.v||0];
    if(!out.d){out.d=m.d}if(m.tlong&&(!out.t||+m.tlong>out.tl)){out.tl=+m.tlong;out.t=m.t}}}
const idxKeys=keys.slice(0,2),stkKeys=keys.slice(2);
for(let k=0;k<4&&!(out.ix&&out.oix);k++){const j=await getBatch(idxKeys);if(j)take(j);else await sleep(5000)}
const batches=[];let cur=[],len=0;for(const k of stkKeys){const L=encodeURIComponent(k).length+3;if(cur.length&&len+L>1900){batches.push(cur);cur=[];len=0}cur.push(k);len+=L}if(cur.length)batches.push(cur);
let retry=[];
for(const b of batches){if(late()){retry.push(b);continue}const j=await getBatch(b);if(j){ok++;take(j)}else{fail++;retry.push(b);if(!ok&&fail>=4){console.log('證交所連不上，略過');process.exit(0)}}await sleep(2000)}
if(retry.length&&!late()){await sleep(15000);for(const b of retry){if(late())break;const j=await getBatch(b);if(j){ok++;fail--;take(j)}await sleep(3000)}}
if(!out.ix||Object.keys(out.q).length<100){console.log('盤中資料不足，略過',ok,fail,Object.keys(out.q).length);process.exit(0)}
const hm=+out.t.slice(0,2)*60+ +out.t.slice(3,5);out.status=hm>=810?'收盤':'盤中';
fs.writeFileSync(path.join(ROOT,'site/live.json'),JSON.stringify(out));
console.log('live.json',out.d,out.t,out.status,'stocks',Object.keys(out.q).length,'ix',out.ix.price,'batches ok/fail',ok,fail);
