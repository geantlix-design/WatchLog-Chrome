;(async()=>{await (globalThis.WatchI18n?.ready||Promise.resolve());
const tr=s=>globalThis.WatchI18n?.t(s)??s;
const el=id=>document.getElementById(id),hub=chrome.runtime.getURL('dashboard.html'),onlineHub='https://gamehub-lounge-24on.seasonalbottle64.chatgpt.site/';
function inspectFrames(){return [...document.querySelectorAll('iframe[src]')].map(f=>{try{return {origin:new URL(f.src,location.href).origin,w:f.clientWidth,h:f.clientHeight,area:f.clientWidth*f.clientHeight}}catch{return null}}).filter(x=>x&&x.origin.startsWith('https://')&&x.w>=200&&x.h>=120&&x.area>=26000&&x.w/x.h>=0.8&&x.w/x.h<=3.6).sort((a,b)=>b.area-a.area).map(x=>x.origin).slice(0,8)}
;(async()=>{try{
 el('hub').onclick=()=>chrome.tabs.create({url:hub});el('support').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('support.html')});el('privacy').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('privacy.html')});
 async function status(site){const data=await chrome.storage.local.get(null),count=Object.keys(data).filter(k=>k.startsWith('watch:')).length,last=site&&data['ghdiag-'+site];el('status').textContent=tr('Сохранено в расширении: ')+count+(last?' · '+(last.title?last.title+' · ':'')+tr('Последняя запись ')+new Date(last.time).toLocaleTimeString(globalThis.WatchI18n?.language||'ru')+' · '+Math.floor(last.sec/60)+tr(' мин ')+last.sec%60+tr(' сек · ')+last.frame+' · '+last.season+tr(' сезон / ')+last.episode+tr(' серия')+(last.detected?tr(' (авто)'):tr(' (задано вручную)')):'');}
 await status();
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!tab?.url?.startsWith('https://')||tab.url.startsWith(hub)||tab.url.startsWith(onlineHub)){el('config').hidden=true;el('msg').textContent=tr('Открой вкладку с видео. Открой медиатеку WatchLog. История сохраняется прямо в расширении.');return}
 const url=new URL(tab.url),site=url.hostname,pattern=url.origin+'/*',id='gh-'+site,old=(await chrome.storage.local.get(id))[id],title=tab.title||site;
 await status(site);chrome.storage.onChanged.addListener(()=>status(site));el('host').textContent=tr('Страница: ')+site+tr(' (подключается автоматически)');
 function addPlayer(origin,checked=true){if(origin===url.origin||!origin.startsWith('https://')||[...el('frames').querySelectorAll('input')].some(x=>x.value===origin))return;try{const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.value=origin;box.checked=checked;label.append(box,document.createTextNode(' '+new URL(origin).hostname));el('frames').append(label);el('frameOptions').hidden=false}catch{}}
 async function diagnostic(){
  try{const result=await chrome.runtime.sendMessage({type:'gh:diagnose',tabId:tab.id});if(!result?.ok)return;
   el('live').style.borderColor='#9063ff';const rows=result.frames||[],active=rows.filter(x=>x.reason==='recording').sort((a,b)=>b.time-a.time)[0];
   if(!result.enabled)el('live').textContent=tr('Отслеживание не включено на этом сайте.');
   else if(active)el('live').textContent=tr('Записываю: ')+active.title+' · '+active.season+'/'+active.episode+' · '+Math.floor(active.sec/60)+':'+String(active.sec%60).padStart(2,'0')+' · '+active.frame;
   else if(result.warning==='permission'){for(const o of result.missing||[])addPlayer(o,true);el('live').textContent=tr('⚠ Найден новый плеер: ')+(result.missing||[]).map(x=>new URL(x).hostname).join(', ')+tr('. Нажми «Запоминать на этом сайте», чтобы разрешить доступ.');el('live').style.borderColor='#e9a23b';}
   else if(result.warning==='unavailable'){el('live').textContent=tr('⚠ Доступное HTML5-видео не найдено. Если ролик уже играет, этот плеер может не поддерживать автосохранение (как CVH). Выбери другой плеер или внеси позицию вручную.');el('live').style.borderColor='#e9a23b';}
   else if(result.warning==='waiting_play')el('live').textContent=tr('Плеер обнаружен. Запусти видео, чтобы начать запись.');
   else if(rows.some(x=>x.reason==='waiting_for_title'))el('live').textContent=tr('Плеер найден, ожидаю название текущего аниме.');
   else if(rows.length)el('live').textContent=tr('Связь есть, но доступное видео пока не найдено: ')+rows.map(x=>x.frame).join(', ')+tr('. Автозапись у этого плеера может быть недоступна. Выбери другой или введи прогресс вручную в приложении.');
   else el('live').textContent=tr('Ожидаю подключение плеера. Если видео идёт, проверь домены ниже.');
  }catch{}
 }
 if(old)chrome.runtime.sendMessage({type:'gh:repair',tabId:tab.id}).then(diagnostic).catch(()=>{});setInterval(diagnostic,2000)
 await diagnostic();
 const ep=title.match(/(?:серия|эпизод|episode|\be)\s*(\d+)|(\d+)\s*серия/i),se=title.match(/(?:сезон|season|\bs)\s*(\d+)|(\d+)\s*сезон/i);
 el('title').value=title.slice(0,100);el('kind').value='Сериал';el('episode').value=ep?.[1]||ep?.[2]||1;el('season').value=se?.[1]||se?.[2]||1;
 let detected=null;try{const res=await chrome.scripting.executeScript({target:{tabId:tab.id},files:['metadata.js']});detected=res[0]?.result;if(detected?.showId){const profileKey='ghshow:'+detected.showId,profile=(await chrome.storage.local.get(profileKey))[profileKey];el('title').value=profile?.title||detected.title||title.slice(0,100);el('kind').value=detected.kind||profile?.kind||old?.kind||'Сериал';el('episode').value=detected.episode||profile?.episode||1;el('season').value=detected.season||profile?.season||1;}el('detected').textContent=detected?.episode||detected?.season?tr('Найдено автоматически: ')+(detected.season?tr('сезон ')+detected.season+' · ':'')+(detected.episode?tr('серия ')+detected.episode:''):tr('На этой странице номер не найден. Можно задать вручную.')}catch{}
 let embedded=[];try{const res=await chrome.scripting.executeScript({target:{tabId:tab.id},func:inspectFrames});embedded=res.flatMap(r=>r.result||[])}catch{}
 const origins=[...new Set([...(old?.origins||[]),...embedded])].filter(o=>o!==url.origin&&o.startsWith('https://')).slice(0,12);
 for(const origin of origins)addPlayer(origin,!!old?.origins?.includes(origin)||embedded.includes(origin));el('frameOptions').hidden=!el('frames').querySelectorAll('input').length;
 const posterCandidates=[...new Set([detected?.poster,...(detected?.posterCandidates||[])].map(raw=>{try{const p=new URL(raw);return p.protocol==='https:'&&!p.username&&!p.password&&!p.port?p.origin:''}catch{return ''}}))].filter(Boolean);
 const coverOrigins=posterCandidates.filter(o=>o!==url.origin);
 for(const origin of coverOrigins){const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.value=origin;box.checked=!!old?.posterOrigins?.includes(origin);label.append(box,document.createTextNode(' '+new URL(origin).hostname));el('posterDomain').append(label)}
 el('posterOptions').hidden=!detected?.showId;
 const updatePoster=async()=>{try{const result=await chrome.runtime.sendMessage({type:'gh:diagnose',tabId:tab.id}),state=result.posterState||(!posterCandidates.length?'no_candidate':'waiting'),consent=await WatchPrivacy.posterEnabled();el('retryPoster').disabled=!consent||!result.enabled;el('posterDiagnostic').textContent=tr(!consent?'Загрузка обложек отключена. Включи её в Приватности.':({ready:'Обложка сохранена локально.',permission:'Отметь нужные домены обложки и нажми «Запоминать на этом сайте».',no_candidate:'На этой странице не найдена подходящая обложка.',fetch:'Сайт обложек не вернул доступное изображение. Можно попробовать ещё раз.',decode:'Изображение не удалось обработать.',storage:'Не удалось сохранить обложку.',waiting:'Обложка пока не сохранена. Запусти видео или повтори загрузку.',consent:'Загрузка обложек отключена. Включи её в Приватности.'}[state]||'Обложка пока не сохранена. Запусти видео или повтори загрузку.'))}catch{}};
 el('retryPoster').onclick=async()=>{el('retryPoster').disabled=true;try{await chrome.runtime.sendMessage({type:'gh:poster-retry',tabId:tab.id})}catch{}await updatePoster()};
 await updatePoster();setInterval(updatePoster,2500);
 el('on').onclick=async()=>{
  const trackedTitle=el('title').value.trim();if(!trackedTitle||!detected?.showId){el('msg').textContent=tr('Не удалось определить произведение. Открой страницу самого фильма или аниме и запусти расширение снова.');return}
  const selected=[...new Set([url.origin,...[...el('frames').querySelectorAll('input:checked')].map(n=>n.value)])],matches=selected.map(o=>o+'/*'),posterOrigins=[...new Set([...(old?.posterOrigins||[]).filter(o=>!coverOrigins.includes(o)),...[...el('posterDomain').querySelectorAll('input:checked')].map(n=>n.value)])].filter(Boolean),requested=[...new Set([...matches,...posterOrigins.map(o=>o+'/*')])];
  const token=crypto.randomUUID(),kind=detected.kind||el('kind').value;
  el('on').disabled=true;
  const prepared=chrome.runtime.sendMessage({type:'gh:enable-prepare',tabId:tab.id,url:tab.url,token,showId:detected.showId,title:trackedTitle,kind,season:+el('season').value||1,episode:+el('episode').value||1,origins:selected,posterOrigins}).catch(()=>({ok:false}));
  try{const granted=await chrome.permissions.request({origins:requested});
   if(!granted){await chrome.runtime.sendMessage({type:'gh:enable-cancel',tabId:tab.id,token}).catch(()=>{});el('msg').textContent=tr('Доступ не выдан. Без него отслеживать видео нельзя.');return}
   const result=await prepared,finish=await chrome.runtime.sendMessage({type:'gh:enable-finish',tabId:tab.id,token}).catch(()=>null);
   await diagnostic();await status(site);
   el('msg').textContent=result?.enabled||finish?.enabled?tr('Включено. Запусти видео, чтобы WatchLog начал сохранять прогресс.'):tr('Разрешения получены. WatchLog подключает выбранные плееры; повторно нажимать кнопку не нужно.');
  }catch(e){await chrome.runtime.sendMessage({type:'gh:enable-cancel',tabId:tab.id,token}).catch(()=>{});el('msg').textContent=tr('Не удалось подключить плеер. Проверь разрешения расширения и обнови страницу.')}finally{el('on').disabled=false}
 };
 el('off').onclick=async()=>{await chrome.runtime.sendMessage({type:'gh:enable-cancel',tabId:tab.id}).catch(()=>{});const current=(await chrome.storage.local.get(id))[id];await chrome.storage.local.remove([id,'ghdiag-'+site]);await chrome.scripting.unregisterContentScripts({ids:[id]}).catch(()=>{});const all=await chrome.storage.local.get(null),used=new Set(Object.entries(all).filter(([k,v])=>k.startsWith('gh-')&&v?.origins).flatMap(([,v])=>[...v.origins,...(v.posterOrigins||[])]));for(const o of [...(current?.origins||[url.origin]),...(current?.posterOrigins||[])])if(!used.has(o)&&o!==new URL(onlineHub).origin)await chrome.permissions.remove({origins:[o+'/*']}).catch(()=>{});el('msg').textContent=tr('Отключено; предыдущие просмотры сохранены.');await status(site);await diagnostic()};
}catch{el('msg').textContent=tr('Не удалось прочитать текущую вкладку. Откройте страницу видео и попробуйте снова.')}})()

})()
