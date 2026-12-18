import {test,expect} from '@playwright/test';

/* Verified mocked account: no real Supabase requests or data mutations. */
async function useVerifiedTestAccount(page,player=null){
 const uid='11111111-1111-4111-8111-111111111111';
 await page.route('**/cloud-client-v7.mjs*',route=>route.fulfill({status:200,contentType:'application/javascript',body:'window.__testSharedPlayer='+JSON.stringify(player)+';\n'+"const uid='11111111-1111-4111-8111-111111111111';\nconst rows={aim_sessions:[],aim_presets:[],aim_profiles:[],aim_preferences:[]};\nwindow.__testCloudWrites=[];\nexport const supabase={\n auth:{getSession:async()=>({data:{session:{user:{id:uid,email:'qa@example.test'}}},error:null}),getUser:async()=>({data:{user:{id:uid,email:'qa@example.test'}},error:null})},\n from(table){return {\n  select(){return {order(){return {range:async()=>({data:rows[table]||[],error:null})}},eq(column,id){return {maybeSingle:async()=>({data:table==='aim_account_player_profiles'&&column==='user_id'&&id===uid&&window.__testSharedPlayer?{profile:window.__testSharedPlayer}:null,error:null})}}}},\n  upsert:async(input)=>{window.__testCloudWrites.push({table,items:input});return {error:null}},\n  update(){return {eq(){return {eq:async()=>({error:null})}}}}\n }}\n};"}));
 await page.evaluate(()=>localStorage.setItem('sb-lmzswtzboobpokumxzhy-auth-token','test-token'));
 await page.reload({waitUntil:'domcontentloaded'});
 await expect.poll(()=>page.evaluate(()=>window.__aimCloudUserId),{timeout:15000}).toBe(uid);
 await expect.poll(()=>page.evaluate(()=>Boolean(window.AIMWeb)),{timeout:15000}).toBe(true);
}

test.beforeEach(async ({page})=>{
 await page.route('https://cmsassets.rgpub.io/**',route=>route.abort());
 // Keep browser smoke tests deterministic: real Turnstile is validated only
 // after Supabase server-side CAPTCHA has been configured by the project owner.
 await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',route=>
  route.fulfill({status:200,contentType:'application/javascript',
   body:"window.__turnstileResetCount=0;window.turnstile={render(element,options){element.dataset.rendered='yes';options.callback('qa-synthetic-captcha-token');return 42},reset(){window.__turnstileResetCount++}};"}));
 const failures=[];
 page.on('pageerror',e=>failures.push(e.message));
 await page.goto('/training.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#tab-dashboard')).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>Boolean(window.AIMWeb)),{timeout:15000}).toBe(true);
});
test('Build, edit, run and save a player session',async ({page})=>{
 await useVerifiedTestAccount(page);
 await page.locator('#tab-builder').click();
 await page.locator('#builder-form button[type="submit"]').click();
 await expect(page.locator('#start-plan')).toBeEnabled();
 await page.locator('#start-plan').click();
 await expect(page.locator('#timer-toggle')).toBeVisible();
 await expect(page.locator('#timer-auto')).toBeChecked();
 await page.locator('#timer-toggle').click();
 await expect(page.locator('#timer-toggle')).toContainText('Pause');
 await page.locator('#timer-toggle').click();
 for(let i=0;i<5;i++)await page.locator('#next-exercise').click();
 await expect(page.locator('#finish-form')).toBeVisible();
 await page.locator('#accuracy').fill('80.5');
 await page.locator('#finish-form button[type="submit"]').click();
 await expect(page.locator('#total-sessions')).toHaveText('1');
 await expect(page.locator('#best-accuracy')).toContainText('80.5');
});
test('Profile, program and player achievements',async ({page})=>{
 await useVerifiedTestAccount(page,{
  onboarded:true,name:'NovaFox',rank:'Diamant',division:2,owned:['Aim Lab'],
  goals:['Smooth Tracking'],minutes:20,dpi:1600,sensitivity:.215
 });
 await page.locator('#tab-profile').click();
 await expect(page.locator('#player-display-name')).toHaveText('NovaFox');
 await expect(page.locator('#player-edpi')).toContainText('Diamant 2 · eDPI 344');
 await expect(page.locator('#panel-profile a.primary')).toHaveAttribute('href','account.html#account-player-edit');
 await expect(page.locator('#player-name')).toHaveCount(0);
 await page.locator('#player-mouse').fill('Souris de test');
 await page.locator('#player-form button[type="submit"]').click();
 await expect(page.locator('#profile-status')).toContainText('Préférences enregistrées');
 await page.locator('#tab-builder').click();
 await expect(page.locator('#rank')).toHaveValue('diamond');
 await expect(page.locator('#focus')).toHaveValue('tracking');
 await expect(page.locator('#tool')).toHaveValue('Aim Lab');
 await expect(page.locator('#duration')).toHaveValue('20');
 await page.locator('#focus').selectOption('control');
 await page.evaluate(()=>{
   window.__testSharedPlayer={...window.__testSharedPlayer,name:'NovaPlus',goals:['Micro Flicks']};
   window.dispatchEvent(new Event('focus'));
 });
 await expect(page.locator('#player-display-name')).toHaveText('NovaPlus');
 await expect(page.locator('#focus')).toHaveValue('control');
 await page.locator('#tab-program').click();
 await page.locator('#program-form button[type="submit"]').click();
 await expect(page.locator('#program-calendar > article')).toHaveCount(7);
 await page.locator('#program-calendar > article').first().locator('button').click();
 await expect(page.locator('#tab-builder')).toHaveAttribute('aria-selected','true');
 await page.locator('#tab-challenges').click();
 await expect(page.locator('.ar6-achievement')).toHaveCount(5);
});
test('Scenario-specific analytics and portable export',async ({page})=>{
 await useVerifiedTestAccount(page);
 const add=await page.evaluate(()=>{
  const sessions=Array.from({length:6},(_,i)=>({
   id:'case-'+i,date:new Date(Date.now()-(5-i)*86400000).toISOString(),
   rank:'silver',focus:'micro',tool:'Aim Lab',scenario:'Microshot',
   minutes:20,accuracy:65+i*2,feeling:'good',notes:''
  }));
  return window.AIMWeb.mergeData({sessions,presets:[],weeklyGoal:3});
 });
 expect(add).toBe(6);
 await page.locator('#tab-insights').click();
 await page.locator('#insight-focus').selectOption('micro');
 await page.locator('#insight-tool').selectOption('Aim Lab');
 await page.locator('#analysis-scenario').selectOption('Microshot');
 await expect(page.locator('#chart-count')).toContainText('6');
 await expect(page.locator('#chart svg')).toBeVisible();
 await expect(page.locator('#scenario-records')).toContainText('Microshot');
 await page.locator('#tab-data').click();
 const downloaded=page.waitForEvent('download');
 await page.locator('#export-portable').click();
 const file=await downloaded;
 expect(file.suggestedFilename()).toMatch(/^aimroutine-portable-\d{4}-\d{2}-\d{2}\.json$/);
});
test('Built-in exercises and tips translate on tool and language changes',async ({page})=>{
 await page.evaluate(()=>localStorage.setItem('aimroutine_site_lang','fr'));
 await page.reload({waitUntil:'domcontentloaded'});
 await expect(page.locator('html')).toHaveAttribute('lang','fr');
 await page.locator('[data-switch-lang]').click();
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(page.locator('.r17-exercise strong').first()).toContainText('VALORANT range');
 await expect(page.locator('.r17-exercise div small').first()).toContainText('Come to a full stop');
 await page.locator('.r19-tool-select').selectOption('Aim Lab');
 await expect(page.locator('.r17-exercise strong').first()).toContainText('Gridshot / Controlled flicks');
 await expect(page.locator('.r17-exercise div small').first()).toContainText('Slow down if accuracy drops');
 await page.locator('[data-switch-lang]').click();
 await expect(page.locator('html')).toHaveAttribute('lang','fr');
 await expect(page.locator('.r17-exercise strong').first()).toContainText('Gridshot / flicks contrôlés');
});

test('Language switch and responsive navigation',async ({page,isMobile})=>{
 await page.locator('[data-switch-lang]').click();
 await expect(page.locator('#workspace-title')).toContainText('Your training');
 await expect(page.locator('#tab-program')).toHaveText('Programs');
 if(isMobile)await expect(page.locator('.site31-mobile-nav summary')).toBeVisible();
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
 expect(overflow).toBeLessThanOrEqual(2);
});
test.describe('PWA cache integration',()=>{
 test.use({serviceWorkers:'allow'});
 test('Offline training works after initial install',async ({page,context,browserName})=>{
 test.skip(browserName!=='chromium','Offline service worker tested on Chromium; other engines checked for rendering');
 await page.evaluate(async()=>{if(!('serviceWorker'in navigator))throw Error('No service workers');await navigator.serviceWorker.ready});
 await context.setOffline(true);
 await page.reload({waitUntil:'domcontentloaded'});
 await expect(page.locator('#tab-dashboard')).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>Boolean(window.AIMWeb))).toBe(true);
 await context.setOffline(false);
});
});

test('The account page keeps login, Cloud information and guest navigation accessible',async({page})=>{
 await page.goto('/account.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('[data-r17-auth-slot] #login-form')).toBeVisible();
 await expect(page.locator('.ar7-guest-link')).toHaveAttribute('href','training.html');
 await expect(page.locator('.r17-cloud-split')).toBeVisible();
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
 expect(overflow).toBeLessThanOrEqual(2);
});

test('Account deletion UI exists but remains inaccessible to guests',async({page})=>{
 await page.goto('/account.html',{waitUntil:'domcontentloaded'});
 const section=page.locator('.ar7-delete-account');
 await expect(section).toHaveCount(1);
 // Dashboard is hidden for signed-out visitors: this test does NOT submit deletion.
 await expect(section).toBeHidden();
 await expect(section.locator('input[type="password"]')).toHaveCount(1);
 await expect(section.locator('input#delete-account-confirmation')).toHaveAttribute('maxlength','9');
 await expect(section.locator('#google-delete-flow')).toHaveCount(1);
 await expect(section.locator('#google-delete-reauth')).toHaveCount(0);
 await expect(section.locator('#delete-account-confirmation')).toHaveAttribute('pattern','SUPPRIMER');
 await expect(section.locator('#delete-account-final')).toHaveCount(1);
 await expect(section.locator('button[type="submit"]')).toHaveCount(1);
});

test('Google OAuth and email signup buttons are enabled with required password policy',async({page})=>{
 await page.goto('/account.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#google-login-wrap')).toBeVisible();
 await expect(page.locator('#google-signin')).toBeEnabled();
 await page.locator('#signup-mode').click();
 await expect(page.locator('#signup-password')).toHaveAttribute('minlength','8');
 await expect(page.locator('#signup-submit')).toBeEnabled();
 await expect(page.locator('#google-signin')).toBeEnabled();
 await page.locator('#login-mode').click();
 await expect(page.locator('#google-signin')).toBeEnabled();
});

