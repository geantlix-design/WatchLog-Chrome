if(typeof importScripts==='function'){if(!globalThis.WatchI18n)importScripts('i18n.js');if(!globalThis.WatchPrivacy)importScripts('privacy.js');if(!globalThis.WatchPosters)importScripts('poster-cache.js')}
const GH='https://gamehub-lounge-24on.seasonalbottle64.chatgpt.site';
const coverState=new Map(),coverRetryAt=new Map();function setCoverState(id,state){if(!id)return state;coverState.set(id,state);if(coverState.size>256)coverState.delete(coverState.keys().next().value);return state}
const selected=new Map(),metadata=new Map(),probes=new Map(),repairing=new Map(),repairTimes=new Map(),discovery=new Map(),posterPending=new Map(),warningNotices=new Map();let queue=Promise.resolve();
const kinds=['Фильм','Сериал','Аниме'];
function info(s){try{const u=new URL(s);return u.protocol==='https:'?u:null}catch{return null}}
function number(n,fallback=1){return Number.isInteger(+n)&&+n>0&&+n<100000?+n:fallback}
function clean(value,max=100){return typeof value==='string'?value.trim().slice(0,max):''}
function posterURL(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&u.hostname.includes('.')&&/[a-z]/i.test(u.hostname.split('.').at(-1))&&!/\.(?:local|localhost|internal)$/i.test(u.hostname)&&![...u.searchParams.keys()].some(k=>/^(?:token|auth|password|key|signature|sig)$/i.test(k))?u.href.slice(0,2048):''}catch{return ''}}
// Store only the user-facing top-level HTTPS page, never embedded player URLs.
function watchURL(raw){
 try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.')||!/[a-z]/i.test(u.hostname.split('.').at(-1))||/\.(?:local|localhost|internal)$/i.test(u.hostname))return '';
  // Retain ordinary navigation IDs, not signed URLs, tracking or authentication parameters.
  for(const [k,v] of [...u.searchParams])if(!/^(?:id|v|video|video_id|watch|film|movie|show|title|anime|series|season|episode|ep|episode_id|season_id|s|e)$/i.test(k)||!/^[-_A-Za-z0-9.]{1,160}$/.test(v))u.searchParams.delete(k);
  u.hash='';return u.href.length<=2048?u.href:'';
 }catch{return ''}
}
const route=u=>u.pathname+u.search+u.hash;
function validMeta(raw,top,now){if(!raw||raw.pathname!==top.pathname||(raw.pageKey!=null&&raw.pageKey!==route(top)))return null;const title=clean(raw.title),showId=clean(raw.showId,250),yummy=/(^|\.)yummyani\.me$/i.test(top.hostname);if(!title||!showId)return null;
 const match=top.pathname.match(/^\/catalog\/item\/([^/]+)\/?$/i);if(yummy&&(!match||showId!=='yummy:'+match[1].toLowerCase().slice(0,150)))return null;
 if(!yummy&&!showId.startsWith('site:'+top.hostname+':'))return null;
 return {title,showId,poster:posterURL(raw.poster),posterCandidates:[...new Set([raw.poster,...(Array.isArray(raw.posterCandidates)?raw.posterCandidates.slice(0,8):[])].map(posterURL).filter(Boolean))].slice(0,8),path:route(top),time:now,playerOrigins:validOrigins(raw.playerOrigins),kind:yummy?'Аниме':kinds.includes(raw.kind)?raw.kind:null,episode:number(raw.episode,null),season:number(raw.season,null),source:clean(raw.source,40)};
}
// Recover the current top-frame title when the background has restarted or the
// previous content script is stale. No metadata from the embedded player is trusted.
async function currentMeta(tabId,top,now){
 const cached=metadata.get(tabId);
 if(cached&&cached.path===route(top)&&now-cached.time<4500)return cached;
 try{
  if(!chrome.scripting?.executeScript)return cached&&cached.path===route(top)&&now-cached.time<12000?cached:null;
  const result=await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},files:['metadata.js']});
  const fresh=validMeta(result[0]?.result,top,Date.now());
  if(fresh){if(cached?.showId!==fresh.showId)selected.delete(tabId);metadata.set(tabId,fresh);return fresh}
 }catch{}
 return cached&&cached.path===route(top)&&now-cached.time<12000?cached:null;
}
function note(tabId,frame,reason,extra={}){
 const entries=probes.get(tabId)||new Map(),prev=entries.get(frame),now=Date.now();entries.set(frame,{frame,reason,time:now,since:prev?.reason===reason?prev.since:now,...extra});probes.set(tabId,entries);
}
function allowedOrigins(top,settings){
 return [...new Set((settings?.origins||[top.origin]).filter(o=>info(o)?.origin===o&&o!==GH))];
}

