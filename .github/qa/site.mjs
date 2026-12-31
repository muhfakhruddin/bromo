import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const root = realpathSync(resolve(import.meta.dirname, '../..'));
const types = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/csv', '.json': 'application/json'
};

// Serve and publish exactly the same files. Never package the repository root.
export async function prepareSite() {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' });
  const files = new Set(tracked.split('\0').filter(f =>
    /^[^/.][^/]*\.html$/.test(f) || /^(products|assets)\//.test(f) || f === 'status-worker.js'
  ));
  const dir = mkdtempSync(join(process.env.RUNNER_TEMP || tmpdir(), 'bromo-qa-'));
  for (const file of files) {
    assert(!file.split('/').some(part => part.startsWith('.')), 'Hidden path: ' + file);
    assert(Object.hasOwn(types, extname(file)), 'Review this asset type: ' + file);
    if (file.endsWith('.json')) assert(/^assets\/regions\/(index|\d{2})\.json$/.test(file));
    if (file.endsWith('.csv')) assert.equal(file, 'assets/data/climate-sample.csv');
    if (file.endsWith('.txt') && !['assets/vendor/leaflet/LICENSE.txt', 'assets/maps/NOTICE.txt', 'assets/regions/NOTICE.txt'].includes(file)) assert(/^assets\/fonts\/(ibm-plex-sans|newsreader)-OFL\.txt$/.test(file));
    const source = join(root, file);
    assert.equal(realpathSync(source), source, 'Unexpected symlink: ' + file);
    const dest = join(dir, file);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(source, dest);
    if (file.endsWith('.js')) execFileSync(process.execPath, ['--check', dest]);
  }

  const server = createServer((req, res) => {
    const path = req.url.split('?')[0];
    const file = path.slice('/bromo/'.length) + (path.endsWith('/') ? 'index.html' : '');
    if (!path.startsWith('/bromo/') || !files.has(file)) {
      if (path.startsWith('/bromo/') && file.endsWith('.html') && files.has('404.html')) {
        res.writeHead(404, { 'Content-Type': types['.html'] });
        res.end(readFileSync(join(dir, '404.html')));
        return;
      }
      res.writeHead(404).end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': types[extname(file)] });
    res.end(readFileSync(join(dir, file)));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/bromo/';
  return { files, dir, base, server };
}
