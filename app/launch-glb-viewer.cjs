const http = require('node:http');
const fs = require('node:fs/promises');
const { existsSync } = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const site = path.join(__dirname, 'site');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
};

const server = http.createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    const pathname = decodeURIComponent(url.pathname);
    const file = path.resolve(site, `.${pathname === '/' ? '/index.html' : pathname}`);
    const withinSite = path.relative(site, file);
    if (withinSite.startsWith('..') || path.isAbsolute(withinSite)) {
      response.writeHead(404).end();
      return;
    }
    const data = await fs.readFile(file);
    response.writeHead(200, {
      'Content-Type': types[path.extname(file)] ?? 'application/octet-stream',
      'Content-Length': data.length,
      'X-Content-Type-Options': 'nosniff',
    }).end(request.method === 'HEAD' ? undefined : data);
  } catch (error) {
    response.writeHead(error instanceof URIError ? 400 : 404).end();
  }
});

server.on('error', error => {
  console.error(`GLB Viewer could not start: ${error.message}`);
  process.exitCode = 1;
});

server.listen(0, '127.0.0.1', () => {
  const address = `http://127.0.0.1:${server.address().port}/`;
  console.log(`GLB Viewer is running at ${address}`);
  console.log('Press Ctrl+C in this terminal to close the local server.');
  if (process.argv.includes('--no-open')) return;
  const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
    .filter(Boolean)
    .map(directory => path.join(directory, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
    .find(existsSync);
  function openBrowser() {
    execFile('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command', `Start-Process '${address}'`,
    ], { windowsHide: true }, error => {
      if (error) console.error(`Open ${address} in your browser.`);
    });
  }
  if (edge) execFile(edge, [`--app=${address}`], { windowsHide: true }, error => { if (error) openBrowser(); });
  else openBrowser();
});
