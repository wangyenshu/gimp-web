// menus.mjs [first [last]]: clicks every item of the menu bar (0 = File), and
// around in every dialog that opens. Meant for the build of tools/callcheck.
import {open,sleep} from './page.mjs'; import {GW} from './driver.mjs';
const first=+(process.argv[2]??0), last=+(process.argv[3]??11), X=[18,58,103,152,201,252,304,356,409,472,530], IMG=GW+'/port/tests/in.png';
let b,p,seed=first*977+1; const rnd=(n)=>{ seed=(seed*1103515245+12345)&0x7fffffff; return seed%n; };
const start=async()=>{ if(b) await b.close().catch(()=>{}); b=await open(); p=b.page; await b.pick(IMG); };
const wins=()=>p.evaluate(()=>window.k?k.display.wins.filter(w=>w.visible).map(w=>({id:w.proc.name+w.id,x:w.x,y:w.y,w:w.w,h:w.h,temp:w.temp,title:w.title})):[]);
const temps=async()=>(await wins()).filter(w=>w.temp), tops=async()=>(await wins()).filter(w=>!w.temp);
const settle=async()=>{ for(let i=0;i<4&&(await temps()).length;i++){ await p.keyboard.press('Escape'); await sleep(150); } };
async function exercise(w){
  for(const key of ['Tab','ArrowUp','Tab','ArrowDown','Tab','ArrowUp','Tab','ArrowRight']) { await p.keyboard.press(key); await sleep(40); }
  for(let i=0;i<10;i++){ const x=w.x+8+rnd(Math.max(1,w.w-16)), y=w.y+8+rnd(Math.max(1,w.h-60));   // not the buttons at the bottom
    if(x<1275&&y<795&&x>5&&y>5) { await p.mouse.move(x-3,y); await p.mouse.click(x,y); await sleep(130); } }
  await sleep(300);
}
async function clean(){
  for(let i=0;i<6;i++){ await settle(); const t=await tops(); if(!t.length) break; if(t.length===1&&/GIMP$|Image Manipulation/.test(t[0].title)) { if(!/–/.test(t[0].title)) await b.pick(IMG); return; } await p.keyboard.press('Escape'); await sleep(350); }
  await start();
}
const hover=async(m,y)=>{ await p.mouse.move(m.x+40,y-3); await p.mouse.move(m.x+60,y,{steps:3}); await sleep(420); };   // opens a submenu
async function reach(top,path){
  await settle(); await p.mouse.click(X[top],13); await sleep(450); let t=await temps();
  if(!t.length) return null;
  for(const y of path){ const m=t.at(-1); await hover(m,y); const n=await temps(); if(n.length<=t.length) return null; t=n; }
  return t; }
let count=0, subs=0;
async function menu(top,path){
  const m0=(await reach(top,path))?.at(-1); if(!m0){ console.log('cannot reach',top,path); return; }
  for(let y=m0.y+18;y<Math.min(m0.y+m0.h-8,796);y+=25.2){
    let t; try{ t=await reach(top,path); if(!t){ await clean(); t=await reach(top,path); } if(!t){ await start(); t=await reach(top,path); } }catch(e){ await start(); t=await reach(top,path); }
    if(!t) continue; const m=t.at(-1), before=new Set((await tops()).map(w=>w.id));
    await hover(m,y); let n=await temps();
    if(n.length<=t.length) { await p.mouse.click(m.x+60,y); await sleep(450); n=await temps(); }
    if(n.length>t.length){ subs++; if(path.length<3) await menu(top,[...path,Math.round(y)]); continue; }
    if(n.length===t.length) continue;   // insensitive
    count++; let w; for(let i=0;i<12&&!w;i++){ await sleep(250); w=(await tops().catch(()=>[])).find(v=>!before.has(v.id)); if(i===4&&!w) break; }
    try{ if(w){ await sleep(500); console.log(top,path.join('/'),Math.round(y),w.title.slice(0,60)); await exercise(w); } await clean(); }catch(e){ console.log('!',e.message.slice(0,80)); await start(); }
  } }
await start();
for(let top=first;top<=last&&top<X.length;top++) await menu(top,[]);
console.log(count,'items activated,',subs,'submenus'); console.log(b.errs()); await b.close();
