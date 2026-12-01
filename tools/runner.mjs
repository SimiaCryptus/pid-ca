/* global Buffer, performance, process */
/**
 * runner.mjs — pure Node.js simulation runner, PNG renderer, and I/O helpers
 * for the PID-CA headless CLI (docs/cli-plan.md).
 */

import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Config } from '../js/config.js';
import { Simulation } from '../js/simulation.js';
import { PRESETS } from '../js/presets.js';
import { setCanvasFactory } from '../js/raster.js';
import { setDitherCanvasFactory } from '../js/dither.js';
import { themeFromConfig, buildStatePalette } from '../js/renderer.js';
import { sampleMetricsRow, summarizeRun } from './metrics.mjs';

let _canvasInitialized = false;

/** Lazily wire `canvas` package into raster.js / dither.js when needed in Node. */
export async function ensureNodeCanvas() {
  if (_canvasInitialized) return true;
  try {
    const mod = await import('canvas');
    const factory = (w, h) => mod.createCanvas(w, h);
    setCanvasFactory(factory);
    setDitherCanvasFactory(factory);
    _canvasInitialized = true;
    return true;
  } catch {
    return false;
  }
}

/** Resolve a preset by case-insensitive exact or substring match. */
export function resolvePreset(name) {
  if (!name) return null;
  const key = String(name).trim().toLowerCase();
  const hit =
    PRESETS.find((p) => p.name.toLowerCase() === key) ||
    PRESETS.find((p) => p.name.toLowerCase().includes(key));
  return hit ? { name: hit.name, config: { ...hit.config } } : null;
}

/**
 * Execute a single deterministic simulation run synchronously in Node.js.
 * Optionally invokes `onSnapshot(sim, step)` at requested snapshot steps.
 */
export async function runSingle({
  configPatch = {},
  steps = 500,
  sampleEvery = 1,
  runIndex = 0,
  sweptParams = {},
  snapshotSteps = null,
  onSnapshot = null,
} = {}) {
  if (configPatch.targetMode === 'text' || configPatch.ditherSource === 'image') {
    await ensureNodeCanvas();
  }

  const t0 = performance.now();
  const config = new Config(configPatch);
  const sim = new Simulation(config);
  const seed = config.get('seed');
  const every = Math.max(1, sampleEvery | 0);
  const totalSteps = Math.max(0, steps | 0);

  const prevStates = new Int8Array(sim.grid.size);
  const rows = [];
  let zeroStreak = 0;

  if (snapshotSteps && snapshotSteps.has(0) && onSnapshot) {
    await onSnapshot(sim, 0);
  }
  rows.push(sampleMetricsRow(sim, { runIndex, seed, prevStates: null }));

  for (let s = 1; s <= totalSteps; s++) {
    prevStates.set(sim.grid.states);
    sim.step();

    // Track exact convergence streak (20 consecutive zero-change steps)
    let changed = false;
    const cur = sim.grid.states;
    for (let i = 0; i < cur.length; i++) {
      if (cur[i] !== prevStates[i]) {
        changed = true;
        break;
      }
    }
    zeroStreak = changed ? 0 : zeroStreak + 1;

    if (s % every === 0 || s === totalSteps) {
      rows.push(sampleMetricsRow(sim, { runIndex, seed, prevStates }));
    }
    if (snapshotSteps && snapshotSteps.has(s) && onSnapshot) {
      await onSnapshot(sim, s);
    }
  }

  const elapsedMs = performance.now() - t0;
  const summary = summarizeRun(sim, rows, {
    runIndex,
    seed,
    steps: totalSteps,
    sampleEvery: every,
    elapsedMs,
    sweptParams,
    zeroStreak,
  });

  return {
    config: config.toJSON(),
    configErrors: config.errors,
    sim,
    rows,
    summary,
  };
}

/**
 * Render `sim.grid` (states + optional overlay) into a nearest-neighbor
 * upscaled RGBA Buffer matching `js/renderer.js`.
 */
