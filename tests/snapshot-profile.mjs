import {GW,DIST,OUT} from './driver.mjs';
// first run: let GIMP create its profile and query every plug-in, then save it
import {boot,sleep} from './driver.mjs'; import fs from 'fs'; import path from 'path';
const out=GW+'/port/rootfs';
const b=await boot(OUT,'dev.html?args=--verbose',{w:1280,h:800,log:false}); const t0=Date.now();
let ok=false; for(let i=0;i<300&&!ok;i++){ await sleep(1000); ok=b.logs.some(l=>l.includes('gui_restore_after_callback')); }
await sleep(2000); console.log('profile ready after',(Date.now()-t0)/1000,'s');
const files=await b.page.evaluate(()=>[...k.files.values()].filter(f=>f.path.startsWith('/home/user/.config/GIMP') && !f.path.endsWith('/gimprc')).map(f=>({op:f.op,path:f.path,d:f.d?Array.from(f.d):null})));
for(const f of files){ const p=out+f.path; if(f.op==='mkdir') fs.mkdirSync(p,{recursive:true}); else if(f.op==='write'){ fs.mkdirSync(path.dirname(p),{recursive:true}); fs.writeFileSync(p,Buffer.from(f.d)); } }
console.log(files.length,'entries', files.filter(f=>f.op==='write').map(f=>f.path.split('/').pop()+':'+f.d.length).join(' '));
const bad=b.logs.filter(l=>/CRITICAL|WARNING|exited|error/i.test(l)); console.log([...new Set(bad)].slice(0,30).join('\n').slice(0,4000)); await b.close();
