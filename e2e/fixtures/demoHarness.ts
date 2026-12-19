import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";
import type { Page } from "@playwright/test";
import { DemoReport } from "../demoReport";
import { DemoNarrator } from "../narrator";
import { createSplashHelpers } from "./splash";
import {
  demoClick,
  demoSelect,
  demoType,
  installDemoCursor,
} from "./uiMotion";

export { demoClick, demoSelect, demoType, installDemoCursor };

const PROJECT_NAME = "pid-ca";
const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
export const DEMO_ROOT = path.join(REPO_ROOT, "demo");
export const SERIES_DIR = path.join(DEMO_ROOT, "series");

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
};

const splash = createSplashHelpers({
  brandLabel: "PID-Regulated Cellular Automaton",
  repoUrl: "https://math.cognotik.com/ca/pid-ca/index.html",
  installCmd: "cd ca/pid-ca && python3 -m http.server 8080",
});

export const { showIntroSplash, showOutroSplash } = splash;

interface StaticServer {
  url: string;
  stop: () => Promise<void>;
}

async function startStaticAppServer(): Promise<StaticServer> {
  const server: Server = createServer((req, res) => {
    const rawUrl = req.url ?? "/";
    const pathname = decodeURIComponent(rawUrl.split("?")[0] ?? "/");
    const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    let filePath = path.resolve(REPO_ROOT, rel);

    if (!filePath.startsWith(REPO_ROOT)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }

    if (existsSync(filePath) && statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }

    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      res.writeHead(404);
      res.end(`Not found: ${pathname}`);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
    const body = readFileSync(filePath);
    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
    });
    res.end(body);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const addr = server.address() as AddressInfo;
  const url = `http://127.0.0.1:${addr.port}/`;

  return {
    url,
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

/**
 * Wait two animation frames so the canvas has rendered the latest state.
 */
export async function waitForRender(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

/**
 * Apply a configuration patch to the live PIDCA instance (for tuning demo
 * playback speed or verified non-blank parameters), optionally resetting the
 * simulation, and re-fit the canvas to the available viewport space.
 */
export async function applyDemoPatch(
  page: Page,
  patch: Record<string, unknown>,
  options: { reset?: boolean } = {},
): Promise<void> {
  const { reset = false } = options;
  await page.evaluate(
    ({ p, shouldReset }) => {
      const pidca = (
        window as unknown as {
          PIDCA?: {
            config: { patch: (v: Record<string, unknown>) => void };
            simulation: { reset: () => void };
            ui: { fitCanvasToSpace: () => void };
          };
        }
      ).PIDCA;
      if (!pidca) throw new Error("window.PIDCA not initialized");
      pidca.config.patch(p);
      if (shouldReset) pidca.simulation.reset();
      pidca.ui.fitCanvasToSpace();
    },
    { p: patch, shouldReset: reset },
  );
  await waitForRender(page);
}

/**
 * Capture a sequence of at least 3 screenshots across an evolving CA segment,
 * waiting for each step milestone before taking a clean viewport screenshot.
 */
export async function captureEvolution(
  page: Page,
  demo: DemoReport,
  stages: ReadonlyArray<{ minSteps: number; slug: string; caption: string }>,
  timeoutMs = 20_000,
): Promise<void> {
  for (const stage of stages) {
    await waitForSteps(page, stage.minSteps, timeoutMs);
    await demo.capture(page, stage.slug, stage.caption, { fullPage: false });
  }
}

/**
 * Wait until the simulation step counter reaches at least `minSteps`.
 */
export async function waitForSteps(
  page: Page,
  minSteps: number,
  timeoutMs = 15_000,
): Promise<void> {
  await page.waitForFunction(
    (target) => {
      const pidca = (
        window as unknown as {
          PIDCA?: { simulation?: { stats?: { step?: number } } };
        }
      ).PIDCA;
      return (pidca?.simulation?.stats?.step ?? 0) >= target;
    },
    minSteps,
    { timeout: timeoutMs },
  );
  await waitForRender(page);
}

/**
 * Click a button in the playback toolbar (`Play`, `Pause`, `Step`, `Reset`, `Clear`, `Reseed`).
 */
export async function clickToolbar(
  page: Page,
  label: string,
  paced: boolean,
  pauseAfterMs = 300,
): Promise<void> {
  const btn = page
    .locator("#playback button")
    .filter({ hasText: new RegExp(`^${label}$`) })
    .first();
  await demoClick(page, btn, paced, pauseAfterMs);
}

/**
 * Ensure the simulation is playing (clicks Play only if currently paused).
 */
export async function ensurePlaying(
  page: Page,
  paced: boolean,
  pauseAfterMs = 250,
): Promise<void> {
  const playBtn = page.locator("#playback button.primary");
  const text = (await playBtn.textContent())?.trim();
  if (text === "Play") {
    await demoClick(page, playBtn, paced, pauseAfterMs);
  }
}

/**
 * Ensure the simulation is paused (clicks Pause only if currently running).
 */
export async function ensurePaused(
  page: Page,
  paced: boolean,
  pauseAfterMs = 200,
): Promise<void> {
  const playBtn = page.locator("#playback button.primary");
  const text = (await playBtn.textContent())?.trim();
  if (text === "Pause") {
    await demoClick(page, playBtn, paced, pauseAfterMs);
  }
}

/**
 * Expand or collapse a side-panel section by its heading text.
 */
export async function setSectionExpanded(
  page: Page,
  heading: string,
  expanded: boolean,
  paced: boolean,
): Promise<void> {
  const section = page
    .locator("#panel section.group")
    .filter({ has: page.locator("h2", { hasText: heading }) })
    .first();
  await section.scrollIntoViewIfNeeded();
  const isCollapsed = await section.evaluate((el) =>
    el.classList.contains("collapsed"),
  );
  if (isCollapsed === expanded) {
    await demoClick(page, section.locator("h2").first(), paced, 250);
  }
}

/**
 * Select a named preset in "Presets & sharing" and click "Load preset".
 */
export async function loadPreset(
  page: Page,
  presetName: string,
  paced: boolean,
  pauseAfterMs = 350,
): Promise<void> {
  await setSectionExpanded(page, "Presets & sharing", true, paced);
  const section = page
    .locator("#panel section.group")
    .filter({ has: page.locator("h2", { hasText: "Presets & sharing" }) })
    .first();
  const select = section.locator("select").first();
  await demoSelect(page, select, { label: presetName }, paced, 220);
  await demoClick(
    page,
    section.getByRole("button", { name: "Load preset" }),
    paced,
    pauseAfterMs,
  );
  await waitForRender(page);
}

/**
 * Smoothly click a normalized (fx, fy) point inside `#grid-canvas`.
 */
export async function demoClickCanvas(
  page: Page,
  fx: number,
  fy: number,
  paced: boolean,
  pauseAfterMs = 350,
): Promise<void> {
  const box = await page.locator("#grid-canvas").boundingBox();
  if (!box) throw new Error("Canvas #grid-canvas not found or not visible");
  const x = box.x + box.width * fx;
  const y = box.y + box.height * fy;

  if (!paced) {
    await page.mouse.click(x, y);
    return;
  }

  await page.mouse.move(x, y, { steps: 14 });
  await page.waitForTimeout(140);
  await page.mouse.click(x, y);
  await page.waitForTimeout(pauseAfterMs);
}

/**
 * Smoothly drag across `#grid-canvas` (optionally holding Shift to erase).
 */
export async function demoDragCanvas(
  page: Page,
  fromFx: number,
  fromFy: number,
  toFx: number,
  toFy: number,
  paced: boolean,
  options: { shift?: boolean; pauseAfterMs?: number } = {},
): Promise<void> {
  const { shift = false, pauseAfterMs = 350 } = options;
  const box = await page.locator("#grid-canvas").boundingBox();
  if (!box) throw new Error("Canvas #grid-canvas not found or not visible");
  const x0 = box.x + box.width * fromFx;
  const y0 = box.y + box.height * fromFy;
  const x1 = box.x + box.width * toFx;
  const y1 = box.y + box.height * toFy;

  if (shift) await page.keyboard.down("Shift");
  try {
    await page.mouse.move(x0, y0, { steps: paced ? 12 : 1 });
    await page.mouse.down();
    await page.mouse.move(x1, y1, { steps: paced ? 24 : 5 });
    await page.mouse.up();
  } finally {
    if (shift) await page.keyboard.up("Shift");
  }
  if (paced) {
    await page.waitForTimeout(pauseAfterMs);
  }
}

export interface EpisodeContext {
  slug: string;
  title: string;
  appUrl: string;
  demo: DemoReport;
  narrator: DemoNarrator;
  stopAll: (passed: boolean, rawVideoPath?: string) => Promise<void>;
}

export async function setupEpisode(options: {
  slug: string;
  title: string;
  narrationLines: readonly string[];
}): Promise<EpisodeContext> {
  const episodeDir = path.join(SERIES_DIR, options.slug);
  const demo = new DemoReport({
    demoDir: episodeDir,
    demoRoot: DEMO_ROOT,
    title: options.title,
    projectName: PROJECT_NAME,
  });
  const narrator = new DemoNarrator();

  demo.init();
  await narrator.prerender(options.narrationLines);

  if (process.env.DEMO_THEME?.trim()) {
    demo.setTheme(process.env.DEMO_THEME.trim());
  }

  const server = await startStaticAppServer();

  return {
    slug: options.slug,
    title: options.title,
    appUrl: server.url,
    demo,
    narrator,
    stopAll: async (passed: boolean, rawVideoPath?: string) => {
      try {
        if (passed && narrator.enabled && rawVideoPath) {
          const composed = narrator.composeVideo(
            rawVideoPath,
            demo.demoDir,
            "video",
          );
          demo.setVideo({
            videoRelPath: path.basename(composed.videoPath),
            srtRelPath: path.basename(composed.srtPath),
            vttRelPath: path.basename(composed.vttPath),
            ttsProvider: composed.provider,
            durationSec: composed.durationSec,
            cueCount: composed.cueCount,
          });
        }
      } finally {
        narrator.cleanup();
        demo.write();
        await server.stop();
      }
    },
  };
}