test('All public pages render without overflow or script errors',async({page,isMobile})=>{
 const paths=['index.html','product.html','presentation.html','riot-integration.html',
  'updates.html','releases.html','changelog.html','privacy.html','terms.html','account.html','training.html','progress.html','404.html'];
 const jsErrors=[];
 page.on('pageerror',error=>jsErrors.push(error.message));
 for(const path of paths){
  const response=await page.goto('/'+path,{waitUntil:'domcontentloaded'});
  expect(response?.status(),path).toBe(200);
  await expect(page.locator('main'),path).toHaveCount(1);
  await expect(page.locator('footer.ar22-footer'),path).toBeVisible();
  await expect(page.locator('nav.site31-nav[data-site-navigation="valorant"]'),path).toHaveCount(1);
  await expect(page.locator(path==='index.html'?'link[href="home-before-palette-site-valorant-theme.css?v=3"]':'link[href="site-valorant-theme.css?v=3&palette=1"]'),path).toHaveCount(1);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  expect(overflow,path+' causes horizontal scrolling').toBeLessThanOrEqual(2);
  if(isMobile)await expect(page.locator('details.site31-mobile-nav > summary'),path).toBeVisible();
  if(isMobile&&path==='index.html'){
   await page.locator('#home-details > summary').focus();
 await page.keyboard.press('Enter');
   const carousel=page.locator('.v15-focus-grid');
   await page.locator('.home-detail-group').filter({has:carousel}).locator(':scope > summary').click();
   await expect(carousel).toBeVisible();
   const scroll=await carousel.evaluate(el=>{
    const available=el.scrollWidth-el.clientWidth;
    el.scrollLeft=100;
    return {available,offset:el.scrollLeft};
   });
   expect(scroll.available).toBeGreaterThan(20);
   expect(scroll.offset).toBeGreaterThan(0);
  }
 }
 expect(jsErrors).toEqual([]);
});

test('Privacy and account pages describe the real Google self-deletion path',async({page})=>{
 await page.goto('/privacy.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('main')).toContainText('SUPPRIMER');
 await expect(page.locator('main')).toContainText('Supabase');
 await expect(page.locator('main a[href="mailto:aimroutine-tracker@outlook.fr"]')).toHaveCount(2);
 await page.goto('/terms.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('main a[href="mailto:aimroutine-tracker@outlook.fr"]')).toHaveCount(2);
 await page.goto('/account.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#delete-account-confirmation')).toHaveAttribute('pattern','SUPPRIMER');
 await expect(page.locator('#google-delete-reauth')).toHaveCount(0);
 await expect(page.locator('#signup-submit')).toBeEnabled();
});

test('Email signup sends Turnstile token and requests confirmation (mock Supabase/HIBP)',async({page})=>{
 let signups=0;
 await page.route('https://api.pwnedpasswords.com/range/**',route=>
  route.fulfill({status:200,contentType:'text/plain',body:''}));
 await page.route('https://lmzswtzboobpokumxzhy.supabase.co/auth/v1/signup**',route=>{
  signups++;
  expect(route.request().method()).toBe('POST');
  const body=JSON.parse(route.request().postData()||'{}');
  expect(body.email).toBe('new-user@example.invalid');
  expect(body.data?.aim_username).toBe('Player_2026');
  expect(body.gotrue_meta_security?.captcha_token||body.captcha_token).toBe('qa-synthetic-captcha-token');
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({
   id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',email:body.email,confirmation_sent_at:'2026-11-07T20:00:00Z'
  })});
 });
 await page.goto('/account.html',{waitUntil:'domcontentloaded'});
 await page.locator('#signup-mode').click();
 await expect(page.locator('#signup-submit')).toBeEnabled();
 await expect(page.locator('#captcha-signup')).toHaveAttribute('data-rendered','yes');
 await page.locator('#signup-email').fill('new-user@example.invalid');
 await page.locator('#signup-username').fill('Player_2026');
 await page.locator('#signup-password').fill('AimRoutine_2026!Strong');
 await page.locator('#signup-submit').click();
 await expect(page.locator('#account-status')).toContainText('un e-mail de confirmation');
 expect(signups).toBe(1);
});

test('Google deletion UX uses exactly SUPPRIMER without a second Google login (mock account)',async({page})=>{
 const uid='33333333-3333-4333-8333-333333333333';
 const mockUser={id:uid,email:'test-google-delete@example.invalid',
   app_metadata:{provider:'google',providers:['google']},
   user_metadata:{aim_username:'GooglePlayer'},
   identities:[{provider:'google',id:'test-identity'}],
   aud:'authenticated',role:'authenticated',created_at:'2026-11-06T00:00:00Z'};
 const session={access_token:'mock-google-session-access-token',token_type:'bearer',
   expires_at:Math.floor(Date.now()/1000)+7200,expires_in:7200,
   refresh_token:'mock-refresh-token',user:mockUser};
 await page.addInitScript(value=>{
   localStorage.setItem('sb-lmzswtzboobpokumxzhy-auth-token',JSON.stringify(value));
 },session);
 let deleteCalls=0,googleOAuthCalls=0,dialogCalls=0;
 page.on('dialog',dialog=>{dialogCalls++;dialog.dismiss()});
 await page.route('https://lmzswtzboobpokumxzhy.supabase.co/auth/v1/user',route=>
  route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(mockUser)}));
 await page.route('https://lmzswtzboobpokumxzhy.supabase.co/auth/v1/authorize**',route=>{
  googleOAuthCalls++;return route.abort();
 });
 await page.route('https://lmzswtzboobpokumxzhy.supabase.co/functions/v1/delete-aim-account',route=>{
  deleteCalls++;
  expect(route.request().method()).toBe('POST');
  expect(JSON.parse(route.request().postData()||'{}')).toEqual({
   action:'delete_my_account',confirmation:'SUPPRIMER'
  });
  return route.fulfill({status:200,contentType:'application/json',body:'{"deleted":true}'});
 });
 await page.goto('/account.html',{waitUntil:'domcontentloaded'});
 const details=page.locator('.ar7-delete-account');
 await expect(details).toBeVisible();
 await details.locator('summary').click();
 await expect(page.locator('#google-delete-flow')).toBeVisible();
 await expect(page.locator('#delete-password-row')).toBeHidden();
 await expect(page.locator('#delete-account-final')).toBeDisabled();
 await page.locator('#delete-account-confirmation').fill('SUPPRIMER');
 await expect(page.locator('#delete-account-final')).toBeEnabled();
 await page.locator('#delete-account-final').click();
 await expect(page.locator('#account-status')).toContainText('supprimés');
 expect(deleteCalls).toBe(1);
 expect(googleOAuthCalls).toBe(0);
 expect(dialogCalls).toBe(0);
});

test('Google account must choose a nickname before cloud dashboard (mock Auth)',async({page})=>{
 const uid='55555555-5555-4555-8555-555555555555';
 let mockUser={id:uid,email:'test-google-onboarding@example.invalid',
  app_metadata:{provider:'google',providers:['google']},
  user_metadata:{full_name:'Name from Google'},
  identities:[{provider:'google',id:'google-user-id'}],
  aud:'authenticated',role:'authenticated',created_at:'2026-11-07T00:00:00Z'};
 const session={access_token:'mock-google-onboarding-access-token',token_type:'bearer',
  expires_at:Math.floor(Date.now()/1000)+7200,expires_in:7200,
  refresh_token:'mock-google-onboarding-refresh',user:mockUser};
 await page.addInitScript(value=>{
  localStorage.setItem('sb-lmzswtzboobpokumxzhy-auth-token',JSON.stringify(value));
 },session);
 let saved=0;
 await page.route('https://lmzswtzboobpokumxzhy.supabase.co/auth/v1/user',route=>{
  if(route.request().method()==='PUT'){
   const body=JSON.parse(route.request().postData()||'{}');
   expect(body.data?.aim_username).toBe('NewPlayer');
   saved++;
   mockUser={...mockUser,user_metadata:{...mockUser.user_metadata,aim_username:body.data.aim_username}};
  }
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(mockUser)});
 });
 await page.goto('/account.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#username-panel')).toBeVisible();
 await expect(page.locator('#dashboard-panel')).toBeHidden();
 await page.locator('#username-input').fill('NewPlayer');
 await page.locator('#username-form button[type="submit"]').click();
 await expect(page.locator('#dashboard-panel')).toBeVisible();
 await expect(page.locator('#user-username')).toHaveText('NewPlayer');
 expect(saved).toBe(1);
});

test('Email account deletion sends Turnstile token during password reauthentication (mock account)',async({page})=>{
 const uid='44444444-4444-4444-8444-444444444444';
 const mockUser={id:uid,email:'test-email-delete@example.invalid',
  app_metadata:{provider:'email',providers:['email']},
  user_metadata:{aim_username:'EmailPlayer'},
  identities:[{provider:'email',id:'email-identity'}],
  aud:'authenticated',role:'authenticated',created_at:'2026-11-07T00:00:00Z'};
 const session={access_token:'mock-email-session-access-token',token_type:'bearer',
  expires_at:Math.floor(Date.now()/1000)+7200,expires_in:7200,
  refresh_token:'mock-refresh-token',user:mockUser};
 await page.addInitScript(value=>{
  localStorage.setItem('sb-lmzswtzboobpokumxzhy-auth-token',JSON.stringify(value));
 },session);
 let reauth=0,deleted=0;
 page.on('dialog',dialog=>dialog.accept());
 await page.route('https://lmzswtzboobpokumxzhy.supabase.co/auth/v1/user',route=>
  route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(mockUser)}));
 await page.route('https://lmzswtzboobpokumxzhy.supabase.co/auth/v1/token?grant_type=password',route=>{
  reauth++;
  const data=JSON.parse(route.request().postData()||'{}');
  expect(data.gotrue_meta_security?.captcha_token||data.captcha_token).toBe('qa-synthetic-captcha-token');
  expect(data.email).toBe(mockUser.email);
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(session)});
 });
 await page.route('https://lmzswtzboobpokumxzhy.supabase.co/functions/v1/delete-aim-account',route=>{
  deleted++;
  return route.fulfill({status:200,contentType:'application/json',body:'{"deleted":true}'});
 });
 await page.goto('/account.html',{waitUntil:'domcontentloaded'});
 const details=page.locator('.ar7-delete-account');
 await expect(details).toBeVisible();
 await details.locator('summary').click();
 await expect(page.locator('#google-delete-flow')).toBeHidden();
 await expect(page.locator('#captcha-delete-wrap')).not.toHaveAttribute('hidden');
 await expect(page.locator('#captcha-delete')).toHaveAttribute('data-rendered','yes');
 await page.locator('#delete-account-password').fill('Ab1!cdef');
 await page.locator('#delete-account-confirmation').fill('SUPPRIMER');
 await page.locator('#delete-account-final').click();
 await expect(page.locator('#account-status')).toContainText('supprimés');
 expect(reauth).toBe(1);
 expect(deleted).toBe(1);
});

test('Password reset UI submits recovery request and reports generic success (mock SMTP)',async({page})=>{
 let sentEmail='';
 await page.route('https://lmzswtzboobpokumxzhy.supabase.co/auth/v1/recover**',route=>{
  sentEmail=JSON.parse(route.request().postData()||'{}').email;
  return route.fulfill({status:200,contentType:'application/json',body:'{}'});
 });
 await page.goto('/account.html',{waitUntil:'domcontentloaded'});
 await page.locator('#reset-link').click();
 await page.locator('#reset-email').fill('test-recovery@example.invalid');
 await page.locator('#reset-form button[type="submit"]').first().click();
 await expect(page.locator('#account-status')).toContainText('Si un compte existe');
 expect(sentEmail).toBe('test-recovery@example.invalid');
});

