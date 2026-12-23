// Local preview with the same headers the site uses. The quote form talks to the real server code with delivery off, so it answers honestly that it is not connected.
import { serveStatic } from './serve-static.mjs';
import { handleQuote } from '../worker/quote.mjs';
const port = Number(process.env.PORT || 4173);
const app = await serveStatic({ port, folder: process.argv[2] || 'dist', api: request => handleQuote(request, { QUOTE_DELIVERY: 'off' }) });
console.log('Blockstead preview: ' + app.url + '/  (Ctrl+C to stop)');
