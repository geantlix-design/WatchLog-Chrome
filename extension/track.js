;(()=>{
if(globalThis.gamehubTracker===210)return;globalThis.gamehubTracker=210;
let busy=false,last='',lastSent=0,metaSent=0,metaKey='',lastScan=0,probeSent=0;
function snapshot(){try{const m=globalThis.ghDetectMetadata?.()||null;if(!m||window!==window.top)return m;const origins=[];for(const f of document.querySelectorAll('iframe[src]'))try{const w=f.clientWidth,h=f.clientHeight,u=new URL(f.src,location.href);if(w>=200&&h>=120&&w*h>=26000&&w/h>=0.8&&w/h<=3.6&&u.protocol==='https:')origins.push(u.origin)}catch{}return {...m,playerOrigins:[...new Set(origins)].slice(0,8)}}catch{return null}}
function publishMetadata(m){if(window!==window.top||!m)return;const key=JSON.stringify(m);if(key===metaKey&&Date.now()-metaSent<3000)return;metaKey=key;metaSent=Date.now();chrome.runtime.sendMessage({type:'gh:metadata',metadata:m}).catch(()=>{})}
function videos(root=document){let all=[...root.querySelectorAll('video')];for(const el of root.querySelectorAll('*'))if(el.shadowRoot)all.push(...videos(el.shadowRoot));return all}
function probe(reason){if(Date.now()-probeSent<5000)return;probeSent=Date.now();chrome.runtime.sendMessage({type:'gh:probe',reason}).catch(()=>{})}
async function record(event){
 if(globalThis.gamehubTracker!==210||busy)return;
 const urgent=['play','playing','pause','ended','seeked','pagehide','loadedmetadata'].includes(event?.type);
 if(!urgent&&Date.now()-lastScan<900)return;lastScan=Date.now();
 const detected=snapshot();publishMetadata(detected);
 // Some permitted HTML5 players display a canvas or hide their underlying video.
 // Accept a hidden video only while it is genuinely playing and has loaded data.
 const allVideos=videos();const candidates=allVideos.filter(v=>Number.isFinite(v.duration)&&v.duration>=30&&v.currentTime>=1&&(v.clientWidth*v.clientHeight>0||v===event?.target||(!v.paused&&!v.ended&&v.readyState>=2)));
 candidates.sort((a,b)=>Number(a.paused)-Number(b.paused)||(b.clientWidth*b.clientHeight*Math.min(b.duration,600)-a.clientWidth*a.clientHeight*Math.min(a.duration,600)));
 const v=candidates[0];if(!v){const reason=allVideos.some(v=>Number.isFinite(v.duration)&&v.duration>=30&&v.currentTime<1)?'waiting_play':allVideos.length?'loading':(detected?.playerOrigins?.length||[...document.querySelectorAll('canvas,[id*=player i],[class*=player i]')].some(x=>x.clientWidth>=200&&x.clientHeight>=120&&x.clientWidth*x.clientHeight>=26000))?'no_video':'no_player';probe(reason);return}
 const sec=Math.floor(v.currentTime),key=[sec,Math.floor(v.duration),v.ended,detected?.showId,detected?.season,detected?.episode].join(':');
 if(last===key&&Date.now()-lastSent<12100||(!urgent&&Date.now()-lastSent<2500))return;
 busy=true;try{const response=await chrome.runtime.sendMessage({type:'gh:record',sec,duration:v.duration,ended:v.ended,playing:!v.paused,metadata:detected,area:Math.max(1,v.clientWidth*v.clientHeight)});if(response?.ok){last=key;lastSent=Date.now()}}catch{}finally{busy=false}
}
for(const name of ['play','playing','pause','ended','seeked','timeupdate','loadedmetadata'])document.addEventListener(name,record,true);
window.addEventListener('pagehide',record);window.addEventListener('focus',()=>record());document.addEventListener('visibilitychange',()=>{if(!document.hidden)record()});setInterval(record,2500);record();
})()