test('Windows 3.11 gallery tabs open the matching real screenshot',async({page})=>{
 await page.goto('/index.html#app-gallery',{waitUntil:'domcontentloaded'});
 const gallery=page.locator('#app-gallery');
 const lightbox=page.locator('#v16-real-shot-dialog');
 for(const selector of ['.v16-gallery-tabs','.v33-gallery-captions','.v16-gallery-foot']){
  await expect(gallery.locator(selector)).toHaveCSS('background-color','rgb(21, 19, 24)');
 }
 for(const view of ['dashboard','startup','training','matches']){
  await page.locator(`[data-v16-gallery="${view}"]`).click();
  const shot=page.locator(`#v16-gallery-${view} img.v16-real-shot`);
  const source=`aimroutine-311-${view}.webp`;
  await expect(shot).toBeVisible();
  await expect(shot).toHaveCSS('background-color','rgb(17, 17, 21)');
  await expect(shot).toHaveAttribute('src',source);
  await expect.poll(()=>shot.evaluate(img=>img.naturalWidth)).toBe(1440);
  await page.locator('.v16-expand[data-v16-expand]').click();
  await expect(lightbox).toBeVisible();
  await expect(lightbox).toHaveCSS('background-color','rgb(21, 19, 24)');
  await expect(lightbox.locator('img')).toHaveAttribute('src',source);
  await lightbox.locator('[data-v16-close]').click();
  await expect(lightbox).toBeHidden();
 }
});
test('Password recovery deep link updates credentials through the auth SDK (mock)',async({page})=>{
 const uid='44444444-4444-4444-8444-444444444444';
 const user={id:uid,email:'recovery-ui@example.invalid',aud:'authenticated',
  role:'authenticated',app_metadata:{provider:'email',providers:['email']},
  identities:[],created_at:'2026-11-06T00:00:00Z'};
 const accessToken=['eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
  Buffer.from(JSON.stringify({sub:uid,role:'authenticated',
   exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'testing'].join('.');
 let passwordUpdates=0;
 await page.route('https://lmzswtzboobpokumxzhy.supabase.co/auth/v1/user',route=>{
  if(route.request().method()==='PUT'){
   passwordUpdates++;
   expect(JSON.parse(route.request().postData()||'{}').password).toBe('Aa1!bcde');
  }
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(user)});
 });
 await page.route('https://api.pwnedpasswords.com/range/**',route=>
  route.fulfill({status:200,contentType:'text/plain',body:''}));
 const hash='#access_token='+encodeURIComponent(accessToken)+
  '&expires_in=3600&token_type=bearer&refresh_token=mock-recovery-refresh&type=recovery';
 await page.goto('/account.html'+hash,{waitUntil:'domcontentloaded'});
 await expect(page.locator('#new-password-form')).toBeVisible();
 await expect(page.locator('#new-password')).toHaveAttribute('minlength','8');
 await page.locator('#new-password').fill('Aa1!bcde');
 await page.locator('#new-password-form button[type="submit"]').click();
 await expect(page.locator('#account-status')).toContainText('Mot de passe mis à jour');
 expect(passwordUpdates).toBe(1);
});


test('Turnstile-enabled browser form forwards a token on login and password reset (mock provider)',async({page})=>{
 // Test replaces only the PUBLIC key in this Playwright browser. No secret used.
 await page.route('**/turnstile-v7.mjs',async route=>{
  const result=await route.fetch();
  const body=(await result.text()).replace(
   "export const TURNSTILE_SITE_KEY='0x4AAAAAAF32lny7msT5dyQh';",
   "export const TURNSTILE_SITE_KEY='qa-test-public-sitekey';");
  expect(body).toContain("TURNSTILE_SITE_KEY='qa-test-public-sitekey'");
  await route.fulfill({response:result,body});
 });
 await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',route=>
  route.fulfill({status:200,contentType:'application/javascript',
   body:"window.__turnstileResetCount=0;window.turnstile={render(element,options){element.dataset.rendered='yes';options.callback('qa-synthetic-captcha-token');return 42},reset(){window.__turnstileResetCount++}};"}));
 const calls=[];
 await page.route('https://lmzswtzboobpokumxzhy.supabase.co/auth/v1/token?grant_type=password',route=>{
  const data=JSON.parse(route.request().postData()||'{}');
  calls.push({type:'login',captcha:data.gotrue_meta_security?.captcha_token||data.captcha_token});
  return route.fulfill({status:400,contentType:'application/json',
   body:JSON.stringify({code:'invalid_credentials',msg:'Invalid login credentials'})});
 });
 await page.route('https://lmzswtzboobpokumxzhy.supabase.co/auth/v1/recover**',route=>{
  const data=JSON.parse(route.request().postData()||'{}');
  calls.push({type:'recovery',captcha:data.gotrue_meta_security?.captcha_token||data.captcha_token});
  return route.fulfill({status:200,contentType:'application/json',body:'{}'});
 });
 await page.goto('/account.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#captcha-login')).toHaveAttribute('data-rendered','yes');
 await page.locator('#login-email').fill('disposable@example.invalid');
 await page.locator('#login-password').fill('Ab1!cdef');
 await page.locator('#login-form button[type="submit"]').click();
 await expect.poll(()=>calls.filter(x=>x.type==='login').length).toBe(1);
 expect(calls[0].captcha).toBe('qa-synthetic-captcha-token');
 await page.locator('#reset-link').click();
 await expect(page.locator('#captcha-reset')).toHaveAttribute('data-rendered','yes');
 await page.locator('#reset-email').fill('disposable@example.invalid');
 await page.locator('#reset-form button[type="submit"]').click();
 await expect.poll(()=>calls.filter(x=>x.type==='recovery').length).toBe(1);
 expect(calls[1].captcha).toBe('qa-synthetic-captcha-token');
 await expect.poll(()=>page.evaluate(()=>window.__turnstileResetCount)).toBe(2);
});

