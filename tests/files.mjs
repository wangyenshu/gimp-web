// The file system shared by the workers: every process must see the same files.
import {open,sleep} from './page.mjs'; const b=await open(), p=b.page, w=p.workers()[0]; let bad=0;
const eq=(what,got,want)=>{ const ok=JSON.stringify(got)===JSON.stringify(want); if(!ok) bad++; console.log(ok?'ok  ':'FAIL',what,ok?'':JSON.stringify(got)+' instead of '+JSON.stringify(want)); };
const inWorker=(f,...a)=>w.evaluate(f,...a), flush=()=>w.evaluate(()=>GW.flush());
const page=path=>p.evaluate(path=>{const f=k.readFile(path);return f&&new TextDecoder().decode(f)},path);
// what a process started now would find
const fresh=path=>p.evaluate(async path=>{ const o=[...k.files.values()].filter(f=>f.path===path).pop(); return o?o.op:k.inImage(path)?'image':null; },path);
await inWorker(()=>{ FS.writeFile('/tmp/a','one'); FS.rename('/tmp/a','/tmp/b'); }); await flush(); await sleep(200);
eq('rename: new name',await page('/tmp/b'),'one'); eq('rename: old name',await page('/tmp/a'),null);
await inWorker(()=>{ const s=FS.open('/tmp/c','w'); FS.write(s,new TextEncoder().encode('x'),0,1); FS.unlink('/tmp/c'); FS.close(s); }); await flush(); await sleep(200);
eq('deleted while open stays deleted',await page('/tmp/c'),null);
await inWorker(()=>{ const s=FS.open('/tmp/d','w'); FS.write(s,new TextEncoder().encode('old'),0,3); FS.writeFile('/tmp/e','new'); FS.rename('/tmp/e','/tmp/d'); FS.close(s); }); await flush(); await sleep(200);
eq('replaced while open keeps the replacement',await page('/tmp/d'),'new');
const img='/usr/share/gimp/3.0/gimp-release'; const text=await inWorker(f=>FS.readFile(f,{encoding:'utf8'}),img);
await inWorker(f=>FS.rename(f,'/tmp/release'),img); await flush(); await sleep(200);
eq('file of the image moved: content',await page('/tmp/release'),text); eq('file of the image moved: gone for new processes',await fresh(img),'unlink');
await inWorker(()=>{ FS.mkdir('/home/user/Pictures/dir'); FS.writeFile('/home/user/Pictures/dir/f.txt','kept'); FS.rename('/home/user/Pictures/dir','/home/user/Pictures/dir2'); }); await flush(); await sleep(1500);
eq('folder renamed',await page('/home/user/Pictures/dir2/f.txt'),'kept');
const stored=await p.evaluate(()=>new Promise(r=>{ const q=indexedDB.open('gimp-web'); q.onsuccess=()=>{ const g=q.result.transaction('files').objectStore('files').getAllKeys(); g.onsuccess=()=>r(g.result.filter(x=>x.includes('/dir'))); }; }));
eq('folder renamed: what is stored in the browser',stored,['/home/user/Pictures/dir2/f.txt']);
await p.evaluate(()=>k.writeFile('/tmp/big',new Uint8Array(3e6).map((_,i)=>i*7))); await sleep(300);
eq('big file from the page',await inWorker(()=>{ const d=FS.readFile('/tmp/big'); let ok=d.length===3e6; for(let i=0;i<d.length;i+=997) ok&&=d[i]===(i*7&255); return ok; }),true);
await inWorker(()=>{ const s=FS.open('/tmp/big','a'); FS.write(s,new Uint8Array([1,2,3]),0,3); FS.close(s); }); await flush(); await sleep(300);
eq('big file appended to',await p.evaluate(()=>{ const d=k.readFile('/tmp/big'); return [d.length,...d.slice(-4)]; }),[3000003,(2999999*7)&255,1,2,3]);
// a write that reaches a process while it is still starting
await p.evaluate(()=>{ k.writeFile('/tmp/race','before'.split('').map(c=>c.charCodeAt()).reduce((a,c,i)=>(a[i]=c,a),new Uint8Array(6))); const q=k.run(['/usr/lib/gimp/3.0/plug-ins/file-png/file-png']); k.writeFile('/tmp/race',new TextEncoder().encode('after')); window.q=q; });
let got=null; for(let i=0;i<40&&got===null;i++){ await sleep(50); for(const x of p.workers()) if(x!==w) got=await x.evaluate(()=>globalThis.GW&&GW.early===null?FS.readFile('/tmp/race',{encoding:'utf8'}):null).catch(()=>null)??got; }
eq('written during start-up',got,'after');
console.log(b.errs()); console.log(bad?bad+' failed':'all passed'); await b.close(); process.exit(bad?1:0);
