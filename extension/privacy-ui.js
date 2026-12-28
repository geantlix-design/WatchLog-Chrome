;(async()=>{await (globalThis.WatchI18n?.ready||Promise.resolve());
const tr=s=>globalThis.WatchI18n?.t(s)??s;
const $=id=>document.getElementById(id);
async function status(){const enabled=await WatchPrivacy.posterEnabled();$('posterStatus').textContent=enabled?tr('Загрузка обложек разрешена.'):tr('Загрузка обложек выключена. Для включения нужно явное разрешение.');$('enablePosters').disabled=enabled}
$('enablePosters').onclick=async()=>{try{if(!await WatchPrivacy.enablePosters())$('posterStatus').textContent=tr('Разрешение не выдано. Остальные функции доступны.');else await status()}catch{$('posterStatus').textContent=tr('Не удалось включить обложки.')}};
$('disablePosters').onclick=async()=>{try{await WatchPrivacy.disablePosters();await status()}catch{$('posterStatus').textContent=tr('Не удалось изменить настройку.')}};
$('resetNotices').onclick=async()=>{try{const all=await chrome.storage.local.get(null),keys=Object.keys(all).filter(k=>k.startsWith('wlNoticeMute:'));if(keys.length)await chrome.storage.local.remove(keys);$('noticeStatus').textContent=tr('Восстановлено страниц: ')+keys.length+tr('. Предупреждения снова доступны при новом открытии страницы.')}catch{$('noticeStatus').textContent=tr('Не удалось восстановить предупреждения.')}};
$('revokeReports').onclick=async()=>{await WatchPrivacy.revokeReports();$('reportStatus').textContent=tr('Разрешения отчётов отозваны, если поддерживаются браузером. Можно по-прежнему копировать текст и отправлять вручную.')};
chrome.storage.onChanged.addListener((c,a)=>{if(a==='local'&&c.wlPosterConsent)status()});chrome.permissions.onRemoved?.addListener(()=>status());status();


})()