test('AIM mini-challenge is playable with mouse and keyboard, and can pause',async ({page})=>{
 await page.goto('/index.html#aim-challenge',{waitUntil:'domcontentloaded'});
 const game=page.locator('#aim-challenge');
 await game.scrollIntoViewIfNeeded();
 await expect(game).toBeVisible();
 await page.locator('[data-ar11-mode="reflex"]').click();
 await expect(page.locator('[data-ar11-mode="reflex"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('[data-ar11-mode="precision"]').click();
 await expect(page.locator('[data-ar11-mode="precision"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('[data-ar11-start]').click();
 await expect(game).toHaveAttribute('data-state','playing');
 await expect(page.locator('[data-ar11-target]')).toBeVisible();
 await page.locator('[data-ar11-target]').click();
 await expect(page.locator('[data-ar11-hits]')).toHaveText('1');
 await page.locator('[data-ar11-target]').focus();
 await page.keyboard.press('Enter');
 await expect(page.locator('[data-ar11-hits]')).toHaveText('2');
 await page.locator('[data-ar11-pause]').click();
 await expect(game).toHaveAttribute('data-state','paused');
 await expect(page.locator('[data-ar11-target]')).toBeHidden();
 await page.locator('[data-ar11-pause]').click();
 await expect(game).toHaveAttribute('data-state','playing');
 await expect(page.locator('[data-ar11-target]')).toBeVisible();
 await page.locator('[data-ar11-start]').click();
 await expect(page.locator('[data-ar11-hits]')).toHaveText('0');
 await expect(page.locator('[data-ar11-time]')).toHaveText('20');
});

test('V12 AIM duration, combos and keyboard pause',async ({page})=>{
 await page.goto('/index.html#aim-challenge',{waitUntil:'domcontentloaded'});
 await page.locator('#aim-challenge').scrollIntoViewIfNeeded();
 await page.locator('[data-ar12-duration="15000"]').click();
 await expect(page.locator('[data-ar11-time]')).toHaveText('15');
 await expect(page.locator('[data-ar11-progress]')).toHaveAttribute('aria-valuemax','15');
 await page.locator('[data-ar11-start]').click();
 await page.locator('[data-ar11-target]').click();
 await expect(page.locator('[data-ar12-combo]')).toHaveText('1');
 await page.locator('[data-ar11-target]').click();
 await expect(page.locator('[data-ar12-combo]')).toHaveText('2');
 await expect(page.locator('[data-ar12-reaction]')).toContainText('ms');
 await page.keyboard.press('Escape');
 await expect(page.locator('#aim-challenge')).toHaveAttribute('data-state','paused');
 await page.locator('[data-ar11-pause]').click();
 await expect(page.locator('#aim-challenge')).toHaveAttribute('data-state','playing');
 await expect(page.locator('[data-ar12-duration="20000"]')).toBeDisabled();
 await page.locator('[data-ar11-start]').click();
 await expect(page.locator('[data-ar11-hits]')).toHaveText('0');
});

test('V13 tactical design loads across routes without hiding interactive elements',async ({page})=>{
 await page.goto('/index.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('.valorant-hero h1')).toBeVisible();
 await expect(page.locator('.ar9-path-grid .ar9-path-card')).toHaveCount(3);
 await expect(page.locator('link[href="home-before-palette-site-future-v13.css?v=1"]')).toHaveCount(1);
 await expect(page.locator('#aim-challenge [data-ar11-start]')).toBeAttached();
 await page.goto('/account.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('.ar22-intro #page-title')).toBeVisible();
 await expect(page.locator('#login-form')).toBeVisible();
 await expect(page.locator('#signup-mode')).toBeVisible();
});

test('Valorant landing prioritizes routines and opens secondary content on demand',async ({page})=>{
 await page.goto('/index.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('.valorant-hero h1')).toBeVisible();
 await expect(page.locator('.valorant-routine-grid .ar-drill')).toHaveCount(3);
 await expect(page.locator('#aim-challenge')).not.toBeVisible();
 expect(await page.locator('.valorant-hero').evaluate(el=>getComputedStyle(el,'::before').backgroundImage)).toContain('valorant-hero.webp');
 await page.locator('.home-destinations a[href="#aim-challenge"]').click();
 await expect(page.locator('#aim-challenge')).toBeVisible();
 await expect(page.locator('#home-details')).toHaveAttribute('open','');
 await expect(page.locator('.v14-signal-strip [data-v15-stat="sessions"]')).toHaveText('—');
 await expect(page.locator('.site31-nav a.valorant-account')).toHaveAttribute('href','account.html');

 await page.locator('#home-details > summary').click();
 await expect(page.locator('#aim-challenge')).not.toBeVisible();
 await page.locator('.home-destinations a[href="#aim-challenge"]').click();
 await expect(page.locator('#aim-challenge')).toBeVisible();

 await page.locator('.home-demo-directory a[href="#routine"]').click();
 await page.locator('#exp-duration').selectOption('15');
 await expect(page.locator('[data-routine-total]')).toHaveText(/15/);
 await page.locator('.home-demo-directory a[href="#project-overview"]').click();
 await expect(page.locator('#app-gallery [role="tabpanel"]:visible img')).toBeVisible();

 await page.goto('/index.html#more-paths',{waitUntil:'domcontentloaded'});
 const paths=page.locator('#choose-path');
 await expect(paths).toBeVisible();
 await expect(paths.locator('a[data-v14-ranklink]')).toHaveCount(3);
 await expect(page.locator('.home-detail-group').filter({has:paths})).toHaveAttribute('open','');

 await page.goto('/index.html#community',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#community')).toBeVisible();
 await expect(page.locator('.home-detail-group').filter({has:page.locator('#community')})).toHaveAttribute('open','');

 await page.goto('/index.html#roadmap',{waitUntil:'domcontentloaded'});
 const roadmap=page.locator('#roadmap');
 await expect(roadmap).toBeVisible();
 await expect(page.locator('.home-detail-group').filter({has:roadmap})).toHaveAttribute('open','');
 await expect(roadmap.locator('a[href="updates.html"]').first()).toBeVisible();
});
test('Home routine opens a real plan with the advertised duration',async ({page})=>{
 await page.goto('/index.html',{waitUntil:'domcontentloaded'});
 await page.locator('.valorant-hero .home-starter').click();
 await expect(page).toHaveURL(/training\.html\?routine=precision#panel-builder$/);
 await expect(page.locator('#panel-builder')).toBeVisible();
 await expect(page.locator('#duration')).toHaveValue('10');
 await expect(page.locator('#focus')).toHaveValue('control');
 await expect(page.locator('#tool')).toHaveValue('VALORANT');
 await expect.poll(()=>page.evaluate(()=>window.AIMWeb?.getPlan().exercises.reduce((sum,item)=>sum+item.minutes,0))).toBe(10);
});

test('V17 training five days and skill choices prepare the actual routine builder',async ({page})=>{
 await page.goto('/training.html?level=iron',{waitUntil:'domcontentloaded'});
 await expect(page.locator('.r17-training-grid')).toBeVisible();
 await expect(page.locator('.r17-level-options .r17-level')).toHaveCount(3);
 await expect(page.locator('.r17-days [data-r17-day]')).toHaveCount(5);
 await expect(page.locator('[data-r17-level="iron"]')).toHaveAttribute('aria-pressed','true');
 const days=page.locator('.r17-days [data-r17-day]');
 const prepare=page.locator('[data-r17-create]');
 const preview=page.locator('.r17-exercise strong');
 await expect(prepare).toHaveCount(1);
 await days.nth(4).click();
 await expect.poll(async()=>new Set(await preview.allTextContents()).size).toBe(3);
 await days.nth(1).click();
 await expect(page.locator('.r17-weekdays [data-r17-day="1"]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('[data-r17-day-description]')).toContainText('cible en mouvement');
 await page.locator('.r19-tool-select').selectOption('Aim Lab');
 const exerciseNames=await preview.allTextContents();
 await prepare.click();
 await expect(page.locator('.r18-training-dialog')).toBeVisible();
 await expect(page.locator('#rank')).toHaveValue('iron');
 await expect(page.locator('#focus')).toHaveValue('tracking');
 await expect(page.locator('#tool')).toHaveValue('Aim Lab');
 await expect(page.locator('#duration')).toHaveValue('15');
 expect(await page.evaluate(()=>window.AIMWeb.getPlan().exercises.map(({name})=>name))).toEqual(exerciseNames);
 await page.locator('#start-plan').click();
 await expect(page.locator('#timer-toggle')).toBeVisible();
 await page.locator('.r18-dialog-close').click();
 await days.nth(0).click();
 await page.locator('.r19-tool-select').selectOption('VALORANT');
 page.once('dialog',dialog=>dialog.dismiss());
 await prepare.click();
 await expect(page.locator('.r18-training-dialog')).not.toBeVisible();
 await expect(page.locator('#tool')).toHaveValue('Aim Lab');
 expect(await page.evaluate(()=>window.AIMWeb.getPlan().focus)).toBe('tracking');
});
test('Windows results on Progression stay separate from the web totals and paginate by device',async ({page})=>{
 await page.goto('/progress.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#progress-windows-signin')).toBeVisible();
 await expect(page.locator('#progress-windows-results li')).toHaveCount(0);
 await page.route('**/cloud-client-v7.mjs*',route=>route.fulfill({status:200,contentType:'application/javascript',body:
  "const uid='11111111-1111-4111-8111-111111111111';\n"+
  "const a='a5c2d5f5-91be-4c57-9d3c-b2a3e45dc6c8',b='0401980e-fea9-4531-8f39-27c72616ca5b';\n"+
  "const row=(i,name)=>({id:'id-'+i,date:'2026-12-16',software:'Aim Lab',exercise:name,durationSeconds:60,accuracy:i===0?0:80,score:null});\n"+
  "export const supabase={auth:{getSession:async()=>({data:{session:{user:{id:uid},access_token:'test-token'}}}),getUser:async()=>({data:{user:{id:uid}}})},"+
  "from(){return {select(){return {order(){return {range:async()=>({data:[],error:null})}},eq(){return {maybeSingle:async()=>({data:null,error:null})}}}},upsert:async()=>({error:null}),update(){return {eq(){return {eq:async()=>({error:null})}}}}}}, "+
  "functions:{invoke:async(name,{body})=>({data:body.action==='devices'?{devices:[{id:a,resultCount:51},{id:b,resultCount:1}]}:body.id===b?{results:[row(0,'Other device')],nextOffset:null}:body.offset===0?{results:Array.from({length:50},(_,i)=>row(i,'Microshot')),nextOffset:50}:{results:[row(50,'Last result')],nextOffset:null}})}};"
 }));
 await page.evaluate(()=>localStorage.setItem('sb-lmzswtzboobpokumxzhy-auth-token','test-token'));
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#progress-windows-load').click();
 await expect(page.locator('#progress-windows-results li')).toHaveCount(50);
 await expect(page.locator('#progress-windows-results li').first()).toContainText('0 %');
 await expect(page.locator('#v14-p-sessions')).toHaveText('0');
 await page.locator('#progress-windows-next').click();
 await expect(page.locator('#progress-windows-results li')).toHaveCount(1);
 await expect(page.locator('#progress-windows-results')).toContainText('Last result');
 await expect(page.locator('#progress-windows-next')).toBeDisabled();
 await page.locator('#progress-windows-device').selectOption({index:1});
 await expect(page.locator('#progress-windows-results')).toContainText('Other device');
 await expect(page.locator('#progress-windows-prev')).toBeDisabled();
 await page.evaluate(()=>{
  localStorage.removeItem('sb-lmzswtzboobpokumxzhy-auth-token');
  dispatchEvent(new StorageEvent('storage',{key:'sb-lmzswtzboobpokumxzhy-auth-token'}));
 });
 await expect(page.locator('#progress-windows-results li')).toHaveCount(0);
 await expect(page.locator('#progress-windows-signin')).toBeVisible();
});

test('Progress range keeps the frequency chart and recorded sessions in sync',async ({page})=>{
 await useVerifiedTestAccount(page);
 const imported=await page.evaluate(()=>{
  const sessions=[0,10,75,120].map((days,index)=>({
   id:'progress-'+index,date:new Date(Date.now()-days*86400000).toISOString(),
   rank:'silver',focus:'micro',tool:index===1?'VALORANT':'Aim Lab',
   scenario:index<2?'Microshot':'Microshot '+index,
   minutes:15,accuracy:60+index,feeling:'good',notes:''
  }));
  return window.AIMWeb.mergeData({sessions,presets:[],weeklyGoal:3});
 });
 expect(imported).toBe(4);
 await page.goto('/progress.html',{waitUntil:'domcontentloaded'});
 const rows=page.locator('#v14-p-recent li');
 for(const [range,count] of [['7',1],['30',2],['90',3],['0',4]]){
  await page.locator('[data-r19-range="'+range+'"]').click();
  await expect(page.locator('#v14-p-sessions')).toHaveText(String(count));
  await expect(rows).toHaveCount(count);
  const buckets=await page.locator('#v14-p-bars [data-session-count]').allTextContents();
  expect(buckets.reduce((sum,n)=>sum+Number(n),0)).toBe(count);
 }
 await expect(rows.last()).toContainText('Microshot 3');
 const tool=page.locator('#v14-progress-tool');
 const scenario=page.locator('#v14-progress-scenario');
 await scenario.selectOption({label:'Microshot · Aim Lab'});
 await expect(page.locator('#v14-p-sessions')).toHaveText('1');
 await expect(page.locator('#v14-p-average')).toHaveText('60 %');
 await expect(rows.first()).toContainText('Aim Lab');
 await tool.selectOption('VALORANT');
 await expect(scenario).toHaveValue('');
 await expect(page.locator('#v14-p-average')).toHaveText('61 %');
 await page.locator('[data-r19-range="7"]').click();
 await expect(tool).toHaveValue('VALORANT');
 await expect(page.locator('#v14-p-sessions')).toHaveText('0');
 await expect(page.locator('#v14-p-goal')).toHaveText('1 / 3');
 await expect(page.locator('#v14-source-signin')).toBeHidden();
});

test('Comparable progress shows only six real scores and follows the scenario and language filters',async ({page})=>{
 await useVerifiedTestAccount(page);
 const count=await page.evaluate(()=>{
  const sessions=Array.from({length:6},(_,i)=>({
   id:'comparison-'+i,date:new Date(Date.now()-(5-i)*86400000-60000).toISOString(),
   rank:'silver',focus:'micro',tool:'Aim Lab',scenario:'Microshot',
   minutes:15,accuracy:60+i*4,feeling:'good',notes:''
  }));
  sessions.push({...sessions[5],id:'comparison-other',scenario:'Gridshot',accuracy:99});
  return window.AIMWeb.mergeData({sessions,presets:[],weeklyGoal:3});
 });
 expect(count).toBe(7);
 await page.goto('/progress.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#v14-compare-data')).toBeHidden();
 await page.locator('#v14-progress-scenario').selectOption({label:'Microshot · Aim Lab'});
 await expect(page.locator('#v14-p-comparison')).toHaveAttribute('data-comparison','ready');
 await expect(page.locator('#v14-compare-previous')).toHaveText('64 %');
 await expect(page.locator('#v14-compare-recent')).toHaveText('76 %');
 await expect(page.locator('#v14-compare-delta')).toHaveText('+12 pts');
 await page.locator('[data-switch-lang]').click();
 await expect(page.locator('#v14-compare-message')).toContainText('Comparing the latest six');
 await page.locator('#v14-progress-scenario').selectOption({label:'Gridshot · Aim Lab'});
 await expect(page.locator('#v14-p-comparison')).toHaveAttribute('data-comparison','insufficient');
 await expect(page.locator('#v14-compare-data')).toBeHidden();
});

test('V17 honest progress and unchanged authentication forms',async ({page})=>{
 await page.goto('/progress.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('.r17-progress-wrap .r17-hero')).toBeVisible();
 await expect(page.locator('.r17-chart-grid .v14-panel')).toHaveCount(3);
 await expect(page.locator('#v14-p-sessions')).toHaveText('0');
 await expect(page.locator('#v14-source-status a')).toHaveAttribute('href','account.html#auth-panel');
 await expect(page.locator('#v14-progress-filters')).toBeHidden();
 await page.goto('/account.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('.r17-account-cols')).toBeVisible();
 await expect(page.locator('[data-r17-cloud-label]')).toContainText(/Cloud non connecté|Cloud not signed in/);
 await expect(page.locator('#login-form')).toBeVisible();
 await page.locator('#signup-mode').click();
 await expect(page.locator('#signup-form')).toBeVisible();
 await expect(page.locator('#signup-username')).toBeVisible();
 await page.locator('#login-mode').click();
 await expect(page.locator('#login-form')).toBeVisible();
});

test('V16 official A logo renders in every flagship navigation and semantic colors match uploaded charter', async ({page})=>{
 for(const route of ['index.html','training.html','account.html','progress.html']){
  await page.goto('/'+route,{waitUntil:'domcontentloaded'});
  const logo=page.locator('.site31-brand img[src="aimroutine-brand-a-v2.svg?v=1"]');
  await expect(logo).toHaveCount(1);
  await expect.poll(()=>logo.evaluate(img=>img.complete && img.naturalWidth>0)).toBe(true);
  await expect(page.locator(route==='index.html'?'link[href="home-before-palette-site-official-v16.css?v=1"]':'link[href="site-official-v16.css?v=1&palette=1"]')).toHaveCount(1);
  await expect(page.locator(route==='index.html'?'link[href="home-before-palette-aimroutine-official-tokens-v2.css?v=1"]':'link[href="aimroutine-official-tokens-v2.css?v=1&palette=1"]')).toHaveCount(1);
  expect(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--ar-coral').trim())).toBe('#FF5B69');
  expect(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--ar-cyan').trim())).toBe(route==='index.html'?'#37E3DD':'#ffbbc2');
 }
});


test('V19 training preview uses the actual generator and every tool is reachable',async ({page})=>{
 await page.goto('/training.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('.r19-tool-grid button')).toHaveCount(8);
 await expect(page.locator('.r17-exercise strong').first()).toContainText('Stand de tir');
 await page.locator('.r19-tool-select').selectOption('Aim Lab');
 await expect(page.locator('.r17-exercise strong').first()).toContainText('Gridshot');
 await page.locator('[data-r19-panel="program"]').click();
 await expect(page.locator('.r19-workspace-dialog')).toBeVisible();
 await expect(page.locator('#program-form')).toBeVisible();
 await page.locator('.r19-close').click();
 await expect(page.locator('.r19-workspace-dialog')).not.toBeVisible();
 await page.locator('[data-r19-panel="insights"]').click();
 await expect(page.locator('#analysis-range')).toBeVisible();
});

test('Training dashboard matches the site and its shortcuts leave the goals dialog',async ({page})=>{
 const dashboard=page.locator('#panel-dashboard');
 const dashboardTab=page.locator('#tab-dashboard');
 const dialog=page.locator('.r19-workspace-dialog');
 await expect(page.locator('.ar5-tab-wrap')).toHaveCSS('background-color','rgb(25, 24, 30)');
 await expect(dashboard.locator('.ar5-goal')).toHaveCSS('background-color','rgb(34, 32, 33)');
 await expect(dashboardTab).toHaveCSS('color','rgb(244, 240, 233)');

 await page.goto('/training.html#panel-dashboard');
 await expect(dialog.locator('#panel-dashboard')).toBeVisible();
 await dialog.locator('[data-go="coach"]').click();
 await expect(dialog).not.toBeVisible();
 await expect(page.locator('#tab-coach')).toBeFocused();
 await expect(page.locator('#panel-coach')).toBeVisible();

 await dashboardTab.click();
 await dashboard.locator('[data-go="insights"]').click();
 await expect(page.locator('#panel-insights')).toBeVisible();
 await page.locator('[data-r19-panel="dashboard"]').click();
 await dialog.locator('[data-go="builder"]').click();
 await expect(dialog).not.toBeVisible();
 await expect(page.locator('#tab-builder')).toBeFocused();
 await expect(page.locator('#panel-builder')).toBeVisible();

 await page.locator('[data-r19-panel="coach"]').click();
 await dialog.locator('#coach-build').click();
 await expect(dialog).not.toBeVisible();
 await expect(page.locator('#tab-builder')).toBeFocused();
 await expect(page.locator('#start-plan')).toBeEnabled();
});

test('V19 cloud screen is guest-safe and progress buttons drive real range',async ({page})=>{
 await page.goto('/account.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('.ar7-account-rail')).toBeVisible();
 await expect(page.locator('#login-form')).toBeVisible();
 await expect(page.locator('#cloud-sync')).toBeHidden();
 await expect(page.locator('.ar7-member-link')).toBeHidden();
 await expect(page.locator('.ar7-account-rail a[href="#windows-sync"]')).toBeVisible();
 await page.goto('/progress.html',{waitUntil:'domcontentloaded'});
 await page.locator('[data-r19-range="7"]').click();
 await expect(page.locator('#v14-progress-range')).toHaveValue('7');
 await expect(page.locator('[data-r19-range="7"]')).toHaveAttribute('aria-pressed','true');
});


test('Guest can explore routines but cannot save results or create guest storage',async({page})=>{
 await expect(page.locator('#ar-account-required')).toBeVisible();
 const state=await page.evaluate(()=>{
  const old={id:'guest-would-save',date:new Date().toISOString(),rank:'silver',focus:'flick',tool:'VALORANT',scenario:'Test',
   minutes:15,accuracy:90,feeling:'good',notes:''};
  let rejected=false;
  try{window.AIMWeb.mergeData({sessions:[old],presets:[],weeklyGoal:3})}catch{rejected=true}
  return {rejected,uid:window.__aimCloudUserId,local:localStorage.getItem('aimroutine_web_training_v2'),
   count:window.AIMWeb.getStore().sessions.length};
 });
 expect(state).toEqual({rejected:true,uid:null,local:null,count:0});
 await page.reload({waitUntil:'domcontentloaded'});
 await expect(page.locator('#total-sessions')).toHaveText('0');
});
test('Verified account saves and syncs new sessions automatically without cloud buttons',async({page})=>{
 await useVerifiedTestAccount(page);
 const add=await page.evaluate(()=>{
  const one={id:'auto-case',date:new Date().toISOString(),rank:'silver',focus:'flick',tool:'VALORANT',
   scenario:'Stand de tir',minutes:20,accuracy:81,feeling:'good',notes:''};
  return window.AIMWeb.mergeData({sessions:[one],presets:[],weeklyGoal:3});
 });
 expect(add).toBe(1);
 await expect.poll(()=>page.evaluate(()=>window.__testCloudWrites.some(v=>v.table==='aim_sessions'&&v.items.some(x=>x.session_id==='auto-case'))),{timeout:15000}).toBe(true);
 expect(await page.evaluate(()=>localStorage.getItem('aimroutine_web_training_v2'))).toBeNull();
 await expect(page.locator('#cloud-training-status')).toContainText('Cloud automatique');
});

test('navigation dropdown stays compact, unclipped and keyboard accessible', async ({page,isMobile})=>{
 await page.goto('/index.html',{waitUntil:'domcontentloaded'});
 const details=page.locator(isMobile?'.site31-mobile-nav':'.ar5-nav-explore');
 const trigger=details.locator('summary');
 const panel=details.locator(isMobile?'.site31-mobile-links':'.ar5-nav-dropdown');
 const row=panel.locator(isMobile?'a[href="progress.html"]':'a[href="index.html#aim-challenge"]');
 await expect(panel).toBeHidden();
 if(isMobile)await trigger.click();
 else{
  await trigger.hover();
  await expect(trigger).toHaveCSS('background-color','rgb(35, 33, 41)');
  await expect(trigger).toHaveCSS('border-top-color','rgb(255, 137, 149)');
  await expect(panel).toBeHidden();
  await page.mouse.move(1,1);
  await trigger.press('Enter');
  await expect(trigger).toHaveCSS('background-color','rgb(35, 33, 41)');
 }
 await expect(panel).toBeVisible();
 await expect(panel.getByRole('link')).toHaveCount(isMobile?14:9);
 await expect(row).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 const bounds=await panel.boundingBox();
 const viewport=page.viewportSize();
 expect(bounds.x).toBeGreaterThanOrEqual(0);
 expect(bounds.x+bounds.width).toBeLessThanOrEqual(viewport.width+1);
 expect(bounds.y+bounds.height).toBeLessThanOrEqual(viewport.height+1);
 if(isMobile){
  await expect(row).toHaveCSS('min-height','44px');
 }else{
  expect(bounds.height).toBeLessThanOrEqual(350);
  await page.keyboard.press('Tab');
  await expect(row).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
 }
});

test('Shared profile is editable on the website and merges another device’s updates',async ({page},testInfo)=>{
 const actor={id:'11111111-1111-4111-8111-111111111111',email:'qa@example.test',user_metadata:{aim_username:'NovaQA'}};
 const profile={
  name:'Nova partagé',onboarded:true,avatarDataUrl:null,rank:'Diamant',division:2,owned:['Aim Lab'],
  goals:['Precision'],weaknesses:[],mechanicalLevel:3,fatigue:2,dpi:800,sensitivity:.4,pollingRate:1000,minutes:30,trainingDays:[1,3]
 };
 await page.route('**/cloud-client-v7.mjs*',route=>route.fulfill({status:200,contentType:'application/javascript',body:
  `const user=${JSON.stringify(actor)};
  const session={user,access_token:'synthetic-session-token'};
  window.__mockPlayer={profile:${JSON.stringify(profile)},revision:4};
  window.__mockPlayerWrites=[];
  export const SITE_URL='https://aimroutine-tracker.github.io/';
  export const supabase={
    auth:{
      onAuthStateChange(callback){window.__mockAuth=callback;return {data:{subscription:{unsubscribe(){}}}}},
      getUser:async()=>({data:{user},error:null}),
      getSession:async()=>({data:{session},error:null})
    },
    from(table){return {
      select(){return {
        eq(column,id){return {maybeSingle:async()=>({data:table==='aim_account_player_profiles'&&column==='user_id'&&id===user.id?window.__mockPlayer:null,error:null})}},
        order(){return {range:async()=>({data:[],error:null})}}
      }},
      upsert:async()=>({error:null})
    }},
    functions:{invoke:async(name,{body,headers})=>{
      if(body.action==='devices')return {data:{devices:[]},error:null};
      if(body.action==='results')return {data:{results:[],nextOffset:null},error:null};
      if(name!=='aimroutine-windows'||body.action!=='save-profile'||headers?.Authorization!=='Bearer '+session.access_token) throw Error('Unexpected request');
      window.__mockPlayerWrites.push(body);
      const current=window.__mockPlayer;
      if(body.revision!==(current?.revision??0))return {error:{context:{status:409}}};
      window.__mockPlayer={profile:body.profile,revision:body.revision+1};
      return {data:{accountId:user.id,...window.__mockPlayer},error:null};
    }}
  };`}));
 await page.goto('/account.html#account-player-edit',{waitUntil:'domcontentloaded'});
 const form=page.locator('#account-player-form');
 await expect(form).toBeVisible();
 await expect(form.locator('[name="name"]')).toHaveValue('Nova partagé');
 const pixel=await page.evaluate(()=>{
   const canvas=document.createElement('canvas');
   canvas.width=256;canvas.height=192;
   const context=canvas.getContext('2d');
   context.fillStyle='#ff637c';context.fillRect(0,0,128,192);
   context.fillStyle='#231e27';context.fillRect(128,0,128,192);
   return canvas.toDataURL().split(',')[1];
 });
 await form.locator('[name="avatar"]').setInputFiles({name:'qa-avatar.png',mimeType:'image/png',buffer:Buffer.from(pixel,'base64')});
 await expect(page.locator('#account-player-draft-avatar')).toBeVisible();
 await expect.poll(()=>page.locator('#account-player-draft-avatar').evaluate(img=>[img.naturalWidth,img.naturalHeight])).toEqual([128,128]);
 await form.locator('[name="name"]').fill('Modifié depuis le site');
 await form.locator('[name="minutes"]').fill('45');
 await form.locator('[name="trainingDays"][value="6"]').check();
 await page.evaluate(()=>{
  window.__mockPlayer={profile:{...window.__mockPlayer.profile,dpi:1600},revision:5};
 });
 await page.locator('#account-player-save').click();
 await expect(page.locator('#account-player-feedback')).toHaveAttribute('data-state','conflict');
 await expect(form.locator('[name="name"]')).toHaveValue('Modifié depuis le site');
 await expect(form.locator('[name="dpi"]')).toHaveValue('1600');
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
 expect(overflow).toBeLessThanOrEqual(2);
 if(process.env.AIMROUTINE_PROFILE_QA_SCREENSHOT&&testInfo.project.name==='edge-mobile') {
   await form.screenshot({path:process.env.AIMROUTINE_PROFILE_QA_SCREENSHOT});
 }
 await page.locator('#account-player-save').click();
 await expect(page.locator('#account-player-feedback')).toHaveAttribute('data-state','saved');
 await expect(form).toBeHidden();
 await expect(page.locator('#account-player-name')).toHaveText('Modifié depuis le site');
 await expect(page.locator('#account-player-edpi-fr')).toHaveText('640');
 const saved=await page.evaluate(()=>window.__mockPlayer);
 expect(saved.revision).toBe(6);
 expect(saved.profile).toMatchObject({name:'Modifié depuis le site',dpi:1600,minutes:45,trainingDays:[1,3,6]});
 expect(saved.profile.avatarDataUrl).toMatch(/^data:image\/png;base64,iVBORw0KGgo/);
 await page.evaluate(()=>window.__mockAuth('SIGNED_OUT',null));
 await expect(page.locator('#account-player')).toBeHidden();
 await expect(page.locator('#account-player-name')).toBeEmpty();
});

test('Current Windows presentation follows the saved and selected site language',async ({page})=>{
 await page.addInitScript(()=>{
  if(!localStorage.getItem('aimroutine_site_lang')) localStorage.setItem('aimroutine_site_lang','fr');
 });
 const films={
  fr:{movie:'aimroutine-3122-presentation.mp4?v=5',poster:'aimroutine-3122-poster.webp?v=2',captions:'aimroutine-3122-captions-fr.vtt?v=5'},
  en:{movie:'aimroutine-3122-presentation-en.mp4',poster:'aimroutine-3122-poster-en.webp',captions:'aimroutine-3122-captions-en.vtt'},
 };
 const expectLanguage=async code=>{
  const assets=films[code];
  const film=page.locator('#video video');
  await expect(page.locator('html')).toHaveAttribute('lang',code);
  await expect(film).toHaveAttribute('poster',assets.poster);
  await expect(film.locator('source[type="video/mp4"]')).toHaveAttribute('src',assets.movie);
  const track=film.locator('track[kind="captions"]');
  await expect(track).toHaveAttribute('src',assets.captions);
  await expect(track).toHaveAttribute('srclang',code);
  await expect(page.locator('#video [data-presentation-download]')).toHaveAttribute('href',assets.movie);
 };
 for(const route of ['product.html','presentation.html']){
  await page.goto('/'+route+'#video',{waitUntil:'domcontentloaded'});
  const film=page.locator('#video video');
  await expect(film).toBeVisible();
  await expect(film).toHaveAttribute('controls','');
  await expect(film).toHaveAttribute('playsinline','');
  await expect(film).toHaveAttribute('preload','metadata');
  const caption=await film.getAttribute('aria-describedby');
  await expect(page.locator('#'+caption)).toContainText('3.12.2');
  await expectLanguage('fr');
  await page.locator('[data-switch-lang]').click();
  await expectLanguage('en');
  await page.reload({waitUntil:'domcontentloaded'});
  await expectLanguage('en');
  expect(await film.evaluate(video=>video.paused&&!video.autoplay)).toBe(true);
  await page.locator('[data-switch-lang]').click();
  await expectLanguage('fr');
 }
});

test('Riot review demo requires consent, keeps opt-ins independent, and clears on unlink',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#rd-link')).toBeDisabled();
 await expect(page.locator('#rd-workspace')).toBeHidden();
 await page.locator('#rd-consent').check();
 await page.locator('#rd-link').click();
 await expect(page.locator('#rd-matches li')).toHaveCount(8);
 await expect(page.locator('#rd-public')).not.toBeChecked();
 await expect(page.locator('#rd-aggregate')).not.toBeChecked();
 await page.locator('#rd-map').selectOption('Abyss');
 await expect(page.locator('#rd-matches li')).toHaveCount(5);
 await page.locator('#rd-query').fill('Demo#AIM');
 await page.locator('#rd-search').click();
 await expect(page.locator('#rd-profile-result')).not.toContainText('K/D');
 await page.locator('#rd-public').check();
 await expect(page.locator('#rd-profile-result')).toContainText('Demo#AIM');
 await page.locator('#rd-public').uncheck();
 await expect(page.locator('#rd-profile-result')).not.toContainText('K/D');
 await page.locator('#rd-aggregate').check();
 await expect(page.locator('#rd-public')).not.toBeChecked();
 await page.locator('#rd-unlink').click();
 await expect(page.locator('#rd-workspace')).toBeHidden();
 await expect(page.locator('#rd-matches li')).toHaveCount(0);
 await expect(page.locator('#rd-consent')).not.toBeChecked();
 await expect(page.locator('#rd-link')).toBeDisabled();
});

test('Riot demo artwork is local and K/D trend follows the active selection',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();
 await page.locator('#rd-link').click();
 await expect(page.locator('#rd-matches .rd-portrait')).toHaveCount(8);
 await expect(page.locator('#rd-matches .rd-map-art')).toHaveCount(8);
 await expect(page.locator('#rd-matches .rd-weapon-art')).toHaveCount(8);
 const sources=await page.locator('#rd-matches .rd-sprite').evaluateAll(xs=>xs.map(i=>i.style.backgroundImage));
 expect(sources.length).toBeGreaterThan(0);expect(sources.every(s=>s.includes('riot-catalog-')&&!s.includes('http'))).toBe(true);
 await page.locator('#rd-trend-metric').selectOption('kd');
 await expect(page.locator('#rd-trend li')).toHaveCount(8);
 await expect(page.locator('#rd-trend li').first()).not.toContainText('%');
 await page.locator('#rd-map').selectOption('Abyss');
 await expect(page.locator('#rd-trend li')).toHaveCount(5);
 await page.locator('#rd-unlink').click();
 await expect(page.locator('#rd-trend-metric')).toHaveValue('hs');
 await expect(page.locator('#rd-matches .rd-catalog-art')).toHaveCount(0);
});

test('ranked catalog has all filters and paginated matches',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 await expect(page.locator('#rd-map option')).toHaveCount(8);
 await expect(page.locator('#rd-agent option')).toHaveCount(31);
 await expect(page.locator('#rd-weapon option')).toHaveCount(22);
 await expect(page.locator('#rd-count')).toContainText('30');
 await page.locator('#rd-next').click();await expect(page.locator('#rd-page')).toContainText('2 / 4');
 await page.locator('#rd-agent').selectOption('Hush');await expect(page.locator('#rd-matches li')).toHaveCount(1);
 await page.locator('#rd-agent').selectOption('');await page.locator('#rd-weapon').selectOption('Warden');
 await expect(page.locator('#rd-matches li')).toHaveCount(1);
 await expect(page.locator('#rd-matches .rd-weapon-image')).toHaveAttribute('src','riot-weapon-warden-v2.webp');
 await expect(page.locator('#rd-matches .rd-art-missing')).toHaveCount(0);
});

test('shared motion is loaded on all main pages and animates Riot chart fills',async({page})=>{
 for(const path of ['index.html','training.html','progress.html','riot-integration.html']){
  await page.goto('/'+path,{waitUntil:'domcontentloaded'});
  await expect.poll(()=>page.evaluate(()=>window.__aimBarMotion===true)).toBe(true);
 }
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 await page.locator('#rd-trend').scrollIntoViewIfNeeded();
 await page.locator('#rd-trend-metric').selectOption('kd');
 await page.locator('#rd-trend').scrollIntoViewIfNeeded();
 const active=()=>page.locator('#rd-trend .rd-track > span').evaluateAll(xs=>xs.some(x=>x.getAnimations().some(a=>a.playState==='running'&&a.effect?.getKeyframes().some(k=>k.transform==='scaleX(0)'))));
 await expect.poll(active,{timeout:2000,intervals:[20,40,80]}).toBe(true);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.locator('#rd-trend-metric').selectOption('hs');
 await expect.poll(active).toBe(false);
});

test('all seven ranked maps have their own sharp local panoramic banner',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 for(const map of ['Abyss','Bind','Corrode','Haven','Lotus','Summit','Sunset']){
  await page.locator('#rd-map').selectOption(map);
  const card=page.locator('#rd-matches li').first(),banner=card.locator('.rd-map-banner');
  await expect(card).toContainText(map);
  await expect(banner).toHaveAttribute('src','riot-map-'+map.toLowerCase()+'-banner-v2.webp');
  await banner.scrollIntoViewIfNeeded();
  await expect.poll(()=>banner.evaluate(e=>e.complete&&e.naturalWidth===800&&e.naturalHeight===240)).toBe(true);
  const image=await banner.evaluate(async e=>{await e.decode();return {width:e.naturalWidth,height:e.naturalHeight,fit:getComputedStyle(e).objectFit}});
  expect(image).toEqual({width:800,height:240,fit:'cover'});
  await expect(card.locator('.rd-map-art .rd-sprite')).toHaveCount(0);
 }
});

test('all twenty-one main weapon filters use distinct transparent local artwork',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const weapons=await page.locator('#rd-weapon option').evaluateAll(xs=>xs.map(x=>x.value).filter(Boolean));
 expect(weapons.length).toBe(21);
 for(const weapon of weapons){
  await page.locator('#rd-weapon').selectOption(weapon);
  const card=page.locator('#rd-matches li').first(),image=card.locator('.rd-weapon-image');
  const file='riot-weapon-'+weapon.toLowerCase().replaceAll(' ','-')+'-v2.webp';
  await expect(image).toHaveAttribute('src',file);
  await expect(card.locator('.rd-equipment-label')).toContainText(weapon);
  await image.scrollIntoViewIfNeeded();
  await expect.poll(()=>image.evaluate(e=>e.complete&&e.naturalWidth===384&&e.naturalHeight===144)).toBe(true);
  const result=await image.evaluate(async e=>{await e.decode();const c=document.createElement('canvas');c.width=e.naturalWidth;c.height=e.naturalHeight;const x=c.getContext('2d');x.drawImage(e,0,0);return {w:c.width,h:c.height,alpha:x.getImageData(0,0,1,1).data[3],fit:getComputedStyle(e).objectFit}});
  expect(result).toEqual({w:384,h:144,alpha:0,fit:'contain'});
  await expect(page.locator('#rd-breakdown .rd-weapon-image')).toHaveAttribute('src',file);
 }
});

test('weapon showcase is integrated without a nested background card and stats stay readable',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 await page.locator('#rd-weapon').selectOption('Vandal');
 const card=page.locator('#rd-matches li').first();
 await expect(card.locator('.rd-equipment-label strong')).toHaveText('Vandal');
 await expect(card.locator('.rd-equipment')).toHaveCSS('background-image','none');
 await expect(card.locator('.rd-match-stat')).toHaveCount(5);
 await expect(page.locator('#rd-breakdown .rd-weapon-metrics>span')).toHaveCount(3);
 await expect(card.locator('.rd-weapon-image')).toHaveCSS('object-fit','contain');
 for(const width of [1440,390,320]){
  await page.setViewportSize({width,height:900});
  const fits=await card.evaluate(e=>{
   const r=e.getBoundingClientRect();return [...e.querySelectorAll('.rd-equipment,.rd-match-stat,.rd-weapon-art')].every(x=>{const b=x.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1;});
  });
  expect(fits).toBe(true);
 }
});


test('VALORANT profile overview uses the selected period, tabs and clears on unlink',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 await expect(profile).toBeVisible();
 await expect(profile.locator('.rd-profile-stats .rd-profile-stat').first()).toContainText('30');
 await expect(profile.locator('.rd-profile-sequence span')).toHaveCount(10);
 await expect(profile.locator('.rd-profile-accuracy')).toHaveCount(3);
 await page.locator('#rd-profile-period').selectOption('5');
 await expect(profile.locator('.rd-profile-stats .rd-profile-stat').first()).toContainText('5');
 await expect(page.locator('#rd-matches li')).toHaveCount(5);
 await profile.locator('.rd-profile-nav button').nth(1).click();
 await expect(profile.locator('.rd-profile-history li')).toHaveCount(5);
 await profile.locator('.rd-profile-nav button').nth(2).click();
 await expect(profile.locator('.rd-profile-group')).toHaveCount(5);
 await profile.locator('.rd-profile-group button').first().click();
 await expect(profile.locator('.rd-profile-history li')).toHaveCount(1);
 await page.locator('#rd-trend-metric').selectOption('acs');
 await expect(page.locator('#rd-trend-scale')).toContainText('ACS');
 await page.locator('#rd-unlink').click();
 await expect(profile).toBeHidden();
 await expect(profile.locator('.rd-profile-body')).toBeEmpty();
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 await expect(page.locator('#rd-profile-period')).toHaveValue('0');
 await expect(profile.locator('.rd-profile-stats .rd-profile-stat').first()).toContainText('30');
});


test('VALORANT profile progression uses all selected matches and categories can be sorted',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 await profile.locator('.rd-profile-nav button').nth(5).click();
 await expect(profile.locator('.rd-profile-graph-dot')).toHaveCount(30);
 await page.locator('#rd-profile-period').selectOption('10');
 await expect(profile.locator('.rd-profile-graph-dot')).toHaveCount(10);
 await profile.locator('.rd-profile-sort select').selectOption('hs');
 await profile.locator('.rd-profile-details summary').click();
 await expect(profile.locator('.rd-profile-value-list li')).toHaveCount(10);
 await expect(profile.locator('.rd-profile-value-list li').first()).toContainText('%');
 await profile.locator('.rd-profile-nav button').nth(2).click();
 await profile.locator('.rd-profile-sort select').selectOption('kd');
 await expect(profile.locator('.rd-profile-sort select')).toHaveValue('kd');
 const values=await profile.locator('.rd-ref-group-row td[data-metric="kd"] strong').evaluateAll(cells=>cells.map(c=>Number(c.textContent.replace(',','.'))));
 expect(values).toHaveLength(10);
 expect(values).toEqual([...values].sort((a,b)=>b-a));
});


test('VALORANT match details and AIM consistency reflect the selected fictional matches',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 await profile.locator('.rd-profile-nav button').nth(1).click();
 const match=profile.locator('.rd-profile-history > li').first();
 await match.locator('summary').click();
 await expect(match.locator('.rd-match-detail-grid .rd-profile-stat')).toHaveCount(6);
 await expect(match.locator('.rd-profile-accuracy')).toHaveCount(3);
 const score=await match.locator('.rd-score strong').textContent();
 const [won,lost]=score.split('–').map(Number);
 await expect(match.locator('.rd-match-detail-grid .rd-profile-stat').nth(0).locator('strong')).toHaveText(String(won+lost));
 await expect(match.locator('.rd-match-detail-grid .rd-profile-stat').nth(1).locator('strong')).toHaveText(String(won));
 await profile.locator('.rd-profile-nav button').nth(6).click();
 await expect(profile.locator('.rd-profile-comparison-row')).toHaveCount(5);
 await page.locator('#rd-profile-period').selectOption('5');
 await expect(profile.locator('.rd-profile-comparison-row').first().locator('.rd-profile-stat').first().locator('strong')).toHaveText('—');
 await expect(profile.locator('.rd-profile-comparison-row').first().locator('.rd-profile-stat').last().locator('strong')).toHaveText('—');
});

test('fictional scoreboard and editable AIM goals stay local and reset on unlink',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');await profile.locator('.rd-profile-nav button').nth(1).click();
 const match=profile.locator('.rd-profile-history > li').first();await match.locator('summary').click();
 await expect(match.locator('.rd-scoreboard tbody tr')).toHaveCount(10);await expect(match.locator('.rd-scoreboard-self')).toHaveCount(1);
 await profile.locator('.rd-profile-nav button').nth(6).click();
 await page.locator('#rd-goal-kd').fill('0');await page.locator('#rd-goal-hs').fill('0');await profile.locator('.rd-profile-goals button').click();
 await expect(profile.locator('.rd-profile-stats .rd-profile-stat').first().locator('strong')).toContainText('100');
 await page.locator('#rd-unlink').click();await page.locator('#rd-consent').check();await page.locator('#rd-link').click();await profile.locator('.rd-profile-nav button').nth(6).click();
 await expect(page.locator('#rd-goal-kd')).toHaveValue('1');await expect(page.locator('#rd-goal-hs')).toHaveValue('30');
});

test('advanced fictional statistics and round timeline follow the match selection',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 await profile.locator('.rd-profile-nav button').nth(7).click();
 await expect(profile.locator('.rd-advanced-stats .rd-profile-stat')).toHaveCount(8);
 await expect(profile.locator('.rd-advanced-stats .rd-profile-stat').first().locator('strong')).toContainText('%');
 await page.locator('#rd-profile-period').selectOption('5');
 await expect(profile.locator('.rd-advanced-stats .rd-profile-stat')).toHaveCount(8);
 await profile.locator('.rd-profile-nav button').nth(1).click();
 const match=profile.locator('.rd-profile-history > li').first();
 await match.locator('.rd-match-details > summary').click();
 await match.locator('.rd-round-timeline > summary').click();
 const score=await match.locator('.rd-score strong').textContent();
 const rounds=score.split('–').map(Number).reduce((a,b)=>a+b,0);
 await expect(match.locator('.rd-round-cell')).toHaveCount(rounds);
 await expect(match.locator('.rd-advanced-stats .rd-profile-stat')).toHaveCount(8);
});

test('rank history uses full synthetic act and shows an explicit empty act',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 await profile.locator('.rd-profile-nav button').nth(8).click();
 await expect(profile.locator('.rd-rank-row')).toHaveCount(30);
 await page.locator('#rd-profile-period').selectOption('5');
 await expect(profile.locator('.rd-rank-row')).toHaveCount(30);
 await page.locator('#rd-profile-act').selectOption('V26-5');
 await expect(profile.locator('.rd-rank-row')).toHaveCount(0);
 await expect(page.locator('#rd-matches li')).toHaveCount(0);
 await page.locator('#rd-profile-act').selectOption('V26-6');
 await expect(profile.locator('.rd-rank-row')).toHaveCount(30);
 await expect(page.locator('#rd-matches li')).toHaveCount(5);
 await page.locator('#rd-unlink').click();await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 await expect(page.locator('#rd-profile-act')).toHaveValue('V26-6');
});

test('weapon event statistics and experimental score follow the selected matches',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 await profile.locator('.rd-profile-nav button').nth(9).click();
 await expect(profile.locator('.rd-weapon-detail-row')).toHaveCount(21);
 await page.locator('#rd-profile-period').selectOption('5');
 expect(await profile.locator('.rd-weapon-detail-row').count()).toBeLessThan(21);
 await profile.locator('.rd-profile-nav button').nth(10).click();
 await expect(profile.locator('.rd-score-component')).toHaveCount(4);
 expect(Number(await profile.locator('.rd-score-total strong').textContent())).toBeLessThanOrEqual(1000);
 await page.locator('#rd-profile-act').selectOption('V26-5');
 await expect(profile.locator('.rd-score-total strong')).toHaveText('—');
});

test('fictional comparison and partial profile search respect simulated opt-in',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 await profile.locator('.rd-profile-nav button').last().click();
 await expect(profile.locator('#rd-compare-peer')).toHaveCount(0);
 await page.locator('#rd-public').check();
 await expect(profile.locator('.rd-profile-comparison-row')).toHaveCount(5);
 await profile.locator('#rd-compare-peer').selectOption('DemoBravo#AIM');
 await expect(profile.locator('.rd-profile-comparison-row').first()).toContainText('DemoBravo#AIM');
 await page.locator('#rd-query').fill('Demo');await page.locator('#rd-search').click();
 await expect(page.locator('#rd-profile-result .rd-search-result')).toHaveCount(3);
 await page.locator('#rd-public').uncheck();
 await expect(profile.locator('#rd-compare-peer')).toHaveCount(0);
 await expect(page.locator('#rd-profile-result .rd-search-result')).toHaveCount(0);
});

test('Interactive home and Riot controls remain stable while scrolling',async({page},testInfo)=>{
 await page.goto('/index.html#aim-challenge',{waitUntil:'domcontentloaded'});
 await expect(page.locator('html')).toHaveCSS('scroll-behavior','auto');
 const game=page.locator('#aim-challenge');
 await expect(game).toBeVisible();
 await game.locator('[data-ar11-start]').scrollIntoViewIfNeeded();
 await game.locator('[data-ar11-start]').click();
 await expect(game).toHaveAttribute('data-state','playing');
 await game.locator('[data-ar11-target]').click();
 await expect(game.locator('[data-ar11-hits]')).toHaveText('1');
 await game.locator('[data-ar11-pause]').click();
 await expect(game).toHaveAttribute('data-state','paused');
 await game.locator('[data-ar11-pause]').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 await page.screenshot({path:testInfo.outputPath('responsive-home.png'),animations:'disabled'});

 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('html')).toHaveCSS('scroll-behavior','auto');
 const consent=page.locator('#rd-consent');
 await consent.scrollIntoViewIfNeeded();
 await expect(page.locator('#riot-demo')).toHaveCSS('transform','none');
 await expect(page.locator('#rd-link')).toBeDisabled();
 await consent.check();
 await expect(consent).toBeChecked();
 await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 await expect(profile).toBeVisible();
 await expect(profile.locator('.rd-profile-stats .rd-profile-stat').first()).toContainText('30');
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
 await profile.locator('.rd-profile-nav').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 await page.screenshot({path:testInfo.outputPath('responsive-riot.png'),animations:'disabled'});
 await page.locator('#rd-unlink').click();
 await expect(profile).toBeHidden();
 await expect(consent).not.toBeChecked();
});

