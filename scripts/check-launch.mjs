// Launch gate: fails until every placeholder price, payment link and draft legal page is resolved.
import { readFile } from 'node:fs/promises';
const base=new URL('../',import.meta.url);
const config=JSON.parse(await readFile(new URL('src/site.config.json',base),'utf8'));
const open=[];
for(const [key,p] of Object.entries(config.prices))if(p.placeholder)open.push('Price "'+key+'" is still a placeholder ('+p.amount+') in src/site.config.json');
if(!config.contact?.verified||!config.contact.email)open.push('No company inbox is confirmed: set contact.email and contact.verified in src/site.config.json');
if(/ethan|walsh/i.test(config.siteOrigin))open.push('siteOrigin still contains a personal name and appears in public metadata ('+config.siteOrigin+')');
if(process.env.QUOTE_DELIVERY_CONFIRMED!=='yes')open.push('Quote form delivery is not confirmed: finish "Turn on the quote form" in README.md, then run with QUOTE_DELIVERY_CONFIRMED=yes');
for(const [key,l] of Object.entries(config.paymentLinks)){if(key.startsWith('_'))continue;if(l.placeholder||!l.url)open.push('Payment link "'+key+'" is still a placeholder in src/site.config.json');}
for(const page of ['privacy.html','terms.html']){
  const html=await readFile(new URL('src/'+page,base),'utf8');
  if(/Draft, needs review/.test(html))open.push(page+' still says "Draft, needs review"');
  for(const m of html.matchAll(/\[[A-Z][A-Z ,:.]+\]/g))open.push(page+' still has '+m[0]);
}
if(open.length){console.error('Not ready to launch. '+open.length+' item(s) left:\n- '+open.join('\n- '));process.exit(1);}
console.log('Launch gate passed: no placeholder prices, inbox, payment links or draft legal pages remain.');
