/* global process, window */
/**
 * browser-bridge.mjs — optional Playwright headless Chromium bridge for
 * pixel-exact rendering (`render --browser`) and Node-vs-Browser parity
 * verification (`verify --browser`).
 *
 * Dynamically imports `playwright` so pure Node.js commands work with zero
 * browser dependencies installed.
 */

import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const PIDCA_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Load Playwright dynamically; returns `{ playwright, version }` or null. */
export async function loadPlaywright() {
  try {
    const pw = await import('playwright');
    let version = 'installed';
    try {
      const pkg = JSON.parse(
        readFileSync(resolve(process.cwd(), 'node_modules/playwright/package.json'), 'utf8')
      );
      version = pkg.version || version;
    } catch {
      // ignore
    }
    return { playwright: pw, version };
  } catch {
    return null;
  }
}

/** Start a minimal ephemeral static file server rooted at `ca/pid-ca/`. */
function startStaticServer(rootDir = PIDCA_ROOT) {
  return new Promise((resolvePromise, reject) => {
    const server = createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = resolve(rootDir, rel);
      if (!full.startsWith(rootDir) || !existsSync(full) || statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const mime = MIME[extname(full)] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      res.end(readFileSync(full));
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolvePromise({
        server,
        url: `http://127.0.0.1:${addr.port}/index.html`,
      });
    });
  });
}

/**
 * Run a configuration inside headless Chromium via `window.PIDCA`, step
 * synchronously `steps` times, optionally capture a PNG screenshot of the
 * canvas, and return the SHA-256 hash of `grid.states`.
 */
export async function runInBrowser({
  configPatch = {},
  steps = 100,
  screenshotPath = null,
  timeout = 30000,
  headless = true,
} = {}) {
  const loaded = await loadPlaywright();
  if (!loaded) {
    throw new Error(
      'Playwright is not installed. Install it with `npm i -D playwright && npx playwright install chromium`, or omit --browser to use the Pure Node.js engine.'
    );
  }

  const { server, url } = await startStaticServer(PIDCA_ROOT);
  const browser = await loaded.playwright.chromium.launch({ headless });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(timeout);
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.PIDCA && window.PIDCA.simulation));

    const stateBytes = await page.evaluate(
      ({ patch, nSteps }) => {
        const { config, simulation, renderer } = window.PIDCA;
        simulation.pause();
        config.loadJSON(patch);
        simulation.reset();
        for (let i = 0; i < nSteps; i++) simulation.step();
        renderer.draw(simulation);
        return Array.from(new Uint8Array(simulation.grid.states.buffer));
      },
      { patch: configPatch, nSteps: steps }
    );

    if (screenshotPath) {
      mkdirSync(dirname(screenshotPath), { recursive: true });
      const canvas = page.locator('#grid-canvas');
      await canvas.screenshot({ path: screenshotPath });
    }

    const sha256 = createHash('sha256').update(Uint8Array.from(stateBytes)).digest('hex');
    return {
      finalStateSha256: sha256,
      playwrightVersion: loaded.version,
      screenshotPath: screenshotPath ? resolve(screenshotPath) : null,
    };
  } finally {
    await browser.close();
    server.close();
  }
}

export { join };
