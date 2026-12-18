import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const base='https://cvx-larped-profile.localcreek32.chatgpt.site/media/';
const files={
  'ambient.mp4':'69828fcec1f2897ccf64145a279b66d303ac7d13495530754716a10fa7c73a0d',
  'cvx-avatar.webp':'99caec146c43da7b090d7dd604d56c2ba15b5dff5d682e8ab9a1e4dd314cbd6a',
  'cvx-banner.webp':'5af9bb2b8bb135f26c51fc025c9f8964b71861b49e0ffe50d5eb68abde1ca462',
  'night-blooming-jasmine.mp3':'ff10b5dc1ca6f54f6e9664d521e673262198976e10333ef31838baadee190763',
  'pointer.cur':'094849d27cdceb1387934b4dad96d7dea708d9387cf02307c1d84da546a57052'
};
const hash=b=>createHash('sha256').update(b).digest('hex');
await mkdir('public/media',{recursive:true});
for(const [name,expected] of Object.entries(files)){
  const path='public/media/'+name;
  try {const bytes=await readFile(path);if(hash(bytes)===expected)continue;throw Error(`${name}: unexpected local checksum; update the manifest only when deliberately changing this asset.`);} catch(e){if(e.code!=='ENOENT')throw e;}
  const r=await fetch(base+name,{signal:AbortSignal.timeout(60000)});
  if(!r.ok)throw Error(`Media restore failed: ${name} (${r.status})`);
  const bytes=Buffer.from(await r.arrayBuffer());if(hash(bytes)!==expected)throw Error(`Media restore checksum mismatch: ${name}`);
  await writeFile(path,bytes);console.log(`Restored ${name}`);
}
