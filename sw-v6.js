/* AimRoutine offline shell — V7 cache refresh fix.
   All same-origin static assets are network-first to stop stale CSS from persisting
   across deployments. Offline fallback allows a guest preview, but saving now requires a verified account. */
const CACHE='aimroutine-v12-windows-auth-palette1-home-restore-progress-v1-riot-catalog-motion-v8-agent-portraits-insights-v1';
const BASE=new URL(self.registration.scope);
const OFFLINE=[
 './','./index.html','./training.html','./account.html','./product.html','./releases.html',
 './riot-agent-jett.webp','./riot-agent-sova.webp','./riot-map-ascent.webp','./riot-map-haven.webp','./riot-weapon-vandal.webp','./riot-weapon-phantom.webp',
 './valorant-catalog-v1.mjs','./riot-agent-astra-portrait-v2.webp','./riot-agent-breach-portrait-v2.webp','./riot-agent-brimstone-portrait-v2.webp','./riot-agent-chamber-portrait-v2.webp','./riot-agent-clove-portrait-v2.webp','./riot-agent-cypher-portrait-v2.webp','./riot-agent-deadlock-portrait-v2.webp','./riot-agent-fade-portrait-v2.webp','./riot-agent-gekko-portrait-v2.webp','./riot-agent-harbor-portrait-v2.webp','./riot-agent-hush-portrait-v2.webp','./riot-agent-iso-portrait-v2.webp','./riot-agent-jett-portrait-v2.webp','./riot-agent-kayo-portrait-v2.webp','./riot-agent-killjoy-portrait-v2.webp','./riot-agent-miks-portrait-v2.webp','./riot-agent-neon-portrait-v2.webp','./riot-agent-omen-portrait-v2.webp','./riot-agent-phoenix-portrait-v2.webp','./riot-agent-raze-portrait-v2.webp','./riot-agent-reyna-portrait-v2.webp','./riot-agent-sage-portrait-v2.webp','./riot-agent-skye-portrait-v2.webp','./riot-agent-sova-portrait-v2.webp','./riot-agent-tejo-portrait-v2.webp','./riot-agent-veto-portrait-v2.webp','./riot-agent-viper-portrait-v2.webp','./riot-agent-vyse-portrait-v2.webp','./riot-agent-waylay-portrait-v2.webp','./riot-agent-yoru-portrait-v2.webp','./riot-map-abyss-banner-v2.webp','./riot-map-bind-banner-v2.webp','./riot-map-corrode-banner-v2.webp','./riot-map-haven-banner-v2.webp','./riot-map-lotus-banner-v2.webp','./riot-map-summit-banner-v2.webp','./riot-map-sunset-banner-v2.webp','./riot-weapon-bandit-v2.webp','./riot-weapon-classic-v2.webp','./riot-weapon-shorty-v2.webp','./riot-weapon-frenzy-v2.webp','./riot-weapon-ghost-v2.webp','./riot-weapon-sheriff-v2.webp','./riot-weapon-stinger-v2.webp','./riot-weapon-spectre-v2.webp','./riot-weapon-bucky-v2.webp','./riot-weapon-judge-v2.webp','./riot-weapon-bulldog-v2.webp','./riot-weapon-guardian-v2.webp','./riot-weapon-phantom-v2.webp','./riot-weapon-vandal-v2.webp','./riot-weapon-warden-v2.webp','./riot-weapon-marshal-v2.webp','./riot-weapon-operator-v2.webp','./riot-weapon-outlaw-v2.webp','./riot-weapon-ares-v2.webp','./riot-weapon-odin-v2.webp','./riot-weapon-tactical-knife-v2.webp',
 './riot-integration.html','./riot-presentation-v32.css','./riot-demo-core-v1.mjs','./riot-demo-v1.mjs','./riot-demo-v1.css',
 './progress-windows-v1.mjs','./progress-windows-v1.css',
 './training.css','./training-v5.css','./training-v6.css','./progress-v15.css','./account-v7.css','./windows-sync-v1.css',
 './training-v5.js','./training-v6.js','./training-core-v5.mjs','./training-v6-core.mjs',
 './training-entry-v7.mjs','./cloud-core-v7.mjs','./cloud-sync-v7.mjs',
 './training-i18n-v6.js','./pwa-v6.js','./cloud-client-v7.mjs',
 './google-delete-v7.mjs','./password-security-v7.mjs','./session-security-v7.mjs','./username-v7.mjs','./turnstile-v7.mjs','./account-v7.mjs','./account-player-editor.mjs','./windows-sync-v1.mjs',
 './site-global-v31.css','./site-shared-v5.css','./visual-v8.css','./site-quality-v34.js','./site-motion-v10.css','./site-motion-v10.js','./site-arcade-v11.css','./site-arcade-v11.js','./site-arcade-v12.css','./site-arcade-v12.js','./site-future-v13.css','./site-future-v13.js','./site-v14-gallery.css','./site-v14-gallery.js','./progress-v14.mjs','./progress-core.mjs','./progress.html','./mockup-hero-v15.webp','./site-v15-fidelity.css','./site-v15-fidelity.js','./site-v15-data.mjs','./aimroutine-brand-a-v2.svg','./aimroutine-official-tokens-v2.css','./site-official-v16.css','./site-rebuild-v17.css','./site-rebuild-v17.js','./site-interface-v18.css','./site-interface-v18.js','./site-interface-v19.css','./site-interface-v19.mjs','./site-reference-v20.css','./site-reference-v20.mjs','./r17-hero.webp','./site.js',
 './site-v22.css','./site-home-v21.css','./site-home-v21.js','./site-presentation-video-v1.js','./site-valorant-ui.css','./site-valorant-theme.css','./valorant-hero.webp','./valorant-barlow-700.woff2','./valorant-barlow-800.woff2','./valorant-inter.woff2',
 './insights-current.css','./insights-current.js',
 './favicon.svg','./manifest.webmanifest','./aimroutine-logo.png'
,
 // Keep the original homepage available when offline.
 './home-before-palette-aimroutine-official-tokens-v2.css','./home-before-palette-aimroutine-v16.css','./home-before-palette-design.css','./home-before-palette-experience-v11.css',
 './home-before-palette-site-arcade-v11.css','./home-before-palette-site-arcade-v12.css','./home-before-palette-site-future-v13.css','./home-before-palette-site-global-v31.css',
 './home-before-palette-site-home-v21.css','./home-before-palette-site-interface-v18.css','./home-before-palette-site-interface-v19.css','./home-before-palette-site-motion-v10.css',
 './home-before-palette-site-official-v16.css','./home-before-palette-site-polish-v33.css','./home-before-palette-site-presentation-v30.css','./home-before-palette-site-rebuild-v17.css',
 './home-before-palette-site-reference-v20.css','./home-before-palette-site-reference-v20.mjs','./home-before-palette-site-shared-v5.css','./home-before-palette-site-v14-gallery.css',
 './home-before-palette-site-v14-gallery.js','./home-before-palette-site-v15-fidelity.css','./home-before-palette-site-v22.css','./home-before-palette-site-valorant-theme.css',
 './home-before-palette-site-valorant-ui.css','./home-before-palette-styles.css','./home-before-palette-v5.css','./home-before-palette-visual-v8.css',
 './home-before-palette-aimroutine-arena.svg'
].map(x=>new URL(x,BASE).toString());

