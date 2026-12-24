import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';

const escape = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const filled = v => typeof v === 'string' && v.trim() !== '';

/** Read the client work and return only what the client has approved. An approved entry with a gap stops the build. */
export async function approvedStudies(folder) {
  const { studies } = JSON.parse(await readFile(new URL('case-studies.json', folder), 'utf8'));
  if (!Array.isArray(studies)) throw new Error('case-studies.json needs a "studies" list.');
  const live = studies.filter(s => s.approved === true), seen = new Set();
  for (const s of live) {
    const name = s.slug || s.client || 'a study', need = (ok, what) => { if (!ok) throw new Error('Case study ' + name + ': ' + what); };
    need(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.slug || ''), 'slug should be lowercase words joined by hyphens.');
    need(!seen.has(s.slug), 'slug is used twice.'); seen.add(s.slug);
    for (const key of ['approvedBy', 'client', 'kind', 'summary', 'problem', 'work']) need(filled(s[key]), key + ' is missing.');
    need(URL.canParse(s.url) && /^https:\/\/[^\s"<>@]+$/.test(s.url), 'url should be the live https address.');
    need(!s.result || filled(s.result.text) && filled(s.result.source), 'a result needs both text and source.');
    need(!s.quote || filled(s.quote.text) && filled(s.quote.name) && filled(s.quote.role), 'a quote needs text, name and role.');
    const i = s.image || {};
    need(/^[a-z0-9-]+\.webp$/.test(i.file || '') && Number.isInteger(i.width) && Number.isInteger(i.height) && filled(i.alt), 'image needs a .webp file, width, height and alt text.');
    need(await stat(new URL('img/work/' + i.file, folder)).then(f => f.isFile(), () => false), 'src/img/work/' + i.file + ' is missing.');
  }
  return live;
}

/** One project on the homepage, in the same form as the concepts. */
const card = s => `<article class="project" id="${s.slug}">
      <a class="crop" href="work/${s.slug}.html" tabindex="-1" aria-hidden="true"><img src="img/work/${escape(s.image.file)}" width="${s.image.width}" height="${s.image.height}" alt=""></a>
      <div class="shell caption"><h2>${escape(s.client)}</h2><p>${escape(s.kind)}. ${escape(s.summary)}</p><a class="link" href="work/${s.slug}.html">Read the case study <span class="sr-only">for ${escape(s.client)}</span></a></div>
    </article>
    `;

/** Write a page for each approved study, list them on the homepage ahead of the concepts, and drop the source files. Returns their paths. */
export async function renderStudies(out) {
  const live = await approvedStudies(out);
  const home = new URL('index.html', out), template = await readFile(new URL('case-study.template.html', out), 'utf8');
  let html = await readFile(home, 'utf8');
  if (!html.includes('{{studies}}')) throw new Error('The homepage has no place for case studies.');
  html = html.replace('{{studies}}', () => live.map(card).join(''));
  await writeFile(home, html);
  if (live.length) {
    // The questions page already has the header and footer that every other page uses.
    const page = await readFile(new URL('questions.html', out), 'utf8');
    const up = part => page.match(part)[0].replace(/href="(?!#|https?:)/g, 'href="../');
    const header = up(/<header[\s\S]*?<\/header>/), footer = up(/<footer[\s\S]*?<\/footer>/);
    await mkdir(new URL('work/', out), { recursive: true });
    for (const s of live) {
      const extras = (s.result ? `    <section><h2>What changed</h2><p>${escape(s.result.text)}</p><p class="terms">${escape(s.result.source)}</p></section>\n` : '')
        + (s.quote ? `    <blockquote><p>“${escape(s.quote.text)}”</p><footer>${escape(s.quote.name)}, ${escape(s.quote.role)}</footer></blockquote>\n` : '');
      const text = template.replace(/\[\[([a-z.]+)\]\]/g, (_, key) => {
        if (key === 'header') return header;
        if (key === 'footer') return footer;
        if (key === 'extras') return extras;
        return escape(key.split('.').reduce((v, k) => v[k], s));
      });
      await writeFile(new URL('work/' + s.slug + '.html', out), text);
    }
  }
  await rm(new URL('case-studies.json', out)); await rm(new URL('case-study.template.html', out));
  return live.map(s => 'work/' + s.slug + '.html');
}
