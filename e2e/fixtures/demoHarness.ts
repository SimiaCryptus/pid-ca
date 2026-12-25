import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";
import type { Locator, Page } from "@playwright/test";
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
const MATH_ROOT = path.resolve(REPO_ROOT, "..", "..");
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
  repoUrl: "https://math.cognotik.com/pid-ca/explore/",
  installCmd: "cd Math && python3 -m http.server 8080",
});

export const { showIntroSplash, showOutroSplash } = splash;

interface StaticServer {
  url: string;
  stop: () => Promise<void>;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function startStaticAppServer(): Promise<StaticServer> {
  const server: Server = createServer((req, res) => {
    const rawUrl = req.url ?? "/";
    const pathname = decodeURIComponent(rawUrl.split("?")[0] ?? "/");
    const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    let filePath = path.resolve(MATH_ROOT, rel);

    if (!filePath.startsWith(MATH_ROOT)) {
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
  const url = `http://127.0.0.1:${addr.port}/experiments/pid-ca/index.html`;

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
 * Wait until the shared Math experiment shell and PID-CA runtime are ready.
 */
export async function waitForAppReady(page: Page): Promise<void> {
  await page.locator("#grid-canvas").waitFor({ state: "visible" });
  await page.waitForFunction(() => {
    const w = window as unknown as {
      PIDCA?: { simulation?: unknown; ui?: unknown; config?: unknown };
      ExperimentUI?: unknown;
    };
    return Boolean(w.PIDCA?.simulation && w.PIDCA?.ui && w.ExperimentUI);
  });
  await waitForRender(page);
}

/**
 * Read the current telemetry fields displayed in the floating HUD `#status`.
 */
export async function readStatus(page: Page): Promise<Record<string, string>> {
  return page.evaluate(() => {
    const out: Record<string, string> = {};
    document.querySelectorAll("#status .stat").forEach((node) => {
      const label = node.querySelector(".stat-label")?.textContent?.trim();
      const value = node.querySelector(".stat-value")?.textContent?.trim();
      if (label) out[label] = value ?? "";
    });
    return out;
  });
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
 * Click a button in the floating HUD playback toolbar (`Play`, `Pause`, `Step`,
 * `Reset`, `Clear`, `Reseed`, `Fullscreen`).
 */
export async function clickToolbar(
  page: Page,
  label: string,
  paced: boolean,
  pauseAfterMs = 300,
): Promise<void> {
  const btn = page
    .locator("#playback button")
    .filter({ hasText: new RegExp(`(?:^|\\s)${escapeRegex(label)}$`) })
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
  const playBtn = page.locator("#playback button.exp-btn-primary");
  const text = (await playBtn.textContent())?.trim() ?? "";
  if (text.includes("Play")) {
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
  const playBtn = page.locator("#playback button.exp-btn-primary");
  const text = (await playBtn.textContent())?.trim() ?? "";
  if (text.includes("Pause")) {
    await demoClick(page, playBtn, paced, pauseAfterMs);
  }
}

/**
 * Open the centralized `.exp-settings-popup` if it is currently closed.
 */
export async function openSettings(
  page: Page,
  paced: boolean,
  pauseAfterMs = 240,
): Promise<void> {
  const popup = page.locator("#panel.exp-settings-popup");
  if (await popup.isHidden()) {
    await demoClick(page, page.locator("#btn-settings"), paced, pauseAfterMs);
    await popup.waitFor({ state: "visible" });
  }
}

/**
 * Close the centralized `.exp-settings-popup` if it is currently open.
 */
export async function closeSettings(
  page: Page,
  paced: boolean,
  pauseAfterMs = 200,
): Promise<void> {
  const popup = page.locator("#panel.exp-settings-popup");
  if (await popup.isVisible()) {
    await demoClick(
      page,
      page.locator("#btn-close-settings"),
      paced,
      pauseAfterMs,
    );
    await popup.waitFor({ state: "hidden" });
    await waitForRender(page);
  }
}

/**
 * Dock or undock the `.exp-settings-popup` (`data-dock="right"` vs `"float"`).
 */
export async function setSettingsDocked(
  page: Page,
  docked: boolean,
  paced: boolean,
  pauseAfterMs = 240,
): Promise<void> {
  await openSettings(page, paced, 180);
  const currentDock = await page.locator("#app").getAttribute("data-dock");
  const isDocked = currentDock === "right" || currentDock === "left";
  if (isDocked !== docked) {
    await demoClick(page, page.locator("#btn-dock"), paced, pauseAfterMs);
    await waitForRender(page);
  }
}

/**
 * Switch to a tab inside `.exp-settings-popup` by short id (`sim`, `tools`,
 * `vis`, `embed`, `about`), full id (`tab-sim`), or visible label (`Embed`).
 */
export async function selectSettingsTab(
  page: Page,
  tab: string,
  paced: boolean,
  pauseAfterMs = 200,
): Promise<void> {
  await openSettings(page, paced, 180);
  const normalizedId = tab.startsWith("tab-") ? tab : `tab-${tab.toLowerCase()}`;
  const byId = page.locator(`#panel [role="tab"]#${normalizedId}`);
  const tabBtn =
    (await byId.count()) > 0
      ? byId.first()
      : page
          .locator('#panel [role="tab"]')
          .filter({ hasText: new RegExp(`^${escapeRegex(tab)}$`, "i") })
          .first();
  const selected = await tabBtn.getAttribute("aria-selected");
  if (selected !== "true") {
    await demoClick(page, tabBtn, paced, pauseAfterMs);
  }
  const controlsId = await tabBtn.getAttribute("aria-controls");
  if (controlsId) {
    await page.locator(`#${controlsId}`).waitFor({ state: "visible" });
  }
}

/**
 * Expand or collapse a `<details class="exp-section">` inside the Settings
 * popup by its `<summary>` heading text. Automatically opens Settings and
 * switches to the tab containing that section.
 */
export async function setSectionExpanded(
  page: Page,
  heading: string,
  expanded: boolean,
  paced: boolean,
): Promise<Locator> {
  await openSettings(page, paced, 180);

  const section = page
    .locator("#panel details.exp-section")
    .filter({
      has: page.locator("> summary.exp-section-summary", {
        hasText: new RegExp(`^${escapeRegex(heading)}$`),
      }),
    })
    .first();

  const tabId = await section.evaluate((el) => {
    const tabPanel = el.closest('[role="tabpanel"]');
    return tabPanel?.getAttribute("aria-labelledby") ?? null;
  });
  if (tabId) {
    await selectSettingsTab(page, tabId, paced, 180);
  }

  const isOpen = await section.evaluate((el) => (el as HTMLDetailsElement).open);
  if (isOpen !== expanded) {
    const summary = section.locator("> summary.exp-section-summary").first();
    await summary.scrollIntoViewIfNeeded();
    await demoClick(page, summary, paced, 240);
  }
  return section;
}

/**
 * Ensure a control (possibly inside a closed Settings popup, inactive tab, or
 * collapsed `<details class="exp-section">`) is visible and scrolled into view.
 */
export async function ensureControlVisible(
  page: Page,
  control: Locator,
  paced: boolean,
): Promise<void> {
  const meta = await control.evaluate((el) => {
    const inPanel = Boolean(el.closest("#panel.exp-settings-popup"));
    const tabPanel = el.closest('[role="tabpanel"]');
    const tabId = tabPanel?.getAttribute("aria-labelledby") ?? null;
    const details = el.closest("details.exp-section") as HTMLDetailsElement | null;
    const sectionId = details?.dataset.sectionId ?? null;
    const sectionOpen = details ? details.open : true;
    return { inPanel, tabId, sectionId, sectionOpen };
  });

  if (meta.inPanel) {
    await openSettings(page, paced, 180);
    if (meta.tabId) {
      await selectSettingsTab(page, meta.tabId, paced, 180);
    }
    if (meta.sectionId && !meta.sectionOpen) {
      const summary = page
        .locator(
          `#panel details.exp-section[data-section-id="${meta.sectionId}"] > summary.exp-section-summary`,
        )
        .first();
      await summary.scrollIntoViewIfNeeded();
      await demoClick(page, summary, paced, 220);
    }
  }

  await control.scrollIntoViewIfNeeded();
  await control.waitFor({ state: "visible" });
}

/**
 * Select a named preset in Settings -> Simulation -> Presets and click
 * "Load preset". Closes Settings afterward by default so hero canvas shots
 * remain unobstructed.
 */
export async function loadPreset(
  page: Page,
  presetName: string,
  paced: boolean,
  pauseAfterMs = 350,
  options: { closeAfter?: boolean } = {},
): Promise<void> {
  const { closeAfter = true } = options;
  const section = await setSectionExpanded(page, "Presets", true, paced);
  const select = section.locator("select").first();
  await demoSelect(page, select, { label: presetName }, paced, 220);
  await demoClick(
    page,
    section.getByRole("button", { name: "Load preset" }),
    paced,
    pauseAfterMs,
  );
  if (closeAfter) {
    await closeSettings(page, paced, 180);
  }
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
