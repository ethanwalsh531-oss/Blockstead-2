import assert from 'node:assert/strict';
import { lstat, readFile } from 'node:fs/promises';
import { serveStatic } from './serve-static.mjs';
import { publicInbox } from './render.mjs';
import { approvedStudies } from './case-studies.mjs';
const studies=await approvedStudies(new URL('../src/',import.meta.url)),clientSites=studies.map(s=>s.url);
const config=JSON.parse(await readFile(new URL('../src/site.config.json',import.meta.url),'utf8')),inbox=publicInbox(config.contact),pricing=config.showPricing!==false;
const files=['index.html','questions.html','pay.html','privacy.html','terms.html','demos/porch-and-pipe/index.html','demos/fieldline/index.html','404.html',...studies.map(s=>'work/'+s.slug+'.html')];
const stripeHref=/^https:\/\/(buy|billing)\.stripe\.com\/[A-Za-z0-9_/-]+$/;
const titles=new Set(), descriptions=new Set();
const hrefPattern=/\b(?:href|src)="([^"]+)"/g;
const dist=new URL('../dist/',import.meta.url);
for(const name of files) {
  const url = new URL(name,dist);
  const text = await readFile(url,'utf8');
  assert.match(text,/<html lang="en-US"/i,name);
  assert.match(text,/<meta name="viewport"/i,name);
  assert.match(text,/name="robots" content="noindex, nofollow, noarchive"/i,name);
  assert.match(text,/<main\b/i,name);
  assert.doesNotMatch(text,/\{\{/,name+' has an unreplaced token');
  const title=text.match(/<title>([^<]+)<\/title>/)?.[1], description=text.match(/<meta name="description" content="([^"]+)"/)?.[1];
  assert.ok(title&&description,name+' needs a title and description');
  assert.ok(!titles.has(title)&&!descriptions.has(description),name+' title and description must be unique');
  titles.add(title);descriptions.add(description);
  assert.doesNotMatch(clientSites.reduce((t,u)=>t.replaceAll('href="'+u+'"',''),text),/https?:\/\/(?!www\.w3\.org|(?:buy|billing)\.stripe\.com\/)|https?: |\/\/www\.(?!w3\.org)|https?:\/\/[^" ]+javascript:|<script[^>]*>(?!<)|test-mode\.js|\sonclick=/i,name);
  for(const [_,to] of text.matchAll(hrefPattern)) {
    if(to.startsWith('https://')){
      if(name.startsWith('work/')&&clientSites.includes(to))continue;
      assert.match(to,stripeHref,name+' -> '+to);
      continue;
    }
    if(to.startsWith('mailto:')){
      assert.ok(inbox&&to.startsWith('mailto:'+inbox),name+' links only to the confirmed company inbox: '+to);
      continue;
    }
    const [where,hash] = to.split('#');
    const u = where.startsWith('/') ? new URL(where.slice(1)||'index.html',dist) : new URL(where||name.split('/').at(-1),url);
    assert.ok(u.pathname.startsWith(dist.pathname),to);
    assert.ok((await lstat(u)).isFile(),name+' -> '+to);
    if(hash){assert.match(await readFile(u,'utf8'),new RegExp('id="'+hash+'"'),name+' -> '+to);}
  }
}
for(const name of ['demos/fieldline/planner.js','demos/porch-and-pipe/inquiry.js']){
  const js = await readFile(new URL(name,dist),'utf8');
  assert.match(js,/preventDefault\(/);
  assert.match(js,/\.textContent\s*=/);
  assert.doesNotMatch(js,/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|innerHTML|mailto:/);
}
const html = await readFile(new URL('index.html',dist),'utf8'), css = await readFile(new URL('site.css',dist),'utf8'), questions = await readFile(new URL('questions.html',dist),'utf8');
if(pricing){
  for(const [plan,topic] of [['Base','base'],['Growth','growth'],['Care','care']]){
    assert.match(html,new RegExp('<h3 id="plan-'+topic+'">'+plan+'</h3>'),plan);
    assert.match(html,new RegExp('href="#quote" data-topic="'+topic+'">Ask about '+plan+'<'),plan+' opens the quote form');
    assert.match(html,new RegExp('<option value="'+topic+'">'),plan+' is a choice in the form');
  }
  assert.equal((html.match(/class="plan-price"/g)??[]).length,3);
}
for(const q of ['How long','What do you need from me','Can you use the domain','How many changes','What isn’t part of monthly care','What happens after'])assert.match(questions,new RegExp('<h2>'+q),q);
assert.equal((await readFile(new URL('404.html',dist),'utf8')).includes('/#work'),true);assert.match(html,/href="privacy\.html"/);assert.match(html,/href="terms\.html"/);
for(const page of ['privacy.html','terms.html'])assert.match(await readFile(new URL(page,dist),'utf8'),/<p class="draft-banner"[^>]*><strong>Draft, needs review\.<\/strong>/,page);
assert.match(await readFile(new URL('pay.html',dist),'utf8'),/id="links"/);
for(const f of ['site.config.json','case-studies.json','case-study.template.html'])await assert.rejects(lstat(new URL(f,dist)),f+' must not be published');
// Company voice only: no personal name, address or first-person founder language anywhere a visitor or crawler can read.
for(const name of [...files,'site.css','nav.js','quote.js','reveal.js','robots.txt','mark.svg','favicon.svg','demos/porch-and-pipe/inquiry.js','demos/fieldline/planner.js']){
  const text=await readFile(new URL(name,dist),'utf8');
  assert.doesNotMatch(text,/ethan|walsh/i,name+' names a person');
  if(name.endsWith('.html')&&!name.startsWith('demos/'))assert.doesNotMatch(text.replace(/<blockquote>[\s\S]*?<\/blockquote>/g,' ').replace(/<div class="answers"[^>]*>[\s\S]*?<\/main>/g,s=>s.replace(/<h2>.*?<\/h2>/g,' ')).replace(/<[^>]+>/g,' '),/\b(I|I’m|I’ll|I’ve|my|founder)\b/,name+' uses first-person singular');
}
// White, black and one warm color on the agency pages. Every neutral is a true gray; the rest is success and error feedback.
for(const [hex] of css.matchAll(/#[0-9a-f]{3,8}\b/gi)){
  const h=hex.slice(1).toLowerCase(),[r,g,b]=h.length===3?[...h]:[h.slice(0,2),h.slice(2,4),h.slice(4,6)];
  assert.ok(r===g&&g===b||['ffb52e','137a46','8f1007'].includes(h),'Unexpected color '+hex);
}
assert.match(css,/--white:#fff;--black:#000;--warm:#ffb52e/);
for(const page of ['index.html','questions.html','pay.html','privacy.html','terms.html'])assert.match(await readFile(new URL(page,dist),'utf8'),/name="theme-color" content="#ffffff"/);
assert.match(css,/prefers-reduced-motion\s*:\s*reduce[^\n]*animation\s*:\s*none/);
// Native scrolling only: no scroll scenes, scroll listeners, snapping or content hidden until revealed.
const demos=['demos/porch-and-pipe/','demos/fieldline/'];
const sheets=[css,await readFile(new URL(demos[0]+'site.css',dist),'utf8'),await readFile(new URL(demos[1]+'fieldline.css',dist),'utf8')];
const scripts=await Promise.all(['nav.js',demos[0]+'inquiry.js',demos[1]+'planner.js'].map(f=>readFile(new URL(f,dist),'utf8')));
for(const sheet of sheets){
  assert.match(sheet,/prefers-reduced-motion\s*:\s*reduce[^\n]*animation\s*:\s*none/);
  const motion=sheet===css?sheet.replace(/@keyframes (face|word|turn)\{(?:[^{}]*\{[^{}]*\})*\}/g,''):sheet; // the logo reveal and the sending spinner
  assert.doesNotMatch(motion,/scroll-snap|scroll-behavior\s*:\s*smooth|animation-timeline|overscroll-behavior|@keyframes|opacity\s*:\s*0[;}]|position\s*:\s*sticky[^}]*height\s*:\s*100/);
  for(const [_,ref] of sheet.matchAll(/url\("?([^")]+)"?\)/g))assert.doesNotMatch(ref,/^(https?:)?\/\//,'Stylesheets load local files only');
}
for(const js of scripts)assert.doesNotMatch(js,/addEventListener\(\s*['"](scroll|wheel|touchmove|touchstart)|onscroll|requestAnimationFrame|fetch\(|XMLHttpRequest|sendBeacon|(local|session)Storage|document\.cookie|innerHTML|insertAdjacentHTML|\beval\(|console\./);
// Two scripts have one extra permission each. The form may call one route; the logo reveal may keep one note until the tab closes.
const quoteJs=await readFile(new URL('quote.js',dist),'utf8'),revealJs=await readFile(new URL('reveal.js',dist),'utf8');
assert.deepEqual([...quoteJs.matchAll(/fetch\(([^,]+),/g)].map(m=>m[1]),["'/api/quote'"]);
assert.doesNotMatch(quoteJs,/XMLHttpRequest|sendBeacon|Storage|document\.cookie|innerHTML|insertAdjacentHTML|\beval\(|console\./);
assert.match(quoteJs,/status === 202 && body\?\.status === 'accepted'/);
assert.equal((quoteJs.match(/set\('sent'/g)??[]).length,1,'Success is set in exactly one place');
assert.doesNotMatch(revealJs,/fetch|XMLHttpRequest|sendBeacon|localStorage|cookie|innerHTML|addEventListener/);
assert.match(revealJs,/prefers-reduced-motion: reduce/);
await assert.rejects(lstat(new URL('test-mode.js',dist)),'The test panel must not be in this build');
for(const page of files){
  const text=await readFile(new URL(page,dist),'utf8');
  assert.doesNotMatch(text,/data-words|statement-pin|data-reveal|data-scrub|\sstyle="|<style|<iframe|\son[a-z]+="|href="tel:/,page);
  for(const [tag] of text.matchAll(/<img\b[^>]*>/g)){assert.match(tag,/\swidth="\d+"/,page+' '+tag);assert.match(tag,/\sheight="\d+"/,page+' '+tag);assert.match(tag,/\salt="/,page+' '+tag);}
  for(const [_,set] of text.matchAll(/\bsrcset="([^"]+)"/g))for(const part of set.split(','))assert.ok((await lstat(new URL(part.trim().split(/\s+/)[0],new URL(page,dist)))).isFile(),page+' '+part);
}
// Glass has an opaque fallback for reduced transparency and forced colors.
assert.match(css,/prefers-reduced-transparency:reduce[\s\S]*?backdrop-filter:none/);
assert.match(css,/forced-colors:active[\s\S]*?background:Canvas/);
// Both demos are linked directly from the work section, and every old anchor still resolves.
const workSection=html.slice(html.indexOf('id="work"'),html.indexOf('id="how"'));
for(const [demo,spot] of [[demos[0],'porch-and-pipe'],[demos[1],'fieldline']]){
  assert.ok(workSection.includes('id="'+spot+'"'),spot);
  assert.ok(workSection.includes('href="'+demo+'index.html"'),demo);
  assert.match(await readFile(new URL(demo+'index.html',dist),'utf8'),new RegExp('href="\\.\\./\\.\\./index\\.html#'+spot+'"[\\s\\S]*fictional','i'),demo);
}
for(const [page,ids] of [['index.html',['main','title','work','services',...(pricing?['pricing','payment']:[]),'process','about','faq','contact','quote']],['questions.html',['faq']],[demos[0]+'index.html',['services','neighborhoods','inquiry']],[demos[1]+'index.html',['services','planner']]]){
  const text=await readFile(new URL(page,dist),'utf8');
  for(const id of ids)assert.equal((text.match(new RegExp('id="'+id+'"','g'))??[]).length,1,page+' #'+id);
}
if(inbox)assert.ok(html.includes('>'+inbox+'</a>'),'The email address stays visible as text');
else assert.match(html,/data-placeholder="inbox"/,'The preview says plainly that no inbox is set');
const app=await serveStatic();
try{
  for(const [path,status] of [['/',200],['/robots.txt',200],['/site.css',200],['/demos/porch-and-pipe/index.html',200],['/demos/fieldline/index.html',200],['/pay.html',200],['/privacy.html',200],['/terms.html',200],['/img/og-image.png',200],['/does-not-exist',404],['/_headers',404],['/fonts/young-serif.woff2',200],['/fonts/hedvig-letters-sans.woff2',200],['/questions.html',200],['/nav.js',200],['/quote.js',200],['/reveal.js',200],['/favicon.svg',200],['/test-mode.js',404],['/site.config.json',404]]){
    const response=await fetch(app.url+path);
    assert.equal(response.status,status,path);
    for(const h of ['content-security-policy','x-content-type-options','referrer-policy','permissions-policy','x-frame-options','x-robots-tag']) assert.ok(response.headers.get(h),path+' '+h);
    const policy=response.headers.get('content-security-policy');
    for(const rule of ["default-src 'none'","script-src 'self'","style-src 'self'","img-src 'self'","font-src 'self'",'connect-src '+app.url+'/api/quote',"base-uri 'none'","form-action 'none'","frame-ancestors 'none'","object-src 'none'"])assert.ok(policy.split('; ').includes(rule),path+' '+rule);
    assert.doesNotMatch(policy,/unsafe-|\*/);
    assert.match(response.headers.get('x-robots-tag'),/noindex/);
  }
  assert.equal((await fetch(app.url,{method:'POST',body:'sample=test'})).status,405);
}finally{await app.close();}
console.log('Local assets, linked destinations, demo submission boundaries, motion preferences, static responses, and emulated headers passed.');
