;(async()=>{await (globalThis.WatchI18n?.ready||Promise.resolve());
const tr=s=>globalThis.WatchI18n?.t(s)??s;
const $=id=>document.getElementById(id),form=$('reportForm');
let current=null,prepared=null;form.addEventListener('submit',e=>e.preventDefault());
for(const value of WatchSupport.CATEGORIES){const option=document.createElement('option');option.value=value;option.textContent=tr(value);$('category').append(option)}
$('emailAddress').textContent=WatchSupport.EMAIL;$('blankMail').href='mailto:'+WatchSupport.EMAIL;
function invalidate(){prepared=null;$('openDraft').hidden=true;$('openDraft').removeAttribute('href');$('consent').checked=false}
function refresh(){
 try{current=WatchSupport.makeReport({category:$('category').value,description:$('description').value,contact:$('contact').value,diagnostics:$('diagnostics').checked,version:WatchPrivacy.version,platform:WatchPrivacy.firefox?'Firefox':'Chrome/Chromium'});$('preview').value=current.text;$('copy').disabled=false;$('prepare').disabled=!$('consent').checked}
 catch(e){current=null;$('preview').value='';$('copy').disabled=true;$('prepare').disabled=true}
}
form.addEventListener('input',e=>{if(e.target.id!=='consent')invalidate();refresh()});
$('prepare').onclick=async()=>{
 const draft=current;if(!draft||!$('consent').checked)return;
 if(!draft.mailto){$('result').textContent=tr('Сообщение слишком длинное для надёжного открытия черновика. Скопируй текст и вставь его в своё почтовое приложение.');return}
 $('prepare').disabled=true;
 try{if(!await WatchPrivacy.allowReport({contact:draft.contact,diagnostics:draft.diagnostics})){
   $('result').textContent=tr('Разрешение не выдано. Можно скопировать отчёт и отправить вручную.');return
  }
  if(current!==draft||!$('consent').checked)return;prepared=draft;$('openDraft').href=draft.mailto;$('openDraft').hidden=false;$('result').textContent=tr('Черновик подготовлен. Открой почту, проверь письмо и нажми «Отправить» уже там.')
 }catch{$('result').textContent=tr('Не удалось подготовить письмо. Скопируй текст и отправь вручную.')}
 finally{refresh()}
};
$('openDraft').onclick=e=>{if(!prepared||!$('consent').checked){e.preventDefault();invalidate()}};
$('copy').onclick=async()=>{if(!current)return;try{await navigator.clipboard.writeText(current.text);$('result').textContent=tr('Текст скопирован. Вставь его в письмо, проверь получателя и отправь.')}catch{$('preview').focus();$('preview').select();$('result').textContent=tr('Выделен текст отчёта. Нажми Ctrl+C и вставь его в письмо.')}};
chrome.permissions.onRemoved?.addListener(p=>{if(p.data_collection?.length){invalidate();refresh();$('result').textContent=tr('Разрешение отозвано. Черновик нужно подготовить заново.')}});
$('description').setAttribute('maxlength','2000');refresh();


})()
