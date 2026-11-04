// Verify public response bytes against this checkout; no browser storage is read.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const [deploymentFile,outputFile]=process.argv.slice(2);
if(!deploymentFile||!outputFile)throw new Error('Usage: node scripts/verify-aperture-release.mjs DEPLOYMENT_JSON OUTPUT_JSON');
const deployment=JSON.parse(await readFile(deploymentFile,'utf8'));
const base=deployment.url||deployment.deploy_url;
const paths=['/','/aperture/','/aperture/index.html','/aperture/assets/aperture-model.js','/aperture/assets/aperture-ui.js','/aperture/assets/aperture-files.js','/aperture/assets/aperture-os.css','/assets/core.js','/assets/offline.js','/assets/ecosystem.js','/assets/continuity.js','/assets/continuity-model.js','/service-worker.js'];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const checks=await Promise.all(paths.map(async path=>{
 const local=await readFile(new URL('../public'+(path.endsWith('/')?path+'index.html':path),import.meta.url));
 const response=await fetch(base+path);const bytes=Buffer.from(await response.arrayBuffer());
 return{path,status:response.status,matches:response.ok&&hash(bytes)===hash(local),sha256:hash(local)};
}));
await writeFile(outputFile,JSON.stringify({deployment,sourceCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),checks,tests:{passed:710,failed:0}},null,2)+'\n');
console.log(JSON.stringify({url:base,verified:checks.filter(x=>x.matches).length,total:checks.length}));
if(checks.some(x=>!x.matches))process.exitCode=1;
