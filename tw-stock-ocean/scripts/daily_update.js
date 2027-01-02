// 用法：node daily_update.js <網站資料夾> <每日資料夾>
// 讀入網站資料檔，把每日資料夾裡 day_twse_YYYYMMDD.json / day_tpex_YYYYMMDD.json 中尚未收錄的交易日依序加進去，
// 維持近 64 個交易日的明細與約一年的歷史股價，寫回網站資料檔。
const fs=require('fs'),path=require('path');
const [SITE,DAYS]=process.argv.slice(2);if(!SITE||!DAYS){console.error('usage: node daily_update.js <site> <days>');process.exit(1)}
const load=f=>{global.window={};eval(fs.readFileSync(path.join(SITE,f),'utf8'));return global.window};
const REAL=load('data.js').REAL,HIST=load('hist.js').HIST,INST=load('inst.js').INST,MARG=load('margin.js').MARG;
const HLEN=HIST.d.length;
const files=fs.readdirSync(DAYS);
const dates=[...new Set(files.map(f=>(f.match(/^day_(?:twse|tpex)_(\d{8})\.json$/)||[])[1]).filter(Boolean))].sort();
const have=new Set(REAL.dates.filter(Boolean));const added=[],skipped=[];
let patched=null;
if(MARG.pend&&MARG.d[MARG.d.length-1]===MARG.pend){const D=MARG.pend;const rd=f=>fs.existsSync(path.join(DAYS,f))?JSON.parse(fs.readFileSync(path.join(DAYS,f),'utf8')):null;const T=rd(`day_twse_${D}.json`),P=rd(`day_tpex_${D}.json`);
  if(T&&P&&T.ok&&T.ok.mg&&P.ok&&P.ok.mg){const i=MARG.d.length-1;MARG.tw[i]=T.mtot||MARG.tw[i];
    for(const s of REAL.stk){const c=s[0],mk=s[11],ex=s[12];if(!MARG.m[c])continue;const mg=(mk==='上市'||(mk==='ETF'&&ex!=='上櫃'))?(T.mg||{})[c]:(P.mg||{})[c];if(mg){MARG.m[c][0][i]=mg[0];MARG.m[c][1][i]=mg[1]}}
    delete MARG.pend;patched=D}}