export function renderGridToRgba(sim, { cellSize = null } = {}) {
  const cfg = sim.config.all();
  const grid = sim.grid;
  const w = grid.width;
  const h = grid.height;
  const scale = Math.max(1, (cellSize || cfg.cellSize || 4) | 0);
  const theme = themeFromConfig(cfg);
  const pid = cfg.mode === 'pid';
  const dither = cfg.mode === 'dither';
  const palette = dither
    ? theme.dither
    : pid
      ? buildStatePalette(cfg.stateMin, cfg.stateMax, theme)
      : theme.membrane;
  const offset = pid ? -Math.min(0, cfg.stateMin | 0) : 0;

  const outW = w * scale;
  const outH = h * scale;
  const rgba = Buffer.allocUnsafe(outW * outH * 4);
  const states = grid.states;

  const overlayMode = cfg.overlay || 'none';
  let overlayBuf = null;
  if (overlayMode === 'u') overlayBuf = grid.u;
  else if (overlayMode === 'integral') overlayBuf = grid.integral;
  else if (overlayMode === 'error') overlayBuf = grid.error;
  else if (overlayMode === 'target') overlayBuf = grid.targetField;
  else if (overlayMode === 'voltage') overlayBuf = grid.V;

  const overlayScale = Math.max(1e-4, cfg.overlayScale || 8);
  const alpha = theme.overlayAlpha;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const idx = states[i] + offset;
      const base = palette[idx] || palette[0] || [0, 0, 0];
      let r = base[0];
      let g = base[1];
      let b = base[2];

      if (overlayMode === 'target' && dither && grid.targetRGB) {
        const j = i * 3;
        r = grid.targetRGB[j] * 255;
        g = grid.targetRGB[j + 1] * 255;
        b = grid.targetRGB[j + 2] * 255;
      } else if (overlayBuf) {
        let norm;
        if (overlayMode === 'voltage') {
          const span = Math.max(1e-4, cfg.vMax - cfg.vMin);
          norm = (overlayBuf[i] - cfg.vRest) / (span * 0.5);
        } else {
          norm = overlayBuf[i] / overlayScale;
        }
        norm = Math.max(-1, Math.min(1, norm));
        const target = norm >= 0 ? theme.overlayWarm : theme.overlayCold;
        const t = Math.abs(norm);
        const ovR = theme.overlayMid[0] + (target[0] - theme.overlayMid[0]) * t;
        const ovG = theme.overlayMid[1] + (target[1] - theme.overlayMid[1]) * t;
        const ovB = theme.overlayMid[2] + (target[2] - theme.overlayMid[2]) * t;
        r = r * (1 - alpha) + ovR * alpha;
        g = g * (1 - alpha) + ovG * alpha;
        b = b * (1 - alpha) + ovB * alpha;
      }

      const R = Math.max(0, Math.min(255, Math.round(r)));
      const G = Math.max(0, Math.min(255, Math.round(g)));
      const B = Math.max(0, Math.min(255, Math.round(b)));

      if (scale === 1) {
        const p = i * 4;
        rgba[p] = R;
        rgba[p + 1] = G;
        rgba[p + 2] = B;
        rgba[p + 3] = 255;
      } else {
        const py0 = y * scale;
        const px0 = x * scale;
        for (let sy = 0; sy < scale; sy++) {
          let p = ((py0 + sy) * outW + px0) * 4;
          for (let sx = 0; sx < scale; sx++, p += 4) {
            rgba[p] = R;
            rgba[p + 1] = G;
            rgba[p + 2] = B;
            rgba[p + 3] = 255;
          }
        }
      }
    }
  }

  return { width: outW, height: outH, rgba };
}

/**
 * Render `sim.grid` (states + optional overlay) directly to a PNG file using
 * `sharp` with nearest-neighbor upscaling matching `js/renderer.js`.
 */
export async function renderGridToPng(sim, outPath, { cellSize = null } = {}) {
  const { default: sharp } = await import('sharp');
  const { width, height, rgba } = renderGridToRgba(sim, { cellSize });
  mkdirSync(dirname(outPath), { recursive: true });
  await sharp(rgba, { raw: { width, height, channels: 4 } })
    .png()
    .toFile(outPath);
  return { width, height, path: resolve(outPath) };
}