function validOrigins(values){return [...new Set((Array.isArray(values)?values:[]).filter(o=>typeof o==='string'&&o.length<300&&info(o)?.origin===o&&o!==GH))].slice(0,8)}
function warning(tabId,now=Date.now()){
 const rows=[...(probes.get(tabId)?.values()||[])].filter(x=>now-x.time<20000),d=discovery.get(tabId);
 if(rows.some(x=>x.reason==='recording'&&now-x.time<12000))return {code:'recording',missing:[]};
 if(d?.missing?.length)return {code:'permission',missing:d.missing};
 if(rows.some(x=>x.reason==='waiting_play'||x.reason==='loading'&&now-x.since<20000))return {code:'waiting_play',missing:[]};
 if(d?.origins?.length&&now-d.since>=12000&&now-d.checked<25000)return {code:'unavailable',missing:[]};
 if(rows.some(x=>x.reason==='no_video'&&now-x.since>=12000||x.reason==='loading'&&now-x.since>=20000))return {code:'unavailable',missing:[]};
 return {code:'waiting',missing:[]};
}

function normalizeNoticePage(raw){
 const safe=watchURL(raw);if(!safe)return '';try{const u=new URL(safe);u.searchParams.sort();u.pathname=u.pathname.replace(/\/+$/,'')||'/';return u.href}catch{return ''}
}
async function noticeIdentity(raw){const page=normalizeNoticePage(raw);if(!page)return null;const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(page));return {page,key:[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('')}}
const noticeTasks=new Map();
async function notifyOnPage(tabId,code){
 if(!['permission','unavailable'].includes(code)||!chrome.scripting?.executeScript||noticeTasks.has(tabId))return;
 const task=(async()=>{
  try{
   const tab=await chrome.tabs.get(tabId);if(!tab||tab.incognito)return;
   const identity=await noticeIdentity(tab.url);if(!identity)return;
   const muteKey='wlNoticeMute:'+identity.key;
   if((await chrome.storage.local.get(muteKey))[muteKey])return;
   const prev=warningNotices.get(tabId),now=Date.now();
   // One interruption per document/page, regardless of changes to diagnostic reason.
   if(prev?.key===identity.key&&(prev.shown||now-prev.time<7000))return;
   warningNotices.set(tabId,{key:identity.key,time:now,shown:false});
   const lang=await globalThis.WatchI18n?.read?.()||'ru',labels=["WatchLog · автосохранение","Для этого плеера нужно разрешение. Открой WatchLog и нажми «Запоминать на этом сайте».","Если ролик уже играет, WatchLog не может увидеть его время. Попробуй другой плеер или внеси прогресс вручную.","Понятно","Больше не показывать на этой странице","Не удалось сохранить настройку. Можно закрыть предупреждение этой сессии."].map(s=>globalThis.WatchI18n?.t(s,lang)??s);
   const result=await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},args:[code,identity.key,identity.page,labels],func:(reason,key,page,labels)=>{
    const canonical=raw=>{try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password)return '';for(const [k,v] of [...u.searchParams])if(!/^(?:id|v|video|video_id|watch|film|movie|show|title|anime|series|season|episode|ep|episode_id|season_id|s|e)$/i.test(k)||!/^[-_A-Za-z0-9.]{1,160}$/.test(v))u.searchParams.delete(k);u.hash='';u.searchParams.sort();u.pathname=u.pathname.replace(/\/+$/,'')||'/';return u.href}catch{return ''}};
    if(canonical(location.href)!==page||document.visibilityState!=='visible'||document.activeElement?.tagName!=='IFRAME'||!document.body)return false;
    const previous=document.getElementById('watchlog-autosave-notice');
    // A dismissed/expired toast leaves a hidden marker in this document. It
    // survives service-worker restart but disappears with a page refresh.
    if(previous){if(previous.dataset.watchlogPage===key)return true;previous.remove()}
    const host=document.createElement('div');host.id='watchlog-autosave-notice';host.dataset.watchlogPage=key;Object.assign(host.style,{position:'fixed',right:'18px',bottom:'18px',zIndex:'2147483647',width:'min(340px,calc(100vw - 36px))'});
    const shadow=host.attachShadow({mode:'closed'}),box=document.createElement('div'),title=document.createElement('strong'),text=document.createElement('p'),close=document.createElement('button'),mute=document.createElement('button'),actions=document.createElement('div');
    box.setAttribute('role','status');Object.assign(box.style,{background:'#201a32',color:'#f5f1ff',border:'1px solid #e9a23b',borderRadius:'12px',padding:'14px',boxShadow:'0 8px 30px #0008',font:'14px/1.45 system-ui,sans-serif'});
    title.textContent=labels[0];text.textContent=reason==='permission'?labels[1]:labels[2];
    Object.assign(text.style,{margin:'8px 0',color:'#ddd5fa'});Object.assign(actions.style,{display:'flex',gap:'7px',flexWrap:'wrap'});
    close.type='button';close.textContent=labels[3];Object.assign(close.style,{background:'#9063ff',color:'white',border:0,borderRadius:'7px',padding:'7px 12px',cursor:'pointer'});
    mute.type='button';mute.textContent=labels[4];Object.assign(mute.style,{background:'#37304b',color:'#fff',border:'1px solid #655879',borderRadius:'7px',padding:'7px 10px',cursor:'pointer',textAlign:'left'});
    const hide=()=>{host.style.display='none';host.hidden=true};
    close.onclick=e=>{if(e.isTrusted)hide()};
    mute.onclick=async e=>{if(!e.isTrusted)return;mute.disabled=true;try{const response=await chrome.runtime.sendMessage({type:'wl:muteNotice',key});if(response?.ok){hide();return}}catch{}text.textContent=labels[5];mute.disabled=false};
    actions.append(close,mute);box.append(title,text,actions);shadow.append(box);document.body.append(host);setTimeout(hide,11000);return true;
   }});
   if(result?.[0]?.result===true)warningNotices.set(tabId,{key:identity.key,time:now,shown:true});
  }catch{}
 })();
 noticeTasks.set(tabId,task);try{await task}finally{if(noticeTasks.get(tabId)===task)noticeTasks.delete(tabId)}
}
async function setBadge(tabId,code){
 try{const lang=await globalThis.WatchI18n?.read?.()||'ru';const tr=s=>globalThis.WatchI18n?.t(s,lang)??s;const alert=code==='permission'||code==='unavailable';await chrome.action?.setBadgeText?.({tabId,text:alert?'!':''});if(alert)await chrome.action?.setBadgeBackgroundColor?.({tabId,color:'#e9a23b'});await chrome.action?.setTitle?.({tabId,title:code==='permission'?tr('WatchLog: нужен доступ к обнаруженному плееру. Нажми для подключения.'):code==='unavailable'?tr('WatchLog: доступное видео не найдено. Если оно играет, выбери другой плеер.') :'WatchLog'});notifyOnPage(tabId,code).catch(()=>{});}catch{}
}
async function reconcilePlayers(tabId,top,meta){
 if(!chrome.permissions?.contains||!meta)return;
 const found=validOrigins(meta.playerOrigins).filter(o=>o!==top.origin),key='gh-'+top.hostname,now=Date.now(),prev=discovery.get(tabId),signature=found.join('|');
 if(prev?.signature===signature&&now-prev.checked<3500){setBadge(tabId,warning(tabId).code);return}
 const settings=(await chrome.storage.local.get(key))[key];if(!settings)return;
 const existing=allowedOrigins(top,settings),granted=[],missing=[];
 for(const o of found){if(await chrome.permissions.contains({origins:[o+'/*']})){granted.push(o)}else missing.push(o)}
 // Only attach discovered, already-granted origins. Never request permissions from the background.
 const next=[...new Set([...existing,...granted])].slice(0,24);
 discovery.set(tabId,{signature,origins:found,missing,since:prev?.signature===signature?prev.since:now,checked:now});
 if(next.some(o=>!existing.includes(o))){await chrome.storage.local.set({[key]:{...settings,origins:next}});repairTab(tabId,top.href,true).catch(()=>{})}
 setBadge(tabId,warning(tabId).code)
}
async function savePoster(item,settings,top,meta,retry=false){
 const id=item.sourceId;if(!globalThis.WatchPosters?.capture||!chrome.permissions?.contains||!await globalThis.WatchPrivacy?.posterEnabled?.())return setCoverState(id,'consent');
 const allowedOrigins=[...new Set([top.origin,...(settings.origins||[]),...(settings.posterOrigins||[])])],candidates=[...new Set([item.poster,...(meta?.posterCandidates||[])].map(posterURL).filter(Boolean))].slice(0,8);
 if(await globalThis.WatchPosters?.get?.(id))return setCoverState(id,'ready');
 if(!candidates.length)return setCoverState(id,'no_candidate');
 let permitted=false,reason='waiting';
 for(const poster of candidates){const p=info(poster);if(!p||!allowedOrigins.includes(p.origin))continue;
  const key=id+'|'+poster,now=Date.now();
  try{if(!await chrome.permissions.contains({origins:[p.origin+'/*']}))continue;permitted=true;if(!retry&&posterPending.has(key)&&now-posterPending.get(key)<300000)continue;posterPending.set(key,now);if(posterPending.size>512)posterPending.delete(posterPending.keys().next().value);const result=await WatchPosters.capture(id,poster,{allowedOrigins,retry});if(result?.ok)return setCoverState(id,'ready');reason=result?.previousReason||result?.reason||'fetch'}catch{reason='fetch'}
 }
 return setCoverState(id,permitted?(reason==='waiting'&&coverState.get(id)||reason):'permission');
}
// Reconcile registrations after an extension/browser restart without acquiring new
// access. Re-enable only explicitly chosen, still-granted site/player origins.
async function repairTab(tabId,url,force=false){
 const top=info(url);if(!top||top.origin===GH||!chrome.scripting||!chrome.permissions)return;
 const existing=repairing.get(tabId);if(existing)return existing;
 if(!force&&Date.now()-(repairTimes.get(tabId)||0)<5000)return;
 repairTimes.set(tabId,Date.now());
 const task=(async()=>{
  const id='gh-'+top.hostname,settings=(await chrome.storage.local.get(id))[id];if(!settings)return;
  const matches=[];for(const origin of allowedOrigins(top,settings))if(await chrome.permissions.contains({origins:[origin+'/*']}))matches.push(origin+'/*');
  if(!matches.includes(top.origin+'/*'))return;
  const scripts=await chrome.scripting.getRegisteredContentScripts({ids:[id]});
  const previous=scripts[0];
  if(!previous||[...(previous.matches||[])].sort().join('|')!==[...matches].sort().join('|')||!previous.allFrames){
   if(previous)await chrome.scripting.unregisterContentScripts({ids:[id]});
   await chrome.scripting.registerContentScripts([{id,matches,js:['metadata.js','track.js'],allFrames:true,runAt:'document_idle',persistAcrossSessions:true}]);
  }
  // Existing tabs and late/player-swapped frames may predate registration.
  try{await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},files:['metadata.js','track.js']})}catch{}
  try{await chrome.scripting.executeScript({target:{tabId,allFrames:true},files:['metadata.js','track.js']})}catch{}
 })().catch(()=>{}).finally(()=>repairing.delete(tabId));repairing.set(tabId,task);return task;
}
async function repairOpenTabs(){
 try{for(const t of await chrome.tabs.query({}))if(!t.incognito&&t.id!=null&&t.url)await repairTab(t.id,t.url,true)}catch{}
}
async function record(message,sender){
 const top=info(sender.tab?.url),frame=info(sender.url);if(sender.tab?.incognito||!top||!frame||top.origin===GH||sender.tab.id==null)return {ok:false,reason:'scope'};
 const site='gh-'+top.hostname,settings=(await chrome.storage.local.get(site))[site];if(!settings||!(settings.origins||[top.origin]).includes(frame.origin))return {ok:false,reason:'disabled'};
 if(chrome.permissions?.contains&&!await chrome.permissions.contains({origins:[...new Set([top.origin+'/*',frame.origin+'/*'])]}))return {ok:false,reason:'permission'};
 const now=Date.now(),tabId=sender.tab.id,local=sender.frameId===0&&frame.origin===top.origin?validMeta(message.metadata,top,now):null;
 if(message.type==='gh:probe'){
  note(tabId,frame.hostname,['no_video','no_player','waiting_play','loading'].includes(message.reason)?message.reason:'seen');setBadge(tabId,warning(tabId).code);return {ok:true};
 }
 if(message.type==='gh:metadata'){
  if(sender.frameId!==0||frame.origin!==top.origin)return {ok:false,reason:'scope'};
  if(!local){metadata.delete(tabId);return {ok:false,reason:'unknown_show'}}
  if(metadata.get(tabId)?.showId!==local.showId)selected.delete(tabId);metadata.set(tabId,local);await reconcilePlayers(tabId,top,local);const knownKey='watch:show:'+local.showId;const known=(await chrome.storage.local.get(knownKey))[knownKey];if(known)savePoster({...known,poster:local.poster||known.poster},settings,top,local).catch(()=>{});return {ok:true};
 }
 const meta=local||await currentMeta(tabId,top,now);
 // Never use another title's saved profile. Wait for the current top frame instead of recording under the previous anime.
 if(!meta){note(tabId,frame.hostname,'waiting_for_title');return {ok:false,reason:'waiting_for_title'}};
 const profileKey='ghshow:'+meta.showId,profile=(await chrome.storage.local.get(profileKey))[profileKey];
 const title=clean(profile?.title)||meta.title,kind=meta.kind|| (kinds.includes(profile?.kind)?profile.kind:kinds.includes(settings.kind)?settings.kind:'Сериал');
 // A user override is scoped to the selected work, not the whole hostname. No inherited season/episode from another show.
 let season=number(meta.season,number(profile?.season)),episode=number(meta.episode,number(profile?.episode));
 if(kind==='Фильм'){season=1;episode=1}
 const {sec,duration,area}=message;if(!Number.isFinite(sec)||!Number.isFinite(duration)||sec<0||duration<30||sec>duration+2||!Number.isFinite(area)||area<=0)return {ok:false,reason:'no_video'};
 const previous=selected.get(tabId),score=Math.min(area,2e6)*Math.min(duration/60,10),playing=message.playing!==false;
 if(previous&&previous.showId===meta.showId&&previous.frame!==sender.frameId&&now-previous.time<4500){
  if(previous.playing&&!playing||previous.playing===playing&&score<previous.score){note(tabId,frame.hostname,'other_player');return {ok:false,reason:'other_player'}}
 }
 if(sec<1&&!message.ended)return {ok:false,reason:'not_playing'};
 selected.set(tabId,{showId:meta.showId,frame:sender.frameId,time:now,score,playing});note(tabId,frame.hostname,'recording',{title,season,episode,sec:Math.floor(sec)});
 const item={title,kind,sourceId:meta.showId,season,episode,sec:Math.floor(sec),duration:Math.floor(duration),status:kind==='Фильм'&&(message.ended||sec/duration>=.95)?'Просмотрено':'Смотрю',time:now};
 const key='watch:show:'+meta.showId,episodeKey='localwatch:'+meta.showId+'|s'+season+'e'+episode;
 const old=(await chrome.storage.local.get(key))[key],past=(await chrome.storage.local.get(episodeKey))[episodeKey];
 const poster=meta.poster||posterURL(old?.poster);if(poster)item.poster=poster;setBadge(tabId,'recording');savePoster(item,settings,top,meta).catch(()=>{});
 const url=watchURL(top.href);if(url){item.watchUrl=url;item.url=url}
 const urls=[...new Set([url,...(Array.isArray(past?.pageUrls)?past.pageUrls:[]),past?.watchUrl,past?.url].map(watchURL).filter(Boolean))].slice(0,12);if(urls.length)item.pageUrls=urls;
 if(old&&past&&['title','kind','season','episode','sec','duration','status','poster','watchUrl'].every(k=>old[k]===item[k])&&JSON.stringify(past.pageUrls||[])===JSON.stringify(item.pageUrls||[]))return {ok:true,unchanged:true};
 await chrome.storage.local.set({[key]:item,[episodeKey]:item,['ghdiag-'+top.hostname]:{time:now,title:item.title,sec:item.sec,frame:frame.hostname,season:item.season,episode:item.episode,detected:!!meta.episode}});return {ok:true};
}

