// Renders upstream's splash artwork to assets/gimp-splash.png with this build of GIMP.
import {GW,boot,sleep} from '../tests/driver.mjs'; import fs from 'fs'; import {execSync} from 'child_process';
const home=GW+'/stage/root/home/user/', out=GW+'/port/assets/gimp-splash.png', image=()=>execSync(`python3 -I ${GW}/port/tools/mkimage.py ${GW}/stage/root ${OUT}/system.img`);
fs.copyFileSync(GW+'/src/gimp-3.2.8/gimp-data/images/gimp-splash.xcf.xz',home+'gimp-splash.xcf.xz'); fs.copyFileSync(GW+'/port/tools/render-splash.scm',home+'x.scm'); image();
for(const f of ['gimp-splash.xcf.xz','x.scm']) fs.unlinkSync(home+f);
const a=JSON.stringify(['--no-splash','--no-interface','--console-messages','--batch-interpreter','plug-in-script-fu-eval','-b','(load "/home/user/x.scm")']);
const b=await boot(OUT,'dev.html?args='+encodeURIComponent(a),{log:false});
for(let i=0;i<240&&!b.logs.some(l=>/ALLDONE|rror/.test(l));i++) await sleep(500);
const d=await b.page.evaluate(()=>{ const f=k.readFile('/home/user/gimp-splash.png'); if(!f) return null; let s=''; for(let i=0;i<f.length;i+=32768) s+=String.fromCharCode(...f.subarray(i,i+32768)); return btoa(s); });
console.log(b.logs.filter(l=>/LAYER|TEXT|rror|exited/.test(l)).join('\n')); if(d){ fs.writeFileSync(out,Buffer.from(d,'base64')); console.log('wrote',out); } await b.close(); image();