/**
 * Encode an array of same-sized RGBA frame buffers into a looping animated GIF
 * using `sharp` multi-page raw input (`pageHeight`).
 */
export async function writeAnimatedGif(
  frames,
  width,
  height,
  outPath,
  { fps = 12, loop = 0 } = {}
) {
  if (!frames.length) return null;
  const { default: sharp } = await import('sharp');
  const n = frames.length;
  const delayMs = Math.max(20, Math.round(1000 / Math.max(0.5, fps)));
  const stacked = Buffer.concat(frames);
  mkdirSync(dirname(outPath), { recursive: true });
  await sharp(stacked, {
    raw: { width, height: height * n, channels: 4, pageHeight: height },
  })
    .gif({ delay: Array(n).fill(delayMs), loop })
    .toFile(outPath);
  return { width, height, frames: n, delayMs, path: resolve(outPath) };
}

/**
 * Composite an array of same-sized RGBA frames horizontally into a single
 * evolutionary filmstrip PNG separated by `gap` pixels.
 */
export async function writeFilmstripPng(
  frames,
  width,
  height,
  outPath,
  { gap = 4, background = [10, 14, 20, 255] } = {}
) {
  if (!frames.length) return null;
  const { default: sharp } = await import('sharp');
  const n = frames.length;
  const totalW = width * n + gap * Math.max(0, n - 1);
  const out = Buffer.allocUnsafe(totalW * height * 4);
  for (let p = 0; p < out.length; p += 4) {
    out[p] = background[0];
    out[p + 1] = background[1];
    out[p + 2] = background[2];
    out[p + 3] = background[3];
  }
  const rowBytes = width * 4;
  for (let f = 0; f < n; f++) {
    const src = frames[f];
    const xOff = f * (width + gap);
    for (let y = 0; y < height; y++) {
      src.copy(out, (y * totalW + xOff) * 4, y * rowBytes, (y + 1) * rowBytes);
    }
  }
  mkdirSync(dirname(outPath), { recursive: true });
  await sharp(out, { raw: { width: totalW, height, channels: 4 } })
    .png()
    .toFile(outPath);
  return { width: totalW, height, frames: n, path: resolve(outPath) };
}

/** Format an array of flat row objects as JSONL, CSV, or pretty JSON. */
export function formatRows(rows, format = 'jsonl') {
  if (format === 'json') return JSON.stringify(rows, null, 2) + '\n';
  if (format === 'csv') {
    if (!rows.length) return '';
    const keys = Object.keys(rows[0]);
    const esc = (v) => {
      if (v === null || v === undefined) return '';
      const s = String(v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [keys.join(',')];
    for (const r of rows) lines.push(keys.map((k) => esc(r[k])).join(','));
    return lines.join('\n') + '\n';
  }
  return rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '');
}

/** Write `rows` to `<dir>/<stem>.<ext>` matching `format`. */
export function writeTable(dir, stem, rows, format = 'jsonl') {
  const ext = format === 'csv' ? 'csv' : format === 'json' ? 'json' : 'jsonl';
  const filePath = resolve(dir, `${stem}.${ext}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(filePath, formatRows(rows, format), 'utf8');
  return filePath;
}

/** Build run provenance metadata (`run-meta.json`, docs/cli-plan.md §4). */
export function buildRunMeta({
  runId,
  command,
  wallClockMs,
  totalRuns,
  configErrors = [],
  playwrightVersion = null,
}) {
  let gitSha = null;
  let gitDirty = null;
  try {
    gitSha = execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
    const status = execSync('git status --porcelain', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
    gitDirty = status.length > 0;
  } catch {
    // non-git environment
  }
  return {
    runId,
    gitSha,
    gitDirty,
    nodeVersion: process.version,
    playwrightVersion,
    timestamp: new Date().toISOString(),
    command,
    wallClockMs: Math.round(wallClockMs * 100) / 100,
    totalRuns,
    configErrors,
  };
}
