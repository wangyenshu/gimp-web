import {GW,DIST,OUT} from './driver.mjs';
import {boot,sleep} from './driver.mjs'; import fs from 'fs';
const [,,file,max='200']=process.argv;
const a=JSON.stringify(['--no-splash','--no-interface','--console-messages','--batch-interpreter','plug-in-script-fu-eval','-b','(load "/home/user/x.scm")','--quit']);
fs.copyFileSync(file,GW+'/stage/root/home/user/x.scm');
import {execSync} from 'child_process'; execSync(`python3 -I ${GW}/port/tools/mkimage.py ${GW}/stage/root ${OUT}/system.img`); fs.unlinkSync(GW+'/stage/root/home/user/x.scm');
const b=await boot(OUT,'dev.html?args='+encodeURIComponent(a),{log:false}); const t0=Date.now(); let last=0,at=Date.now();
while(Date.now()-t0<max*1000){ await sleep(500); if(b.logs.length!==last){last=b.logs.length;at=Date.now();} if(b.logs.some(l=>/ALLDONE/.test(l))||Date.now()-at>40000) break; }
fs.writeFileSync('/tmp/sweep.log',b.logs.join('\n')); console.log((Date.now()-t0)/1000,'s',b.logs.length,'lines'); await b.close();
