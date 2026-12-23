import {GW} from './driver.mjs';
import {open,sleep} from './page.mjs'; import fs from 'fs'; const b=await open(), p=b.page; fs.mkdirSync(GW+'/t/exp',{recursive:true});
await b.pick(GW+'/port/tests/in.png');
const get=async n=>{ const d=await p.evaluate(n=>{const f=k.readFile(n);if(!f)return null; let s=''; for(let i=0;i<f.length;i+=32768) s+=String.fromCharCode(...f.subarray(i,i+32768)); return btoa(s)},n); return d&&Buffer.from(d,'base64'); };
for(const ext of ['png','jpg','webp','tif','gif','bmp','psd','tga','ppm','ico','dds','pcx','sgi','qoi','svg','pdf','c','xwd','fli','hdr']){
  const f='/home/user/Pictures/o_'+ext+'.'+ext; await b.key('Shift','Control','e'); await sleep(1300); await b.key('Control','a'); await p.keyboard.type(f); await sleep(250); await b.key('Enter'); await sleep(1500);
  let d=null, w=''; for(let i=0;i<16&&!d;i++){ d=await get(f); if(d&&d.length) break; d=null; const ws=(await b.wins()).slice(1); w=ws.join(';'); if(ws.length&&i%3===0) await b.key('Enter'); await sleep(700); }
  if(d){ await sleep(500); d=await get(f); fs.writeFileSync(GW+'/t/exp/o.'+ext,d); } else { await b.shot('x_'+ext); }
  console.log(ext, d?d.length:'FAILED '+w); for(let i=0;i<3;i++){ if((await b.wins()).length>1){ await b.key('Escape'); await sleep(400);} }
}
await b.key('Shift','Control','s'); await sleep(1300); await b.key('Control','a'); await p.keyboard.type('/home/user/Pictures/o.xcf'); await b.key('Enter'); await sleep(2500); const x=await get('/home/user/Pictures/o.xcf'); console.log('xcf',x&&x.length); if(x) fs.writeFileSync(GW+'/t/exp/o.xcf',x);
console.log(b.errs()); await b.close();
