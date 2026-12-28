;(()=>{
 'use strict';
 const DB='WatchLogPosterCache-v1',STORE='posters',MAX_IN=2*1024*1024,MAX_THUMB=180*1024,MAX_TOTAL=24*1024*1024,MAX_POSTERS=160,MAX_PIXELS=16000000;
 const MIME=new Set(['image/jpeg','image/png','image/webp','image/gif']);
 const query=/^(?:w|h|width|height|fit|format|fm|q|quality|auto|resize|crop|dpr|size|v|ver|version|cache)$/i;
 let dbPromise=null;const inFlight=new Map(),failed=new Map(),controllers=new Set();function cancelAll(){for(const c of controllers)c.abort()}
 function idOK(id){return typeof id==='string'&&id.length>0&&id.length<=400&&!/[\u0000-\u001f\u007f]/.test(id)}
 function safeURL(raw){try{
  if(typeof raw!=='string'||raw.length>2048)return '';
  const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port||!u.hostname.includes('.')||!/^[a-z0-9.-]+$/i.test(u.hostname)||!/[a-z]/i.test(u.hostname.split('.').at(-1))||/\.(?:local|internal|localhost|test|invalid|home|lan|onion)$/i.test(u.hostname)||/(?:^|\.)(?:localhost|localdomain)$/i.test(u.hostname)||/\.svgz?(?:$|\/)/i.test(u.pathname))return '';
  // Do not retain or fetch signed, tracking, authentication, or arbitrary query data.
  for(const [k,v] of u.searchParams)if(!query.test(k)||!/^[a-z0-9.,_+-]{0,48}$/i.test(v))return '';
  u.hash='';return u.href.length<=2048?u.href:'';
 }catch{return ''}}
 function openDB(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
   const req=indexedDB.open(DB,1);
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE,{keyPath:'id'})};
   req.onerror=()=>reject(req.error||Error('idb-open'));req.onblocked=()=>reject(Error('idb-blocked'));
   req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();dbPromise=null};resolve(db)};
  }).catch(e=>{dbPromise=null;throw e});
  return dbPromise;
 }
 async function entry(id){if(!idOK(id))return null;try{const db=await openDB();return await new Promise((resolve,reject)=>{const req=db.transaction(STORE,'readonly').objectStore(STORE).get(id);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error)})}catch{return null}}
 async function get(id){const e=await entry(id);return e?.blob instanceof Blob&&e.blob.type==='image/jpeg'&&e.blob.size<=MAX_THUMB?e.blob:null}
 async function put(record){
  const db=await openDB();
  await new Promise((resolve,reject)=>{
   const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),req=store.getAll();
   tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('idb-abort'));tx.onerror=()=>reject(tx.error||Error('idb-write'));
   req.onsuccess=()=>{
    const rows=(req.result||[]).filter(x=>x.id!==record.id).sort((a,b)=>(a.updatedAt||0)-(b.updatedAt||0));
    let count=rows.length+1,size=rows.reduce((n,r)=>n+(Number.isFinite(r.size)&&r.size>0?r.size:0),record.size);
    while(count>MAX_POSTERS||size>MAX_TOTAL){const remove=rows.shift();if(!remove)break;store.delete(remove.id);count--;size-=Number.isFinite(remove.size)&&remove.size>0?remove.size:0}
    store.put(record);
   };
   req.onerror=()=>{try{tx.abort()}catch{}};
  });
 }
 const ascii=(b,i,n)=>String.fromCharCode(...b.subarray(i,i+n)),u16le=(b,i)=>b[i]|b[i+1]<<8,u24le=(b,i)=>b[i]|b[i+1]<<8|b[i+2]<<16,u16be=(b,i)=>b[i]<<8|b[i+1],u32be=(b,i)=>(b[i]*16777216+b[i+1]*65536+b[i+2]*256+b[i+3]);
 function rasterInfo(b,mime){
  let width=0,height=0;
  if(mime==='image/png'&&b.length>=24&&b[0]===137&&ascii(b,1,3)==='PNG'&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10&&u32be(b,8)===13&&ascii(b,12,4)==='IHDR'){width=u32be(b,16);height=u32be(b,20)}
  else if(mime==='image/gif'&&b.length>=10&&['GIF87a','GIF89a'].includes(ascii(b,0,6))){width=u16le(b,6);height=u16le(b,8)}
  else if(mime==='image/webp'&&b.length>=30&&ascii(b,0,4)==='RIFF'&&ascii(b,8,4)==='WEBP'){
   const kind=ascii(b,12,4);
   if(kind==='VP8X'){width=u24le(b,24)+1;height=u24le(b,27)+1}
   else if(kind==='VP8 '&&b[23]===0x9d&&b[24]===1&&b[25]===0x2a){width=u16le(b,26)&0x3fff;height=u16le(b,28)&0x3fff}
   else if(kind==='VP8L'&&b[20]===0x2f&&b.length>=25){width=1+b[21]+((b[22]&63)<<8);height=1+(b[22]>>6)+(b[23]<<2)+((b[24]&15)<<10)}
  }else if(mime==='image/jpeg'&&b.length>8&&b[0]===255&&b[1]===216){
   let p=2;
   while(p+4<b.length){if(b[p++]!==255)break;while(p<b.length&&b[p]===255)p++;if(p>=b.length)break;const marker=b[p++];if(marker===0xda||marker===0xd9)break;if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;if(p+2>b.length)break;const length=u16be(b,p);if(length<2||p+length>b.length)break;
    if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&length>=8){height=u16be(b,p+3);width=u16be(b,p+5);break}
    p+=length;
   }
  }
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<80||height<80||width>8000||height>8000||width*height>MAX_PIXELS)return null;
  return {width,height};
 }
 async function readRaster(response,abort){
  if(!response.ok||response.redirected||!response.body)throw Error('response');
  const mime=(response.headers.get('content-type')||'').split(';',1)[0].toLowerCase().trim(),declared=response.headers.get('content-length');
  if(!MIME.has(mime)||declared!==null&&(!/^\d+$/.test(declared)||+declared>MAX_IN))throw Error('type-size');
  const reader=response.body.getReader(),parts=[];let n=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;if(!(value instanceof Uint8Array))throw Error('data');n+=value.byteLength;if(n>MAX_IN){abort.abort();throw Error('limit')}parts.push(value)}}finally{try{await reader.cancel()}catch{}}
  if(n===0)throw Error('empty');const bytes=new Uint8Array(n);let i=0;for(const p of parts){bytes.set(p,i);i+=p.length}
  const dimensions=rasterInfo(bytes,mime);if(!dimensions)throw Error('invalid-raster');
  return {input:new Blob([bytes],{type:mime}),dimensions};
 }
 async function thumbnail(input,dimensions){
  // Decode only sniffed bounded raster input; canvas strips source metadata and animation.
  if(typeof createImageBitmap!=='function')throw Error('bitmap');
  const scale=Math.min(1,300/dimensions.width,450/dimensions.height),width=Math.max(1,Math.round(dimensions.width*scale)),height=Math.max(1,Math.round(dimensions.height*scale));
  let bitmap=null;
  try{
   try{bitmap=await createImageBitmap(input,{resizeWidth:width,resizeHeight:height,resizeQuality:'high'})}catch{bitmap=await createImageBitmap(input)}
   if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>MAX_PIXELS)throw Error('dimensions');
   let canvas;
   if(typeof OffscreenCanvas==='function')canvas=new OffscreenCanvas(width,height);
   else if(typeof document!=='undefined'){canvas=document.createElement('canvas');canvas.width=width;canvas.height=height}
   else throw Error('canvas');
   const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('context');ctx.fillStyle='#171927';ctx.fillRect(0,0,width,height);ctx.drawImage(bitmap,0,0,width,height);
   const convert=q=>typeof canvas.convertToBlob==='function'?canvas.convertToBlob({type:'image/jpeg',quality:q}):new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('blob')),'image/jpeg',q));
   let blob=await convert(.82);if(blob.size>MAX_THUMB)blob=await convert(.59);
   if(!(blob instanceof Blob)||blob.type!=='image/jpeg'||blob.size<=0||blob.size>MAX_THUMB)throw Error('output');
   return blob;
  }finally{bitmap?.close?.()}
 }
 function rememberFailure(id,url,reason){
  failed.set(id+'\n'+url,{time:Date.now(),reason});if(failed.size>256)failed.delete(failed.keys().next().value);
 }
 async function capture(id,raw,{allowedOrigins=[],retry=false}={}){
  if(!idOK(id))return {ok:false,reason:'id'};
  const url=safeURL(raw);if(!url)return {ok:false,reason:'url'};
  const origin=new URL(url).origin;
  // The caller must give the selected site/CDN allowlist in addition to actual
  // host permission. A broad browser permission alone cannot expand this list.
  if(!Array.isArray(allowedOrigins)||!allowedOrigins.includes(origin)||!chrome.permissions?.contains)return {ok:false,reason:'permission'};
  if(inFlight.has(id))return inFlight.get(id);
  if(inFlight.size>=3)return {ok:false,reason:'busy'};
  const task=(async()=>{
   const previous=await entry(id);if(previous?.url===url&&previous.blob instanceof Blob&&previous.blob.type==='image/jpeg'&&previous.blob.size<=MAX_THUMB)return {ok:true,unchanged:true};
   const failureKey=id+'\n'+url,f=failed.get(failureKey);if(!retry&&f&&Date.now()-f.time<30*60*1000)return {ok:false,reason:'cooldown',previousReason:f.reason};
   try{if(!await chrome.permissions.contains({origins:[origin+'/*']}))return {ok:false,reason:'permission'}}catch{return {ok:false,reason:'permission'}}
   if(!await globalThis.WatchPrivacy?.posterEnabled?.())return {ok:false,reason:'consent'};const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),8000);controllers.add(abort);let stage='fetch';
   try{
    const response=await fetch(url,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:abort.signal});
    if(response.url&&new URL(response.url).origin!==origin)throw Error('origin');
    const {input,dimensions}=await readRaster(response,abort);
    stage='decode';const blob=await thumbnail(input,dimensions);
    if(abort.signal.aborted||!await globalThis.WatchPrivacy?.posterEnabled?.())return {ok:false,reason:'consent'};stage='storage';await put({id,url,blob,size:blob.size,updatedAt:Date.now()});
    failed.delete(failureKey);
    try{await chrome.storage.local.set({wlPosterUpdated:{id,time:Date.now()}})}catch{}
    return {ok:true};
   }catch{rememberFailure(id,url,stage);return {ok:false,reason:stage}}
   finally{clearTimeout(timer);controllers.delete(abort)}
  })().finally(()=>inFlight.delete(id));
  inFlight.set(id,task);return task;
 }
 globalThis.WatchPosters={capture,get,safeURL,rasterInfo,cancelAll};
})()

