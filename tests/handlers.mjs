// Plug-in windows whose signal handlers had the wrong type.
import {open,sleep} from './page.mjs'; import {GW} from './driver.mjs'; const b=await open(), p=b.page;
await b.pick(GW+'/port/tests/in.png');
const win=()=>p.evaluate(()=>{ const w=k.display.wins.filter(w=>w.visible&&w.proc.name!=='gimp'&&!w.temp).pop(); return w&&{x:w.x,y:w.y,w:w.w,h:w.h,name:w.proc.name}; });
const alive=n=>p.evaluate(n=>[...k.procs.values()].some(p=>p.name===n),n), done=async n=>{ console.log(await alive(n)?'ok  ':'FAIL',n); };
const close=async()=>{ for(let i=0;i<5&&await win();i++){ await b.key('Escape'); await sleep(500); } await p.evaluate(()=>{ for(const q of [...k.procs.values()]) if(q.name!=='gimp'&&q.name!=='script-fu') k.exited(q,0); }); await sleep(300); };
await b.search('animation playback'); await sleep(2500); await b.key('ContextMenu'); await sleep(800); await b.shot('k0'); await done('animation-play'); await b.key('Escape'); await close();
await b.search('flame'); await sleep(1500); let w=await win(); await p.mouse.click(w.x+252,w.y+101); await sleep(2500); await b.shot('k1'); await done('flame'); await close();
await b.search('image map'); await sleep(3000); w=await win(); await p.mouse.move(w.x+300,w.y+200); await sleep(200); await p.mouse.click(w.x+47,w.y+183); await sleep(300);
await p.mouse.click(w.x+200,w.y+220); await p.mouse.move(w.x+330,w.y+330,{steps:6}); await p.mouse.click(w.x+330,w.y+330); await sleep(1200); await b.shot('k2'); await done('imagemap'); await close();
console.log(b.errs()); await b.close();
