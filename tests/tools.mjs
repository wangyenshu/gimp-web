// tools.mjs: uses every tool on an image. Meant for the build of tools/callcheck.
import {open,sleep} from './page.mjs'; import {GW} from './driver.mjs';
const TOOLS=['Rectangle Select','Ellipse Select','Free Select','Fuzzy Select','Select by Color','Scissors Select','Foreground Select','Paint Select','Paths','Color Picker','Zoom','Measure','Move','Align and Distribute','Crop','Rotate','Scale','Shear','Handle Transform','Perspective','3D Transform','Unified Transform','Flip','Cage Transform','Warp Transform','Text','Bucket Fill','Gradient','Pencil','Paintbrush','Eraser','Airbrush','Ink','MyPaint Brush','Clone','Heal','Perspective Clone','Blur / Sharpen','Smudge','Dodge / Burn','GEGL Operation'];
const KEYS={Scale:['Shift','s'],Perspective:['Shift','p'],Text:['t'],Gradient:['g']};   // the search finds something else first
let b,p; const start=async()=>{ if(b) await b.close(); b=await open(); p=b.page; await b.pick(GW+'/port/tests/in.png'); }; await start();
const temps=()=>p.evaluate(()=>k.display.wins.filter(w=>w.visible&&!w.temp).length);
for(const t of process.argv[2]?process.argv[2].split(','):TOOLS){
  if(KEYS[t]) { await p.mouse.click(470,320); await b.key(...KEYS[t]); } else await b.search(t);
  await b.key('1'); await sleep(500);   // 100 %: far out, a cage or a crop is larger than the memory
  await b.drag([[330,250],[520,330],[600,420]]); await sleep(500); await b.drag([[400,300],[450,380]]); await sleep(300);
  await p.mouse.click(470,320,{clickCount:2}); await sleep(300); await p.keyboard.down('Control'); await b.drag([[420,310],[480,350]],4); await p.keyboard.up('Control');
  await p.keyboard.down('Shift'); await b.drag([[440,330],[500,300]],4); await p.keyboard.up('Shift'); await p.keyboard.press('ArrowLeft'); await p.mouse.wheel({deltaY:-120}); await sleep(100); await p.mouse.wheel({deltaY:120});
  if(t==='Text') { await p.keyboard.type('Tool test'); await b.key('Control','a'); await b.key('Control','b'); await sleep(400); }
  for(let i=0;i<8;i++) { await p.mouse.click(40+(i*37)%130,340+i*48); await sleep(120); }   // the tool options
  for(let i=0;i<3;i++) { await p.keyboard.press('Escape'); await sleep(150); }
  await p.mouse.move(470,320); await p.keyboard.press('Enter'); await sleep(500); await p.keyboard.press('Escape');
  for(let i=0;i<5&&await temps()>1;i++) { await p.keyboard.press('Escape'); await sleep(300); }
  await b.key('Control','z'); await sleep(200); const w=await b.wins(); console.log(t,!w.length?'GIMP HAS ENDED: '+b.logs.filter(l=>/ERROR|exited|RuntimeError/.test(l)).slice(0,2).join(' ').slice(0,300):w.length>1?'left open: '+w.slice(1).join(' | ').slice(0,150):'');
  if(w.length!==1) await start();
}
// the docks: every tab and the buttons under the lists
for(const [x,y] of [[23,262],[61,262],[99,262],[137,262],[1049,41],[1087,41],[1125,41],[1163,41],[1049,384],[1087,384],[1125,384]]) { await p.mouse.click(x,y); await sleep(500);
  for(const [u,v] of x<200?[[60,340],[90,420],[24,786],[69,786]]:y<100?[[1066,155],[1150,190],[1047,347],[1130,347],[1214,347]]:[[1140,515],[1044,515],[1041,785],[1067,785],[1151,785],[1207,785]]) { await p.mouse.click(u,v); await sleep(350); await p.keyboard.press('Escape'); await p.mouse.click(u,v,{button:'right'}); await sleep(350); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); } }
console.log(b.errs()); await b.close();
