// 盤中抓證交所「基本市況報導」即時成交價，存成 site/live.json（不提交到儲存庫，只跟網站一起部署）
// 用法：node scripts/intraday.mjs
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36','Referer':'https://mis.twse.com.tw/stock/index','Accept':'application/json,text/plain,*/*'};
{const n=new Date(Date.now()+8*3600e3),hm=n.getUTCHours()*60+n.getUTCMinutes(),wd=n.getUTCDay();
  if(!process.env.FORCE&&(wd===0||wd===6||hm<535||hm>880)){console.log('非盤中時間，略過盤中抓價');process.exit(0)}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const num=x=>{const v=parseFloat(x);return isFinite(v)&&v>0?v:null};
const c={window:{}};vm.runInNewContext(fs.readFileSync(path.join(ROOT,'site/data.js'),'utf8'),c);const R=c.window.REAL;
const keys=['tse_t00.tw','otc_o00.tw',...R.stk.map(s=>(s[11]==='上櫃'||(s[11]==='ETF'&&s[12]==='上櫃')?'otc_':'tse_')+s[0]+'.tw')];
const out={src:'臺灣證券交易所 基本市況報導',q:{}};let ok=0,fail=0;
// 先拿一次網站 cookie，證交所比較不會擋；每批 60 檔、間隔 2 秒，失敗的批次最後再補抓一輪
let cookie='';try{const r=await fetch('https://mis.twse.com.tw/stock/index.jsp',{headers:UA,signal:AbortSignal.timeout(10000)});cookie=(r.headers.getSetCookie?.()||[]).map(c=>c.split(';')[0]).join('; ')}catch(e){}
const H={...UA,...(cookie?{Cookie:cookie}:{})};
async function getBatch(batch){for(let k=0;k<2;k++){try{const r=await fetch('https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch='+encodeURIComponent(batch.join('|'))+'&json=1&delay=0&_='+Date.now(),{headers:H,signal:AbortSignal.timeout(10000)});if(r.ok){const x=await r.json();if(x.rtcode==='0000')return x}}catch(e){}await sleep(4000)}return null}
function take(j){for(const m of j.msgArray||[]){const b=num((m.b||'').split('_')[0]),a=num((m.a||'').split('_')[0]);
    const p=num(m.z)??(b&&a?+((a+b)/2).toFixed(2):b??a);const y=num(m.y);if(!p||!y)continue;
    if(m.c==='t00')out.ix={price:p,prev:y};else if(m.c==='o00')out.oix={price:p,prev:y};else out.q[m.c]=[p,y,+m.v||0];
    if(!out.d){out.d=m.d}if(m.tlong&&(!out.t||+m.tlong>out.tl)){out.tl=+m.tlong;out.t=m.t}}}
const batches=[];for(let i=0;i<keys.length;i+=60)batches.push(keys.slice(i,i+60));
let retry=[];
for(const b of batches){const j=await getBatch(b);if(j){ok++;take(j)}else{fail++;retry.push(b);if(!ok&&fail>=4){console.log('證交所連不上，略過');process.exit(0)}}await sleep(2000)}
if(retry.length){await sleep(15000);for(const b of retry){const j=await getBatch(b);if(j){ok++;fail--;take(j)}await sleep(3000)}}
if(!out.ix||Object.keys(out.q).length<100){console.log('盤中資料不足，略過',ok,fail,Object.keys(out.q).length);process.exit(0)}
const hm=+out.t.slice(0,2)*60+ +out.t.slice(3,5);out.status=hm>=810?'收盤':'盤中';
fs.writeFileSync(path.join(ROOT,'site/live.json'),JSON.stringify(out));
console.log('live.json',out.d,out.t,out.status,'stocks',Object.keys(out.q).length,'ix',out.ix.price,'batches ok/fail',ok,fail);
