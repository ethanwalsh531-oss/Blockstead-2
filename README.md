# Blockstead

A dependency-free static website for Blockstead, with two fictional example sites and a small server handler for the quote form.

**Look at it locally:** `npm run preview`, then open http://127.0.0.1:4173. No install step. Node 22 or newer.

**Try every quote-form outcome:** `npm run preview:states`. A labeled test panel lets you pick what the server answers. Nothing is sent.

## What is where

| Path | Purpose |
| --- | --- |
| `src/site.config.json` | The one place for prices, the pricing switch, the public inbox and payment links |
| `src/index.html`, `src/site.css` | Homepage and shared styles |
| `src/case-studies.json`, `src/case-study.template.html` | Client work and its page layout |
| `src/questions.html` | Questions owners ask |
| `src/quote.js` | Quote form: checking, sending, received and problem states |
| `src/reveal.js` | Logo reveal, once per visit |
| `src/nav.js` | Closes the phone menu; copy-address button |
| `src/pay.html`, `src/privacy.html`, `src/terms.html`, `src/404.html` | Support pages. Privacy and terms are drafts. |
| `src/demos/porch-and-pipe/`, `src/demos/fieldline/` | The two example sites. Nothing typed there is sent. |
| `worker/quote.mjs` | Server side of the quote form. Not deployed yet. |
| `worker/wrangler.example.jsonc` | Example settings for it. Not active. |
| `scripts/capture.mjs` | Retakes the homepage screenshots, share image and touch icon |
| `scripts/test-mode/` | The test panel. Only `build:states` includes it. |
| `design/`, `ASSETS.md` | Source of the rendered artwork, and where every asset came from |
| `qa/verification.md` | Latest check results |

## Prices

Edit `prices` in `src/site.config.json`, then rebuild. The entry package shows as **Base**; its key is still `starter`, so payment link names keep working.

To hide pricing, set `"showPricing": false`. The section, its menu link, every price and the plan choice in the form all go. The quote form stays. `npm run test:form` checks both modes.

## Add a case study

The two sites on the homepage are concepts, and the page says so. Real work goes above them as soon as a client agrees to it.

1. Get a yes in writing from the client: their name, the pictures and any quote. Put who and when in `approvedBy`. It never appears on the site, but anyone who can open this repository can read it.
2. Take one large crop of the live site, about 2360 x 1220 px, and save it as WebP in `src/img/work/`.
3. Copy `_example` in `src/case-studies.json` into `studies` and fill it in. Leave out `result` or `quote` if there isn't one.
4. Set `approved` to true, then run `npm run verify` and `npm run verify:public`.

That adds the project to the homepage, a page of its own at `work/<slug>.html`, and a sitemap entry. Drafts stay out of every build, but **this repository is public**, so keep a draft off GitHub until the client agrees.

The build stops if an approved study has a gap, or a result without a source: who measured it, how, and over what dates. When there are two or three real projects, take the concepts off the homepage.

## Turn on the quote form

The form is honest about its state: until all of this is done it answers that it isn't connected, and it never shows success.

1. **Create one company inbox**, such as a role address at blockstead.net, and confirm that a test message arrives.
2. In Cloudflare, add that inbox as a **verified destination address**. Sending to verified addresses is free on every plan.
3. In Cloudflare Email Service, set up blockstead.net so the Worker may send from it. This changes DNS, so review the records first.
4. Compare `worker/wrangler.example.jsonc` with the live Worker's settings and merge them by hand. The live Worker serves files only today. Then set `QUOTE_TO`, `QUOTE_FROM` and `QUOTE_DELIVERY` to `on`.
5. Set `siteOrigin` in `src/site.config.json` to the address people will use. The security policy lets the page contact only `siteOrigin` + `/api/quote`, so the form fails on any other address.
6. Set `contact.email` and `"verified": true` in the same file.
7. Send one real request and check that it arrives, and that Reply goes to the person who wrote. Then run `QUOTE_DELIVERY_CONFIRMED=yes npm run check:launch`.

Limits: 5 requests a minute per address and location, and 16 KB per request. There is no storage, so a request that is sent twice arrives twice with the same reference. "Request received" means the mail service accepted it, not that it reached the inbox.

## Checks

```sh
npm run verify         # private build, content rules, security headers, quote endpoint, case studies
npm run verify:public  # public build
npm run check:launch   # fails until every open launch item is resolved
```

Browser checks need Playwright, axe-core and Lighthouse installed outside this repo:

```sh
qa=$(mktemp -d) && npm install --prefix "$qa" playwright axe-core lighthouse
QA_MODULE_DIR="$qa" CHROME_PATH=/path/to/chromium node scripts/browser-qa.mjs
```

After changing a demo, run `npm run build`, then `scripts/capture.mjs` with the same two variables.

## Rules worth keeping

- Agency pages are white, black and one warm yellow, `--warm`. The yellow marks the way to a quote: the buttons and the form. `npm run verify` rejects any other color except the success green and the error red.
- Work images are crops of the sites themselves, taken by `scripts/capture.mjs`. No mockup frames and no 3D scenes.
- Company voice only. `npm run verify` rejects personal names and first-person singular.
- Native scrolling only. The checks reject scroll effects and content that waits to be revealed.
- Do not preload the web fonts. In Chrome that loses the visitor's place when they come back from an example site.
- `dist-public/` is the only folder to deploy. `dist/` is the private preview and `dist-states/` is for testing.
- Keep the source private. `noindex` and robots.txt are not privacy controls.