test('competitive overview has compact columns, filter-aware data and working recent-match links',async({page},testInfo)=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 await expect(profile.locator('.rd-overview-primary .rd-profile-stat')).toHaveCount(4);
 await expect(profile.locator('.rd-overview-scorepart')).toHaveCount(4);
 await expect(profile.locator('.rd-overview-agent-table tbody tr')).toHaveCount(3);
 await expect(profile.locator('.rd-overview-map')).toHaveCount(7);
 await expect(profile.locator('.rd-overview-match')).toHaveCount(20);
 const layout=profile.locator('.rd-overview-layout');
 const left=await layout.locator('.rd-overview-side').boundingBox(),right=await layout.locator('.rd-overview-main').boundingBox();
 expect(left.x).toBeLessThan(right.x);
 await page.locator('#rd-profile-period').selectOption('5');
 await expect(profile.locator('.rd-overview-match')).toHaveCount(5);
 await profile.locator('.rd-overview-match').first().click();
 await expect(profile.locator('.rd-profile-history > li').first().locator('.rd-match-details')).toHaveAttribute('open','');
 await profile.locator('.rd-profile-nav button').first().click();
 await page.locator('#rd-profile-act').selectOption('V26-5');
 await expect(profile.locator('.rd-overview-scorevalue')).toHaveCount(0);
 await profile.locator('.rd-profile-nav button').nth(10).click();
 await expect(profile.locator('.rd-score-total strong')).toHaveText('—');
 await profile.locator('.rd-profile-nav button').first().click();
 await expect(profile.locator('.rd-overview-match')).toHaveCount(0);
 await page.locator('#rd-profile-act').selectOption('V26-6');
 for(const width of [1440,1024,768,390,320]){
  await page.setViewportSize({width,height:900});
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
  const fits=await layout.evaluate(e=>{const r=e.getBoundingClientRect();return [...e.querySelectorAll('.rd-profile-panel,.rd-overview-match,.rd-overview-agent-table')].filter(x=>!x.closest('.rd-overview-table-scroll')).every(x=>{const b=x.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1;});});
  expect(fits).toBe(true);
  if(width===1440||width===390)await layout.screenshot({path:testInfo.outputPath('compact-overview-'+width+'.png'),animations:'disabled'});
 }
});

