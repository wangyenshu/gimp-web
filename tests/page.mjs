import {GW,DIST,OUT} from './driver.mjs';
import {boot,sleep} from './driver.mjs'; export {sleep};
import fs from 'fs'; fs.mkdirSync(GW+'/t',{recursive:true});
export async function open(o={}){ const b=await boot(DIST,'index.html',{w:1280,h:800,log:false,...o}); const p=b.page;
 b.ready=async()=>{await p.waitForFunction(()=>window.k&&document.getElementById('boot').hidden,{timeout:90000}); await sleep(1200);}; await b.ready(); await sleep(1500); await p.keyboard.press('Escape'); await sleep(400); // the Welcome dialog
 b.shot=n=>p.screenshot({path:`${GW}/t/${n}.png`});
 b.wins=()=>p.evaluate(()=>k.display.wins.filter(w=>w.visible).map(w=>`${w.proc.name}#${w.id} ${w.x},${w.y} ${w.w}x${w.h} ${w.title}`));
 b.key=async(...ks)=>{for(const c of ks.slice(0,-1)) await p.keyboard.down(c); await p.keyboard.press(ks.at(-1)); for(const c of ks.slice(0,-1).reverse()) await p.keyboard.up(c);};
 b.search=async(t,n=0)=>{ await p.keyboard.press('/'); await sleep(700); await p.keyboard.type(t); await sleep(1300); for(let i=0;i<n;i++) await p.keyboard.press('ArrowDown'); await b.key('Enter'); await sleep(1500); };
 b.pick=async f=>{ await (await p.$('#pick')).uploadFile(f); await sleep(3000); };
 b.drag=async(pts,steps=12)=>{ const m=p.mouse; await m.move(...pts[0]); await m.down(); for(const q of pts.slice(1)) await m.move(...q,{steps}); await m.up(); };
 b.errs=()=>[...new Set(b.logs.filter(l=>/CRITICAL|WARNING|exited|rror|!!/.test(l)).map(l=>l.replace(/\d\d:\d\d:\d\d\.\d+/,'')))].slice(0,14).join('\n').slice(0,3000);
 return b; }
