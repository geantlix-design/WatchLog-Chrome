;(()=>{
 const bounded=n=>/^\d{1,5}$/.test(String(n??'').trim())&&+n>0?+n:null;
 function parse(text){const t=String(text||'').slice(0,500),both=t.match(/\bS\s*0*(\d{1,5})\s*E\s*0*(\d{1,5})\b/i);if(both)return {season:bounded(both[1]),episode:bounded(both[2])};
 const e=t.match(/(?:серия|эпизод|episode|\bep\b|\be\b)\s*(?:№|#|:|-)?\s*(\d{1,5})(?!\d)|(\d{1,5})\s*(?:серия|эпизод|episode)/i),s=t.match(/(?:сезон|season|\bs\b)\s*(?:№|#|:|-)?\s*(\d{1,5})(?!\d)|(\d{1,5})\s*(?:сезон|season)/i);return {episode:bounded(e?.[1]||e?.[2]),season:bounded(s?.[1]||s?.[2])}}
 function visible(el){try{return !!el&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden'}catch{return false}}
 function value(el,k,numeric=false){if(!el)return null;const attr=el.getAttribute('data-'+k)||el.getAttribute('data-'+k+'-number');if(bounded(attr))return bounded(attr);const text=[el.getAttribute('aria-label'),el.getAttribute('title'),el.selectedOptions?.[0]?.textContent,el.textContent].filter(Boolean);for(const t of text){const found=parse(t)[k];if(found)return found;if(numeric&&bounded(t))return bounded(t)}if(numeric&&bounded(el.value))return bounded(el.value);return null}
 function pick(selectors,k,numeric=false){for(const sel of selectors){for(const el of document.querySelectorAll(sel)){if(visible(el)){const v=value(el,k,numeric);if(v)return v}}}return null}
 function showIdentity(u){
  const raw=String(document.title||'').trim(),yummy=/(^|\.)yummyani\.me$/i.test(u.hostname),match=yummy&&u.pathname.match(/^\/catalog\/item\/([^/]+)\/?$/i);
  let title=raw;
  if(yummy){if(!match)return {title:null,showId:null,kind:null};const h=document.querySelector?.('h1');title=String(h?.textContent||raw).replace(/\s*[—–-]\s*смотреть[\s\S]*$/iu,'').replace(/\s+смотреть\s+аниме[\s\S]*$/iu,'').replace(/\s*\|\s*(?:YummyAnime|Ями Аниме).*$/iu,'').trim();if(!title||/^(?:YummyAnime|Ями Аниме)$/i.test(title))return {title:null,showId:null,kind:null};return {title:title.slice(0,100),showId:'yummy:'+match[1].toLowerCase().slice(0,150),kind:'Аниме'}}
  // General sites: remove only explicit episode suffixes, not numbers within a title.
  title=title.replace(/\s*[|—–:-]?\s*(?:S\s*\d+\s*E\s*\d+|(?:сезон|season)\s*\d+\s*[,:—–-]?\s*(?:серия|episode)\s*\d+|(?:серия|эпизод|episode)\s*\d+|\d+\s*(?:серия|эпизод|episode))(?:\s*[|—–].*)?$/iu,'').trim();
  if(!title||title.length<2)return {title:null,showId:null,kind:null};
  return {title:title.slice(0,100),showId:'site:'+u.hostname+':'+title.toLowerCase().normalize('NFKC').slice(0,100),kind:null};
 }
 let posterMemo={page:'',time:0,candidates:[]};
 function posterAddress(raw,u){try{
  if(typeof raw!=='string'||raw.length>2048)return '';const p=new URL(raw.trim(),u.href);
  if(p.protocol!=='https:'||p.username||p.password||p.port||!p.hostname.includes('.')||!/^[a-z0-9.-]+$/i.test(p.hostname)||!/[a-z]/i.test(p.hostname.split('.').at(-1))||/\.(?:local|internal|localhost|test|invalid|home|lan|onion)$/i.test(p.hostname)||/(?:^|\.)(?:localhost|localdomain)$/i.test(p.hostname)||/\.svgz?(?:$|\/)/i.test(p.pathname))return '';
  for(const [k,v] of p.searchParams)if(!/^(?:w|h|width|height|fit|format|fm|q|quality|auto|resize|crop|dpr|size|v|ver|version|cache)$/i.test(k)||!/^[a-z0-9.,_+-]{0,48}$/i.test(v))return '';
  p.hash='';return p.href.length<=2048?p.href:'';
 }catch{return ''}}
 function detectPosters(u){
  const page=u.pathname+u.search+u.hash;if(posterMemo.page===page&&Date.now()-posterMemo.time<8000)return posterMemo.candidates;
  const candidates=[],seen=new Set(),add=raw=>{const p=posterAddress(raw,u);if(p&&!seen.has(p)&&candidates.length<8){seen.add(p);candidates.push(p)}};
  const yummy=/(^|\.)yummyani\.me$/i.test(u.hostname);
  const attribute=(el,name)=>{try{return el?.getAttribute(name)}catch{return null}};
  const selector=sel=>{try{return Array.from(document.querySelectorAll(sel)).slice(0,6)}catch{return []}};
  const meta=sel=>{for(const el of selector(sel))add(attribute(el,'content')||attribute(el,'href'))};
  const image=sel=>{for(const el of selector(sel)){
   const w=el.naturalWidth||0,h=el.naturalHeight||0;
   if(w&&h&&(w<80||h<80||w/h>2.2))continue;
   for(const raw of [el.currentSrc,attribute(el,'data-original'),attribute(el,'data-src'),attribute(el,'data-lazy-src'),attribute(el,'src')])add(raw);
  }};
  // Prefer a page's actual show cover; never scan every image or player thumbnail.
  if(yummy)image('img.big-poster');
  for(const sel of ['img[itemprop="image"]','img[class*="poster" i]','[class*="poster" i] > img','img[class*="cover-image" i]','[class*="cover-image" i] img'])image(sel);
  for(const sel of ['meta[property="og:image:secure_url"]','meta[property="og:image"]','meta[property="og:image:url"]','meta[name="twitter:image"]','meta[name="twitter:image:src"]','meta[itemprop="image"]','link[itemprop="image"]'])meta(sel);
  // Structured metadata is bounded and restricted to show/episode objects rather
  // than logos, author photos, adverts, unrelated products, or arbitrary JSON.
  let visited=0;const primary=[],secondary=[];
  function imageValue(value,result,depth=0){if(depth>3||result.length>=8||value==null)return;if(typeof value==='string'){result.push(value);return}if(Array.isArray(value)){for(const v of value.slice(0,8))imageValue(v,result,depth+1);return}if(typeof value==='object')for(const k of ['url','contentUrl','thumbnailUrl'])imageValue(value[k],result,depth+1)}
  function schema(value,depth=0){
   if(depth>6||++visited>100||!value)return;
   if(Array.isArray(value)){for(const item of value.slice(0,20))schema(item,depth+1);return}
   if(typeof value!=='object')return;
   const types=(Array.isArray(value['@type'])?value['@type']:[value['@type']]).filter(x=>typeof x==='string').map(x=>x.split(/[\/#]/).at(-1));
   const isShow=types.some(x=>/^(?:Movie|TVSeries|TVSeason|Anime|Series|CreativeWorkSeries)$/i.test(x)),isEpisode=types.some(x=>/^(?:TVEpisode|Episode|VideoObject)$/i.test(x));
   if(isShow||isEpisode){const result=isShow?primary:secondary;imageValue(value.image,result);imageValue(value.thumbnailUrl,result)}
   for(const k of ['@graph','mainEntity','about','partOfSeries','partOfSeason','subjectOf'])if(value[k])schema(value[k],depth+1);
  }
  for(const el of selector('script[type="application/ld+json"]'))try{const t=String(el.textContent||'');if(t.length>0&&t.length<=65536)schema(JSON.parse(t))}catch{}
  for(const raw of [...primary,...secondary])add(raw);
  posterMemo={page,time:Date.now(),candidates};return candidates;
 }
 function detect(){const u=new URL(location.href);let episode=null,season=null,source='';
 // Old YummyAnime uses numbered React buttons with one selected episode.
 if(/(^|\.)yummyani\.me$/i.test(u.hostname)){
   episode=pick(['#video .Yqy0 .Y56k.pQCG','.Yqy0 .Y56k.pQCG'], 'episode',true);if(episode)source='selected-yummy';
 }
 for(const k of ['episode','season']){
  const sels=[`[data-${k}][aria-selected="true"]`,`[data-${k}][aria-current="true"]`,`[data-${k}].active`,`[data-${k}].selected`,`[data-${k}-number].active`,`select[name*="${k}" i]`,`select[id*="${k}" i]`,`[class*="${k}" i][class*="active" i]`,`[class*="${k}" i][class*="selected" i]`,`[class*="${k}" i] [aria-selected="true"]`,`[class*="${k}" i] [aria-current="true"]`];
  const found=pick(sels,k,true);if(k==='episode'&&!episode&&found){episode=found;source='selected'}if(k==='season'&&!season&&found)season=found;
 }
 // Only read explicitly labelled numbers from URL/title; video_id is an opaque identifier, not an episode number.
 let rawPath=u.pathname;try{rawPath=decodeURIComponent(rawPath)}catch{}const urlInfo=parse(rawPath.replace(/[_/-]+/g,' '));const title=parse(document.title);
 if(!episode){episode=bounded(u.searchParams.get('episode')||u.searchParams.get('ep'))||urlInfo.episode||title.episode;if(episode)source='url-title'}
 if(!season)season=bounded(u.searchParams.get('season'))||urlInfo.season||title.season;
 const posters=detectPosters(u);return {episode,season,source,pathname:u.pathname,pageKey:u.pathname+u.search+u.hash,...showIdentity(u),poster:posters[0]||null,posterCandidates:posters};
 }
 globalThis.ghDetectMetadata=detect;return detect();
})()
