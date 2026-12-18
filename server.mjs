import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { Worker } from 'node:worker_threads';
const key = randomBytes(20).toString('hex');
const assets = new Map(['index.html', 'style.css', 'app.js'].map((name, i) => [i ? name : '', [['text/html', 'text/css', 'text/javascript'][i], readFileSync(new URL(name, import.meta.url))]]));
assets.set('license', ['text/plain', readFileSync(new URL('LICENSE', import.meta.url))]);
assets.set('licences', ['text/plain', readFileSync(new URL('RUNTIME-LICENSE.txt', import.meta.url))]);
let busy = false;
let address;
function calculate(bytes) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.mjs', import.meta.url), {
      workerData: bytes,
      transferList: [bytes.buffer],
      resourceLimits: {
        maxOldGenerationSizeMb: 1200
      }
    });
    const timer = setTimeout(() => {
      reject(Error('That took over a minute. Try a smaller input.'));
      worker.terminate();
    }, 60000);
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', () => {
      clearTimeout(timer);
      reject(Error('The calculation stopped. Try a smaller input.'));
    });
  });
}
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const fail = (status, error) => {
    res.writeHead(status, {
      'Content-Type': 'application/json'
    });
    res.end(JSON.stringify({
      error
    }));
  };
  if ('http://' + req.headers.host !== address || !req.url.startsWith('/' + key + '/')) return fail(404, 'Page not found');
  const name = req.url.slice(key.length + 2);
  if (req.method === 'GET' && assets.has(name)) {
    const [type, data] = assets.get(name);
    res.writeHead(200, {
      'Content-Type': type + '; charset=utf-8'
    });
    return res.end(data);
  }
  if (req.method !== 'POST' || !['run','quit'].includes(name) || req.headers.origin !== address || req.headers['x-local-tool'] !== '1') return fail(403, 'Reopen the app.');
  if (busy) return fail(409, 'Another check is running.');
  if (name === 'quit') {
    res.setHeader('Connection','close');
    res.end('{}', () => {
      server.close();
      server.closeIdleConnections();
      setTimeout(() => process.exit(0), 250).unref();
    });
    return;
  }
  busy = true;
  try {
    let length = 0;
    const chunks = [];
    for await (const part of req) {
      length += part.length;
      if (length > 65536) throw Error('This input is too large. See the file limit in the guide.');
      chunks.push(part);
    }
    const bytes = Buffer.alloc(length);
    let offset = 0;
    for (const part of chunks) offset += part.copy(bytes, offset);
    chunks.length = 0;
    const output = await calculate(bytes);
    const json = JSON.stringify(output);
    res.writeHead(200, {
      'Content-Type': 'application/json'
    });
    res.end(json);
  } catch (e) {
    fail(400, e.message);
  } finally {
    busy = false;
  }
});
server.listen(0, '127.0.0.1', () => {
  address = 'http://127.0.0.1:' + server.address().port;
  const url = address + '/' + key + '/';
  process.title = 'KerbKit';
  console.log('Open ' + url + '\nKeep this window open while using the app. Press Ctrl+C to finish.');
  if (process.platform === 'win32' && !process.argv.includes('--quiet')) spawn(process.env.SystemRoot + '\\explorer.exe', [url], {
    windowsHide: true
  }).on('error', () => {});
});
