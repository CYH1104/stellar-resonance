import {createHash} from 'node:crypto';
import {brotliCompress,gzip,constants} from 'node:zlib';
import {promisify} from 'node:util';
const br=promisify(brotliCompress),gz=promisify(gzip);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export const hashedAsset=path=>/^\/assets\/.+-(?:[A-Za-z0-9_-]{8}|[a-f0-9]{20})\.(?:js|css|svg|png|jpe?g|webp|woff2?)$/.test(path);
function encoding(header=''){
  const accepted=new Map(String(header).toLowerCase().split(',').map(part=>{const [name,...params]=part.trim().split(';');const q=params.map(x=>x.trim()).find(x=>x.startsWith('q='));return [name,q?Number(q.slice(2)):1];}));
  const quality=name=>accepted.get(name)??accepted.get('*')??0;
  return ['br','gzip'].filter(x=>quality(x)>0).sort((a,b)=>quality(b)-quality(a))[0];
}
/** Only immutable public assets are retained; private HTML is compressed per response. */
export function createAssetResponder({maxCacheBytes=24*1024*1024}={}){
  const cache=new Map();let cacheBytes=0;
  return async function send(request,response,body,{type='application/octet-stream',immutable=false,headers={}}={}){
    const bytes=Buffer.isBuffer(body)?body:Buffer.from(body);
    const coding=bytes.length>=1024&&/javascript|text\/|json|svg/.test(type)?encoding(request.headers['accept-encoding']):undefined;
    const etag=immutable?'"'+digest(bytes)+(coding?'-'+coding:'')+'"':undefined;
    const common={'Content-Type':type,'Cache-Control':immutable?'public, max-age=31536000, immutable':'no-store',Vary:'Accept-Encoding',...headers,...(etag?{ETag:etag}:{}),...(coding?{'Content-Encoding':coding}:{})};
    if(etag&&String(request.headers['if-none-match']||'').split(',').some(v=>v.trim()==='*'||v.trim().replace(/^W\//,'')===etag)){
      response.writeHead(304,common);response.end();return;
    }
    let output=bytes;
    if(coding){
      const key=immutable?etag:undefined;
      if(key&&cache.has(key))output=cache.get(key);
      else {
        output=coding==='br'?await br(bytes,{params:{[constants.BROTLI_PARAM_QUALITY]:4}}):await gz(bytes,{level:6});
        if(key&&!cache.has(key)&&output.length<=maxCacheBytes){while(cacheBytes+output.length>maxCacheBytes&&cache.size){const first=cache.keys().next().value;cacheBytes-=cache.get(first).length;cache.delete(first);}cache.set(key,output);cacheBytes+=output.length;}
      }
    }
    response.writeHead(200,{...common,'Content-Length':output.length});response.end(request.method==='HEAD'?undefined:output);
  };
}
/** Preserve classic-script order and account/preview storage isolation when externalizing. */
export function createTerminalShell(raw){
  const assets=new Map(),pages=new Map();
  for(const mode of ['plain','account','preview']){
    let html=raw.replace(/const SPLASH_CHARACTERS = \[[\s\S]*?\n    \];/, 'const SPLASH_CHARACTERS = window.__ACADEMY_PUBLIC_CARDS__;');
    if(!html.includes('const SPLASH_CHARACTERS = window.__ACADEMY_PUBLIC_CARDS__;'))throw Error('Terminal card injection boundary missing');
    // The first visible portrait remains eager; off-screen portraits yield network priority.
    html=html.replace("function characterCardHtml(c) {return (", "function characterCardHtml(c,index) {return (")
      .replace("'<img src=\"' + c.img", "'<img decoding=\"async\" loading=\"' + (index===0?'eager':'lazy') + '\" fetchpriority=\"' + (index===0?'high':'low') + '\" src=\"' + c.img");
    if(mode==='account')html=html.replace(/\blocalStorage\b/g,'academyStorage');
    if(mode==='preview')html=html.replace(/\blocalStorage\b/g,'academyPreviewStorage').replace(/\bindexedDB\b/g,'academyPreviewIndexedDB');
    html=html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi,(tag,attributes,code)=>{
      if(attributes.trim()||!code.trim())return tag;
      const url='/assets/terminal-shell-'+digest(code).slice(0,20)+'.js';assets.set(url,Buffer.from(code));
      return '<script src="'+url+'"></script>';
    });
    html=html.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi,(tag,attributes,css)=>{
      if(attributes.trim()||!css.trim())return tag;
      const url='/assets/terminal-style-'+digest(css).slice(0,20)+'.css';assets.set(url,Buffer.from(css));
      return '<link rel="stylesheet" href="'+url+'">';
    });
    const preloads=[...html.matchAll(/<script src="(\/assets\/terminal-shell-[^"]+)"/g)].map(m=>'<link rel="preload" as="script" href="'+m[1]+'">').join('');
    html=html.replace('</head>',preloads+'</head>');
    pages.set(mode,html);
  }
  return {assets,pages};
}
