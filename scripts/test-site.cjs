/* Test the built static site, with no external network or user-specific state. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const build = path.resolve(process.argv[2] || '_site');
const base = 'https://dorianbrennan.com';
const mime = { '.html':'text/html', '.css':'text/css', '.js':'application/javascript', '.xml':'application/xml', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.webp':'image/webp', '.woff2':'font/woff2', '.svg':'image/svg+xml', '.pdf':'application/pdf' };
const tests = [
 ['2026-12-30T23:59:59+11:00','',390,'light'],
 ['2026-12-31T00:00:00+11:00','new-year',1100,'light'],
 ['2027-01-01T23:59:59+11:00','new-year',850,'dark'],
 ['2027-01-02T00:00:00+11:00','',390,'light'],
 ['2027-01-11T23:59:59+11:00','',390,'dark'],
 ['2027-01-12T00:00:00+11:00','anniversary',1100,'light'],
 ['2027-01-12T23:59:59+11:00','anniversary',320,'dark'],
 ['2027-01-13T00:00:00+11:00','',620,'light'],
 ['2027-10-30T23:59:59+11:00','',390,'light'],
 ['2027-10-31T00:00:00+11:00','halloween',1100,'light'],
 ['2027-10-31T23:59:59+11:00','halloween',320,'dark'],
 ['2027-11-01T00:00:00+11:00','jacaranda',1100,'light'],
 ['2027-11-30T23:59:59+11:00','jacaranda',390,'dark'],
 ['2027-12-01T00:00:00+11:00','',850,'dark'],
 ['2028-01-01T10:00:00+11:00','new-year',390,'dark'],
 ['2028-02-12T10:00:00+11:00','valentine',390,'light'],
 ['2028-12-25T10:00:00+11:00','christmas',850,'dark'],
 ['2028-11-14T10:00:00+11:00','jacaranda',1100,'dark','reduce'],
 ['2029-01-12T10:00:00+11:00','anniversary',620,'light']
];
(async () => {
 const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE} : {});
 const create = async (options={}) => {
   const p = await browser.newPage(options);
   p.errors=[]; p.requests=[];
   p.on('pageerror', e => p.errors.push(e.message));
   await p.route('**/*', async r => {
     const u = new URL(r.request().url());
     if (u.origin !== base) return r.abort();
     let f = path.resolve(build, '.' + decodeURIComponent(u.pathname));
     if (!f.startsWith(build + path.sep) && f !== build) return r.abort();
     if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f=path.join(f,'index.html');
     p.requests.push(u.pathname);
     if (!fs.existsSync(f)) return r.fulfill({status:404,body:'Missing'});
     return r.fulfill({path:f, contentType:mime[path.extname(f).toLowerCase()] || 'application/octet-stream'});
   });
   return p;
 };
 try {
   for (const [date,kind,w,theme,motion] of tests) {
     const p=await create({viewport:{width:w,height:w===850?620:844},colorScheme:theme,reducedMotion:motion||'no-preference',timezoneId:'America/Los_Angeles'});
     await p.clock.setFixedTime(new Date(date));
     await p.addInitScript(t=>localStorage.setItem('theme',t),theme);
     await p.goto(base);
     const actual=await p.evaluate(()=>{
       const l=document.querySelector('.seasonal-layer'),c=document.querySelector('.seasonal-caption'),g=document.querySelector('.seasonal-ghost');
       return {kind:l?.classList[1]||c?.classList[1]||(g?'halloween':''),layer:l?getComputedStyle(l).display:null,overflow:document.documentElement.scrollWidth,caption:c?.textContent,ghost:!!g,portrait:document.querySelector('#profilePhoto')?.getBoundingClientRect().toJSON(),valentine:!!document.querySelector('.valentine-signature:not(template *)'),christmas:!!document.querySelector('#christmas-snow'),theme:document.documentElement.dataset.theme,ornaments:l?.children.length||0};
     });
     assert.equal(actual.overflow,w,date);assert.equal(actual.theme,theme);assert.equal(actual.kind,['valentine','christmas'].includes(kind)?'':kind,date);assert.equal(actual.valentine,kind==='valentine');assert.equal(actual.christmas,kind==='christmas');assert.ok(actual.portrait.width>0&&actual.portrait.right<=w);
     if(kind==='new-year'){assert.equal(actual.caption,'Happy New Year');assert.equal(actual.ornaments,4);}
     if(kind==='halloween')assert.ok(actual.ghost);
     if(kind==='jacaranda')assert.equal(actual.ornaments,14);
     if(kind==='anniversary')assert.equal(actual.caption,'Another year of writing');
     if(motion==='reduce')assert.equal(actual.layer,'none');
     assert.deepEqual(p.errors,[]);await p.close();
   }
   console.log('19 seasonal dates, responsive layouts and reduced-motion checks passed.');
   for(const theme of ['light','dark']){
     const p=await create({viewport:{width:390,height:844},colorScheme:theme,deviceScaleFactor:2});
     await p.goto(base+'/apps/');await p.locator('.app-entry').last().scrollIntoViewIfNeeded();
     await p.waitForFunction(()=>[...document.querySelectorAll('.app-screenshot .theme-image')].every(i=>i.complete&&i.naturalWidth>0));
     assert.equal(p.requests.filter(u=>u.includes('/assets/images/apps/') && u.includes(theme==='dark'?'light':'dark')).length,0,'Opposite theme should not download');
     const active=p.locator('.app-screenshot .theme-image').first();
     await active.click();assert.ok(await p.locator('#imageViewer').evaluate(e=>e.open));assert.match(await p.locator('#imageViewer img').getAttribute('src'),new RegExp(theme+'-landscape-1665'));
     await p.keyboard.press('Escape');await p.locator('#themeToggle').click();
     assert.match(await active.getAttribute('src'),new RegExp((theme==='dark'?'light':'dark')+'-landscape-1280'));
     assert.deepEqual(p.errors,[]);await p.close();
   }
   const p=await create({colorScheme:'light',viewport:{width:390,height:844}});
   await p.goto(base);await p.emulateMedia({colorScheme:'dark'});
   await p.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
   assert.equal(await p.evaluate(()=>localStorage.getItem('theme')),null);
   await p.emulateMedia({colorScheme:'light'});await p.waitForFunction(()=>document.documentElement.dataset.theme==='light');
   await p.locator('#themeToggle').click();assert.equal(await p.evaluate(()=>localStorage.getItem('theme')),'dark');
   await p.reload();assert.equal(await p.evaluate(()=>document.documentElement.dataset.theme),'dark');
   assert.deepEqual(p.errors,[]);await p.close();
   const q=await create({colorScheme:'dark'});
   await q.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Storage disabled','SecurityError')}}));
   await q.goto(base);assert.equal(await q.evaluate(()=>document.documentElement.dataset.theme),'dark');
   await q.locator('#themeToggle').click();assert.equal(await q.evaluate(()=>document.documentElement.dataset.theme),'light');assert.deepEqual(q.errors,[]);await q.close();
   const n=await create({javaScriptEnabled:false});await n.goto(base+'/apps/');assert.equal(await n.locator('.app-screenshot img:visible').count(),3);await n.close();
   for(const route of ['/stories/A-Winters-Ride/','/stories/Pantheon/']){
     const p=await create({viewport:{width:390,height:844}});await p.goto(base+route);
     const img=p.locator('.story-full-content img');assert.match(await img.getAttribute('srcset'),/400w/);
     await img.click();assert.match(await p.locator('#imageViewer img').getAttribute('src'),/assets\/images\/story\//);
     assert.deepEqual(p.errors,[]);await p.close();
   }
   const blog=await create({viewport:{width:390,height:844}});await blog.goto(base+'/blog/');const count=await blog.locator('.journal-post').count();
   await blog.locator('.journal-more-button').scrollIntoViewIfNeeded();await blog.waitForFunction(n=>document.querySelectorAll('.journal-post').length>n,count);assert.deepEqual(blog.errors,[]);await blog.close();
   const cv=await create({viewport:{width:1024,height:844}});await cv.goto(base+'/cv/');await cv.locator('.project-filter button').nth(1).click();assert.match(await cv.locator('#project-count').textContent(),/Showing 3 of 7/);await cv.locator('.project:not([hidden]) .project-hero').first().click();assert.ok(await cv.locator('.image-viewer').evaluate(e=>e.open));assert.deepEqual(cv.errors,[]);await cv.close();
   console.log('Theme switching, restricted storage, single-theme image loading, no-JS fallback, story zoom, blog pagination and CV gallery checks passed.');
   // Confirm both appearance controls remain aligned, even at the largest size.
   const sizes = {small:.9, default:1, large:1.15, 'extra-large':1.3};
   const readingRoutes = [['/','.editorial-intro'],['/blog/','.journal-content'],['/Gather/','.reading-copy'],['/stories/','.reading-copy'],['/stories/A-Winters-Ride/','.reading-copy'],['/apps/','.app-copy > p'],['/about/','.reading-copy'],['/cv/','.profile']];
   for (const w of [375,390,393,430,540,720,850,1100]) {
     const p=await create({viewport:{width:w,height:w>=720?620:844},hasTouch:true,colorScheme:'dark'});
     await p.goto(base);await p.evaluate(()=>document.fonts.ready);
     const measure=()=>p.evaluate(()=>{
       const button=document.querySelector('.text-size summary'), theme=document.querySelector('.theme-toggle'), name=document.querySelector('.site-name'), links=[...document.querySelectorAll('.site-nav li a')], nav=document.querySelector('.site-nav');
       const rect=e=>e.getBoundingClientRect().toJSON();
       return {button:rect(button),theme:rect(theme),name:rect(name),links:links.map(rect),nav:rect(nav),width:document.documentElement.scrollWidth};
     });
     const before=await measure();
     assert.equal(before.width,w,'header overflow at '+w);
     assert.ok(Math.abs(before.button.y-before.theme.y)<1,'controls not aligned at '+w);
     assert.ok(Math.abs(before.name.y-before.button.y)<1,'site name not aligned at '+w);
     for(const [i,r] of before.links.entries()) {
       assert.ok(Math.abs(r.y-before.button.y)<1,'link row changed at '+w);
       assert.ok(r.x >= (i?before.links[i-1].right:before.name.right)-.5,'overlapping nav items at '+w);
       assert.ok(r.right <= before.button.x+.5,'link overlaps control at '+w);
     }
     await p.locator('.text-size summary').click();
     const menu=await p.locator('.text-size-options').boundingBox();
     assert.ok(menu.x>=0 && menu.x+menu.width<=w,'menu offscreen at '+w);
     await p.locator('input[value="extra-large"]').check();
     await p.keyboard.press('Escape');assert.equal(await p.locator('.text-size').evaluate(e=>e.open),false);
     const after=await measure();assert.deepEqual(after,before,'header or page width changed at '+w);
     await p.reload();assert.equal(await p.evaluate(()=>document.documentElement.dataset.readingSize),'extra-large');
     await p.close();
   }
   const sizePage=await create({viewport:{width:390,height:844},hasTouch:true});
   for(const [route,selector] of readingRoutes) {
     await sizePage.goto(base+route);
     const size=()=>sizePage.locator(selector).first().evaluate(e=>parseFloat(getComputedStyle(e).fontSize));
     await sizePage.evaluate(()=>{localStorage.setItem('reading-size','default')});await sizePage.reload();
     const baseline=await size();
     await sizePage.locator('.text-size summary').click();
     for(const [key,factor] of Object.entries(sizes)){
       await sizePage.locator('input[value="'+key+'"]').check();
       assert.ok(Math.abs(await size()-baseline*factor)<.2,route+' '+key+' expected '+baseline*factor+' actual '+await size());
       assert.equal(await sizePage.evaluate(()=>document.documentElement.scrollWidth),390,route+' overflow '+key);
     }
     await sizePage.keyboard.press('Escape');await sizePage.locator('.theme-toggle').click();
     assert.equal(await sizePage.evaluate(()=>document.documentElement.dataset.readingSize),'extra-large');
     assert.deepEqual(sizePage.errors,[]);
   }
   await sizePage.close();
   console.log('Reading sizes, persistence, theme independence, one-row header, and all eight page types passed.');
   // The journal and the permanent article must not enlarge decorative app icons.
   for (const w of [375,390,430,720,1100]) {
     const p=await create({viewport:{width:w,height:844},hasTouch:true,colorScheme:'dark'});
     for (const route of ['/blog/','/gather-and-roam/']) {
       await p.goto(base+route);
       for(const size of ['small','default','large','extra-large']) {
         await p.evaluate(size=>document.documentElement.dataset.readingSize=size,size);
         const result=await p.evaluate(()=>{
           const titles=[...document.querySelectorAll('.duo-app-title')];
           const reading=titles[0]?.closest('.reading-copy');
           const r=reading?.getBoundingClientRect();
           return {
             titles:titles.map(el=>{const box=el.getBoundingClientRect(),im=el.querySelector('img'),icon=im.getBoundingClientRect(),textRange=document.createRange();textRange.selectNodeContents(el.lastChild);const label=textRange.getBoundingClientRect();return {width:icon.width,height:icon.height,inside:icon.left>=box.left-.5&&icon.right<=box.right+.5&&label.left>=icon.right&&label.right<=box.right+.5,zoom:im.hasAttribute('data-image-zoom')}}),
             photos:[...reading.querySelectorAll('.duo-shots img')].map(im=>{const box=im.getBoundingClientRect(),f=im.closest('figure').getBoundingClientRect();return {inside: box.left>=f.left-.5&&box.right<=f.right+.5&&box.left>=r.left-.5&&box.right<=r.right+.5,zoom:im.hasAttribute('data-image-zoom')}}),
             width:document.documentElement.scrollWidth
           };
         });
         assert.equal(result.titles.length,2,route);
         for(const icon of result.titles){assert.equal(icon.width,42,route+' '+w+' icon width');assert.equal(icon.height,42);assert.ok(icon.inside,route+' '+w+' icon or label clipped');assert.equal(icon.zoom,false);}
         assert.equal(result.photos.length,6);
         assert.ok(result.photos.every(photo=>photo.inside&&photo.zoom),route+' '+w+' gallery');
         assert.equal(result.width,w,route+' '+w+' page overflow');
       }
       await p.locator('.duo-shots img').first().click();assert.ok(await p.locator('#imageViewer').evaluate(e=>e.open));await p.keyboard.press('Escape');
     }
     assert.deepEqual(p.errors,[]);await p.close();
   }
   console.log('Gather and Roam journal/permalink icon geometry, labels and six image previews passed at five widths and four text sizes.');
   const fallback=await create({javaScriptEnabled:false,viewport:{width:390,height:844}});
   await fallback.goto(base+'/cv/');
   const nth=fallback.locator('a[href="images/fullscreen/nth-image2-2560.jpg"]');
   assert.equal(await nth.count(),1);
   const [download]=await Promise.all([fallback.waitForNavigation(),nth.click()]);
   assert.equal(download.status(),200);
   assert.match(download.url(),/nth-image2-2560\.jpg$/);
   await fallback.close();
   console.log('Optimised NTH full-screen image also works without JavaScript.');



 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
