
import {readFile, rename, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';

const noticeFile='update-notice.json';
const noticePhases=new Set(['scheduled','deploying','complete','cancelled']);
export async function publicUpdateNotice(stateDir,channel,runningRelease){
  const serverNow=Date.now();
  let notice=null;
  if(stateDir&&runningRelease)try{
    const n=JSON.parse(await readFile(join(stateDir,noticeFile),'utf8'));
    if(n.channel===channel&&typeof n.id==='string'&&noticePhases.has(n.phase)&&Number.isSafeInteger(n.scheduledAt)&&
       serverNow<n.scheduledAt+15*60_000&&(n.previous===runningRelease||n.target===runningRelease)){
      notice={id:n.id,phase:n.phase,scheduledAt:n.scheduledAt,refresh:n.phase==='complete'&&n.target===runningRelease};
    }
  }catch(e){if(e.code!=='ENOENT'&&!(e instanceof SyntaxError))throw e;}
  return {serverNow,notice};
}

// The operator holds the instance deployment lock for this whole transaction.
export async function deployWithNotice({stateDir,channel,previous,target,verifyBaseline,apply,delayMs=300_000,log=console.log}){
  const id=randomUUID(),scheduledAt=Date.now()+delayMs;
  const write=async phase=>{
    const tmp=join(stateDir,noticeFile+'.'+id+'.tmp');
    await writeFile(tmp,JSON.stringify({id,channel,previous,target,phase,scheduledAt}),{mode:0o600});
    await rename(tmp,join(stateDir,noticeFile));
  };
  await write('scheduled');
  log('Update notice scheduled for '+new Date(scheduledAt).toISOString());
  let result;
  try{
    await wait(Math.max(0,scheduledAt-Date.now()));
    await verifyBaseline();
    await write('deploying');
    log('Deployment started at '+new Date().toISOString());
    result=await apply();
  }catch(e){await write('cancelled');throw e;}
  await write(result.ok?'complete':'cancelled');
  return result;
}
