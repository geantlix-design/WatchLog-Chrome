;(()=>{
 const tr=s=>globalThis.WatchI18n?.t(s)??s;
 const EMAIL='geantlix@gmail.com',CATEGORIES=['Отслеживание видео','Серия или сезон','Обложки / постеры','Интерфейс и уведомления','Импорт / экспорт','Предложение','Другое'];
 function strip(value,max){return String(value??'').replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim().slice(0,max).toWellFormed()}
 function makeReport({category,description,contact,diagnostics=false,version='2.2.0',platform=''}={}){
  if(!CATEGORIES.includes(category))throw Error(tr('Выбери категорию.'));
  const message=strip(description,2000);if(!message||message.length<5)throw Error(tr('Опиши проблему хотя бы в пяти символах.'));
  const email=strip(contact,254);if(email&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/[\r\n]/.test(email)))throw Error(tr('Укажи корректный email или оставь поле пустым.'));
  const versionLabel=strip(version,25).replace(/[\r\n]/g,' '),browserLabel=strip(platform,25).replace(/[\r\n]/g,' ');
  const subject='[WatchLog] '+tr(category),body=[tr('Категория: ')+tr(category),'',tr('Описание:'),message,...(email?['',tr('Контакт для ответа: ')+email]:[]),...(diagnostics?['',tr('Версия WatchLog: ')+versionLabel,tr('Браузер: ')+browserLabel]:[])].join('\r\n');
  const href='mailto:'+EMAIL+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
  // Long mailto links may be truncated by OS/mail handlers; offer copy instead.
  return {email:EMAIL,subject,body,text:tr('Кому: ')+EMAIL+tr('\r\nТема: ')+subject+'\r\n\r\n'+body,mailto:href.length<=2000?href:null,contact:!!email,diagnostics:!!diagnostics};
 }
 globalThis.WatchSupport={EMAIL,CATEGORIES,makeReport};
})()

