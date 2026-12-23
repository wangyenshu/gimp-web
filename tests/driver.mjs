// small browser driver: serves a directory and exposes helpers
export const GW=process.env.GW||new URL('../..',import.meta.url).pathname.replace(/\/$/,'');
export const OUT=process.env.OUTDIR||GW+'/out', DIST=process.env.DISTDIR||GW+'/dist';   // tools/callcheck uses others
const puppeteer=(await import(GW+'/node25/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')).default; import http from 'http'; import fs from 'fs'; import path from 'path';
export async function boot(dir, page_, {w=1280,h=800,log=true,dpr=1,profile,port:want=0}={}){
  const types={'.html':'text/html','.js':'text/javascript','.wasm':'application/wasm'};
  const srv=http.createServer((q,r)=>{const f=path.join(dir,decodeURIComponent(q.url.split('?')[0])); if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();} r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream','content-length':fs.statSync(f).size}); fs.createReadStream(f).pipe(r);});
  await new Promise(r=>srv.listen(want,'127.0.0.1',r)); const port=srv.address().port;
  const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,...(profile?{userDataDir:profile}:{}),args:['--no-sandbox','--disable-gpu','--no-proxy-server',`--window-size=${w},${h}`],protocolTimeout:600000});
  const page=await browser.newPage(); await page.setViewport({width:w,height:h,deviceScaleFactor:dpr});
  const logs=[]; const add=s=>{logs.push(s); if(process.env.GW_LOG) fs.appendFileSync(process.env.GW_LOG,s+'\n'); if(log) console.log(s.slice(0,600));};
  page.on('console',m=>add('> '+m.text())); page.on('pageerror',e=>add('!! '+(e.stack||e.message)));
  page.on('workercreated',k=>{k.on&&k.on('console',m=>add('> '+m.text())); k.on&&k.on('error',e=>add('W! '+e.message));});
  await page.goto(`http://127.0.0.1:${port}/${page_}`);
  return {page,browser,logs,close:async()=>{await browser.close();srv.close();}};
}
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// where is a worker spinning? sample its wasm stack
export async function stack(page,i=0,n=2,depth=40){ const w=page.workers()[i]; const c=w.client; await c.send('Debugger.enable'); 
  for(let k=0;k<n;k++){ const p=new Promise(r=>c.once('Debugger.paused',r)); await c.send('Debugger.pause'); const e=await Promise.race([p,sleep(4000)]); if(!e){console.log('idle (not running)');continue;}
    console.log('--- '+e.callFrames.slice(0,depth).map(f=>f.functionName||'?').join(' < ')); await c.send('Debugger.resume'); await sleep(300);} }