test('role and hit-zone summaries follow the same match filters',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 await expect(profile.locator('.rd-overview-role')).toHaveCount(4);
 await expect(profile.locator('.rd-hit-zone')).toHaveCount(3);
 await expect(profile.locator('.rd-overview-agent-label small')).toHaveCount(3);
 await page.locator('#rd-agent').selectOption('Hush');
 const groups=profile.locator('.rd-overview-role');
 await expect(groups.first().locator('.rd-role-heading small')).toContainText('1');
 for(const g of [1,2,3])await expect(groups.nth(g).locator('.rd-role-values strong').first()).toHaveText('—');
 await page.locator('#rd-profile-act').selectOption('V26-5');
 await expect(profile.locator('.rd-hit-rows strong')).toHaveText(['—','—','—']);
 await expect(groups.first().locator('.rd-role-values strong').first()).toHaveText('—');
});

test('rank and overview hide RR and leaderboard position when public Immortal or Radiant data is unavailable',async({page})=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 await expect(profile.locator('.rd-overview-rankgraph')).toHaveCount(0);
 await expect(profile.locator('.rd-overview-rankline')).not.toContainText(/\d+\s*RR/);
 await expect(profile.locator('.rd-overview-side')).not.toContainText(/\d+\s*RR/);
 await profile.locator('.rd-profile-nav button').nth(8).click();
 await expect(profile.locator('.rd-rank-row')).toHaveCount(30);
 await expect(profile.locator('.rd-rank-rating,.rd-rank-leaderboard-position,.rd-rank-rr-chart')).toHaveCount(0);
 await expect(profile.locator('.rd-rank-history')).not.toContainText(/\d+\s*RR/);
 await page.locator('#rd-profile-act').selectOption('V26-5');
 await expect(profile.locator('.rd-rank-row,.rd-rank-rr-chart')).toHaveCount(0);
 await page.locator('#rd-profile-act').selectOption('V26-6');
 await expect(profile.locator('.rd-rank-row')).toHaveCount(30);
 await expect(profile.locator('.rd-rank-rr-chart')).toHaveCount(0);
});

