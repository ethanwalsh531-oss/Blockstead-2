import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { checkOrigin, loadConfig, render } from './render.mjs';
const base=new URL('../',import.meta.url);
const out=new URL('dist-public/',base);
await rm(out,{recursive:true,force:true});
await mkdir(out,{recursive:true});
await cp(new URL('src/',base),out,{recursive:true});
const config=await loadConfig(base);
// Origin for canonical, Open Graph and sitemap URLs: SITE_ORIGIN wins, otherwise siteOrigin in src/site.config.json.
const origin=checkOrigin(process.env.SITE_ORIGIN||config.siteOrigin);
const studies=await render(out,config,origin);
const file=new URL('index.html',out);
const preview=await readFile(file,'utf8');
const head='<link rel="canonical" href="'+origin+'/"><meta property="og:url" content="'+origin+'/">';
const home=preview
  .replace('<meta name="robots" content="noindex, nofollow, noarchive">',head)
  .replace('<meta property="og:image" content="img/og-image.png">','<meta property="og:image" content="'+origin+'/img/og-image.png">');
if(!home.includes(head)||!home.includes(origin+'/img/og-image.png'))throw new Error('Public homepage head was not updated.');
await writeFile(file,home);
// The questions page and approved case studies are public too.
const open=['questions.html',...studies];
for(const path of open){
  const page=new URL(path,out);
  await writeFile(page,(await readFile(page,'utf8')).replace('<meta name="robots" content="noindex, nofollow, noarchive">','<link rel="canonical" href="'+origin+'/'+path+'">'));
}
await writeFile(new URL('robots.txt',out),'User-agent: *\nAllow: /\nSitemap: '+origin+'/sitemap.xml\n');
await writeFile(new URL('sitemap.xml',out),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>'+origin+'/</loc></url>\n  '+open.map(p=>'<url><loc>'+origin+'/'+p+'</loc></url>').join('\n  ')+'\n</urlset>\n');
const headerPath=new URL('_headers',out);
const headers=(await readFile(headerPath,'utf8')).replace(/^  X-Robots-Tag:.*\n/m,'');
const noindex='\n  X-Robots-Tag: noindex, nofollow, noarchive\n';
await writeFile(headerPath,headers+['/demos/*','/404.html','/pay.html','/privacy.html','/terms.html'].map(p=>p+noindex).join(''));
console.log('Built dist-public/ with indexable homepage, sitemap, canonical '+origin+'/ and noindex demos, drafts and payment page.');
