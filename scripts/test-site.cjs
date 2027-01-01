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
 ['2026-12-31T08:00:00+11:00','new-year',320,'light'],
 ['2026-12-31T08:00:00+11:00','new-year',375,'dark','reduce'],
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
   p.on('console', m => { if(m.type() === 'error' && /Content Security Policy|violates the following/i.test(m.text())) p.errors.push(m.text()); });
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
   const protectedPage = await create();
   await protectedPage.goto(base);
   const inlineBlocked = await protectedPage.evaluate(() => {
     const script = document.createElement('script');
     script.textContent = 'window.__unapprovedInlineScript = true';
     document.head.append(script);
     return window.__unapprovedInlineScript !== true;
   });
   assert.equal(inlineBlocked, true, 'CSP blocks an unapproved inline script');
   assert.ok(protectedPage.errors.some(e => /Content Security Policy|violates the following/i.test(e)), 'Browser reported CSP enforcement');
   await protectedPage.close();
   console.log('Browser security policy blocked an unauthorised inline script.');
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
     // Separate the writing entries without a redundant rule below the final entry.
     const writingBorders = await p.locator('.selected-writing > .writing-group').evaluateAll(groups => groups.map(group => getComputedStyle(group).borderBottomWidth));
     assert.ok(writingBorders.length > 0, 'Homepage writing entries exist');
     assert.deepEqual(writingBorders, writingBorders.map((_, i) => i === writingBorders.length - 1 ? '0px' : '1px'), 'Only intermediate writing entries have a divider');
     if(kind==='new-year'){
       assert.equal(actual.caption,'Happy New Year');assert.equal(actual.ornaments,4);
       await p.evaluate(()=>document.fonts.ready);
       const greeting=await p.evaluate(()=>{
         const c=document.querySelector('.seasonal-caption.new-year'), label=c.querySelector('.seasonal-label'), icons=[...c.querySelectorAll('svg')];
         const r=c.getBoundingClientRect(), parent=c.parentElement.getBoundingClientRect(), l=label.getBoundingClientRect();
         return {icons:icons.length,order:icons.map(i=>i.getBoundingClientRect().left),label:l.left,width:l.width,inside:r.left>=parent.left-1&&r.right<=parent.right+1,colour:getComputedStyle(c).color,expected:(()=>{const probe=document.createElement('span');probe.style.color='var(--accent)';document.body.append(probe);const colour=getComputedStyle(probe).color;probe.remove();return colour;})()};
       });
       assert.equal(greeting.icons,2);
       assert.ok(greeting.order[0]<greeting.label&&greeting.order[1]>greeting.label+greeting.width);
       assert.ok(greeting.inside, 'New Year greeting fits portrait column');
       assert.equal(greeting.colour,greeting.expected);
     }
     if(kind==='halloween')assert.ok(actual.ghost);
     if(kind==='jacaranda')assert.equal(actual.ornaments,14);
     if(kind==='anniversary')assert.equal(actual.caption,'Another year of writing');
     if(motion==='reduce')assert.equal(actual.layer,'none');
     assert.deepEqual(p.errors,[]);await p.close();
   }
   console.log('21 seasonal dates, responsive layouts and reduced-motion checks passed.');
   // Valentine's two heart-shaped ripples, compact label and annual Sydney boundaries.
   for (const [date, active, w, theme, motion] of [
     ['2027-02-10T23:59:59+11:00',false,390,'light','no-preference'],
     ['2027-02-11T00:00:00+11:00',true,375,'light','no-preference'],
     ['2027-02-12T12:00:00+11:00',true,390,'dark','no-preference'],
     ['2027-02-14T23:59:59+11:00',true,850,'dark','no-preference'],
     ['2027-02-15T00:00:00+11:00',false,390,'dark','no-preference'],
     ['2028-02-12T10:00:00+11:00',true,320,'light','reduce'],
     ['2028-02-12T10:00:00+11:00',true,1100,'dark','reduce']
   ]) {
     const p=await create({viewport:{width:w,height:844},colorScheme:theme,reducedMotion:motion,timezoneId:'America/Los_Angeles'});
     await p.clock.setFixedTime(new Date(date));
     await p.addInitScript(t=>localStorage.setItem('theme',t),theme);
     await p.goto(base);
     await p.evaluate(()=>document.fonts.ready);
     const state=await p.evaluate(()=>{
       const v=document.querySelector('.valentine-portrait .valentine-signature');
       if(!v)return null;
       const text=v.querySelector('.valentine-label'), rect=text.getBoundingClientRect(),
         parent=v.parentElement.getBoundingClientRect(), style=getComputedStyle(text);
       return {hearts:v.querySelectorAll('.valentine-heart').length,
         ripples:[...v.querySelectorAll('.valentine-ripple')].map(r=>({fill:r.getAttribute('fill'),stroke:r.getAttribute('stroke'),samePath:r.querySelector('path').getAttribute('d')===r.parentElement.querySelector('svg:not(.valentine-ripple) path').getAttribute('d')})),
         label:text.textContent,nowrap:style.whiteSpace,lines:rect.height/parseFloat(style.lineHeight),
         fits:v.getBoundingClientRect().width<=parent.width+1,
         animations:v.getAnimations({subtree:true}).map(a=>a.animationName),overflow:document.documentElement.scrollWidth};
     });
     assert.equal(!!state,active,date);
     if (active) {
       assert.equal(state.hearts,2);assert.equal(state.ripples.length,2);
       for(const r of state.ripples)assert.deepEqual(r,{fill:'none',stroke:'currentColor',samePath:true});
       assert.equal(state.label,'Lexy loves Spidey');assert.equal(state.nowrap,'nowrap');
       assert.ok(state.lines<=1.05,'signature must stay one line: '+date);
       assert.ok(state.fits,'signature fits within portrait panel: '+date);assert.equal(state.overflow,w);
       if(motion==='reduce')assert.equal(state.animations.length,0);
       else assert.deepEqual(state.animations.sort(),['valentine-beat','valentine-beat','valentine-ripple','valentine-ripple']);
     }
     assert.deepEqual(p.errors,[]);await p.close();
   }
   console.log('7 Valentine date, one-line, shaped ripple and reduced-motion checks passed.');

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
   const cv=await create({viewport:{width:1024,height:844}});await cv.goto(base+'/cv/');const totalCV=await cv.locator('.project').count(), wellnessCV=await cv.locator('.project[data-project-types~="wellness"]').count();await cv.locator('.project-filter button[data-filter="wellness"]').click();assert.equal(await cv.locator('#project-count').textContent(),'Showing '+wellnessCV+' of '+totalCV+' projects');await cv.locator('.project:not([hidden]) .project-hero').first().click();assert.ok(await cv.locator('.image-viewer').evaluate(e=>e.open));assert.deepEqual(cv.errors,[]);await cv.close();
   console.log('Theme switching, restricted storage, single-theme image loading, no-JS fallback, story zoom, blog pagination and CV gallery checks passed.');
   // The text-only archive must not initialise or download an image viewer.
   const archive=await create({viewport:{width:390,height:844},colorScheme:'light'});
   await archive.goto(base+'/blog/archive/');
   assert.equal(await archive.locator('#imageViewer').count(),0);
   assert.ok(!archive.requests.some(u=>u.includes('/assets/js/image-viewer.js')||u.includes('/assets/css/image-viewer.css')));
   await archive.locator('#themeToggle').click();
   assert.equal(await archive.evaluate(()=>document.documentElement.dataset.theme),'dark');
   await archive.locator('.text-size summary').click();
   await archive.locator('input[value="large"]').check();
   assert.equal(await archive.evaluate(()=>document.documentElement.dataset.readingSize),'large');
   assert.deepEqual(archive.errors,[]);await archive.close();
   console.log('Text-only archive skips viewer assets while preserving appearance controls.');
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
   // CV: role-first hierarchy, project navigation, filtering, appearance, images and future growth.
   const expectedIds=['toowoomba','port-macquarie','blayney','glenaeon','the-grove','moxy','one-circular-quay','hurlstone','coffs-harbour','virtual-court-study'];
   for (const [w,h,touch] of [[320,740,true],[390,844,true],[620,850,true],[850,620,true],[1024,768,false],[1440,900,false]]) {
     for (const theme of ['light','dark']) {
       const page=await create({viewport:{width:w,height:h},hasTouch:touch,colorScheme:theme});
       await page.goto(base+'/cv/');
       await page.evaluate(()=>document.fonts.ready);
       // All baseline articles, no project needs to be opened to expose its role or gallery.
       const ids=await page.locator('.project').evaluateAll(els=>els.map(e=>e.id));
       assert.ok(expectedIds.every(id=>ids.includes(id)));assert.equal(new Set(ids).size,ids.length);
       const total=ids.length;
       assert.equal(await page.locator('.project-my-role:visible').count(),total);
       assert.equal(await page.locator('#toowoomba .role-responsibilities li').count(),5);
       assert.ok((await page.locator('#toowoomba .role-responsibilities li').first().textContent()).includes('team of three architects'));
       assert.equal(await page.locator('#toowoomba .project-appointment').textContent(),'Associate – Health Architect · 2024–present');
       assert.equal(await page.locator('#toowoomba .project-role').textContent(),'Shell and Core Architectural Lead');
       assert.equal(await page.locator('.project-appointment').count(),8);
       assert.equal(await page.locator('#blayney .project-appointment').textContent(),'Associate Architect · 2023–2024');
       assert.equal(await page.locator('#port-macquarie .project-appointment').textContent(),'Associate Architect · 2022–2024');
       assert.ok(await page.locator('#toowoomba .project-heading').evaluate(e=>parseFloat(getComputedStyle(e.querySelector('.project-appointment')).fontSize)>parseFloat(getComputedStyle(e.querySelector('.project-role')).fontSize)));

       assert.equal(await page.locator('.role-responsibilities').count(),9);
       assert.equal(await page.locator('#moxy .role-responsibilities li').count(),4);
       assert.equal(await page.locator('#one-circular-quay .project-appointment').textContent(),'Associate · 2016–2017');
       assert.equal(await page.locator('#one-circular-quay .role-responsibilities li').count(),3);
       assert.ok((await page.locator('#one-circular-quay .project-my-role').textContent()).includes('60-storey residential tower'));
       assert.equal(await page.locator('#one-circular-quay').getAttribute('data-project-types'),'residential');
       assert.equal(await page.locator('#one-circular-quay .project-gallery img').count(),4);
       assert.ok(await page.locator('#one-circular-quay .ocq-detail figure').evaluate(e=>e.getBoundingClientRect().width<=32*parseFloat(getComputedStyle(document.documentElement).fontSize)+1));
       assert.equal(await page.locator('#one-circular-quay .ocq-detail a').getAttribute('href'),'../assets/images/projects/ocq-facade-details.png');
       assert.equal(await page.locator('#one-circular-quay .project-hero').getAttribute('href'),'../assets/images/projects/ocq-harbour-sunset.jpg');
       assert.equal(await page.locator('.project-filter button[data-filter="residential"]').textContent(),'Residential');
       assert.equal(await page.locator('#coffs-harbour .project-appointment').textContent(),'Architectural Technician · 2011–2013');
       assert.equal(await page.locator('#coffs-harbour .role-responsibilities li').count(),4);
       assert.ok((await page.locator('#coffs-harbour .project-my-role').textContent()).includes('one of the first projects I worked on continuously'));
       assert.equal(await page.locator('#hurlstone .project-appointment').textContent(),'Associate · 2021–2022');
       assert.equal(await page.locator('#hurlstone .role-responsibilities li').count(),4);
       assert.ok((await page.locator('#hurlstone .project-my-role').textContent()).includes('minimise cut and fill'));
       assert.equal(await page.locator('#the-grove .project-appointment').textContent(),'Senior Architectural Technician · 2013–2016');
       assert.equal(await page.locator('#the-grove .role-responsibilities li').count(),4);
       assert.ok((await page.locator('#the-grove .project-my-role').textContent()).includes('structure had already topped out'));
       assert.ok((await page.locator('#the-grove .project-my-role').textContent()).includes('additional typical floor'));
       assert.equal(await page.locator('#glenaeon .project-appointment').textContent(),'Associate · 2017–2021');
       assert.equal(await page.locator('#glenaeon .project-awards h4').textContent(),'Awards');
       assert.ok((await page.locator('#glenaeon .project-awards p').textContent()).includes('2024 National Retirement Living Awards · Winner, Best Redevelopment (Large Operator, >500 ILU)'));
       assert.ok((await page.locator('#glenaeon .project-overview').textContent()).includes('delivered 55 apartments'));
       assert.ok(await page.locator('#glenaeon .project-awards h4').evaluate(e=>getComputedStyle(e).color===getComputedStyle(e.closest('.project').querySelector('.project-overview h4')).color));
       assert.equal(await page.locator('#glenaeon .role-responsibilities li').count(),4);
       assert.ok((await page.locator('#glenaeon .project-my-role').textContent()).includes('steel-framed metal roof be replaced with a concrete roof'));
       assert.ok(!(await page.locator('#glenaeon .project-my-role').textContent()).includes('technical submissions'));
       assert.equal(await page.locator('#moxy .project-role').textContent(),'Project Architect · 2024');
       assert.ok((await page.locator('#moxy .project-my-role').textContent()).includes('top-down construction methodology'));
       assert.ok(await page.locator('.role-responsibilities li + li').evaluateAll(els=>els.every(e=>Math.abs(parseFloat(getComputedStyle(e).marginTop)/parseFloat(getComputedStyle(document.documentElement).fontSize)-.12)<.01)));
       assert.equal(await page.locator('#blayney .role-responsibilities li').count(),5);
       assert.ok((await page.locator('#blayney .project-my-role').textContent()).includes('secure, private landscaped courtyard'));
       assert.equal(await page.locator('#port-macquarie .role-responsibilities li').count(),4);
       assert.ok((await page.locator('#port-macquarie .project-my-role').textContent()).includes('existing drawings often differed'));
       assert.ok((await page.locator('#toowoomba .project-my-role').textContent()).includes('Hospital Rescue Plan'));
       assert.ok((await page.locator('#toowoomba .project-my-role').textContent()).includes('structural, services and façade'));
       assert.ok(!(await page.locator('#toowoomba .project-overview').textContent()).includes('tertiary'));

       assert.equal(await page.locator('.project-overview:visible').count(),total);
       const gfas={'toowoomba':'80,000 m²','port-macquarie':'3,500 m²','blayney':'3,000 m²','moxy':'9,500 m²','glenaeon':'9,100 m²','the-grove':'22,800 m²','coffs-harbour':'9,100 m²','hurlstone':'17,400 m²','one-circular-quay':'38,000 m²'};
       assert.equal(await page.locator('.project-gfa:visible').count(),Object.keys(gfas).length);
       for(const [id,value] of Object.entries(gfas)){
         const gfa=page.locator('#'+id+' .project-gfa');
         assert.equal(await gfa.locator('h4').textContent(),'GFA');
         assert.equal(await gfa.locator('p').textContent(),value);
         assert.ok(await gfa.evaluate(e=>{const overview=getComputedStyle(e.previousElementSibling.querySelector('h4'));return [e,e.nextElementSibling].every(el=>{const h=getComputedStyle(el.querySelector('h4'));return h.color===overview.color&&parseFloat(h.fontSize)<parseFloat(overview.fontSize);});}),'Blue secondary metadata headings match overview accent');
         assert.ok(await gfa.evaluate(e=>{const rem=parseFloat(getComputedStyle(document.documentElement).fontSize);return parseFloat(getComputedStyle(e.querySelector('h4')).marginBottom)/rem<.2&&parseFloat(getComputedStyle(e.nextElementSibling.querySelector('h4')).marginBottom)/rem<.2&&parseFloat(getComputedStyle(e.nextElementSibling).marginTop)/rem<.45;}),'Compact GFA and location spacing');
         assert.ok(await gfa.evaluate(e=>e.previousElementSibling.matches('.project-overview')&&e.nextElementSibling.matches('.project-location')&&e.getBoundingClientRect().bottom<=e.nextElementSibling.getBoundingClientRect().top));
       }
       assert.equal(await page.locator('.project .project-hero:visible').count(),total);
       assert.ok(await page.locator('.project-gallery img').count()>=45);
       assert.equal(await page.locator('.gallery-heading h4:visible').count(),total);
       assert.equal(await page.locator('.gallery-heading p').count(),0);
       assert.ok(await page.locator('.project').evaluateAll(els=>els.every(e=>getComputedStyle(e.querySelector('.gallery-heading h4')).color===getComputedStyle(e.querySelector('.project-my-role h4')).color)),'Gallery headings match role headings');
       assert.ok(await page.locator('.project-gallery figcaption').evaluateAll(els=>els.every(e=>getComputedStyle(e).textAlign==='center')),'All image captions centred');
       assert.ok(await page.locator('#virtual-court-study .project-cover figure').evaluate(e=>{const img=e.querySelector('img').getBoundingClientRect(),cap=e.querySelector('figcaption').getBoundingClientRect();return Math.abs((img.left+img.right)-(cap.left+cap.right))<2;}),'Virtual court caption aligns with its constrained image');
       assert.equal(await page.getByText('Tap an image to enlarge',{exact:true}).count(),0);
       assert.ok(ids.indexOf('coffs-harbour')<ids.indexOf('virtual-court-study'));
       assert.ok(await page.locator('#coffs-harbour .project-gallery img').count()>=7);
       assert.equal(await page.locator('#coffs-harbour .project-hero').getAttribute('href'),'../assets/images/projects/coffs-harbour-DSC1603a.jpeg');
       assert.ok(await page.locator('#coffs-harbour .project-section').evaluate(e=>getComputedStyle(e).gridColumnStart==='1'&&getComputedStyle(e).gridColumnEnd==='-1'));
       assert.ok(await page.locator('#the-grove .project-gallery img').count()>=7);
       assert.equal(await page.locator('#the-grove .project-hero').getAttribute('href'),'../assets/images/projects/MLF_2017_PTW_St_Basils_00529.jpg');
       assert.equal(await page.locator('#the-grove .project-gallery img').evaluateAll(els=>els.filter(e=>e.alt==='Interior of The Grove chapel').length),1);
       assert.equal(await page.locator('#the-grove .project-gallery img').evaluateAll(els=>els.filter(e=>e.alt==='Architectural elevation').length),1);
       assert.equal(await page.locator('#the-grove img[alt="Window-side seating with ocean views"]').count(),1);
       assert.ok(await page.locator('#the-grove .project-gallery').evaluate(e=>getComputedStyle(e.querySelector('.project-cover')).gridColumnStart==='1'&&getComputedStyle(e.querySelector('.project-cover')).gridColumnEnd==='-1'));
       assert.equal(await page.locator('#virtual-court-study .project-hero img').getAttribute('src'),'images/virtual-court-figure-12.jpg');
       assert.equal(await page.locator('#virtual-court-study .project-publication a').count(),1);
       assert.equal(await page.locator('#virtual-court-study .project-publication a').getAttribute('href'),'https://courtofthefuture.org/wp-content/uploads/2019/10/Virtual-Court-Study-Pilot.pdf');
       assert.ok(await page.locator('.project').evaluateAll(els=>els.every(e=>getComputedStyle(e.querySelector('.project-my-role h4')).color===getComputedStyle(e.querySelector('.project-overview h4')).color)));
       assert.ok(await page.locator('.project-location p:visible').count()>=7);
       assert.equal(await page.locator('.project-location a').count(),0);
       assert.equal(await page.locator('#professional-profile p.profile:visible').count(),3);
       const portrait=page.locator('.profile-portrait img');
       await portrait.evaluate(e=>e.decode());
       assert.ok((await portrait.evaluate(e=>e.currentSrc)).endsWith('/portrait-'+theme+'.jpg'));
       const portraitLayout=await page.evaluate(()=>{
         const r=e=>e.getBoundingClientRect();
         const copy=r(document.querySelector('.profile-content > div')),img=r(document.querySelector('.profile-portrait img'));
         return {right:img.left>=copy.right-1,below:img.top>=copy.bottom-1,fits:img.right<=innerWidth&&img.width>100&&img.height>90};
       });
       assert.ok(portraitLayout.fits && (w>=540?portraitLayout.right:portraitLayout.below),'CV portrait placement');
       await page.locator('.theme-toggle').click();
       await portrait.evaluate(e=>e.decode());
       assert.ok((await portrait.evaluate(e=>e.currentSrc)).endsWith('/portrait-'+(theme==='dark'?'light':'dark')+'.jpg'));
       await page.locator('.theme-toggle').click();
       await portrait.evaluate(e=>e.decode());

       assert.equal(await page.locator('.archive-sidebar a[href="#professional-profile"]').count(),1);
       assert.equal(await page.locator('.profile-jump').isVisible(),w>=840);
       if(w>=840)assert.ok(await page.evaluate(()=>document.querySelector('.profile-jump').getBoundingClientRect().bottom<=document.querySelector('.directory-title').getBoundingClientRect().top));

       assert.ok(await page.evaluate(()=>document.querySelector('#professional-profile').getBoundingClientRect().bottom<=document.querySelector('#projects').getBoundingClientRect().top+.5));
       // Preserve modest breathing room on narrow and wide screens.
       const spacing=await page.evaluate(()=>{
         const px=(el,name)=>parseFloat(getComputedStyle(el)[name]);
         const root=px(document.documentElement,'fontSize');
         return { heading:px(document.querySelector('#professional-profile-heading'),'fontSize')/root,
           profileBottom:px(document.querySelector('#professional-profile'),'paddingBottom')/root,
           projectTop:px(document.querySelector('#projects .project-index'),'paddingTop')/root,
           firstBottom:px(document.querySelector('.project'),'paddingBottom')/root,
           nextTop:px(document.querySelectorAll('.project')[1],'paddingTop')/root };
       });
       assert.ok(spacing.heading>=1.49 && spacing.heading<=1.51,'CV section heading scale');
       assert.ok(spacing.profileBottom>=(w<840?1.94:2.34) && spacing.projectTop>=(w<840?.94:1.14),'CV profile separation');
       assert.ok(spacing.firstBottom>=(w<840?2.19:2.89) && spacing.nextTop>=(w<840?1.59:1.89),'CV project separation');
       assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'),'noindex, nofollow');
       assert.equal(await page.locator('.portfolio-download').getAttribute('download'),'Dorian Brennan - Architecture Portfolio.pdf');
       for (const key of ['small','default','large','extra-large']) {
         await page.evaluate(k=>document.documentElement.dataset.readingSize=k,key);
         const a=await page.evaluate(()=>{
           const r=e=>e.getBoundingClientRect();
           const size=e=>parseFloat(getComputedStyle(e).fontSize);
           const roles=[...document.querySelectorAll('.project')].map(el=>{
             const heading=el.querySelector('.project-heading'),role=el.querySelector('.project-my-role'),gallery=el.querySelector('.project-gallery'),context=el.querySelector('.project-context');
             return {roleFirst:r(heading).bottom<=r(role).top+.5 && r(role).bottom<=r(gallery).top+.5, roleEmphasis:size(role.querySelector('p'))===size(context.querySelector('p'))&&getComputedStyle(role.querySelector('p')).color!==getComputedStyle(context.querySelector('p')).color, card:getComputedStyle(role).borderRadius==='12px'&&getComputedStyle(role).borderLeftWidth==='1px'&&getComputedStyle(role).backgroundColor!==getComputedStyle(document.body).backgroundColor, width:r(role).width, text:role.textContent.trim().length, within:r(role).right<=innerWidth+.5&&r(gallery).right<=innerWidth+.5};
           });
           const controls=[document.querySelector('.text-size summary'),document.querySelector('.theme-toggle')].map(r);
           const cover=document.querySelector('#moxy .project-hero img');
           const profileHeading=document.querySelector('#professional-profile-heading'),projectHeading=document.querySelector('#projects-heading'),profileText=document.querySelector('#professional-profile .profile'),roleText=document.querySelector('.project-my-role p');
           const lead=profileText.querySelector('.profile-lead'),filter=document.querySelector('.project-filter button[aria-pressed=false]'),selectedFilter=document.querySelector('.project-filter button[aria-pressed=true]');
           return {typography:size(projectHeading)>size(profileHeading)&&size(projectHeading)>size(document.querySelector('.project-title'))&&getComputedStyle(projectHeading).fontWeight==='700'&&[document.querySelector('#experience-heading'),document.querySelector('#credentials-heading')].every(e=>size(e)>size(profileHeading)&&getComputedStyle(e).fontWeight===getComputedStyle(profileHeading).fontWeight)&&size(lead)>size(profileText)&&size(lead)<size(profileHeading)&&getComputedStyle(lead).display==='block'&&getComputedStyle(lead).fontWeight==='650'&&getComputedStyle(lead).color===getComputedStyle(roleText).color&&getComputedStyle(profileText).color!==getComputedStyle(lead).color&&size(filter)<size(profileText)&&getComputedStyle(filter).fontWeight==='500'&&getComputedStyle(selectedFilter).fontWeight==='650'&&size(profileText)===size(roleText)&&getComputedStyle(profileText).fontWeight==='400'&&getComputedStyle(roleText).fontWeight==='400'&&getComputedStyle(document.querySelector('.project-role')).fontWeight==='650'&&getComputedStyle(document.querySelector('.project-title')).fontWeight==='700',overflow:document.documentElement.scrollWidth, roles, sameRow:Math.abs(controls[0].y-controls[1].y)<1, fit:getComputedStyle(cover).objectFit, index:document.querySelector('#archive-index').hidden};
         });
         assert.equal(a.overflow,w,'CV horizontal overflow at '+w+' '+theme+' '+key);
         assert.ok(a.sameRow,'CV appearance controls not aligned at '+w);
         assert.ok(a.typography,'Professional profile typography differs at '+w+' '+key);
         assert.equal(a.fit,'contain','Moxy tower cropping');
         assert.ok(a.roles.every(r=>r.roleFirst&&r.roleEmphasis&&r.card&&r.within&&r.width>120&&r.text>100),JSON.stringify({w,theme,key,roles:a.roles}));
         assert.equal(a.index,w<840);
       }
       await page.evaluate(()=>document.documentElement.dataset.readingSize='default');
       // Filtering updates the list, full content and grouped directory together.
       const filter=key=>page.locator('.project-filter button[data-filter="'+key+'"]');
       const aged=await page.locator('.project[data-project-types~="aged-care"]').evaluateAll(els=>els.map(el=>el.id));
       await filter('aged-care').click();
       assert.deepEqual(await page.locator('.project:visible').evaluateAll(els=>els.map(el=>el.id)),aged);
       assert.equal(await page.locator('#archive-index a').count(),aged.length);
       assert.equal(await page.locator('#project-count').textContent(),'Showing '+aged.length+' of '+total+' projects');
       const hospitality=await page.locator('.project[data-project-types~="hospitality"]').evaluateAll(els=>els.map(el=>el.id));
       await page.locator('#the-grove .project-hero').click();
       await page.waitForFunction(()=>document.querySelector('.image-viewer img').naturalWidth===2048);
       assert.match(await page.locator('.viewer-position').textContent(),/^1 \/ /);
       await page.keyboard.press('Escape');
       await filter('hospitality').click();
       assert.deepEqual(await page.locator('.project:visible').evaluateAll(els=>els.map(el=>el.id)),hospitality);
       const justice=await page.locator('.project[data-project-types~="justice"]').evaluateAll(els=>els.map(el=>el.id));
       await filter('justice').click();
       assert.deepEqual(await page.locator('.project:visible').evaluateAll(els=>els.map(el=>el.id)),justice);
       await page.locator('#coffs-harbour .project-hero').click();
       await page.waitForFunction(()=>document.querySelector('.image-viewer img').naturalWidth===2048);
       assert.match(await page.locator('.viewer-position').textContent(),/^1 \/ /);
       await page.keyboard.press('Escape');
       await page.locator('#virtual-court-study .project-hero').click();
       await page.waitForFunction(()=>document.querySelector('.image-viewer img').naturalWidth===328);
       await page.keyboard.press('Escape');
       await filter('all').click();
       assert.equal(await page.locator('#archive-index a').count(),total);
       if(w<840){ await page.locator('.project-jump').click(); assert.equal(await page.locator('.project-jump').getAttribute('aria-expanded'),'true'); }
       await page.locator('#archive-index a[href="#moxy"]').click();
       await page.waitForFunction(()=>location.hash==='#moxy');
       await page.waitForFunction(()=>document.querySelector('#archive-index a[href="#moxy"]').getAttribute('aria-current')==='location');
       if(w<840)assert.equal(await page.locator('#archive-index').isVisible(),false);
       // Hero opens at first image, keyboard navigation and close are preserved.
       const hero=page.locator('#moxy .project-hero');
       await hero.click(); assert.ok(await page.locator('.image-viewer').evaluate(e=>e.open));
       assert.match(await page.locator('.viewer-position').textContent(),/^1 \/ /);
       assert.match(await page.locator('.image-viewer img').getAttribute('src'),/PittSt-Image%201/);
       await page.waitForFunction(()=>document.querySelector('.image-viewer img').naturalWidth>0);
       await page.keyboard.press('ArrowRight'); assert.match(await page.locator('.viewer-position').textContent(),/^2 \/ /);
       await page.keyboard.press('Escape'); assert.equal(await page.locator('.image-viewer').evaluate(e=>e.open),false);
       await page.locator('#experience').evaluate(e=>e.scrollIntoView({block:'start'}));
       await page.waitForFunction(()=>document.querySelector('.career-links a[href="#experience"]').getAttribute('aria-current')==='location');
       assert.equal(await page.locator('#archive-index a[aria-current]').count(),0);

       assert.deepEqual(page.errors,[]); await page.close();
     }
   }
   const noScript=await create({javaScriptEnabled:false,viewport:{width:390,height:844}});
   await noScript.goto(base+'/cv/'); assert.equal(await noScript.locator('.project-my-role:visible').count(),await noScript.locator('.project').count());
   assert.ok(await noScript.locator('.project-gallery img:visible').count()>=45); await noScript.close();
   // Render an additional project and an additional gallery image without changing the source index.
   const growth=await create({viewport:{width:1440,height:900}});
   const originalSource=fs.readFileSync(path.join(build,'cv/index.html'),'utf8');
   const originalCount=(originalSource.match(/<article class="project"/g)||[]).length;
   await growth.route(base+'/cv/', async route=>{
     const source=fs.readFileSync(path.join(build,'cv/index.html'),'utf8');
     const project=source.match(/<article class="project" id="hurlstone"[\s\S]*?<\/article>/)[0];
     const added=project.replace('id="hurlstone"','id="new-example"').replaceAll('hurlstone-title','new-example-title').replace('data-project-types="education"','data-project-types="test-example-category"').replace('Hurlstone Agricultural High School','Example new project').replace('07 / 08','09 / 09');
     const updated=source.replace(project,project+added.replace(/<div class="project-gallery"[\s\S]*?<\/ul>/,gallery=>gallery.replace('</ul>','<li><img src="images/cv-hurlstone.jpg" alt="Additional example photo"></li></ul>')));
     await route.fulfill({body:updated,contentType:'text/html'});
   });
   await growth.goto(base+'/cv/');
   assert.equal(await growth.locator('#archive-index a').count(),originalCount+1);
   await growth.locator('.project-filter button[data-filter="test-example-category"]').click();
   assert.equal(await growth.locator('.project:visible').count(),1);
   assert.equal(await growth.locator('#new-example .project-gallery img').count(),await growth.locator('#hurlstone .project-gallery img').count()+1);
   assert.equal(await growth.locator('#project-count').textContent(),'Showing 1 of '+(originalCount+1)+' projects');
   assert.deepEqual(growth.errors,[]); await growth.close();
   console.log('CV role-first hierarchy, full project content, 12 device/theme combinations, text sizes, sticky index, filters, image viewer and automatic project growth passed.');




 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
