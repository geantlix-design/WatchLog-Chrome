;(()=>{
 const POSTER=['browsingActivity','websiteContent'],REPORT=['personalCommunications','personallyIdentifyingInfo','technicalAndInteraction'];
 const manifest=chrome.runtime.getManifest(),firefox=!!manifest.browser_specific_settings?.gecko;
 const contains=async kinds=>{if(!firefox)return true;try{return !!(await chrome.permissions.contains({data_collection:kinds}))}catch{return false}};
 // Called only directly from a user's clicked control; never from background.
 function request(kinds){if(!firefox)return Promise.resolve(true);try{return chrome.permissions.request({data_collection:kinds})}catch{return Promise.resolve(false)}}
 async function posterEnabled(){try{return (await chrome.storage.local.get('wlPosterConsent')).wlPosterConsent===true&&await contains(POSTER)}catch{return false}}
 async function enablePosters(){if(!await request(POSTER))return false;await chrome.storage.local.set({wlPosterConsent:true});return true}
 async function disablePosters(){await chrome.storage.local.set({wlPosterConsent:false});if(firefox)try{await chrome.permissions.remove({data_collection:POSTER})}catch{}}
 function reportKinds({contact=false,diagnostics=false}={}){return ['personalCommunications',...(contact?['personallyIdentifyingInfo']:[]),...(diagnostics?['technicalAndInteraction']:[])]}
 function allowReport(options){return request(reportKinds(options))}
 function reportAllowed(options){return contains(reportKinds(options))}
 async function revokeReports(){if(firefox)try{await chrome.permissions.remove({data_collection:REPORT})}catch{}}
 globalThis.WatchPrivacy={posterEnabled,enablePosters,disablePosters,allowReport,reportAllowed,revokeReports,reportKinds,firefox,version:manifest.version};
})()