for(const D of dates){
  if(have.has(D)||D<=REAL.dates[REAL.dates.length-1]){continue}
  const rd=f=>fs.existsSync(path.join(DAYS,f))?JSON.parse(fs.readFileSync(path.join(DAYS,f),'utf8')):null;
  const T=rd(`day_twse_${D}.json`),P=rd(`day_tpex_${D}.json`);
  if(!T||!P||!T.q||!P.q||T.ix==null){skipped.push(D+'（資料不完整）');continue}
  // --- 1. 把即將移出明細區的最舊交易日（dates[1]）併入一年歷史 ---
  const old=REAL.dates[1];
  HIST.d.push(old);HIST.ix.push(REAL.ix[1]);
  for(const s of REAL.stk){const c=s[0];if(!HIST.c[c]){HIST.c[c]=Array(HIST.d.length-1).fill(null);HIST.v[c]=Array(HIST.d.length-1).fill(null)}HIST.c[c].push(s[3][1]);HIST.v[c].push(s[4][1])}
  while(HIST.d.length>HLEN){HIST.d.shift();HIST.ix.shift();for(const c in HIST.c){HIST.c[c].shift();HIST.v[c].shift()}}
  // --- 2. 新的一天 ---
  REAL.dates.push(D);REAL.ix.push(T.ix);if(REAL.oix)REAL.oix.push(P.oix??REAL.oix[REAL.oix.length-1]);
  for(const s of REAL.stk){const c=s[0],mk=s[11],ex=s[12];
    const src=mk==='上市'?T.q:mk==='上櫃'?P.q:ex==='上櫃'?P.q:(T.etf||{});const v=src[c];
    const last=s[3][s[3].length-1];s[3].push(v&&v[0]>0?v[0]:last);s[4].push(v?v[1]:0);
    const ins=(mk==='上市'||(mk==='ETF'&&ex!=='上櫃'))?(T.ins||{})[c]:(P.ins||{})[c];
    s[5].push(ins?ins[0]:0);
    if(!INST.tr[c])INST.tr[c]=Array(INST.d.length).fill(0);if(!INST.dl[c])INST.dl[c]=Array(INST.d.length).fill(0);
    INST.tr[c].push(ins?ins[1]:0);INST.dl[c].push(ins?ins[2]:0);
    const bw=mk==='上市'?(T.bw||{})[c]:mk==='上櫃'?(P.bw||{})[c]:null;if(bw)s[6]=bw;
    const mg=(mk==='上市'||(mk==='ETF'&&ex!=='上櫃'))?(T.mg||{})[c]:(P.mg||{})[c];
    if(mg||MARG.m[c]){if(!MARG.m[c])MARG.m[c]=[Array(MARG.d.length).fill(0),Array(MARG.d.length).fill(0)];MARG.m[c][0].push(mg?mg[0]:MARG.m[c][0].slice(-1)[0]);MARG.m[c][1].push(mg?mg[1]:MARG.m[c][1].slice(-1)[0])}}
  INST.d.push(D);INST.tot.push(T.tot||[0,0,0,0]);
  if(T.ok&&T.ok.mg===false||P.ok&&P.ok.mg===false)MARG.pend=D;else delete MARG.pend;
  if(INST.otot){INST.otot.push(P.tot||[0,0,0]);}
  MARG.d.push(D);MARG.tw.push(T.mtot||MARG.tw[MARG.tw.length-1]);
  // --- 3. 移掉最舊的一天，維持 64 天 ---
  REAL.dates.shift();REAL.dates[0]=null;REAL.ix.shift();if(REAL.oix)REAL.oix.shift();
  for(const s of REAL.stk){s[3].shift();s[4].shift();s[5].shift()}
  INST.d.shift();INST.tot.shift();if(INST.otot)INST.otot.shift();for(const c in INST.tr)INST.tr[c].shift();for(const c in INST.dl)INST.dl[c].shift();
  MARG.d.shift();MARG.tw.shift();for(const c in MARG.m){MARG.m[c][0].shift();MARG.m[c][1].shift()}
  have.add(D);added.push(D);
}
// --- 注意股、處置股、除權息：用最新一天的公告 ---
const lastD=dates.filter(d=>fs.existsSync(path.join(DAYS,`day_twse_${d}.json`))).pop();
if(lastD&&(added.length||!fs.existsSync(path.join(SITE,'extra.js'))||true)){const T=JSON.parse(fs.readFileSync(path.join(DAYS,`day_twse_${lastD}.json`),'utf8'));const P=fs.existsSync(path.join(DAYS,`day_tpex_${lastD}.json`))?JSON.parse(fs.readFileSync(path.join(DAYS,`day_tpex_${lastD}.json`),'utf8')):{};
  let old={};try{global.window={};eval(fs.readFileSync(path.join(SITE,'extra.js'),'utf8'));old=global.window.EXTRA||{}}catch(e){}
  const fresh=x=>Array.isArray(x)&&x.length;const keep4=a=>(a||[]).filter(r=>/^\d{4}$|^00/.test(r[0]||r[1]));
  const E={asof:lastD,notice:fresh(T.notice)||fresh(P.notice)?keep4([...(T.notice||[]),...(P.notice||[])]):old.notice||[],punish:fresh(T.punish)||fresh(P.punish)?keep4([...(T.punish||[]),...(P.punish||[])]):old.punish||[],exdiv:fresh(T.exdiv)?T.exdiv.filter(r=>/^\d{4}$|^00/.test(r[1])):old.exdiv||[]};
  fs.writeFileSync(path.join(SITE,'extra.js'),'window.EXTRA='+JSON.stringify(E)+';')}
if(added.length||patched){
  fs.writeFileSync(path.join(SITE,'data.js'),'window.REAL='+JSON.stringify(REAL)+';');
  fs.writeFileSync(path.join(SITE,'hist.js'),'window.HIST='+JSON.stringify(HIST)+';');
  fs.writeFileSync(path.join(SITE,'inst.js'),'window.INST='+JSON.stringify(INST)+';');
  fs.writeFileSync(path.join(SITE,'margin.js'),'window.MARG='+JSON.stringify(MARG)+';');
}
console.log(JSON.stringify({added,patched,skipped,pend:MARG.pend||null,last:REAL.dates[REAL.dates.length-1],days:REAL.dates.length-1,hist:[HIST.d[0],HIST.d[HIST.d.length-1]]}));
