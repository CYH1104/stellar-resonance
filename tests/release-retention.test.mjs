import {test} from 'node:test';
import assert from 'node:assert/strict';
import {access,mkdir,mkdtemp,readdir,readFile,rm,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {commitRelease,finalizeReleaseRetention,prepareRelease,releaseBase} from '../server/release.mjs';

const workspace=resolve(import.meta.dirname,'..');
await mkdir(resolve(workspace,'.integration'),{recursive:true});
const ids=['1','2','3','4','5','6'].map(value=>value.repeat(16));
const exists=path=>access(path).then(()=>true,()=>false);
async function fixture(t){
  const root=await mkdtemp(join(workspace,'.integration','retention-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const testBase=releaseBase(root,'test');
  const state=join(root,'server/.local/instances/test');
  await mkdir(state,{recursive:true});
  await mkdir(testBase,{recursive:true});
  for(const [index,id] of ids.entries()){
    await mkdir(join(testBase,id));
    const record={buildId:id,instanceName:'test',preparedAt:`2026-12-0${index+1}T00:00:00Z`};
    if(index===1)record.successfulAt=record.preparedAt;
    await writeFile(join(testBase,id+'.json'),JSON.stringify(record));
  }
  await commitRelease(root,'test',ids[5]);
  return {root,state,testBase,finalize:()=>finalizeReleaseRetention(root,'test',{expected:ids[5],previous:ids[3]})};
}

test('completed deployment keeps current, previous, successful fallback and live versions; leaves other data alone',async t=>{
  const {root,testBase,finalize}=await fixture(t);
  await mkdir(join(testBase,'active'));
  await writeFile(join(testBase,'active','running.json'),JSON.stringify({buildId:ids[0],pid:process.pid}));
  await mkdir(join(testBase,'manual-workspace'));
  const unknown='a'.repeat(16);
  await mkdir(join(testBase,unknown));
  await writeFile(join(testBase,unknown+'.json'),'broken');
  const stable=join(releaseBase(root,'stable'),ids[2]);
  await mkdir(stable,{recursive:true});
  const result=await finalize();
  assert.deepEqual(result.removed.sort(),[ids[2],ids[4]]);
  for(const id of [ids[0],ids[1],ids[3],ids[5],unknown,'manual-workspace'])assert.equal(await exists(join(testBase,id)),true,id);
  assert.equal(await exists(stable),true);
  assert.equal(await exists(join(testBase,ids[2]+'.json')),false);
  assert.ok(JSON.parse(await readFile(join(testBase,ids[5]+'.json'),'utf8')).successfulAt);
});

test('pending and unresolved paired recovery both prevent pruning',async t=>{
  const {root,state,testBase,finalize}=await fixture(t);
  const before=await readdir(testBase);
  const pending=join(state,'pending-release.json');
  await writeFile(pending,'broken');
  assert.match((await finalize()).reason,/未完成/);
  await rm(pending);
  const journal=join(root,'server/.local/paired-update.json');
  for(const data of [{status:'deploying'},{status:'failed',rollback:[{name:'test',ok:false}]}]){
    await writeFile(journal,JSON.stringify(data));
    assert.match((await finalize()).reason,/恢复记录/);
    assert.deepEqual(await readdir(testBase),before);
  }
  await writeFile(journal,'broken');
  await assert.rejects(finalize(),SyntaxError);
  assert.deepEqual(await readdir(testBase),before);
});

test('prepare from a separate build copies runtime files before build cleanup',async t=>{
  const {root,testBase}=await fixture(t);
  const build=join(root,'isolated-build');
  for(const dir of ['dist','server/private'])await mkdir(join(build,dir),{recursive:true});
  await writeFile(join(build,'dist/index.html'),'managed build');
  await writeFile(join(build,'server/private/secret.dat'),'must not copy');
  const release=await prepareRelease(root,'test',{sourceRoot:build});
  await rm(build,{recursive:true});
  assert.equal(await readFile(join(release.dir,'dist/index.html'),'utf8'),'managed build');
  assert.equal(await exists(join(release.dir,'server/private/secret.dat')),false);
  for(const id of ids)assert.equal(await exists(join(testBase,id)),true);
});
