// 抓證交所、櫃買中心某一交易日的收盤資料，存成 days/day_twse_YYYYMMDD.json 與 days/day_tpex_YYYYMMDD.json
// 用法：node scripts/collect.mjs [YYYYMMDD ...]   不給日期時，補齊網站最後一天之後到今天（台北時間）的所有交易日
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');const DAYS=path.join(ROOT,'days');fs.mkdirSync(DAYS,{recursive:true});
const UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36','Accept':'application/json,text/plain,*/*'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const n=x=>{x=String(x??'').replace(/,/g,'').trim();return x===''||x==='--'||x==='N/A'||isNaN(+x)?null:+x};
async function getJ(url,okf){for(let k=0;k<4;k++){try{const r=await fetch(url,{headers:UA});if(r.ok){const j=await r.json();const v=okf(j);if(v!==undefined)return v}else console.log('  HTTP',r.status,url)}catch(e){console.log('  err',String(e).slice(0,80),url)}await sleep(5000)}return null}
const tw=u=>getJ('https://www.twse.com.tw'+u,j=>j.stat==='OK'?j:(/沒有符合/.test(j.stat||'')?null:undefined));
const tp=u=>getJ('https://www.tpex.org.tw'+u,j=>j.tables&&j.tables[0]&&j.tables[0].data&&j.tables[0].data.length?j:null);

async function twse(D){const O={d:D,src:'twse',ok:{}};
  const mi=await tw(`/rwd/zh/afterTrading/MI_INDEX?date=${D}&type=ALLBUT0999&response=json`);O.ok.mi=!!mi;if(!mi)return O;
  O.q={};for(const t of mi.tables||[]){if(!t.fields)continue;if(t.fields[0]==='證券代號'){const ic=t.fields.indexOf('收盤價'),iv=t.fields.indexOf('成交股數');for(const r of t.data)O.q[r[0].trim()]=[n(r[ic]),Math.round((n(r[iv])||0)/1000),r[1].trim()]}
    for(const r of t.data||[])if(String(r[0]).trim()==='發行量加權股價指數')O.ix=n(r[1])}
  await sleep(3000);const et=await tw(`/rwd/zh/afterTrading/MI_INDEX?date=${D}&type=0099P&response=json`);O.ok.etf=!!et;
  if(et){O.etf={};for(const t of et.tables||[])if(t.title&&t.title.includes('ETF')){const ic=t.fields.indexOf('收盤價'),iv=t.fields.indexOf('成交股數');for(const r of t.data)O.etf[r[0].trim()]=[n(r[ic]),Math.round((n(r[iv])||0)/1000),r[1].trim()]}}
  await sleep(3000);const t86=await tw(`/rwd/zh/fund/T86?date=${D}&selectType=ALL&response=json`);O.ok.t86=!!t86;
  if(t86){O.ins={};const f=t86.fields,ix=k=>f.findIndex(x=>x.startsWith(k));const a=ix('外陸資買賣超股數'),b=ix('外資自營商買賣超股數'),c=ix('投信買賣超股數'),d=f.findIndex(x=>x==='自營商買賣超股數');
    for(const r of t86.data){const code=r[0].trim();if(!/^\d{4}$|^00/.test(code))continue;O.ins[code]=[Math.round(((n(r[a])||0)+(n(r[b])||0))/1000),Math.round((n(r[c])||0)/1000),Math.round((n(r[d])||0)/1000)]}}
  await sleep(3000);const bf=await tw(`/rwd/zh/fund/BFI82U?dayDate=${D}&type=day&response=json`);O.ok.bfi=!!bf;
  if(bf){const g=k=>{const r=bf.data.find(x=>x[0].startsWith(k));return r?n(r[3])/1e8:0};const dl=g('自營商(自行買賣)')+g('自營商(避險)'),tr=g('投信'),fo=g('外資及陸資')+g('外資自營商');O.tot=[+fo.toFixed(2),+tr.toFixed(2),+dl.toFixed(2),+(fo+tr+dl).toFixed(2)]}
  await sleep(3000);const bw=await tw(`/rwd/zh/afterTrading/BWIBBU_d?date=${D}&selectType=ALL&response=json`);O.ok.bw=!!bw;
  if(bw){O.bw={};const f=bw.fields,iy=f.findIndex(x=>x.startsWith('殖利率')),ip=f.indexOf('本益比'),ib=f.indexOf('股價淨值比');for(const r of bw.data)O.bw[r[0].trim()]=[n(r[iy])||0,n(r[ip])||0,n(r[ib])]}
  await sleep(3000);const mg=await tw(`/rwd/zh/marginTrading/MI_MARGN?date=${D}&selectType=ALL&response=json`);O.ok.mg=!!mg;
  if(mg){O.mg={};const t=mg.tables.find(x=>x.fields&&x.fields[0]==='代號');if(t)for(const r of t.data)O.mg[r[0].trim()]=[n(r[6])||0,n(r[12])||0];const s=mg.tables[0].data;const gg=k=>{const r=s.find(x=>x[0].startsWith(k));return r?n(r[5]):0};O.mtot=[gg('融資(交易單位)'),gg('融券(交易單位)')]}
  await sleep(3000);const nt=await tw(`/rwd/zh/announcement/notice?querytype=1&startDate=${D}&endDate=${D}&response=json`);if(nt)O.notice=(nt.data||[]).map(r=>[String(r[1]).trim(),String(r[2]).trim(),String(r[4]).replace(/<[^>]+>/g,'').slice(0,40)]);
  await sleep(3000);const pu=await tw(`/rwd/zh/announcement/punish?response=json`);if(pu)O.punish=(pu.data||[]).map(r=>[String(r[2]).trim(),String(r[3]).trim(),r[6],r[7]]);
  await sleep(3000);const ex=await tw(`/rwd/zh/exRight/TWT48U?response=json`);if(ex)O.exdiv=(ex.data||[]).map(r=>[r[0].replace(/[年月]/g,'/').replace('日',''),r[1],r[2],r[3],n(r[7])]);
  return O}

async function tpex(D){const df=D.slice(0,4)+'%2F'+D.slice(4,6)+'%2F'+D.slice(6);const ok=c=>/^\d{4}$/.test(c)||/^00\d{2,4}[A-Z]?$/.test(c);const O={d:D,src:'tpex',ok:{}};
  const q=await tp(`/www/zh-tw/afterTrading/otc?date=${df}&type=EW&response=json`);O.ok.q=!!q;if(!q)return O;
  O.q={};for(const r of q.tables[0].data){const c=r[0].trim();if(ok(c))O.q[c]=[n(r[2]),Math.round((n(r[7])||0)/1000),r[1].trim(),n(r[14])]}
  await sleep(1500);const h=await tp(`/www/zh-tw/afterTrading/highlight?date=${df}&response=json`);O.ok.hl=!!h;if(h)O.oix=n(h.tables[0].data[0][5]);
  await sleep(1500);const i=await tp(`/www/zh-tw/insti/dailyTrade?type=Daily&sect=EW&date=${df}&response=json`);O.ok.ins=!!i;
  if(i){O.ins={};for(const r of i.tables[0].data){const c=r[0].trim();if(ok(c))O.ins[c]=[Math.round((n(r[10])||0)/1000),Math.round((n(r[13])||0)/1000),Math.round((n(r[22])||0)/1000)]}}
  await sleep(1500);const s=await tp(`/www/zh-tw/insti/summary?type=Daily&date=${df}&response=json`);if(s){const D2=s.tables[0].data;const g=k=>{const r=D2.find(x=>x[0].trim().startsWith(k));return r?+(n(r[3])/1e8).toFixed(2):0};O.tot=[g('外資及陸資合計'),g('投信'),g('自營商合計')]}
  await sleep(1500);const g=await tp(`/www/zh-tw/margin/balance?date=${df}&response=json`);O.ok.mg=!!g;
  if(g){O.mg={};for(const r of g.tables[0].data){const c=r[0].trim();if(ok(c))O.mg[c]=[n(r[6])||0,n(r[14])||0]}}
  await sleep(1500);const p=await tp(`/www/zh-tw/afterTrading/peQryDate?date=${df}&response=json`);O.ok.pe=!!p;
  if(p){O.bw={};for(const r of p.tables[0].data)O.bw[r[0].trim()]=[n(r[5])||0,n(r[2])||0,n(r[6])]}
  await sleep(1500);const at=await tp(`/www/zh-tw/bulletin/attention?date=${df}&response=json`);if(at)O.notice=at.tables[0].data.map(r=>[String(r[1]).trim(),String(r[2]).trim(),String(r[4]).replace(/<[^>]+>/g,' ').slice(0,40)]);
  await sleep(1500);const ds=await tp(`/www/zh-tw/bulletin/disposal?response=json`);if(ds)O.punish=ds.tables[0].data.map(r=>[String(r[2]).trim(),String(r[3]).replace(/\(.*$/,'').trim(),r[5],r[7]]);
  return O}

function lastSiteDate(){const s=fs.readFileSync(path.join(ROOT,'site/data.js'),'utf8');const c={window:{}};vm.runInNewContext(s,c);const d=c.window.REAL.dates;return d[d.length-1]}
const tpeToday=()=>{const t=new Date(Date.now()+8*3600e3);return t.toISOString().slice(0,10).replace(/-/g,'')};
const nextDay=d=>{const t=new Date(Date.UTC(+d.slice(0,4),+d.slice(4,6)-1,+d.slice(6)+1));return t.toISOString().slice(0,10).replace(/-/g,'')};
let dates=process.argv.slice(2).filter(x=>/^\d{8}$/.test(x));
if(!dates.length){const last=lastSiteDate(),today=tpeToday();for(let d=nextDay(last);d<=today;d=nextDay(d)){const wd=new Date(Date.UTC(+d.slice(0,4),+d.slice(4,6)-1,+d.slice(6))).getUTCDay();if(wd>0&&wd<6)dates.push(d)}}
console.log('dates to collect:',dates.join(' ')||'(none)');
let fail=0;
// 先補「已存檔但融資融券尚未公布」的日子（只看最近 3 個檔）
const pend=fs.readdirSync(DAYS).filter(f=>/^day_twse_\d{8}\.json$/.test(f)).sort().slice(-3);
for(const f of pend){const D=f.slice(9,17);const T=JSON.parse(fs.readFileSync(path.join(DAYS,f),'utf8'));const pf=path.join(DAYS,`day_tpex_${D}.json`);const P=fs.existsSync(pf)?JSON.parse(fs.readFileSync(pf,'utf8')):null;
  if(!P||(T.ok.mg&&P.ok.mg))continue;console.log(D,'補抓融資融券');
  if(!T.ok.mg){const mg=await tw(`/rwd/zh/marginTrading/MI_MARGN?date=${D}&selectType=ALL&response=json`);if(mg){T.mg={};const t=mg.tables.find(x=>x.fields&&x.fields[0]==='代號');if(t)for(const r of t.data)T.mg[r[0].trim()]=[n(r[6])||0,n(r[12])||0];const s=mg.tables[0].data;const gg=k=>{const r=s.find(x=>x[0].startsWith(k));return r?n(r[5]):0};T.mtot=[gg('融資(交易單位)'),gg('融券(交易單位)')];T.ok.mg=true}}
  if(!P.ok.mg){const df=D.slice(0,4)+'%2F'+D.slice(4,6)+'%2F'+D.slice(6);const g=await tp(`/www/zh-tw/margin/balance?date=${df}&response=json`);if(g){P.mg={};for(const r of g.tables[0].data){const c=r[0].trim();if(/^\d{4}$/.test(c)||/^00\d{2,4}[A-Z]?$/.test(c))P.mg[c]=[n(r[6])||0,n(r[14])||0]}P.ok.mg=true}}
  fs.writeFileSync(path.join(DAYS,f),JSON.stringify(T));fs.writeFileSync(pf,JSON.stringify(P));console.log(D,'融資融券',T.ok.mg&&P.ok.mg?'已補上':'仍未公布')}
for(const D of dates){if(fs.existsSync(path.join(DAYS,`day_twse_${D}.json`))&&fs.existsSync(path.join(DAYS,`day_tpex_${D}.json`))){console.log(D,'already collected');continue}
  console.log('collect',D);const T=await twse(D);if(!T.ok.mi){console.log(D,'no TWSE data (holiday or not yet published)');continue}
  if(!T.ok.t86){console.log(D,'TWSE 三大法人尚未公布',JSON.stringify(T.ok));fail++;continue}
  const P=await tpex(D);if(!P.ok.q||!P.ok.ins){console.log(D,'TPEx data incomplete',JSON.stringify(P.ok));fail++;continue}
  if(!T.ok.mg||!P.ok.mg)console.log(D,'融資融券尚未公布，先存其他資料，晚上再補');
  fs.writeFileSync(path.join(DAYS,`day_twse_${D}.json`),JSON.stringify(T));fs.writeFileSync(path.join(DAYS,`day_tpex_${D}.json`),JSON.stringify(P));console.log(D,'saved',JSON.stringify(T.ok),JSON.stringify(P.ok))}
if(fail)process.exitCode=0;