// Permission dialogs can destroy the popup. The user's explicit enable action is
// committed by the background, never by a continuation in the popup. Pending
// requests expire, belong to one tab/source, and cannot acquire permissions.
const enablePrefix='gh-enable-pending:',enableTTL=90000,enableMemory=new Map(),enabledTokens=new Map();let enableQueue=Promise.resolve();
const enableKey=tabId=>enablePrefix+tabId;
const enableSession=chrome.storage.session;
function enqueueEnable(fn){const task=enableQueue.then(fn);enableQueue=task.catch(()=>{});return task}
async function listEnables(){if(!enableSession)return [...enableMemory.values()];const entries=await enableSession.get(null);return Object.entries(entries).filter(([key])=>key.startsWith(enablePrefix)).map(([,v])=>v)}
async function pendingEnable(tabId){const key=enableKey(tabId);return enableSession?(await enableSession.get(key))[key]:enableMemory.get(key)}
async function putEnable(p){const key=enableKey(p.tabId);if(enableSession)await enableSession.set({[key]:p});else enableMemory.set(key,p)}
async function dropEnable(tabId,token){const p=await pendingEnable(tabId);if(!p||(token&&p.token!==token))return;const key=enableKey(tabId);if(enableSession)await enableSession.remove(key);else enableMemory.delete(key)}
async function digestRoute(url){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url));return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')}
function exactEnableOrigins(values){if(!Array.isArray(values)||values.length>24||values.some(o=>typeof o!=='string'||o.length>300||info(o)?.origin!==o||o===GH))return null;return [...new Set(values)]}
async function completeEnable(p){
 if(!p||p.expires<=Date.now()){if(p)await dropEnable(p.tabId,p.token);return {ok:false,reason:'expired'}}
 let tab;try{tab=await chrome.tabs.get(p.tabId)}catch{await dropEnable(p.tabId,p.token);return {ok:false,reason:'tab'}}
 const top=info(tab.url);if(!top||tab.incognito||tab.active===false||top.origin!==p.origin||await digestRoute(top.href)!==p.routeHash){await dropEnable(p.tabId,p.token);return {ok:false,reason:'navigation'}}
 if(!await chrome.permissions.contains({origins:p.requested}))return {ok:true,pending:true};
 // Fresh top-frame identity prevents applying the selected title to a different
 // SPA page, and no settings are written before every requested permission exists.
 let meta;try{const res=await chrome.scripting.executeScript({target:{tabId:p.tabId,frameIds:[0]},files:['metadata.js']});meta=validMeta(res[0]?.result,top,Date.now())}catch{}
 if(!meta||meta.showId!==p.showId){await dropEnable(p.tabId,p.token);return {ok:false,reason:'source'}}
 const latest=await chrome.tabs.get(p.tabId);if(latest.incognito||latest.active===false||!latest.url||await digestRoute(latest.url)!==p.routeHash||!await chrome.permissions.contains({origins:p.requested})){await dropEnable(p.tabId,p.token);return {ok:false,reason:'navigation_or_permission'}}
 const current=await pendingEnable(p.tabId);if(current?.token!==p.token)return {ok:false,reason:'cancelled'};
 await chrome.storage.local.set({['gh-'+top.hostname]:{kind:p.kind,origins:p.origins,posterOrigins:p.posterOrigins},['ghshow:'+p.showId]:{title:p.title,kind:p.kind,season:p.season,episode:p.episode}});
 await dropEnable(p.tabId,p.token);enabledTokens.set(p.token,{tabId:p.tabId,expires:Date.now()+enableTTL});
 for(const [token,state] of enabledTokens)if(state.expires<=Date.now()||enabledTokens.size>64)enabledTokens.delete(token);
 metadata.set(p.tabId,meta);selected.delete(p.tabId);
 const previous=repairing.get(p.tabId);if(previous)await previous;
 await repairTab(p.tabId,latest.url,true);return {ok:true,enabled:true};
}
async function prepareEnable(message){
 const {tabId,token}=message;if(!Number.isInteger(tabId)||typeof token!=='string'||!/^[a-f0-9-]{36}$/i.test(token))return {ok:false,reason:'request'};
 const tab=await chrome.tabs.get(tabId),top=info(tab.url),supplied=info(message.url);if(!top||!supplied||tab.incognito||tab.active===false||top.href!==supplied.href||top.origin===GH)return {ok:false,reason:'navigation'};
 const origins=exactEnableOrigins(message.origins),posterOrigins=exactEnableOrigins(message.posterOrigins),title=clean(message.title),showId=clean(message.showId,250);
 if(!origins||!posterOrigins||!origins.includes(top.origin)||!title||!showId||!kinds.includes(message.kind))return {ok:false,reason:'request'};
 const yummy=/(^|\.)yummyani\.me$/i.test(top.hostname),match=top.pathname.match(/^\/catalog\/item\/([^/]+)\/?$/i);
 if(yummy?(!match||showId!=='yummy:'+match[1].toLowerCase().slice(0,150)):!showId.startsWith('site:'+top.hostname+':'))return {ok:false,reason:'source'};
 const p={tabId,token,origin:top.origin,routeHash:await digestRoute(top.href),showId,title,kind:message.kind,season:number(message.season),episode:number(message.episode),origins,posterOrigins,requested:[...new Set([...origins,...posterOrigins].map(o=>o+'/*'))],expires:Date.now()+enableTTL};
 await putEnable(p);return completeEnable(p);
}
async function reconcileEnables(){for(const p of await listEnables())try{await completeEnable(p)}catch{}}
chrome.permissions.onAdded?.addListener(()=>{enqueueEnable(reconcileEnables).catch(()=>{})});
chrome.permissions.onRemoved?.addListener(({origins=[]})=>{enqueueEnable(async()=>{for(const p of await listEnables())if(p.expires<=Date.now()||origins.some(o=>p.requested.includes(o)))await dropEnable(p.tabId,p.token)}).catch(()=>{})});

chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 if(['gh:enable-prepare','gh:enable-finish','gh:enable-cancel'].includes(message?.type)){
  if(sender.tab||sender.url!==chrome.runtime.getURL('popup.html')||!Number.isInteger(message.tabId))return false;
  const task=enqueueEnable(async()=>{
   if(message.type==='gh:enable-prepare')return prepareEnable(message);
   const p=await pendingEnable(message.tabId);
   if(message.type==='gh:enable-cancel'){if(message.token==null||p?.token===message.token)await dropEnable(message.tabId,message.token);return {ok:true}}
   if(p?.token===message.token)return completeEnable(p);
   return {ok:enabledTokens.get(message.token)?.tabId===message.tabId,enabled:enabledTokens.get(message.token)?.tabId===message.tabId};
  });task.then(reply,()=>reply({ok:false,reason:'enable'}));return true;
 }

 if(message?.type==='wl:muteNotice'){
  if(!sender.tab||sender.tab.incognito||sender.frameId!==0||!sender.url)return false;
  (async()=>{const identity=await noticeIdentity(sender.tab.url);if(!identity||normalizeNoticePage(sender.url)!==identity.page||message.key!==identity.key)return {ok:false};
   const key='wlNoticeMute:'+identity.key;await chrome.storage.local.set({[key]:Date.now()});
   // Keep at most 2000 explicit page preferences; no raw URL or activity log.
   const all=await chrome.storage.local.get(null),keys=Object.keys(all).filter(k=>k.startsWith('wlNoticeMute:')).sort((x,y)=>(all[x]||0)-(all[y]||0));if(keys.length>2000)await chrome.storage.local.remove(keys.slice(0,keys.length-2000));
   return {ok:true};
  })().then(reply,()=>reply({ok:false}));return true;
 }

 // Popup-only operations cannot be invoked by a web content script.
 if(['gh:repair','gh:diagnose','gh:poster-retry'].includes(message?.type)){
  if(sender.tab||!chrome.runtime.getURL||!sender.url?.startsWith(chrome.runtime.getURL('')))return false;
  const task=(async()=>{
   const tab=await chrome.tabs.get(message.tabId),top=info(tab.url);if(!top||top.origin===GH)return {ok:false};
   if(message.type==='gh:repair')await repairTab(tab.id,tab.url,true);
   if(message.type==='gh:poster-retry'){if(sender.url!==chrome.runtime.getURL('popup.html')||tab.incognito)return {ok:false};const settings=(await chrome.storage.local.get('gh-'+top.hostname))['gh-'+top.hostname],meta=await currentMeta(tab.id,top,Date.now());if(!settings||!meta||!await chrome.permissions.contains({origins:[top.origin+'/*']}))return {ok:false};const now=Date.now();if(now-(coverRetryAt.get(meta.showId)||0)<2000)return {ok:false};coverRetryAt.set(meta.showId,now);if(coverRetryAt.size>256)coverRetryAt.delete(coverRetryAt.keys().next().value);const record=(await chrome.storage.local.get('watch:show:'+meta.showId))['watch:show:'+meta.showId];if(!record)return {ok:false};const result=await savePoster({...record,poster:meta.poster||record.poster},settings,top,meta,true);return {ok:true,posterState:result}}
   const id='gh-'+top.hostname,enabled=!!(await chrome.storage.local.get(id))[id];
   const state=warning(tab.id);if(enabled)setBadge(tab.id,state.code);else setBadge(tab.id,'waiting');return {ok:true,enabled,posterState:coverState.get(metadata.get(tab.id)?.showId),warning:state.code,missing:state.missing,frames:[...(probes.get(tab.id)?.values()||[])].filter(x=>Date.now()-x.time<20000)};
  })();task.then(reply,()=>reply({ok:false}));return true;
 }
 if(!['gh:record','gh:metadata','gh:probe'].includes(message?.type))return false;
 const task=queue.then(()=>record(message,sender));queue=task.catch(()=>{});task.then(reply,()=>reply({ok:false,reason:'storage'}));return true
});
chrome.tabs.onRemoved.addListener(id=>{enqueueEnable(()=>dropEnable(id)).catch(()=>{});selected.delete(id);metadata.delete(id);probes.delete(id);repairTimes.delete(id);discovery.delete(id);warningNotices.delete(id)});
chrome.tabs.onUpdated?.addListener((id,change,tab)=>{
 if(change.url)enqueueEnable(async()=>{const p=await pendingEnable(id);if(p&&await digestRoute(change.url)!==p.routeHash)await dropEnable(id,p.token)}).catch(()=>{});

 if(change.url||change.status==='loading'){selected.delete(id);metadata.delete(id);probes.delete(id);repairTimes.delete(id);discovery.delete(id);warningNotices.delete(id);setBadge(id,'waiting')}
 if(!tab.incognito&&(change.url||change.status==='complete')&&tab.url)repairTab(id,tab.url);
});
chrome.tabs.onActivated?.addListener(async({tabId})=>{try{const tab=await chrome.tabs.get(tabId);if(!tab.incognito&&tab.url)repairTab(tabId,tab.url)}catch{}});
// Explicit cover opt-in can occur after an episode was recorded. Recover
// already-authorized open pages and bounded, recently saved cover references.
let coverBackfill=null;
async function backfillCovers(){
 if(coverBackfill)return coverBackfill;
 coverBackfill=(async()=>{
  if(!await globalThis.WatchPrivacy?.posterEnabled?.())return;
  let tabs=[];try{tabs=await chrome.tabs.query({})}catch{}
  const all=await chrome.storage.local.get(null),seen=new Set();
  for(const tab of tabs.slice(0,30)){
   if(!await globalThis.WatchPrivacy.posterEnabled())return;
   const top=info(tab.url),key=top&&'gh-'+top.hostname,settings=key&&(await chrome.storage.local.get(key))[key];
   if(tab.incognito||!top||!settings||!await chrome.permissions.contains({origins:[top.origin+'/*']}))continue;
   let meta;try{meta=await currentMeta(tab.id,top,Date.now())}catch{}
   const known=meta&&all['watch:show:'+meta.showId];
   if(!known)continue;seen.add(meta.showId);
   await savePoster({...known,poster:meta.poster||known.poster},settings,top,meta,true);
  }
  // Use only saved, sanitized image references and sites that remain enabled;
  // never request a new host permission or revisit a page in the background.
  const records=Object.entries(all).filter(([key,v])=>key.startsWith('watch:show:')&&v?.sourceId&&v?.poster).map(([,v])=>v).sort((a,b)=>(b.time||0)-(a.time||0)).slice(0,24);
  for(const item of records){
   if(!await globalThis.WatchPrivacy.posterEnabled())return;if(seen.has(item.sourceId))continue;seen.add(item.sourceId);
   const top=info(watchURL(item.watchUrl||item.url)),key=top&&'gh-'+top.hostname,settings=key&&(await chrome.storage.local.get(key))[key];
   if(!top||!settings||!await chrome.permissions.contains({origins:[top.origin+'/*']}))continue;
   await savePoster(item,settings,top,null,true);
  }
 })().catch(()=>{}).finally(()=>{coverBackfill=null});
 return coverBackfill;
}

chrome.storage.onChanged?.addListener((changes,area)=>{if(area==='local'&&changes.wlPosterConsent){if(changes.wlPosterConsent.newValue===true){posterPending.clear();backfillCovers().catch(()=>{})}else globalThis.WatchPosters?.cancelAll?.()}});
chrome.permissions.onRemoved?.addListener(p=>{if(p.origins?.length||p.data_collection?.some(k=>k==='browsingActivity'||k==='websiteContent'))globalThis.WatchPosters?.cancelAll?.()});
chrome.runtime.onInstalled?.addListener(async details=>{await repairOpenTabs();try{if(['install','update'].includes(details?.reason)){const d=await chrome.storage.local.get('wlPosterConsent');if(!Object.prototype.hasOwnProperty.call(d,'wlPosterConsent'))await chrome.tabs.create({url:chrome.runtime.getURL('privacy.html')})}}catch{}});
chrome.runtime.onStartup?.addListener(async()=>{await repairOpenTabs();});
