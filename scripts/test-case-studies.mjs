// Case studies: nothing unapproved leaks, gaps stop the build, and client text is shown as text.
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig, render } from './render.mjs';
const base = new URL('../', import.meta.url), config = await loadConfig(base);
const study = { slug: 'test-bakery', approved: true, approvedBy: 'Private note', client: 'Test <Bakery>', kind: 'Bakery', url: 'https://bakery.example', summary: 'Sample summary.', problem: 'Sample problem.', work: 'Sample work.', image: { file: 'test-bakery.webp', width: 2360, height: 1220, alt: 'Sample' } };
async function built(studies) {
  const folder = await mkdtemp(join(tmpdir(), 'blockstead-')), out = pathToFileURL(folder + '/');
  try {
    await cp(new URL('src/', base), out, { recursive: true });
    await mkdir(new URL('img/work/', out), { recursive: true });
    await cp(new URL('src/img/fl-courtyard.webp', base), new URL('img/work/test-bakery.webp', out));
    await writeFile(new URL('case-studies.json', out), JSON.stringify({ studies }));
    const paths = await render(out, config), files = await readdir(folder, { recursive: true });
    return { paths, files, home: await readFile(new URL('index.html', out), 'utf8'), page: paths[0] ? await readFile(new URL(paths[0], out), 'utf8') : '' };
  } finally { await rm(folder, { recursive: true, force: true }); }
}
const waiting = await built([{ ...study, approved: false }]);
assert.deepEqual(waiting.paths, []); assert.doesNotMatch(waiting.home, /test-bakery|Bakery>|\{\{/);
for (const f of ['case-studies.json', 'case-study.template.html']) assert.ok(!waiting.files.includes(f), f + ' is never published');
const live = await built([{ ...study, result: { text: 'Sample result.', source: 'Sample source.' }, quote: { text: 'Sample words.', name: 'Sample name', role: 'Owner' } }]);
assert.deepEqual(live.paths, ['work/test-bakery.html']);
assert.ok(live.home.indexOf('id="test-bakery"') < live.home.indexOf('id="fieldline"'), 'Real work comes before the concepts');
assert.match(live.home, /Fieldline Outdoors and Porch &amp; Pipe are made up/);
for (const text of ['Test &lt;Bakery&gt;', 'href="https://bakery.example"', 'Sample result.', 'Sample source.', '“Sample words.”', 'href="../index.html#quote"', 'src="../img/work/test-bakery.webp"', 'href="../questions.html"']) assert.ok(live.page.includes(text), text);
assert.doesNotMatch(live.page + live.home, /Private note|\[\[|\{\{|<Bakery>/);
assert.doesNotMatch((await built([study])).page, /What changed|<blockquote/, 'No empty result or quote');
for (const [gap, why] of [[{ approvedBy: '' }, /approvedBy/], [{ url: 'http://bakery.example' }, /https/], [{ result: { text: 'Up 40%' } }, /source/], [{ quote: { text: 'Great' } }, /quote/], [{ image: { ...study.image, file: 'missing.webp' } }, /missing/], [{ slug: '../x' }, /slug/]]) await assert.rejects(built([{ ...study, ...gap }]), why);
console.log('Case studies: approval, required details, sourcing and escaping passed.');
