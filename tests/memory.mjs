// Pointers above 2 GB: does the display still get the right pixels, and do pipes and polls still work?
import {open,sleep} from './page.mjs'; import {GW} from './driver.mjs'; const b=await open(), p=b.page, w=p.workers()[0];
await b.pick(GW+'/port/tests/in.png'); await b.shot('m0');
// use up everything below 2 GB, holes included; then a larger window needs new buffers, which land above
const top=await w.evaluate(()=>{ let q=0; for(const n of [256e6,32e6,4e6,1e6]) while((q=_malloc(n)>>>0)&&q<2**31); return [q,HEAPU8.length]; }); console.log('next allocation at',(top[0]/1e9).toFixed(2),'GB, heap',(top[1]/1e9).toFixed(2),'GB');
await p.setViewport({width:1700,height:950}); await sleep(2500);
await b.search('gaussian blur'); await sleep(2500); await b.shot('m1'); console.log(await b.wins()); await b.key('Enter'); await sleep(2500);
await b.pick(GW+'/port/tests/in.png'); await b.drag([[400,300],[700,500]]); await sleep(800); await b.shot('m2'); console.log(await p.title()); console.log(b.errs()); await b.close();