test('profile identity, panoramic map filters and date groups preserve the selected match identity',async({page},testInfo)=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 await expect(profile.locator('.rd-profile-identity')).toContainText('Demo#AIM');
 await expect(profile.locator('.rd-profile-avatar')).toHaveText('DA');
 await expect(profile.locator('.rd-overview-day')).toHaveCount(7);
 await expect(profile.locator('.rd-overview-day').first()).toHaveAttribute('data-date','2026-12-10');
 await expect(profile.locator('.rd-overview-day').first().locator('.rd-day-record')).toContainText('2');
 await expect(profile.locator('.rd-overview-map')).toHaveCount(7);
 const map=profile.locator('.rd-overview-map').first();
 await expect(map.locator('.rd-map-banner')).toHaveCSS('object-fit','cover');
 const mapName=await map.getAttribute('data-map');await map.click();
 await expect(page.locator('#rd-map')).toHaveValue(mapName);
 const history=profile.locator('.rd-profile-history > li');
 expect(await history.count()).toBeGreaterThan(0);
 for(const item of await history.all())await expect(item.locator('.rd-match-identity')).toContainText(mapName);
 await page.locator('#rd-map').selectOption('');
 await profile.locator('.rd-profile-nav button').first().click();
 await page.locator('#rd-profile-period').selectOption('5');
 await expect(profile.locator('.rd-overview-day')).toHaveCount(2);
 const match=profile.locator('.rd-overview-match').last(),id=await match.getAttribute('data-match-id');
 await match.click();
 const detail=profile.locator('.rd-profile-history > li[data-match-id="'+id+'"] .rd-match-details');
 await expect(detail).toHaveAttribute('open','');
 await expect(profile.locator('.rd-history-day')).toHaveCount(2);
 await profile.locator('.rd-profile-nav button').first().click();
 await page.locator('#rd-profile-period').selectOption('0');
 for(const width of [1440,390,320]){
  await page.setViewportSize({width,height:900});
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
  if(width!==320)await profile.screenshot({path:testInfo.outputPath('responsive-profile-'+width+'.png'),animations:'disabled'});
 }
});

