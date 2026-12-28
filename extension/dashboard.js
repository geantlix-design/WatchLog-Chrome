;(async()=>{await (globalThis.WatchI18n?.ready||Promise.resolve());
const tr=s=>globalThis.WatchI18n?.t(s)??s;
const $=id=>document.getElementById(id);let records=[],filter='Все',editSource='',editKey='',refreshTimer=null;
const K=['Все','Аниме','Сериал','Фильм','Смотрю','Просмотрено','Запланировано'];
const stamp=s=>[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');
const work=WatchStore.work,key=WatchStore.key;
function toast(t){$('toast').textContent=tr(t);$('toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').style.display='none',3500)}
async function api(route,body){if(route==='/api/history')return {records:await WatchStore.list()};if(route==='/api/import')return WatchStore.importArchive(body);if(route==='/api/manual')return WatchStore.manual(body,editKey);throw Error(tr('Неизвестная операция'))}
async function refresh(){records=(await api('/api/history')).records;$('connection').textContent=tr('Хранилище расширения · ')+records.length+tr(' записей · обновлено ')+new Date().toLocaleTimeString(globalThis.WatchI18n?.language||'ru');render()}
function element(tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=String(text);return node}
function action(text,dataset,value){const node=element('button','',text);node.dataset[dataset]=String(value);return node}
function link(raw,text,cls=''){try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password)return null;const a=element('a',cls,text);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a}catch{return null}}
function filters(){$('filters').replaceChildren(...K.map(k=>{const node=action(tr(k),'filter',k);node.className=k===filter?'active':'';return node}))}
function grouped(){const map=new Map();for(const m of records){const a=map.get(work(m))||[];a.push(m);map.set(work(m),a)}return [...map.values()].map(a=>a.sort((x,y)=>y.time-x.time))}
let posterEpoch=0;const posterObjectUrls=new Map(),pendingPosters=new Map(),POSTER_MEMORY_LIMIT=192;
function dropPoster(id){const e=posterObjectUrls.get(id);if(e?.url)URL.revokeObjectURL(e.url);posterObjectUrls.delete(id);pendingPosters.delete(id)}
function clearPosterUrls(){for(const id of posterObjectUrls.keys())dropPoster(id);pendingPosters.clear()}
function prunePosters(ids){for(const id of posterObjectUrls.keys())if(!ids.has(id))dropPoster(id);for(const id of pendingPosters.keys())if(!ids.has(id))dropPoster(id)}
function rememberPoster(id,e){
 posterObjectUrls.delete(id);posterObjectUrls.set(id,e);
 while(posterObjectUrls.size>POSTER_MEMORY_LIMIT)dropPoster(posterObjectUrls.keys().next().value);
}
async function posterFor(id){
 if(posterObjectUrls.has(id)){const e=posterObjectUrls.get(id);rememberPoster(id,e);return e}
 if(pendingPosters.has(id))return pendingPosters.get(id);
 let task;
 task=Promise.resolve().then(()=>WatchPosters.get(id)).catch(()=>null).then(blob=>{
  if(pendingPosters.get(id)!==task)return null;
  const e=blob instanceof Blob&&blob.type==='image/jpeg'?{url:URL.createObjectURL(blob),loaded:false}:null;
  rememberPoster(id,e);return e;
 }).finally(()=>{if(pendingPosters.get(id)===task)pendingPosters.delete(id)});
 pendingPosters.set(id,task);return task;
}
async function hydratePosters(epoch){
 for(const cover of document.querySelectorAll('[data-poster]')){
  if(epoch!==posterEpoch)return;
  const id=cover.dataset.poster,e=await posterFor(id);
  if(epoch!==posterEpoch||!cover.isConnected||!e||posterObjectUrls.get(id)!==e)continue;
  const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';img.className='poster-img';
  if(e.loaded)cover.classList.add('has-poster');
  img.onload=()=>{if(posterObjectUrls.get(id)===e)e.loaded=true;if(epoch===posterEpoch&&cover.isConnected)cover.classList.add('has-poster')};
  img.onerror=()=>{img.remove();cover.classList.remove('has-poster');if(posterObjectUrls.get(id)===e){dropPoster(id);rememberPoster(id,null)}};
  img.src=e.url;cover.appendChild(img);
 }
}
window.addEventListener('pagehide',()=>{posterEpoch++;clearPosterUrls()});
function render(){const epoch=++posterEpoch;filters();const groups=grouped();prunePosters(new Set(groups.map(g=>work(g[0]))));$('titleCount').textContent=groups.length;$('epCount').textContent=records.length;$('watchCount').textContent=groups.filter(x=>x[0].status==='Смотрю').length;$('doneCount').textContent=groups.filter(x=>x[0].status==='Просмотрено').length;
 const q=$('search').value.trim().toLocaleLowerCase('ru'),sort=$('sort').value;
 const a=groups.filter(g=>(filter==='Все'||g[0].kind===filter||g[0].status===filter)&&g[0].title.toLocaleLowerCase('ru').includes(q)).sort((a,b)=>sort==='name'?a[0].title.localeCompare(b[0].title,'ru'):sort==='old'?a[0].time-b[0].time:b[0].time-a[0].time);
 const cards=a.map(g=>{const m=g[0],pct=m.duration?Math.min(100,Math.floor(m.sec/m.duration*100)):0,card=element('article','card'),cover=element('div','cover'),body=element('div','body'),split=element('div','split'),progress=element('div','progress'),bar=element('div'),actions=element('div','actions');
 cover.dataset.poster=String(work(m));cover.append(element('span','cover-fallback',m.title.split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()));
 split.append(element('span','kind',tr(m.kind)),element('span','meta',tr(m.status)));bar.dataset.pct=String(pct);progress.append(bar);
 const page=link(m.url,tr('К странице'),'btn primary');if(page)actions.append(page);actions.append(action(tr('История'),'work',work(m)),action(tr('Изменить'),'edit',key(m)));
 body.append(split,element('h3','',m.title),element('div','meta',(m.kind==='Фильм'?'':m.season+tr(' сезон · ')+m.episode+tr(' серия · '))+stamp(m.sec)),progress,element('div','meta',tr('Эпизодов в истории: ')+g.length),actions);card.append(cover,body);return card});
 if(!cards.length){const empty=element('div','empty');empty.append(element('b','',q?tr('Ничего не найдено'):tr('Библиотека пока пуста')),document.createTextNode(' '+(q?tr('Попробуй другое название.'):tr('Включи отслеживание на видеосайте в расширении, запусти видео и вернись сюда. Или добавь просмотр вручную.'))));cards.push(empty)}
 $('cards').replaceChildren(...cards);
 for(const e of document.querySelectorAll('[data-pct]'))e.style.width=e.dataset.pct+'%';hydratePosters(epoch);
}
function detail(id){const rows=records.filter(m=>work(m)===id).sort((a,b)=>a.season-b.season||a.episode-b.episode);if(!rows.length)return;$('detailsTitle').textContent=rows[0].title;
 const episodes=rows.map(m=>{const row=element('div','episode'),info=element('div'),actions=element('div','actions');info.append(element('b','',m.season+tr(' сезон · ')+m.episode+tr(' серия')),element('div','meta',stamp(m.sec)+' · '+tr(m.status)));m.pageUrls.forEach((u,i)=>{const a=link(u,tr('Страница ')+(i+1));if(a){const wrap=element('div');wrap.append(a);info.append(wrap)}});actions.append(action(tr('Изменить'),'edit',key(m)));row.append(info,actions);return row});
 $('episodes').replaceChildren(...episodes);$('details').showModal()}
