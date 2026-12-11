const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);

// Worker name is aligned with worker/wrangler.toml (name = "escoba-online").
// Change this if you deploy the worker under a different Cloudflare Workers name.
const WORKER_HOST = 'escoba-online.evhurisuky.workers.dev';

export const API_BASE_URL = isLocal
  ? 'http://localhost:8787'
  : `https://${WORKER_HOST}`;

export const WS_BASE_URL = isLocal
  ? 'ws://localhost:8787'
  : `wss://${WORKER_HOST}`;
