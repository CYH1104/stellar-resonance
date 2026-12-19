import {createHmac,createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdir,chmod} from 'node:fs/promises';
import {resolve} from 'node:path';
import {modelError} from './ai.mjs';

// Only a validated login can open its own instance-specific confirmations.
// These are runtime records, not user profiles or save/backup data.
export async function createApiConnections(stateDir,cookieName){
  const path=stateDir?resolve(stateDir,'api-connections.sqlite'):':memory:';
  if(stateDir)await mkdir(stateDir,{recursive:true,mode:0o700});
  const db=new DatabaseSync(path);
  try{
    if(stateDir)await chmod(path,0o600);
    db.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS confirmations(
        owner TEXT NOT NULL, profile TEXT NOT NULL, address TEXT NOT NULL,
        login_expires INTEGER NOT NULL, PRIMARY KEY(owner,profile));
      CREATE INDEX IF NOT EXISTS login_expiry ON confirmations(login_expires)`);
    const read=db.prepare('SELECT address FROM confirmations WHERE owner=? AND profile=?');
    const count=db.prepare('SELECT COUNT(*) AS n FROM confirmations WHERE owner=?');
    const save=db.prepare('INSERT OR REPLACE INTO confirmations VALUES(?,?,?,?)');
    const expired=db.prepare('DELETE FROM confirmations WHERE login_expires<=?');
    const revoke=db.prepare('DELETE FROM confirmations WHERE owner=?');
    const sign=(login,value)=>createHmac('sha256',login).update(JSON.stringify([cookieName,value])).digest('hex');
    const ownerOf=login=>createHash('sha256').update(sign(login,'api-v1')).digest('hex');
    // Older callers may omit the URL. Keep only a bounded in-process fallback;
    // requests with a URL always use the durable confirmation, including after restart.
    const recent=new Map();
    return {
      token:login=>sign(login,'api-v1'),
      forget(login){if(login)revoke.run(ownerOf(login));},
      forLogin(login){
        const owner=ownerOf(login);
        return {
          get(id,url){
            if(typeof id!=='string')return;
            const profile=sign(login,['profile',id]);
            const row=read.get(owner,profile);
            if(!row)return;
            url ||= recent.get(profile);
            if(url&&row.address===sign(login,['address',id,url]))return {url};
          },
          set(id,{url},expires){
            if(!expires||expires<=Date.now())throw modelError(401,'ACCOUNT_REQUIRED');
            const profile=sign(login,['profile',id]);
            if(!read.get(owner,profile)&&count.get(owner).n>=30)throw modelError(400,'TOO_MANY_CONNECTIONS');
            expired.run(Date.now());
            save.run(owner,profile,sign(login,['address',id,url]),expires);
            recent.delete(profile);recent.set(profile,url);
            if(recent.size>1024)recent.delete(recent.keys().next().value);
          }
        };
      },
      close(){db.close();}
    };
  }catch(error){db.close();throw error;}
}