self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(async cache=>{
  const results=await Promise.allSettled(OFFLINE.map(url=>cache.add(url)));
  const failed=results.filter(x=>x.status==='rejected');
  if(failed.length)console.warn('Some offline assets could not be precached',failed.length);
 }).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(
  keys.filter(x=>x.startsWith('aimroutine-v')&&x!==CACHE).map(x=>caches.delete(x))
 )).then(()=>self.clients.claim()));
});
async function cacheOnline(request,response){
 if(response.ok&&response.type==='basic'){
  try{const cache=await caches.open(CACHE);await cache.put(request,response.clone())}
  catch(e){console.warn('Optional offline cache write failed',e)}
 }
}
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin||!url.pathname.startsWith(BASE.pathname))return;
 if(url.pathname.endsWith('/riot.txt'))return;
 // Let the browser fetch and seek in the presentation without caching media ranges.
 if(request.destination==='video'||url.pathname.endsWith('.mp4'))return;
 event.respondWith((async()=>{
  // Network-first on all HTML, CSS, JS and asset requests to honor new version URLs.
  try{
   const response=await fetch(request);
   await cacheOnline(request,response);
   return response;
  }catch(error){
   const cache=await caches.open(CACHE);
   // Exact URL first. Only on a genuine network failure allow an old query version.
   const fallback=await cache.match(request)||
     await cache.match(request,{ignoreSearch:true});
   if(fallback)return fallback;
   if(request.mode==='navigate'){
    return await cache.match(new URL('./training.html',BASE).toString())||Response.error();
   }
   return Response.error();
  }
 })());
});
