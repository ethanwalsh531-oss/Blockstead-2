# Verification

December 23, 2026. Node 22.24.0, Chromium 159.0.8154.112, Playwright 1.65.2, axe-core 4.14.1, Lighthouse 13.7.0, WebKitGTK 2.52.6, Wrangler 4.177.0. Everything was measured on local builds in a Linux container, not on the deployed site.

| Check | Result |
| --- | --- |
| `npm run verify` | Passed, including the quote endpoint and both pricing modes |
| `npm run verify:public` | Passed |
| `npm run check:launch` | Fails as intended with 18 open items: inbox, site address, form delivery, 6 payment links and 9 legal draft items |
| Layout | Eight pages at 320, 390, 640, 768, 1024, 1280 (620 px tall), 1440 and 1920 px: no sideways scroll, clipped text, console errors or outside requests. 640x360 stands in for 200% zoom on a 1280x720 window. |
| Touch targets | At 320 and 390 px, controls outside running text are at least 44 px tall |
| Scrolling | Page Down, wheel, End and fast touch swipes move freely |
| Logo reveal | 560 ms, once per visit. Skipped for reload, internal links, section links, reduced motion, blocked storage and no JavaScript. Ends pixel-identical to the finished logo. |
| Quote form | Through the real endpoint code with a stand-in mail service: not connected, refused, rate limited, server timeout, page timeout, offline, dropped connection, unexpected 200 and 202 answers, missing route, repeat presses, accepted, reset. Green appears only on acceptance. |
| Endpoint in Cloudflare's local runtime | Checked December 22 with simulated email: accepted, wrong-origin block and rate limit. The endpoint has not changed since. |
| Case studies | Only approved entries are built. Gaps and results without a source stop the build. Client text is shown as plain text. Layout viewed at 1440 and 390 px with a sample that is not in the repo. |
| Example sites | Prefill, edit, back, reset, refresh clears everything, HTML typed as text stays text, nothing sent |
| Without JavaScript | All pages readable and linked. Forms are inactive with a short explanation. |
| Preferences | Reduced motion, reduced transparency and forced colors |
| axe | No violations in 20 states. It asked for a manual look at contrast in a few places where it could not read the background. |
| WebKitGTK | Four pages at 1440 and 447 px (its narrowest), plus menu, anchors and both example flows |

Lighthouse, mobile, simulated throttling, three runs each:

| Page | Performance | Accessibility | Best practices | Lab LCP | CLS |
| --- | --- | --- | --- | --- | --- |
| Blockstead | 100, 100, 100 | 100 | 100 | 0.9 to 1.0 s | 0 |
| Porch & Pipe | 100, 100, 100 | 100 | 100 | 1.1 s | 0.001 |
| Fieldline | 99, 99, 99 | 100 | 100 | 2.2 s | 0 |

The SEO score is 58 because the preview build blocks indexing on purpose.

Not checked: real email delivery, the live Worker and its headers, Stripe, Safari on an iPhone or Mac, a physical phone, or a screen reader with a person using it. Lab scores are not real-visitor performance, and these results are not a claim of full WCAG conformance.
