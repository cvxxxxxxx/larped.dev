// Run only with the Cloudflare account's authenticated Wrangler session.
// This deploys to the existing larped-dev Worker and keeps its domain route.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
const config=JSON.parse(readFileSync('wrangler.json','utf8'));
const output='.wrangler.deploy.json';
const databaseName='larped-profile-views';
const bin=process.platform==='win32'?'npx.cmd':'npx';
function run(args,{capture=false,input}={}){
  const result=spawnSync(bin,['--no-install','wrangler',...args],{encoding:'utf8',env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false'},stdio:[input===undefined?'ignore':'pipe',capture?'pipe':'inherit','inherit'],input,maxBuffer:8*1024*1024});
  if(result.status!==0)throw Error('Wrangler command failed: '+args.join(' '));
  return result.stdout?.trim()||'';
}
function dbs(){return JSON.parse(run(['d1','list','--json'],{capture:true}));}
function findDB(){const list=dbs();const matches=list.filter(x=>x.name===databaseName);if(matches.length>1)throw Error('More than one D1 database matches; aborting.');return matches[0];}
if(!existsSync('dist/client/cvx/index.html'))throw Error('Run npm run build before deploying.');
try {
  // Avoid accidentally replacing a differently named Worker or routing another domain.
  if(config.name!=='larped-dev'||config.routes[0]?.pattern!=='larped.xyz')throw Error('Unexpected production target.');
  // Use one existing D1 resource on subsequent deploys. Never delete or overwrite a database.
  let db=findDB();if(!db){run(['d1','create',databaseName]);db=findDB();}
  const id=db?.uuid||db?.id;if(typeof id!=='string'||!/^\w{8}-\w{4}-\w{4}-\w{4}-\w{12}$/.test(id))throw Error('D1 resource ID not found.');
  config.d1_databases[0].database_id=id;
  writeFileSync(output,JSON.stringify(config,null,2));
  run(['d1','migrations','apply','DB','--remote','--config',output]);
  // Preserve the previous Site's real registered visits once, if it is reachable.
  // INSERT OR IGNORE prevents future builds from overwriting current production stats.
  const current=JSON.parse(run(['d1','execute','DB','--remote','--config',output,'--command',"SELECT total FROM profile_views WHERE profile='cvx'",'--json'],{capture:true}));
  if(!current[0]?.results?.length){
    let total=0;
    try {const r=await fetch('https://cvx-larped-profile.localcreek32.chatgpt.site/api/views/cvx',{signal:AbortSignal.timeout(12000)});if(r.ok){const data=await r.json();if(Number.isSafeInteger(data.recorded)&&data.recorded>=0)total=data.recorded;}} catch {console.warn('Previous visit counter unavailable; starting with the owner bonus and new visits.');}
    run(['d1','execute','DB','--remote','--config',output,'--command',`INSERT OR IGNORE INTO profile_views (profile,total) VALUES ('cvx', ${total})`]);
  }
  // Add a new signing key only when absent. Never print it, store it in Git, or rotate it on deployment.
  const secrets=JSON.parse(run(['secret','list','--name','larped-dev','--format','json'],{capture:true}));
  if(!secrets.some(x=>x.name==='VIEW_SIGNING_KEY')){
    run(['secret','put','VIEW_SIGNING_KEY','--name','larped-dev'],{input:randomBytes(32).toString('hex')+'\n'});
  }
  run(['deploy','--config',output]);
} finally {rmSync(output,{force:true});}
