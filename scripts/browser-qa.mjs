import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { mkdir, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { serveStatic } from './serve-static.mjs';
import { handleQuote } from '../worker/quote.mjs';

const require=createRequire(import.meta.url);
const dependency = name => require.resolve(name, process.env.QA_MODULE_DIR ? {paths:[process.env.QA_MODULE_DIR]} : undefined);
const { chromium }=require(dependency('playwright'));
const axeSource=require(dependency('axe-core')).source;
const lighthouse=(await import(dependency('lighthouse'))).default;
// The page talks to the real endpoint code. Only the mail service behind it is a stand-in, so nothing is delivered.
const mail={sent:[],mode:'accept',delivery:'on',limited:false,waiting:[]};
const app=await serveStatic({api:request=>handleQuote(request,{QUOTE_DELIVERY:mail.delivery,QUOTE_TO:'quotes@blockstead.net',QUOTE_FROM:'website@blockstead.net',QUOTE_TIMEOUT_MS:1500,
  QUOTE_LIMIT:{limit:async()=>({success:!mail.limited})},
  QUOTE_EMAIL:{send:async message=>{
    if(mail.mode==='refuse')throw Object.assign(new Error('refused'),{code:'E_DELIVERY_FAILED'});
    if(mail.mode==='silent')await new Promise(()=>{});
    if(mail.mode==='slow')await new Promise(done=>mail.waiting.push(done));
    mail.sent.push(message);return {messageId:'local'};}}})});
const raw=new URL('../qa/raw/',import.meta.url);
await mkdir(raw,{recursive:true});
const browserPath=process.env.CHROME_PATH;
const report={ date:new Date().toISOString(), browser:'', axe:{}, layout:{}, scrolling:{}, flows:{}, noJavaScript:{}, preferences:{}, lighthouse:{} };
const pause = ms => new Promise(r=>setTimeout(r,ms));
let browser;
async function audit(page,name){
  await pause(200);
  await page.evaluate(axeSource);
  const r=await page.evaluate(()=>window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
  report.axe[name]={violations:r.violations.map(x=>x.id),manualReviewItems:r.incomplete.map(x=>x.id)};
  await writeFile(new URL(name+'.axe.json',raw),JSON.stringify(r));
  assert.deepEqual(report.axe[name].violations,[],name);
}
async function keyboard(page){
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'main');
}
const HOME='/',PORCH='/demos/porch-and-pipe/index.html',FIELD='/demos/fieldline/index.html';
const pages={home:HOME,porch:PORCH,fieldline:FIELD};
const failures=page=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(['error','warning'].includes(e.type()))errors.push(e.text());});
  page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push('failed '+r.url());}); // leaving a page cancels its pending images
  page.on('request',r=>{if(!r.url().startsWith(app.url)&&!/^(file|data|blob):/.test(r.url()))errors.push('external '+r.url());});
  return errors;
};
const problems=[];
const top=(page,selector)=>page.locator(selector).evaluate(e=>e.getBoundingClientRect().top);
async function overflow(page,label){
  const wide=await page.evaluate(()=>{
    const w=document.documentElement.clientWidth;
    const clipped=[...document.querySelectorAll('h1,h2,h3,p,a,button,label,dd,dt,li,summary')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&!e.closest('.skip,.sr-only,details:not([open]) > :not(summary),.fax')&&(r.right>w+1||r.left<-1||e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline')&&!e.closest('.sign,.night');}).map(e=>e.tagName+' '+e.textContent.trim().slice(0,30));
    return {scroll:document.documentElement.scrollWidth-w,clipped};
  });
  if(wide.scroll>0||wide.clipped.length)problems.push(label+': '+wide.scroll+' px sideways, clipped '+wide.clipped.join(' | '));
}
try{
  browser=await chromium.launch({headless:true,executablePath:browserPath||undefined,args:['--disable-dev-shm-usage']});
  report.browser=browser.version();

  // Layout: every experience at every width, plus a short laptop, 200% zoom (1280 px window) and the support pages.
  for(const [name,path] of [...Object.entries(pages),['pay','/pay.html'],['privacy','/privacy.html'],['terms','/terms.html'],['missing','/does-not-exist']]){
    for(const [width,height] of [[320,640],[390,844],[768,1024],[1024,768],[1280,620],[1440,900],[1920,1080],[640,360]]){
      const page=await browser.newPage({viewport:{width,height}});const errors=failures(page);
      await page.goto(app.url+path);
      await overflow(page,name+' '+width);
      assert.equal(await page.getByRole('heading',{level:1}).count(),1,name);
      if(width<=390){
        const small=await page.evaluate(()=>[...document.querySelectorAll('a,button,summary,select,input:not([type=radio]),textarea')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height<43.5&&!e.closest('p:not(.actions)')&&!e.closest('.skip,details:not([open]) > :not(summary),.fax')&&!e.disabled&&getComputedStyle(e).visibility!=='hidden';}).map(e=>e.textContent.trim().slice(0,30)+' '+Math.round(e.getBoundingClientRect().height)));
        if(small.length)problems.push(name+' small targets at '+width+': '+small.join(' | '));
      }
      assert.deepEqual(errors.filter(e=>name!=='missing'||!/404/.test(e)),[],name+' '+width);
      await page.close();
    }
    report.layout[name]='no overflow, clipped text, console errors or external requests at 320, 390, 640, 768, 1024, 1280, 1440 and 1920 px';
  }

  assert.deepEqual(problems,[]);

  // Scrolling is native and complete: nothing pins, hides or intercepts.
  for(const [name,path] of Object.entries(pages)){
    for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
      const page=await browser.newPage({viewport});
      await page.goto(app.url+path);
      const hidden=await page.evaluate(()=>[...document.querySelectorAll('main *')].filter(e=>!e.closest('details:not([open]),[hidden],dialog,noscript,svg,.sr-only,.spin,.fax')&&e.getClientRects().length&&(getComputedStyle(e).opacity!=='1'||getComputedStyle(e).visibility==='hidden')).length);
      assert.equal(hidden,0,name+' shows everything without scrolling');
      await page.keyboard.press('PageDown');await pause(500);
      const first=await page.evaluate(()=>scrollY);assert.ok(first>viewport.height*.6,name+' Page Down moves a full page ('+first+')');
      await page.mouse.move(200,300);await page.mouse.wheel(0,400);await pause(300);
      assert.ok(Math.abs(await page.evaluate(()=>scrollY)-first-400)<60,name+' wheel moves exactly as far as asked');
      await page.keyboard.press('End');await pause(700);
      const end=await page.evaluate(()=>({gap:document.documentElement.scrollHeight-innerHeight-scrollY,footer:document.querySelector('footer').getBoundingClientRect().bottom<=innerHeight+1,screens:document.documentElement.scrollHeight/innerHeight}));
      assert.ok(end.gap<=1&&end.footer,name+' End reaches the footer');
      if(viewport.width===390)report.scrolling[name]={mobileScreens:Number(end.screens.toFixed(1))};
      else report.scrolling[name+'Desktop']={screens:Number(end.screens.toFixed(1))};
      await page.close();
    }
  }
  // Fast swipe with real touch input on the phone homepage.
  {
    const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const page=await context.newPage();await page.goto(app.url+HOME);
    const cdp=await context.newCDPSession(page);
const swipe=async()=>{
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:760}]});
      for(let y=760;y>=100;y-=60)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:195,y}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(700);return page.evaluate(()=>scrollY);
    };
    const end=await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight);
    let last=0,count=0;while(last<end-1&&count++<16){const y=await swipe();assert.ok(y-last>600||y>=end-1,'Swipe '+count+' moves freely ('+(y-last)+')');last=y;}
    assert.ok(last>=end-1);report.scrolling.fastSwipesToFooter=count;await context.close();
  }

  // Homepage: keyboard, menu, anchors, FAQ, contact.
  {
    const page=await browser.newPage({viewport:{width:1440,height:900}});const errors=failures(page);
    await page.goto(app.url+HOME);await keyboard(page);
    for(const [link,id] of [['Work','work'],['Services','services'],['Pricing','pricing'],['Request a quote','quote']]){
      await page.locator('.nav').getByRole('link',{name:link,exact:true}).click();await pause(120);
      const nav=await page.locator('.nav').evaluate(e=>e.getBoundingClientRect().bottom);
      const heading=await top(page,'#'+id+' h2');
      assert.ok(heading>=nav&&heading<900,id+' heading clears the navigation');
    }
    assert.equal(await page.locator('.answers article p:visible').count(),6,'Every answer is open');
    // Every focusable element is outlined and never under the navigation bar when tabbed to.
    await page.goto(app.url+HOME);
    for(let i=0;i<60;i++){
      await page.keyboard.press('Tab');
      const f=await page.evaluate(()=>{const e=document.activeElement;if(!e||e===document.body)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e),nav=document.querySelector('.nav').getBoundingClientRect().bottom;return {name:e.textContent.trim().slice(0,30),outline:c.outlineStyle!=='none'&&parseFloat(c.outlineWidth)>=2||getComputedStyle(e,'::after').borderTopWidth==='4px',covered:!e.closest('.nav')&&!e.matches('.skip')&&r.bottom<=nav,off:r.bottom<0||r.top>innerHeight};});
      if(!f)break;
      assert.ok(f.outline&&!f.covered&&!f.off,'Focus is visible: '+JSON.stringify(f));
    }
    assert.deepEqual(errors,[]);await page.close();
    const phone=await browser.newPage({viewport:{width:390,height:844}});await phone.goto(app.url+HOME);
    const menu=phone.locator('.menu');await menu.locator('summary').focus();await phone.keyboard.press('Enter');assert.equal(await menu.evaluate(e=>e.open),true);
    await phone.keyboard.press('Tab');await phone.keyboard.press('Escape');assert.equal(await menu.evaluate(e=>e.open),false);
    assert.equal(await phone.evaluate(()=>document.activeElement.textContent),'Menu');
    await menu.locator('summary').click();await menu.getByRole('link',{name:'Pricing'}).click();await pause(100);
    assert.equal(await menu.evaluate(e=>e.open),false);const y=await top(phone,'#pricing-title');assert.ok(y>70&&y<300,'Pricing heading at '+y);
    await phone.close();report.flows.homepage=true;
  }

  // Logo reveal: once per visit, short, in place, and never needed to use the page.
  {
    const fresh=async(options={},path=HOME)=>{const context=await browser.newContext({viewport:{width:1440,height:900},...options});const page=await context.newPage();await page.goto(app.url+path);return {context,page,played:await page.evaluate(()=>document.documentElement.classList.contains('reveal'))};};
    const first=await fresh();assert.equal(first.played,true);
    const timing=await first.page.evaluate(()=>document.getAnimations().map(a=>a.effect.getComputedTiming().endTime));
    assert.equal(timing.length,4);assert.ok(Math.max(...timing)<=700,'Reveal ends within 700 ms');report.flows.logoRevealMs=Math.max(...timing);
    await pause(700);const settled=await first.page.locator('.nav .brand').screenshot();
    await first.page.reload();assert.equal(await first.page.evaluate(()=>document.documentElement.classList.contains('reveal')),false,'Plays once');
    await pause(300);assert.ok(settled.equals(await first.page.locator('.nav .brand').screenshot()),'The reveal ends exactly on the finished logo');
    await first.page.goto(app.url+'/privacy.html');await first.page.locator('.brand').click();await first.page.waitForURL('**/index.html');assert.equal(await first.page.evaluate(()=>document.documentElement.classList.contains('reveal')),false);
    await first.context.close();
    for(const [name,options,path] of [['reduced motion',{reducedMotion:'reduce'},HOME],['a direct section link',{},HOME+'#pricing'],['no JavaScript',{javaScriptEnabled:false},HOME]]){
      if(options.javaScriptEnabled===false){const context=await browser.newContext(options);const page=await context.newPage();await page.goto(app.url+path);assert.equal(await page.locator('html.reveal').count(),0,name);await context.close();continue;}
      const x=await fresh(options,path);assert.equal(x.played,false,name);await x.context.close();
    }
    const blocked=await browser.newContext();await blocked.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{get(){throw new DOMException('blocked','SecurityError');}}));
    const page=await blocked.newPage();const errors=failures(page);await page.goto(app.url+HOME);assert.equal(await page.locator('html.reveal').count(),0);assert.deepEqual(errors,[]);await blocked.close();
    report.flows.logoReveal=true;
  }

  // Quote form: every outcome, through the real endpoint with a stand-in mail service.
  {
    const page=await browser.newPage({viewport:{width:390,height:844}});const errors=failures(page);const posts=[];
    page.on('request',r=>{if(r.method()==='POST')posts.push(r.url());});
    await page.goto(app.url+HOME);
    const button=page.locator('#quote-send'),label=()=>button.locator('.send-label').textContent(),state=()=>button.getAttribute('data-state');
    const fill=async()=>{await page.locator('#q-name').fill('Dana Reed');await page.locator('#q-email').fill('dana@example.com');await page.locator('#q-project').fill('A new site for a bakery <img src=x onerror=alert(1)>');};
    const notGreen=async why=>{assert.equal(await state(),'ready',why);assert.notEqual(await button.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(19, 122, 70)',why);assert.equal(await page.locator('#quote-done').isVisible(),false,why);assert.equal(await page.locator('#q-name').inputValue(),'Dana Reed',why+' keeps the draft');};
    // Plan links fill in the choice and leave the rest alone.
    await page.locator('#q-name').fill('Dana Reed');
    for(const [name,value] of [['Ask about Base','base'],['Ask about Growth','growth'],['Ask about Care','care']]){await page.getByRole('link',{name}).click();assert.equal(await page.locator('#q-topic').inputValue(),value);assert.equal(await page.evaluate(()=>location.hash),'#quote');assert.equal(await page.locator('#q-name').inputValue(),'Dana Reed');}
    await page.locator('#q-topic').selectOption('growth');
    // The empty shop's sign shows the business name as plain text, always fits, and goes back when cleared.
    for(const name of ['Reed Bakery','<b>Dana & Daughters Family Bakery of Mount Airy</b>']){await page.locator('#q-business').fill(name);for(const sign of await page.locator('[data-sign]').all()){assert.equal(await sign.textContent(),name);assert.equal(await sign.locator('b').count(),0);}}
    await page.locator('#q-business').fill('Reed Bakery & Coffee');assert.ok(await page.locator('.shop [data-sign]').evaluate(e=>e.offsetWidth<=e.parentElement.clientWidth),'The name fits its sign');
    await page.locator('#q-business').fill('');assert.equal(await page.locator('.shop [data-sign]').textContent(),'Your name here');
    // Nothing complains while someone is still typing; errors come on leaving a field or sending, then clear on the next keystroke.
    await page.locator('#q-email').pressSequentially('dana@');assert.equal(await page.locator('#q-email-error').isVisible(),false);
    await page.locator('#q-project').focus();assert.equal(await page.locator('#q-email-error').isVisible(),true);
    await page.locator('#q-email').press('End');await page.locator('#q-email').pressSequentially('e');assert.equal(await page.locator('#q-email-error').isVisible(),false);
    await button.click();assert.equal(await page.evaluate(()=>document.activeElement.id),'q-email','Focus goes to the first answer that needs a fix');assert.equal(await page.locator('#q-project-error').isVisible(),true);assert.deepEqual(posts,[]);
    await audit(page,'quote-errors');
    await fill();
    const size=await button.boundingBox();
    // Not connected, which is the true state today.
    mail.delivery='off';await button.click();await page.locator('#quote-problem').waitFor();assert.match(await page.locator('#quote-problem').textContent(),/isn’t connected yet.*Nothing was sent/);await notGreen('not connected');assert.equal(await page.evaluate(()=>document.activeElement.id),'quote-problem');mail.delivery='on';
    await audit(page,'quote-problem');
    mail.mode='refuse';await button.click();await page.getByText('We couldn’t send your request.').waitFor();await notGreen('refused');
    mail.limited=true;await button.click();await page.getByText('a few requests in a row').waitFor();await notGreen('rate limited');mail.limited=false;
    mail.mode='silent';await button.click();await page.getByText('We can’t tell if that arrived.').waitFor();await notGreen('server timeout');
    await page.context().setOffline(true);await button.click();await page.getByText('You’re offline.').waitFor();await notGreen('offline');await page.context().setOffline(false);
    await page.route('**/api/quote',route=>route.abort('connectionreset'));await button.click();await page.getByText('We can’t tell if that arrived.').waitFor();await notGreen('dropped connection');await page.unroute('**/api/quote');
    for(const [why,answer] of [['a 200 that is not our answer',{status:200,contentType:'text/html',body:'<p>Sent</p>'}],['a 202 without acceptance',{status:202,contentType:'application/json',body:'{}'}],['no server route',{status:404,body:'x'}]]){
      await page.route('**/api/quote',route=>route.fulfill(answer));await button.click();await page.locator('#quote-problem').waitFor();await pause(80);await notGreen(why);await page.unroute('**/api/quote');
    }
    assert.equal(mail.sent.length,0);
    // Accepted: held open to check the pending state and repeat presses.
    mail.mode='slow';const before=posts.length;await button.click();await page.locator('[data-state="sending"]').waitFor();
    assert.equal(await label(),'Sending…');assert.equal(await page.locator('#quote-live').textContent(),'Sending your request.');assert.equal(await button.getAttribute('aria-disabled'),'true');
    const pending=await button.boundingBox();assert.equal(Math.round(pending.width),Math.round(size.width));assert.equal(Math.round(pending.height),Math.round(size.height));
    for(let i=0;i<3;i++)await page.mouse.click(pending.x+pending.width/2,pending.y+pending.height/2);await page.locator('#q-name').press('Enter');assert.equal(posts.length,before+1,'Repeat presses send once');
    mail.waiting.shift()();await page.locator('[data-state="sent"]').waitFor();await pause(300);
    assert.equal(await label(),'Request received');assert.equal(await button.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(19, 122, 70)');assert.equal(await button.locator('.tick').isVisible(),true);
    assert.equal(mail.sent.length,1);assert.match(mail.sent[0].text,/Growth website/);assert.match(mail.sent[0].text,/<img src=x onerror=alert\(1\)>/);
    const ref=mail.sent[0].text.match(/Reference: ([0-9A-F]{8})/)[1];assert.match(await page.locator('#quote-done').textContent(),new RegExp(ref));assert.match(await page.locator('#quote-live').textContent(),/^Request received\./);
    await audit(page,'quote-received');
    await button.click({force:true});assert.equal(posts.length,before+1);
    await page.getByRole('button',{name:'Send another request'}).click();assert.equal(await label(),'Send request');assert.equal(await page.locator('#q-name').inputValue(),'');assert.equal(await page.evaluate(()=>document.activeElement.id),'q-name');
    // Same draft sent again keeps its reference; a changed draft gets a new one.
    const ids=[];await page.route('**/api/quote',route=>{ids.push(route.request().postDataJSON().requestId);return route.abort();});
    mail.mode='accept';await fill();for(const text of ['','',' Now with photos.']){if(text)await page.locator('#q-project').fill('A new site for a bakery.'+text);await button.click();await page.waitForFunction(n=>document.getElementById('quote-send').dataset.state==='ready'&&!document.getElementById('quote-problem').hidden&&n,true);await pause(120);}
    assert.equal(ids[0],ids[1]);assert.notEqual(ids[1],ids[2]);
    assert.ok(posts.every(u=>u===app.url+'/api/quote'));assert.doesNotMatch(page.url(),/Dana|bakery|\?/);
    assert.deepEqual(errors.filter(e=>!/Failed to load resource|^failed /.test(e)),[]);await page.close();report.flows.quoteForm='Not connected, refused, rate limited, server timeout, offline, dropped connection, false success, repeat presses, accepted and reset';
    // The page's own limit.
    const slow=await browser.newPage();await slow.route('**/api/quote',()=>{});
    await slow.route(app.url+'/',async route=>{const r=await route.fetch();await route.fulfill({response:r,body:(await r.text()).replace('<form id="quote-form"','<form id="quote-form" data-timeout="600"')});});
    await slow.goto(app.url+HOME);await slow.locator('#q-name').fill('Dana');await slow.locator('#q-email').fill('dana@example.com');await slow.locator('#q-project').fill('A new site for a bakery.');await slow.locator('#quote-send').click();
    await slow.getByText('We can’t tell if that arrived.').waitFor();assert.equal(await slow.locator('#quote-send').getAttribute('data-state'),'ready');await slow.close();
  }

  // Porch & Pipe: service area, prefill, edit, untrusted text, reset, refresh, Back.
  {
    const page=await browser.newPage({viewport:{width:375,height:667},hasTouch:true});const errors=failures(page);
    await page.goto(app.url+HOME);await page.getByRole('link',{name:'Explore site for Porch & Pipe'}).click();await page.waitForURL('**/porch-and-pipe/index.html');
    assert.ok(await page.locator('.covers').evaluate(e=>e.getBoundingClientRect().top<innerHeight),'Service area starts on the first phone screen');
    const network=[];page.on('request',r=>{if(!r.url().endsWith('/mark.svg'))network.push(r.method()+' '+r.url());}); // Chrome re-reads the tab icon after an in-page link
    await page.getByRole('button',{name:'See my request'}).click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'service');assert.equal(await page.locator('#service-error').isVisible(),true);
    await page.getByRole('link',{name:'Kitchen sink leaking'}).tap();
    assert.equal(await page.locator('#service').inputValue(),'Kitchen sink leaking');assert.equal(await page.evaluate(()=>document.activeElement.id),'area');
    assert.ok(await page.locator('#service').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>60&&r.bottom<innerHeight;}),'The form is on screen after choosing');
    await page.locator('#area').selectOption('Roxborough');
    const hostile='Water appears under the cabinet <img src=x onerror=alert(1)>';
    await page.locator('#notes').fill(hostile);
    await page.getByRole('button',{name:'See my request'}).click();
    assert.equal(await page.locator('#preview-line').textContent(),'Kitchen sink leaking in Roxborough. '+hostile+'.');
    assert.equal(await page.locator('#job-preview img').count(),0);assert.equal(await page.evaluate(()=>document.activeElement.id),'job-preview');
    await audit(page,'porch-summary');
    await page.getByRole('button',{name:'Change my answers'}).click();
    await page.getByRole('link',{name:'Faucet dripping'}).click();
    assert.equal(await page.locator('#notes').inputValue(),hostile,'Changing the repair keeps the note');assert.equal(await page.locator('#area').inputValue(),'Roxborough');
    await page.locator('.area').getByRole('link',{name:'Manayunk'}).click();await page.getByRole('button',{name:'See my request'}).click();
    assert.match(await page.locator('#preview-line').textContent(),/^Faucet dripping in Manayunk\./);
    await page.locator('#preview-text').fill('My own words.');assert.equal(await page.locator('#preview-line').textContent(),'My own words.');
    await page.getByRole('button',{name:'Start over'}).click();
    assert.deepEqual(await page.evaluate(()=>['service','area','notes','preview-text'].map(i=>document.getElementById(i).value)),['','','','']);
    assert.equal(await page.locator('#notes').getAttribute('maxlength'),'400');
    await page.getByRole('link',{name:/^Call/}).click();assert.equal(await page.locator('#call-demo').isVisible(),true);await audit(page,'porch-call-dialog');
    await page.keyboard.press('Escape');assert.equal(await page.locator('#call-demo').isVisible(),false);
    await page.locator('#notes').fill('Gone after refresh');assert.deepEqual(network,[],'No requests while using the demo');
    assert.doesNotMatch(page.url(),/Roxborough|sink|\?/);
    await page.reload();assert.equal(await page.locator('#notes').inputValue(),'');
    assert.equal(await page.evaluate(()=>[document.cookie,localStorage.length,Object.keys(sessionStorage).join()].join('|')),'|0|blockstead-seen');
    await page.getByRole('link',{name:'Back to Blockstead'}).first().click();await page.waitForURL('**/index.html#porch-and-pipe');
    const y=await top(page,'#porch-and-pipe');assert.ok(y>60&&y<140,'Returns to the same project ('+y+')');
    assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('reveal')),false,'Coming back does not replay the logo');
    assert.deepEqual(errors,[]);await page.close();report.flows.porchInquiry=true;
  }

  // Fieldline: inspiration, brief, back, edit, reset, browser Back.
  {
    const page=await browser.newPage({viewport:{width:390,height:844}});const errors=failures(page);
    await page.goto(app.url+HOME);await page.getByRole('link',{name:'Explore site for Fieldline Outdoors'}).click();await page.waitForURL('**/fieldline/index.html');
    await page.locator('#terraces summary').click();assert.equal(await page.locator('#terraces .plan').isVisible(),true);
    await page.evaluate(async()=>{for(const i of document.images){i.loading='eager';await i.decode();}});
    const network=[];page.on('request',r=>{if(!r.url().endsWith('/mark.svg'))network.push(r.method()+' '+r.url());}); // Chrome re-reads the tab icon after an in-page link
    await page.locator('#terraces').getByRole('link',{name:'Start with this garden'}).click();
    assert.equal(await page.locator('input[value="terraces"]').isChecked(),true);
    await page.getByRole('button',{name:'Write my brief'}).click();assert.equal(await page.evaluate(()=>document.activeElement.id),'space');assert.equal(await page.locator('#project-error').isVisible(),true);
    await page.locator('#space').selectOption({label:'Sloping yard'});await page.locator('#priority').fill('Room for eight <b>at dinner</b>');
    await page.getByRole('button',{name:'Write my brief'}).click();
    assert.match(await page.locator('#brief').textContent(),/a sloping yard\. .*double as seating\. What matters most: Room for eight <b>at dinner<\/b>\.$/);
    assert.equal(await page.locator('#brief b').count(),0);await audit(page,'fieldline-brief');
    await page.getByRole('button',{name:'Back to my choices'}).click();
    assert.equal(await page.locator('#priority').inputValue(),'Room for eight <b>at dinner</b>');assert.equal(await page.locator('input[value="terraces"]').isChecked(),true);
    await page.getByRole('button',{name:'Write my brief'}).click();await page.getByRole('button',{name:'Start over'}).click();
    assert.equal(await page.locator('#priority').inputValue(),'');assert.equal(await page.locator('#space').inputValue(),'');
    assert.deepEqual(network,[]);
    await page.goto(app.url+HOME+'#work');await page.getByRole('link',{name:'Explore site for Fieldline Outdoors'}).click();await page.waitForURL('**/fieldline/index.html');
    await page.goBack();await pause(300);assert.ok(await page.getByRole('link',{name:'Explore site for Fieldline Outdoors'}).evaluate(e=>{const r=e.getBoundingClientRect();return r.top>0&&r.top<innerHeight;}),'Browser Back returns to the same place');
    assert.deepEqual(errors,[]);await page.close();report.flows.fieldlineBrief=true;
  }
  report.flows.requestsDuringDemoForms=0;

  // Without JavaScript: everything readable, links work, demo controls stay inert.
  for(const [name,path] of Object.entries(pages)){
    const context=await browser.newContext({viewport:{width:390,height:844},javaScriptEnabled:false});const page=await context.newPage();const errors=failures(page);
    await page.goto(app.url+path);
    assert.equal(await page.getByRole('heading',{level:1}).isVisible(),true);assert.deepEqual(errors,[]);
    if(name==='home'){await page.locator('.menu summary').click();assert.equal(await page.locator('.menu nav').isVisible(),true);assert.equal(await page.locator('#q-name').isDisabled(),true);assert.match(await page.locator('noscript').textContent(),/needs JavaScript/);}
    else assert.equal(await page.locator('noscript p').isVisible(),true);
    if(name==='porch'){assert.equal(await page.locator('#service').isDisabled(),true);await page.locator('.call').click();assert.equal(await page.locator('#call-demo').isVisible(),true);await page.locator('#call-close').click();assert.equal(await page.locator('#call-demo').isVisible(),false);}
    if(name==='fieldline')assert.equal(await page.locator('#space').isDisabled(),true);
    await context.close();report.noJavaScript[name]=true;
  }

  // Preferences: reduced motion, reduced transparency, forced colors.
  {
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    await page.goto(app.url+HOME);
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('*')].some(e=>getComputedStyle(e).transitionDuration.split(',').some(t=>parseFloat(t)>0)||getComputedStyle(e).animationName!=='none')),false);
    // Pure white and black, sampled from the rendered page.
    assert.deepEqual(await page.evaluate(()=>['html','body','#work','#how','#quote','.night','.footer'].map(q=>getComputedStyle(document.querySelector(q)).backgroundColor)),['rgb(255, 255, 255)','rgb(255, 255, 255)','rgba(0, 0, 0, 0)','rgba(0, 0, 0, 0)','rgb(0, 0, 0)','rgb(0, 0, 0)','rgb(0, 0, 0)']);
    assert.match(await page.locator('.nav').evaluate(e=>getComputedStyle(e).backdropFilter),/blur/);
    const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
    assert.deepEqual(await page.locator('.nav').evaluate(e=>[getComputedStyle(e).backdropFilter,getComputedStyle(e).backgroundColor]),['none','rgb(255, 255, 255)']);
    await cdp.send('Emulation.setEmulatedMedia',{features:[]});await page.emulateMedia({forcedColors:'active'});
    assert.equal(await page.locator('.nav').evaluate(e=>getComputedStyle(e).backdropFilter),'none');
    await page.close();report.preferences={reducedMotion:true,reducedTransparency:true,forcedColors:true};
  }

  // Accessibility scan and review screenshots.
  for(const [name,path] of [...Object.entries(pages),['pay','/pay.html'],['privacy','/privacy.html'],['missing','/does-not-exist']])for(const [size,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
    const page=await browser.newPage({viewport});await page.goto(app.url+path);
    await page.evaluate(async()=>{for(const d of document.querySelectorAll('details:not(.menu)'))d.open=true;for(const i of document.images){i.loading='eager';await i.decode().catch(()=>{});}});
    await audit(page,name+'-'+size);
    await page.reload();await page.evaluate(async()=>{for(const i of document.images){i.loading='eager';await i.decode().catch(()=>{});}});
    await page.screenshot({path:new URL(name+'-'+size+'.png',raw).pathname});await page.close();
  }

  // The unpacked folder also works from disk.
  {
    const page=await browser.newPage({viewport:{width:390,height:844}});await page.goto(new URL('../dist/index.html',import.meta.url).href);
    await page.getByRole('link',{name:'Explore site for Porch & Pipe'}).click();await page.waitForURL('**/porch-and-pipe/index.html');
    await page.getByRole('link',{name:'No hot water'}).click();await page.locator('#area').selectOption('Germantown');await page.getByRole('button',{name:'See my request'}).click();
    assert.equal(await page.locator('#preview-line').textContent(),'No hot water in Germantown.');
    await page.close();report.flows.offlineFilePreview=true;
  }
  await browser.close();browser=null;
  const p=createServer(); await new Promise(r=>p.listen(0,'127.0.0.1',r));const port=p.address().port; await new Promise(r=>p.close(r));
  const dir=await mkdtemp(join(tmpdir(),'blockstead-lh-'));
  const chrome=spawn(browserPath||chromium.executablePath(),['--headless','--no-sandbox','--disable-dev-shm-usage',`--remote-debugging-port=${port}`,`--user-data-dir=${dir}`,'about:blank'],{stdio:'ignore'});
  try{
    for(let i=0;i<40;i++){
      if(await fetch(`http://127.0.0.1:${port}/json/version`).then(r=>r.ok).catch(()=>false))break;
      assert.notEqual(i,39,'Chromium DevTools did not become ready');await pause(250);
    }
    for(const [name,path] of Object.entries(pages)){
      const runs=[];
      for(let i=1;i<=3;i++){
        const {lhr}=await lighthouse(app.url+path,{port,logLevel:'error',onlyCategories:['performance','accessibility','best-practices','seo']});
        if(lhr.runtimeError)throw new Error(lhr.runtimeError.message);
        const score=category=>Math.round(lhr.categories[category].score*100);
        runs.push({performance:score('performance'),accessibility:score('accessibility'),bestPractices:score('best-practices'),seo:score('seo'),lcpMs:Math.round(lhr.audits['largest-contentful-paint'].numericValue),cls:Number(lhr.audits['cumulative-layout-shift'].numericValue.toFixed(3)),tbtMs:Math.round(lhr.audits['total-blocking-time'].numericValue),kilobytes:Math.round(lhr.audits['total-byte-weight'].numericValue/1024),formFactor:lhr.configSettings.formFactor,throttlingMethod:lhr.configSettings.throttlingMethod});
        await writeFile(new URL('lighthouse-'+name+'-'+i+'.json',raw),JSON.stringify(lhr));
      }
      report.lighthouse[name]=runs;
      const perf=runs.map(x=>x.performance).sort((a,b)=>a-b)[1];
      assert.ok(perf>=95,name+' mobile performance median '+perf);
      assert.ok(runs.every(x=>x.accessibility===100),name+' Lighthouse accessibility score');
    }
  } finally {chrome.kill('SIGTERM');await Promise.race([new Promise(r=>chrome.once('exit',r)),pause(2200)]);await rm(dir,{recursive:true,force:true,maxRetries:3});}
}finally{
  if(browser)await browser.close();
  await app.close();
  await writeFile(new URL('../qa/browser-results.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
}
console.log('Browser layout, scrolling, interaction, no-JavaScript, preference, axe and Lighthouse checks passed.');
