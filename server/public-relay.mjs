import {lookup} from 'node:dns/promises';
import {BlockList,isIP} from 'node:net';
import {Agent} from 'undici';

const ipv4Excluded=new BlockList();
for(const [network,prefix] of [
  ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],
  ['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],
  ['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],
  ['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4],
])ipv4Excluded.addSubnet(network,prefix);

const ipv6Unicast=new BlockList();
ipv6Unicast.addSubnet('2000::',3,'ipv6');
const ipv6Excluded=new BlockList();
for(const [network,prefix] of [['2001::',23],['2001:db8::',32],['2002::',16],['3fff::',20]]){
  ipv6Excluded.addSubnet(network,prefix,'ipv6');
}
const blocked=()=>Object.assign(Error('API_PUBLIC_ORIGIN_REQUIRED'),{code:'API_PUBLIC_ORIGIN_REQUIRED',status:403});

function isPublic({address,family}){
  if(isIP(address)!==family)return false;
  if(family===4)return !ipv4Excluded.check(address);
  return family===6&&ipv6Unicast.check(address,'ipv6')&&!ipv6Excluded.check(address,'ipv6');
}

export function createPublicRelay(resolveAddresses=lookup){
  async function publicAddresses(hostname){
    const address=hostname.replace(/^\[|\]$/g,'');
    const family=isIP(address);
    if(family){
      const entry={address,family};
      if(!isPublic(entry))throw blocked();
      return [entry];
    }
    const name=address.toLowerCase().replace(/\.$/,'');
    if(!name.includes('.')||name.endsWith('.localhost')||name.endsWith('.local'))throw blocked();
    const results=await resolveAddresses(address,{all:true}).catch(()=>{
      throw Object.assign(Error('MODEL_UNREACHABLE'),{code:'MODEL_UNREACHABLE',status:502});
    });
    if(!results.length||results.some(entry=>!isPublic(entry)))throw blocked();
    return results;
  }

  const dispatcher=new Agent({connect:{lookup(hostname,options,callback){
    // Pass only checked addresses to the socket. The original origin stays intact for TLS and Host.
    publicAddresses(hostname).then(addresses=>{
      const candidates=addresses.filter(entry=>!options.family||entry.family===options.family);
      if(!candidates.length)return callback(blocked());
      if(options.all)return callback(null,candidates);
      callback(null,candidates[0].address,candidates[0].family);
    },callback);
  }}});
  return {dispatcher,assert:hostname=>publicAddresses(hostname),close:()=>dispatcher.destroy()};
}