function editing(m){editSource=m?.sourceId||'';editKey=m?key(m):'';$('removeRecord').hidden=!m;$('title').value=m?.title||'';$('kind').value=m?.kind||'Аниме';$('status').value=m?.status||'Смотрю';$('season').value=m?.season||1;$('episode').value=m?.episode||1;$('sec').value=stamp(m?.sec||0);$('url').value=m?.url||'';if($('details').open)$('details').close();$('edit').showModal()}
$('removeRecord').onclick=async()=>{if(editKey&&confirm(tr('Удалить эту запись из медиатеки?'))){await WatchStore.remove(editKey);$('edit').close();await refresh();toast(tr('Запись удалена'))}};$('add').onclick=()=>editing();$('closeEdit').onclick=()=>$('edit').close();$('editor').onsubmit=async e=>{e.preventDefault();try{await api('/api/manual',{title:$('title').value,kind:$('kind').value,status:$('status').value,sourceId:editSource,season:+$('season').value,episode:+$('episode').value,sec:$('sec').value.split(':').reduce((a,b)=>a*60+Number(b),0),url:$('url').value});$('edit').close();await refresh();toast(tr('Сохранено локально'))}catch(e){toast(e.message)}};
$('search').oninput=render;$('sort').onchange=render;
document.addEventListener('click',e=>{const b=e.target.closest('[data-filter],[data-work],[data-edit]');if(!b)return;if(b.dataset.filter){filter=b.dataset.filter;render()}else if(b.dataset.work)detail(b.dataset.work);else editing(records.find(m=>key(m)===b.dataset.edit))});
$('import').onclick=()=>$('file').click();$('file').onchange=async()=>{try{const f=$('file').files[0];if(!f)return;if(f.size>20*1024*1024)throw Error(tr('Файл слишком большой'));const result=await api('/api/import',JSON.parse(await f.text()));await refresh();toast(tr('Импортировано или обновлено: ')+result.changed)}catch(e){toast(e.message)}finally{$('file').value=''}};
$('export').onclick=async()=>{try{const archive=await WatchStore.archive(),blob=new Blob([JSON.stringify(archive,null,2)],{type:'application/json'}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='WatchLog-History-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);toast(tr('Файл с SHA-256 готов'))}catch(e){toast(e.message)}};
function request(){for(const [id,entry] of posterObjectUrls)if(!entry)dropPoster(id);refresh().catch(e=>toast(e.message))}
$('sync').onclick=request;chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.wlPosterUpdated){const id=changes.wlPosterUpdated.newValue?.id;if(typeof id==='string')dropPoster(id);clearTimeout(refreshTimer);refreshTimer=setTimeout(request,160)}});WatchStore.subscribe(()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(request,160)});window.addEventListener('focus',request);document.addEventListener('visibilitychange',()=>{if(!document.hidden)request()});request();
})()