test('performance inspector is keyboard accessible and weapon zones sort without losing observations',async({page},testInfo)=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 await profile.locator('.rd-profile-nav button').nth(5).click();
 const range=profile.locator('#rd-performance-point');
 await expect(range).toHaveValue('29');await expect(profile.locator('.rd-performance-rolling')).toHaveCount(1);
 await range.focus();await range.press('Home');await expect(range).toHaveValue('0');await expect(range).toHaveAttribute('aria-valuetext',/1\)/);
 await profile.locator('.rd-profile-sort select').selectOption('hs');
 await expect(profile.locator('.rd-performance-info')).toContainText('%');
 await page.locator('#rd-profile-period').selectOption('5');await expect(range).toHaveValue('4');
 await expect(profile.locator('.rd-profile-graph-dot')).toHaveCount(5);
 await profile.screenshot({path:testInfo.outputPath('responsive-performance-1440.png'),animations:'disabled'});
 await page.locator('#rd-profile-period').selectOption('0');await profile.locator('.rd-profile-nav button').nth(9).click();
 const sort=profile.locator('#rd-weapon-sort');await sort.selectOption('hs');await expect(sort).toHaveValue('hs');
 await expect(profile.locator('.rd-weapon-detail-row')).toHaveCount(21);
 await expect(profile.locator('.rd-weapon-zone')).toHaveCount(63);
 const values=await profile.locator('.rd-weapon-detail-row .rd-profile-group-values > div:nth-child(3) strong').allTextContents();
 const nums=values.map(v=>Number(v.replace('%','').replace(',','.')));
 for(let i=1;i<nums.length;i++)expect(nums[i-1]).toBeGreaterThanOrEqual(nums[i]);
 await page.setViewportSize({width:390,height:900});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
 await profile.screenshot({path:testInfo.outputPath('responsive-weapons-390.png'),animations:'disabled'});
 await page.locator('#rd-profile-act').selectOption('V26-5');await expect(profile.locator('.rd-weapon-detail-row')).toHaveCount(0);
});

test('scope filters and shareable URL preserve consent boundaries and keep unsupported scopes empty',async({page})=>{
 await page.goto('/riot-integration.html?utm_source=review&rd-platform=console&rd-view=matches#riot-demo',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#rd-workspace')).toBeHidden();
 await expect(page.locator('#rd-consent')).not.toBeChecked();
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile'),platform=profile.locator('#rd-profile-platform'),mode=profile.locator('#rd-profile-playlist');
 await expect(platform).toHaveValue('console');await expect(profile.locator('.rd-profile-nav button').nth(1)).toHaveAttribute('aria-pressed','true');
 await expect(profile.locator('.rd-scope-note')).toBeVisible();await expect(page.locator('#rd-matches li')).toHaveCount(0);
 await platform.selectOption('pc');await mode.selectOption('unrated');await expect(page.locator('#rd-matches li')).toHaveCount(0);
 await profile.locator('.rd-profile-nav button').nth(8).click();await expect(profile.locator('.rd-rank-row')).toHaveCount(0);
 await mode.selectOption('competitive');await expect(profile.locator('.rd-rank-row')).toHaveCount(30);
 await profile.locator('.rd-profile-nav button').first().click();await expect(profile.locator('.rd-scope-note')).toBeHidden();
 await expect(profile.locator('.rd-overview-day').first()).toHaveCSS('padding-top','0px');
 await expect(profile.locator('.rd-overview-day').first()).toHaveCSS('padding-bottom','0px');
 await page.locator('#rd-profile-period').selectOption('5');await page.locator('#rd-map').selectOption('Bind');
 const url=new URL(page.url());expect(url.searchParams.get('rd-period')).toBe('5');expect(url.searchParams.get('rd-map')).toBe('Bind');expect(url.searchParams.get('utm_source')).toBe('review');
 await page.reload({waitUntil:'domcontentloaded'});await expect(page.locator('#rd-workspace')).toBeHidden();await expect(page.locator('#rd-consent')).not.toBeChecked();
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();await expect(page.locator('#rd-profile-period')).toHaveValue('5');await expect(page.locator('#rd-map')).toHaveValue('Bind');
 await page.locator('#rd-public').check();await page.locator('#rd-aggregate').check();await page.locator('#rd-query').fill('DemoAlpha');await page.locator('#rd-search').click();
 expect(new URL(page.url()).searchParams.has('rd-public')).toBe(false);expect(page.url()).not.toContain('DemoAlpha');
 await page.locator('#rd-unlink').click();const cleared=new URL(page.url());expect(cleared.searchParams.get('utm_source')).toBe('review');expect([...cleared.searchParams.keys()].filter(k=>k.startsWith('rd-'))).toEqual([]);
});

test('profile tabs form one row above scope filters and remain reachable on narrow screens',async({page},testInfo)=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile'),nav=profile.locator('.rd-profile-nav'),tabs=nav.locator('button'),platform=profile.locator('#rd-profile-platform');
 await expect(tabs).toHaveCount(12);
 for(const width of [1440,1024,768,390,320]){
  await page.setViewportSize({width,height:900});
  const layout=await nav.evaluate(e=>{const r=e.getBoundingClientRect(),labels=[...e.querySelectorAll('button')],rects=labels.map(b=>b.getBoundingClientRect()),filter=document.querySelector('#rd-profile-platform').closest('label').getBoundingClientRect();return {singleRow:rects.every(b=>Math.abs(b.top-rects[0].top)<1),aboveFilters:r.bottom<=filter.top+1,overflow:e.scrollWidth-e.clientWidth,nowrap:getComputedStyle(e).flexWrap==='nowrap'}});
  expect(layout.singleRow).toBe(true);expect(layout.aboveFilters).toBe(true);expect(layout.nowrap).toBe(true);
  if(width===1440)expect(layout.overflow).toBeLessThanOrEqual(2);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
  if(width===1440||width===390)await profile.locator('.rd-profile-header').screenshot({path:testInfo.outputPath('responsive-profile-nav-'+width+'.png'),animations:'disabled'});
 }
 await tabs.last().click();await expect(tabs.last()).toHaveAttribute('aria-pressed','true');
 await tabs.first().click();await expect(tabs.first()).toHaveAttribute('aria-pressed','true');
 await expect(platform).toHaveValue('pc');
});

test('rank illustrations load locally in overview and history without exposing synthetic RR',async({page},testInfo)=>{
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile');
 const icons=profile.locator('.rd-rank-icon');await expect(icons).toHaveCount(3);
 await expect.poll(()=>icons.evaluateAll(images=>images.every(i=>i.complete&&i.naturalWidth>0&&i.alt===''&&new URL(i.src).origin===location.origin))).toBe(true);
 await profile.locator('.rd-overview-rankline').screenshot({path:testInfo.outputPath('responsive-rank-overview.png'),animations:'disabled'});
 await profile.locator('.rd-profile-nav button').nth(8).click();await expect(profile.locator('.rd-rank-history .rd-rank-icon')).toHaveCount(30);
 await expect.poll(()=>icons.evaluateAll(images=>images.every(i=>i.complete&&i.naturalWidth>0))).toBe(true);
 await expect(profile.locator('.rd-rank-rating,.rd-rank-rr-chart')).toHaveCount(0);
 await profile.locator('.rd-rank-summary').screenshot({path:testInfo.outputPath('responsive-rank-summary.png'),animations:'disabled'});
 await page.locator('#rd-profile-act').selectOption('V26-5');await expect(icons).toHaveCount(0);
});

test('reference-style agent map and weapon tables retain real fixture scope and responsive local scrolling',async({page},testInfo)=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/riot-integration.html',{waitUntil:'domcontentloaded'});
 await page.locator('#rd-consent').check();await page.locator('#rd-link').click();
 const profile=page.locator('.rd-profile'),tabs=profile.locator('.rd-profile-nav button');
 await expect(profile.locator('.rd-overview-match')).toHaveCount(20);
 for(const [index,kind,count] of [[2,'agent',30],[3,'map',7],[4,'weapon-events',21]]){
  await tabs.nth(index).click();const table=profile.locator('.rd-ref-table[data-kind="'+kind+'"]');
  await expect(table.locator('tbody tr')).toHaveCount(count);
  if(kind==='agent'){await expect(table.locator('td[data-metric="time"]').first()).toHaveText('—');await expect(table.locator('td[data-metric="dda"]').first()).toHaveText('—');}
  if(kind==='map'){await expect(table.locator('.rd-ref-top-agents')).toHaveCount(7);const total=await table.locator('td[data-metric="wins"],td[data-metric="losses"]').allTextContents();expect(total.reduce((a,b)=>a+Number(b),0)).toBe(30);}
  if(kind==='weapon-events'){await expect(profile.locator('.rd-ref-weapon-card')).toHaveCount(3);await profile.locator('[data-category="snipers"]').click();await expect(table.locator('tbody tr')).toHaveCount(3);await profile.locator('[data-category="all"]').click();await expect(table.locator('tbody tr')).toHaveCount(21);}
  for(const width of [1440,390,320]){await page.setViewportSize({width,height:900});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);if(width!==320)await profile.locator('.rd-profile-body').screenshot({path:testInfo.outputPath('responsive-reference-'+kind+'-'+width+'.png'),animations:'disabled'});}
  await page.setViewportSize({width:1440,height:900});
 }
 await tabs.nth(5).click();await expect(profile.locator('.rd-ref-table tbody tr')).toHaveCount(1);await expect(profile.locator('.rd-ref-table td[data-metric="count"]')).toHaveText('30');await expect(profile.locator('.rd-performance-chart')).toBeVisible();
 await page.locator('#rd-profile-act').selectOption('V26-5');await expect(profile.locator('.rd-ref-table tbody tr')).toHaveCount(0);await expect(profile.locator('.rd-performance-chart')).toHaveCount(0);
});
