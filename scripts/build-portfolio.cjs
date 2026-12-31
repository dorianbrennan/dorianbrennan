/* Build a print-ready A4 portfolio from the rendered CV. No external requests. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const build = path.resolve(process.argv[2] || '_site');
const output = path.resolve(process.argv[3] || 'cv/dorian-brennan-portfolio.pdf');
const base = 'https://dorianbrennan.com';
const mt={'.html':'text/html','.css':'text/css','.js':'application/javascript','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.avif':'image/avif','.gif':'image/gif','.woff2':'font/woff2','.svg':'image/svg+xml'};
const esc = s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>String(n).padStart(2,'0');
const paras=xs=>xs.map(s=>'<p>'+esc(s)+'</p>').join('');
(async()=>{
 const browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{});
 try{
 const page=await browser.newPage({viewport:{width:794,height:1123},colorScheme:'light'});
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin!==base)return r.abort();
  let f=path.resolve(build,'.'+decodeURIComponent(u.pathname));
  if(!f.startsWith(build+path.sep)&&f!==build)return r.abort();
  if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');
  return fs.existsSync(f)?r.fulfill({path:f,contentType:mt[path.extname(f).toLowerCase()]||'application/octet-stream'}):r.fulfill({status:404,body:'Missing'});
 });
 await page.goto(base+'/cv/');
 const data=await page.evaluate(()=>{
  const all=(el,selector)=>[...el.querySelectorAll(selector)];
  const txt=e=>e.textContent.trim();
  const root=document;
  return {
   name:txt(root.querySelector('.intro h1')),
   title:txt(root.querySelector('.intro .role')).replace(' & ',' · '),
   profile:all(root,'#professional-profile .profile').map(txt),
   experience:all(root,'#experience .timeline article').map(e=>({date:txt(e.querySelector('.meta')),title:txt(e.querySelector('h3')).replace(' — ',' · '),paragraphs:all(e.querySelector('div'),'p').map(txt)})),
   qualifications:all(root,'#credentials .credential-panel').slice(0,2).map(e=>({title:txt(e.querySelector('h3')),entries:all(e,'li').map(l=>({strong:txt(l.querySelector('strong')),detail:l.querySelector('span')?txt(l.querySelector('span')):''}))})),
   projects:all(root,'.project').map(e=>({id:e.id,title:txt(e.querySelector('.project-title')),kicker:txt(e.querySelector('.project-kicker')).replace(/^\d+\s*\/\s*\d+\s*·\s*/,''),role:txt(e.querySelector('.project-role')),appointment:e.querySelector('.project-appointment')?txt(e.querySelector('.project-appointment')):null,
    overview:all(e,'.project-overview p').map(txt),gfa:e.querySelector('.project-gfa p')?txt(e.querySelector('.project-gfa p')):null,responsibilities:all(e,'.project-my-role > p, .project-my-role > ul.role-responsibilities').map(block=>block.tagName==='UL'?{items:all(block,'li').map(txt)}:{text:txt(block)}),
    awards:all(e,'.project-awards p').map(txt),publication:all(e,'.project-publication p').map(p=>({text:txt(p),link:p.querySelector('a')?.href,label:p.querySelector('a')?.textContent})),
    images:all(e,'.project-gallery img').map(im=>({src:im.src,caption:im.closest('li').querySelector('figcaption')?.textContent.trim()||im.alt,section:im.closest('li').classList.contains('project-section')}))}))
  };
 });
 assert.ok(data.projects.length>0);
 const total=data.projects.length+1, n=data.projects.length;
 const header=(left,right)=>'<header class="running"><span>'+esc(left)+'</span><span>'+esc(right)+'</span></header>';
 const footer=i=>'<footer><span>Dorian Brennan / Architecture Portfolio</span><span>'+num(i)+' / '+num(total)+'</span></footer>';
 const intro='<section class="sheet intro">'+header('Profile','Sydney, Australia')+'<div class="content"><div class="intro-title"><h1>'+esc(data.name)+'</h1><div class="subtitle">'+esc(data.title)+'</div></div><section class="profile"><h2>Professional profile</h2>'+paras(data.profile)+'</section><div class="career"><section><h2>Experience</h2>'+data.experience.map(e=>'<article class="job"><div class="eyebrow">'+esc(e.date)+'</div><h3>'+esc(e.title)+'</h3><div class="employer">'+esc(e.paragraphs[0])+'</div>'+paras(e.paragraphs.slice(1))+'</article>').join('')+'</section><section><h2>Qualifications</h2>'+data.qualifications.map(g=>'<div class="qualification"><h3>'+esc(g.title)+'</h3>'+g.entries.map(e=>'<div class="record"><strong>'+esc(e.strong)+'</strong><span>'+esc(e.detail)+'</span></div>').join('')+'</div>').join('')+'</section></div></div>'+footer(1)+'</section>';
 const fig=(im,i,cls='')=>'<figure class="'+cls+'"><div class="picture"><img src="'+esc(im.src)+'" alt="'+esc(im.caption)+'"></div><figcaption><b>'+num(i+1)+'</b> '+esc(im.caption)+'</figcaption></figure>';
 function gallery(p){
  const a=p.images; assert.ok(a.length,p.id);
  if(a.length===1)return '<div class="gallery single">'+fig(a[0],0,'cover')+'</div>';
  if(a.length===4)return '<div class="gallery four">'+a.map((im,i)=>fig(im,i,i===0?'cover':'')).join('')+'</div>';
  if(a.length===3)return '<div class="gallery three">'+fig(a[0],0,'cover')+fig(a[1],1)+fig(a[2],2)+'</div>';
  if(p.id==='coffs-harbour'&&a.length===7)return '<div class="gallery coffs">'+fig(a[0],0,'cover')+fig(a[1],1)+fig(a[2],2)+a.slice(3,6).map((im,i)=>fig(im,i+3)).join('')+fig(a[6],6,'long-section')+'</div>';
  if(a.length===7)return '<div class="gallery seven">'+fig(a[0],0,'cover')+fig(a[1],1)+fig(a[2],2)+a.slice(3).map((im,i)=>fig(im,i+3)).join('')+'</div>';
  if(a.length===5||a.length===6)return '<div class="gallery standard count-'+a.length+'">'+fig(a[0],0,'cover')+fig(a[1],1,'second')+a.slice(2).map((im,i)=>fig(im,i+2)).join('')+'</div>';
  return '<div class="gallery generic">'+a.map((im,i)=>fig(im,i,i===0?'cover':'')).join('')+'</div>';
 }
 const roleBlocks=blocks=>blocks.map(b=>b.items?'<ul class="role-responsibilities">'+b.items.map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul>':'<p>'+esc(b.text)+'</p>').join('');
 const projects=data.projects.map((p,i)=>{
   const pub=p.publication.map(x=>'<h2 class="publication-label">Research publication</h2><p class="publication"><a href="'+esc(x.link)+'">'+esc(x.label)+'</a>'+esc(x.text.slice(x.label.length))+'</p>').join('');
   return '<section class="sheet project" data-id="'+esc(p.id)+'">'+header('Selected projects','Project '+num(i+1)+' / '+num(n))+'<div class="content"><div class="project-title"><div class="eyebrow">'+esc(p.kicker)+'</div><h1>'+esc(p.title)+'</h1><div class="subtitle">'+esc(p.appointment||p.role)+'</div>'+(p.appointment?'<div class="project-responsibility">'+esc(p.role)+'</div>':'')+'</div><div class="descriptions"><section><h2>Project overview</h2>'+paras(p.overview)+(p.gfa?'<p class="gfa"><strong>GFA:</strong> '+esc(p.gfa)+'</p>':'')+(p.awards.length?'<h2 class="publication-label">Awards</h2>'+paras(p.awards):'')+pub+'</section><section><h2>My role</h2>'+roleBlocks(p.responsibilities)+'</section></div><h2 class="gallery-label">Project images</h2>'+gallery(p)+'</div>'+footer(i+2)+'</section>';
 }).join('');
 const css=`
 @font-face{font-family:Manrope;src:url('${base}/assets/fonts/manrope-latin.woff2') format('woff2');font-weight:200 800;font-display:block}
 @font-face{font-family:Manrope;src:url('${base}/assets/fonts/manrope-latin-ext.woff2') format('woff2');font-weight:200 800;font-display:block;unicode-range:U+0100-024F,U+1E00-1EFF}
 @page{size:A4;margin:0}
 *{box-sizing:border-box}
 :root{--ink:#162c43;--blue:#305c89;--line:#c8d6e4;--soft:#eaf0f5}
 html,body{margin:0;padding:0;background:white;color:var(--ink);font-family:Manrope,Arial,sans-serif;font-size:10pt;line-height:1.45}
 .sheet{width:210mm;height:296.95mm;padding:12.8mm 15mm 9.9mm;display:flex;flex-direction:column;page-break-after:always;break-after:page;overflow:hidden}
 .sheet:last-child{break-after:auto;page-break-after:auto}
 .running,footer{display:flex;justify-content:space-between;align-items:center;font-weight:650;color:var(--blue);text-transform:uppercase;letter-spacing:.12em;font-size:7pt;flex:none}
 .running{border-bottom:.6pt solid var(--line);padding-bottom:3.7mm}
 footer{border-top:.6pt solid var(--line);margin-top:4mm;padding-top:3.2mm}
 .content{flex:1;min-height:0;display:flex;flex-direction:column}
 h1,h2,h3,p,figure{margin:0} h1{font-weight:500;letter-spacing:-.058em;line-height:1.12}
 h2,.eyebrow{font-size:7.7pt;letter-spacing:.135em;text-transform:uppercase;color:var(--blue);font-weight:750;line-height:1.35}
 h2{margin-bottom:2.2mm}
 p+p{margin-top:2mm}
 .subtitle{color:var(--blue);font-size:11.5pt;font-weight:650;margin-top:1.5mm;line-height:1.35}
 .intro-title{margin:8mm 0 5mm}
 .intro-title h1{font-size:38pt}
 .intro-title .subtitle{font-size:12.5pt}
 .profile{background:var(--soft);padding:4mm 5mm;flex:none}
 .profile p{font-size:9.8pt;line-height:1.45}
 .career{display:grid;grid-template-columns:1.15fr 1fr;gap:7mm;margin-top:5mm}
 .career>section+section{border-left:.6pt solid var(--line);padding-left:6mm}
 .job{padding-bottom:2.8mm;margin-bottom:2.8mm;border-bottom:.5pt solid var(--line)}
 .job:last-child{border:none;margin:0}
 .job .eyebrow{margin-bottom:1mm}
 h3{font-size:11pt;font-weight:750;line-height:1.35}
 .employer{font-weight:600;color:#4a6580;font-size:8.5pt;margin:1mm 0}
 .job p{font-size:9.4pt;line-height:1.43}
 .qualification h3{margin-bottom:1.7mm}
 .qualification+.qualification{border-top:.5pt solid var(--line);padding-top:2mm;margin-top:2mm}
 .record{margin-bottom:1.7mm;font-size:8.5pt;line-height:1.38;display:flex;flex-direction:column}
 .record span{color:#4a6580;font-weight:450;font-size:8pt}
 .project-title{padding:6mm 0 4mm;border-bottom:.6pt solid var(--line);flex:none}
 .project-title h1{font-size:29pt;margin-top:1.2mm}
 .project-responsibility{font-size:10pt;font-weight:600;color:#465b72;margin-top:.6mm}
 .project[data-id="coffs-harbour"] .project-title h1,.project[data-id="hurlstone"] .project-title h1{font-size:23pt}
 .descriptions{display:grid;grid-template-columns:1fr 1fr;gap:5mm;padding:4mm 0 0;flex:none;font-size:9.4pt;line-height:1.43}
 .project[data-id="coffs-harbour"] .descriptions{grid-template-columns:1.27fr .9fr}
 .descriptions>section+section{border-left:.6pt solid var(--line);padding-left:5mm}
 .descriptions h2{margin-bottom:2.2mm}
 .role-responsibilities{margin:1.7mm 0;padding-left:4mm}
 .role-responsibilities li+li{margin-top:.65mm}
 .gfa strong{font-weight:750;color:var(--blue)}
 .publication-label{margin-top:4mm}
 .publication a{color:var(--blue);text-decoration:underline}
 .gallery-label{margin-top:4mm;margin-bottom:2mm;flex:none}
 .gallery{flex:1;min-height:0;display:grid;gap:2.8mm;align-content:stretch}
 figure{min-width:0;min-height:0;display:flex;flex-direction:column}
 .picture{flex:1;min-height:0;background:white;display:flex;align-items:center;justify-content:center}
 .picture img{width:100%;height:100%;object-fit:contain;display:block}
 figcaption{font-size:7.25pt;line-height:1.25;margin-top:1mm;color:#465b72;overflow-wrap:anywhere;flex:none}
 figcaption b{font-weight:750;color:var(--blue);margin-right:1mm}
 .gallery.single{grid-template-columns:1fr;grid-template-rows:1fr;max-height:66mm}
 .single .picture{background:white;justify-content:flex-start}
 .single .picture img{object-fit:contain;object-position:left center;max-width:145mm}
 .gallery.three{grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);grid-template-rows:repeat(2,minmax(0,1fr))}
 .three .cover{grid-row:span 2}
 .gallery.four{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}
 .gallery.standard{grid-template-columns:repeat(12,minmax(0,1fr));grid-template-rows:minmax(0,1.5fr) minmax(0,1fr)}
 .standard .cover{grid-column:span 8}
 .standard .second{grid-column:span 4}
 .standard figure{grid-column:span 3}
 .standard.count-5 figure:not(.cover):not(.second){grid-column:span 4}
 .gallery.seven,.gallery.coffs{grid-template-columns:repeat(12,minmax(0,1fr));grid-template-rows:minmax(0,1fr) minmax(0,1fr) minmax(0,1.25fr)}
 .seven .cover,.coffs .cover{grid-column:span 8;grid-row:span 2}
 .seven figure,.coffs figure{grid-column:span 4}
 .seven figure:nth-child(n+4){grid-column:span 3}
 .gallery.coffs{grid-template-rows:minmax(0,1fr) minmax(0,1fr) minmax(0,1.15fr) minmax(0,1.5fr)}
 .coffs .long-section{grid-column:1 / -1}
 .coffs .long-section .picture{background:white}
 .gallery.generic{grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:minmax(0,1fr)}
 .generic .cover{grid-column:span 2}
 `;
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Dorian Brennan — Architecture Portfolio</title><style>'+css+'</style></head><body>'+intro+projects+'</body></html>';
 await page.setContent(html,{waitUntil:'load'});
 await page.evaluate(()=>document.fonts.ready);
 await page.emulateMedia({media:'print'});
 const layout=await page.evaluate(()=>[...document.querySelectorAll('.sheet')].map(s=>{
  const rect=e=>e.getBoundingClientRect();
  const footer=s.querySelector('footer'),content=s.querySelector('.content'),gallery=s.querySelector('.gallery');
  return {id:s.dataset.id||'profile',footerTop:rect(footer).top-rect(s).top,contentBottom:rect(content).bottom-rect(s).top,images:[...s.querySelectorAll('.picture img')].map(i=>({caption:i.alt,loaded:i.complete&&i.naturalWidth>0,height:Math.round(rect(i).height)})),fits:rect(content).bottom<=rect(footer).top&&[...s.querySelectorAll('figure, .career, .descriptions')].every(e=>rect(e).bottom<=rect(content).bottom+.5),width:document.fonts.check('10pt Manrope'),careerBottom:s.querySelector(".career")?rect(s.querySelector(".career")).bottom-rect(s).top:null,galleryHeight:gallery?Math.round(rect(gallery).height):null};
 }));
 console.log(JSON.stringify({pages:total,images:data.projects.reduce((a,p)=>a+p.images.length,0),layout},null,2));
 assert.ok(layout.every(s=>s.fits&&s.width&&s.images.every(i=>i.loaded&&i.height>=40)),'Clipping, missing image, too-small image, or font problem');
 if(process.env.PORTFOLIO_HTML)fs.writeFileSync(process.env.PORTFOLIO_HTML,html);
 await page.pdf({path:output,format:'A4',preferCSSPageSize:true,printBackground:true,margin:{top:0,bottom:0,left:0,right:0}});
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
