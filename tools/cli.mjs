#!/usr/bin/env node
/* global console, performance, process */
/**
 * cli.mjs — Headless CLI and batch automation harness for ca/pid-ca
 * (implements docs/cli-plan.md).
 *
 * Subcommands:
 *   run     Execute a single deterministic run and emit timeseries + summary.
 *   sweep   Execute a multi-seed parameter grid across worker_threads.
 *   render  Capture deterministic PNG snapshots (Node `sharp` or Playwright).
 *   verify  Run determinism, invariant, performance, and optional browser parity checks.
 *
 * Exit codes:
 *   0  Success
 *   1  Runtime or I/O error
 *   2  Invalid CLI arguments or strict config validation error
 *   3  Verification / parity / invariant assertion failure
 */

import { parseArgs } from 'node:util';
import { cpus } from 'node:os';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';

import { maxNeighborCount } from '../js/config.js';
import { PRESETS } from '../js/presets.js';
import {
  resolvePreset,
  runSingle,
  renderGridToRgba,
  renderGridToPng,
  writeAnimatedGif,
  writeFilmstripPng,
  writeTable,
  buildRunMeta,
} from './runner.mjs';
import { loadPlaywright, runInBrowser } from './browser-bridge.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WORKER_PATH = resolve(__dirname, 'sweep-worker.mjs');

/** CLI flag definitions mapped 1-to-1 to docs/cli-plan.md §3.2. */
const OPTIONS = {
  help: { type: 'boolean', short: 'h', default: false },
  preset: { type: 'string' },
  config: { type: 'string' },
  mode: { type: 'string' },
  width: { type: 'string' },
  height: { type: 'string' },
  boundary: { type: 'string' },
  neighborhood: { type: 'string' },
  radius: { type: 'string' },
  mask: { type: 'string' },
  'neighbor-metric': { type: 'string' },
  'active-predicate': { type: 'string' },
  'target-mode': { type: 'string' },
  target: { type: 'string' },
  'target-amplitude': { type: 'string' },
  'target-period': { type: 'string' },
  kp: { type: 'string' },
  ki: { type: 'string' },
  kd: { type: 'string' },
  'no-integral-clamp': { type: 'boolean', default: false },
  'integral-min': { type: 'string' },
  'integral-max': { type: 'string' },
  'state-min': { type: 'string' },
  'state-max': { type: 'string' },
  expression: { type: 'string' },
  theta: { type: 'string' },
  'band-a': { type: 'string' },
  'band-b': { type: 'string' },
  'sigmoid-scale': { type: 'string' },
  'level-gain': { type: 'string' },
  init: { type: 'string' },
  density: { type: 'string' },
  'perturb-init': { type: 'string' },
  'perturb-sigma': { type: 'string' },
  'k-leak': { type: 'string' },
  'k-coupling': { type: 'string' },
  'k-release': { type: 'string' },
  'min-open-ticks': { type: 'string' },
  'reset-period': { type: 'string' },
  'v-target': { type: 'string' },
  'noise-amplitude': { type: 'string' },
  'dither-palette': { type: 'string' },
  'dither-hysteresis': { type: 'string' },
  'dither-temp': { type: 'string' },
  'dither-rate': { type: 'string' },
  overlay: { type: 'string' },
  'cell-size': { type: 'string' },
  seed: { type: 'string' },
  steps: { type: 'string' },
  'sample-every': { type: 'string' },
  'snapshot-steps': { type: 'string' },
  'snapshot-every': { type: 'string' },
  filmstrip: { type: 'boolean', default: false },
  gif: { type: 'boolean', default: false },
  'gif-every': { type: 'string' },
  fps: { type: 'string' },
  out: { type: 'string' },
  format: { type: 'string', default: 'jsonl' },
  concurrency: { type: 'string' },
  'no-timeseries': { type: 'boolean', default: false },
  modes: { type: 'string' },
  browser: { type: 'boolean', default: false },
  headless: { type: 'boolean', default: true },
  timeout: { type: 'string', default: '30000' },
  strict: { type: 'boolean', default: false },
  quiet: { type: 'boolean', default: false },
};

const FLAG_TO_CONFIG = [
  ['mode', 'mode', 'str'],
  ['width', 'gridWidth', 'int'],
  ['height', 'gridHeight', 'int'],
  ['boundary', 'boundary', 'str'],
  ['neighborhood', 'neighborhood', 'str'],
  ['radius', 'radius', 'int'],
  ['mask', 'neighborhoodMask', 'str'],
  ['neighbor-metric', 'neighborMetric', 'str'],
  ['active-predicate', 'activePredicate', 'str'],
  ['target-mode', 'targetMode', 'str'],
  ['target', 'target', 'float'],
  ['target-amplitude', 'targetAmplitude', 'float'],
  ['target-period', 'targetPeriod', 'int'],
  ['kp', 'kp', 'float'],
  ['ki', 'ki', 'float'],
  ['kd', 'kd', 'float'],
  ['integral-min', 'integralMin', 'float'],
  ['integral-max', 'integralMax', 'float'],
  ['state-min', 'stateMin', 'int'],
  ['state-max', 'stateMax', 'int'],
  ['expression', 'expression', 'str'],
  ['theta', 'theta', 'float'],
  ['band-a', 'bandA', 'float'],
  ['band-b', 'bandB', 'float'],
  ['sigmoid-scale', 'sigmoidScale', 'float'],
  ['level-gain', 'levelGain', 'float'],
  ['density', 'initialDensity', 'float'],
  ['perturb-init', 'perturbInit', 'str'],
  ['perturb-sigma', 'perturbSigma', 'float'],
  ['k-leak', 'kLeak', 'float'],
  ['k-coupling', 'kCoupling', 'float'],
  ['k-release', 'kRelease', 'float'],
  ['min-open-ticks', 'minOpenTicks', 'int'],
  ['reset-period', 'resetPeriod', 'int'],
  ['v-target', 'vTarget', 'float'],
  ['noise-amplitude', 'noiseAmplitude', 'float'],
  ['dither-palette', 'ditherPalette', 'str'],
  ['dither-hysteresis', 'ditherHysteresis', 'float'],
  ['dither-temp', 'ditherTemperature', 'float'],
  ['dither-rate', 'ditherUpdateRate', 'float'],
  ['overlay', 'overlay', 'str'],
  ['cell-size', 'cellSize', 'int'],
  ['seed', 'seed', 'int'],
];

function printUsage() {
  console.log(`PID-CA Headless CLI (ca/pid-ca/tools/cli.mjs)

Usage:
  node ca/pid-ca/tools/cli.mjs <subcommand> [options]

Subcommands:
  run      Execute a single simulation and write timeseries + summary + run-meta.json
  sweep    Execute a batch parameter grid from --config <sweep.json> across worker threads
  render   Capture deterministic PNG snapshots (Node sharp, or --browser via Playwright)
  verify   Run determinism, invariant, performance, and optional --browser parity checks

Common options:
  --preset <name>         Base preset from js/presets.js (substring match)
  --config <path>         JSON config patch (or sweep manifest for 'sweep')
  --mode <enum>           pid | membrane-only | pid-homeostat | dither
  --seed <int>            Mulberry32 PRNG seed (default: 1234)
  --steps <int>           Number of synchronous steps (default: 500)
  --sample-every <int>    Sample timeseries every k steps (default: 1)
  --out <dir>             Output directory (default: ca/pid-ca/results/<run-id>)
  --format <enum>         jsonl | csv | json (default: jsonl)
  --concurrency <int>     Worker threads for sweep (default: CPU count)
  --snapshot-steps <csv>  Step numbers to render as PNGs (e.g. 0,100,500)
  --snapshot-every <int>  Capture a PNG snapshot every k steps over the evolution
  --filmstrip             Composite captured snapshots horizontally into filmstrip.png
  --gif                   Capture an animated evolution.gif over the run
  --gif-every <int>       Step stride between GIF frames (default: auto, <=100 frames)
  --fps <float>           Playback FPS for animated GIF (default: 12)
  --browser               Use Playwright headless Chromium (render / verify)
  --strict                Exit with code 2 on any config validation warning
  --quiet                 Suppress progress logs on stderr
  -h, --help              Show this help message
`);
}

function makeRunId(prefix = 'run') {
  const iso = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return `${iso}-${prefix}`;
}

function parseNumberStrict(name, raw, isInt) {
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    throw new CliUsageError(`--${name} must be a finite number (got "${raw}")`);
  }
  return isInt ? Math.round(n) : n;
}

class CliUsageError extends Error {
  constructor(msg) {
    super(msg);
    this.exitCode = 2;
  }
}

class CliVerifyError extends Error {
  constructor(msg) {
    super(msg);
    this.exitCode = 3;
  }
}

/** Build a merged config patch from --preset, --config JSON, and CLI flags. */
function buildConfigPatch(values) {
  let patch = {};
  if (values.preset) {
    const found = resolvePreset(values.preset);
    if (!found) {
      throw new CliUsageError(
        `Unknown preset "${values.preset}". Available presets:\n  - ${PRESETS.map((p) => p.name).join('\n  - ')}`
      );
    }
    patch = { ...found.config };
  }
  if (values.config) {
    let raw;
    try {
      raw = JSON.parse(readFileSync(resolve(values.config), 'utf8'));
    } catch (err) {
      throw new CliUsageError(`Could not read --config "${values.config}": ${err.message}`);
    }
    patch = { ...patch, ...raw };
  }
  for (const [flag, key, kind] of FLAG_TO_CONFIG) {
    if (values[flag] === undefined) continue;
    if (kind === 'str') patch[key] = values[flag];
    else patch[key] = parseNumberStrict(flag, values[flag], kind === 'int');
  }
  if (values['no-integral-clamp']) {
    patch.integralClamp = false;
  }
  if (values.init !== undefined) {
    const mode = patch.mode || 'pid';
    if (mode === 'dither') patch.ditherInit = values.init;
    else if (mode === 'membrane-only' || mode === 'pid-homeostat') patch.membraneInit = values.init;
    else patch.initialCondition = values.init;
  }
  return patch;
}

function resolveOutDir(values, prefix) {
  if (values.out) return resolve(values.out);
  return resolve(__dirname, '..', 'results', makeRunId(prefix));
}

function log(values, msg) {
  if (!values.quiet) process.stderr.write(msg + '\n');
}

// ------------------------------------------------------------------ run
async function cmdRun(values) {
  const format = values.format || 'jsonl';
  if (!['jsonl', 'csv', 'json'].includes(format)) {
    throw new CliUsageError(`Invalid --format "${format}" (expected jsonl | csv | json)`);
  }
  const steps = values.steps !== undefined ? parseNumberStrict('steps', values.steps, true) : 500;
  const sampleEvery =
    values['sample-every'] !== undefined
      ? parseNumberStrict('sample-every', values['sample-every'], true)
      : 1;
  const patch = buildConfigPatch(values);
  const outDir = resolveOutDir(values, patch.mode || 'pid');
  const wantVisuals = Boolean(
    values['snapshot-steps'] || values['snapshot-every'] || values.filmstrip || values.gif
  );
  const plan = wantVisuals ? collectCapturePlan(values, steps) : null;
  const cellSize = values['cell-size']
    ? parseNumberStrict('cell-size', values['cell-size'], true)
    : null;
  const framesDir = resolve(outDir, 'frames');
  const renderedPngs = [];
  const filmstripFrames = [];
  const gifFrames = [];
  let frameW = 0;
  let frameH = 0;

  const t0 = performance.now();
  const res = await runSingle({
    configPatch: patch,
    steps: plan ? plan.maxStep : steps,
    sampleEvery,
    runIndex: 0,
    snapshotSteps: plan ? plan.union : null,
    onSnapshot: plan
      ? async (sim, s) => {
          const needRgba = values.filmstrip || plan.gifSet.has(s);
          const rendered = needRgba ? renderGridToRgba(sim, { cellSize }) : null;
          if (rendered) {
            frameW = rendered.width;
            frameH = rendered.height;
          }
          if (plan.pngSet.has(s)) {
            const pngPath = resolve(framesDir, `step-${String(s).padStart(4, '0')}.png`);
            const info = await renderGridToPng(sim, pngPath, { cellSize });
            renderedPngs.push(info.path);
            if (values.filmstrip && rendered) filmstripFrames.push(rendered.rgba);
          }
          if (plan.gifSet.has(s) && rendered) gifFrames.push(rendered.rgba);
        }
      : null,
  });

  if (values.filmstrip && filmstripFrames.length) {
    await writeFilmstripPng(filmstripFrames, frameW, frameH, resolve(outDir, 'filmstrip.png'));
  }
  if (values.gif && gifFrames.length) {
    await writeAnimatedGif(gifFrames, frameW, frameH, resolve(outDir, 'evolution.gif'), {
      fps: plan.fps,
    });
  }
  const wallClockMs = performance.now() - t0;

  if (values.strict && res.configErrors.length) {
    throw new CliUsageError(`Config validation errors:\n  - ${res.configErrors.join('\n  - ')}`);
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, 'config.json'), JSON.stringify(res.config, null, 2) + '\n', 'utf8');
  const summaryPath = writeTable(outDir, 'summary', [res.summary], format);
  const tsPath = values['no-timeseries']
    ? null
    : writeTable(outDir, 'timeseries', res.rows, format);

  const meta = buildRunMeta({
    runId: outDir.split('/').pop(),
    command: process.argv.slice(1).join(' '),
    wallClockMs,
    totalRuns: 1,
    configErrors: res.configErrors,
  });
  writeFileSync(resolve(outDir, 'run-meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');

  log(
    values,
    `[run] mode=${res.config.mode} ${res.config.gridWidth}x${res.config.gridHeight} steps=${steps} seed=${res.config.seed} sha256=${res.summary.finalStateSha256.slice(0, 12)} (${wallClockMs.toFixed(1)} ms)`
  );
  log(values, `[run] wrote ${summaryPath}${tsPath ? ' and ' + tsPath : ''}`);
}

// ------------------------------------------------------------------ sweep
function cartesianProduct(gridObj) {
  const keys = Object.keys(gridObj || {});
  if (!keys.length) return [{}];
  let acc = [{}];
  for (const k of keys) {
    const vals = Array.isArray(gridObj[k]) ? gridObj[k] : [gridObj[k]];
    const next = [];
    for (const item of acc) {
      for (const v of vals) next.push({ ...item, [k]: v });
    }
    acc = next;
  }
  return acc;
}

function runWorkerBatch(jobs, { steps, sampleEvery, includeTimeseries }) {
  return new Promise((resolvePromise, reject) => {
    const worker = new Worker(WORKER_PATH, {
      workerData: { jobs, steps, sampleEvery, includeTimeseries },
    });
    worker.on('message', (msg) => {
      if (msg && msg.error) reject(new Error(msg.error));
      else resolvePromise(msg);
    });
    worker.on('error', reject);
    worker.on('exit', (code) => {
      if (code !== 0) reject(new Error(`Sweep worker exited with code ${code}`));
    });
  });
}

async function cmdSweep(values) {
  if (!values.config) {
    throw new CliUsageError('sweep requires --config <sweep.json>');
  }
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(resolve(values.config), 'utf8'));
  } catch (err) {
    throw new CliUsageError(`Could not read sweep manifest "${values.config}": ${err.message}`);
  }

  const format = values.format || 'jsonl';
  if (!['jsonl', 'csv', 'json'].includes(format)) {
    throw new CliUsageError(`Invalid --format "${format}" (expected jsonl | csv | json)`);
  }

  const baseConfig = manifest.baseConfig || {};
  const steps =
    values.steps !== undefined
      ? parseNumberStrict('steps', values.steps, true)
      : Number(manifest.steps ?? 500);
  const sampleEvery =
    values['sample-every'] !== undefined
      ? parseNumberStrict('sample-every', values['sample-every'], true)
      : Number(manifest.sampleEvery ?? 10);
  const seeds = Array.isArray(manifest.seeds) && manifest.seeds.length ? manifest.seeds : [1234];
  const combos = cartesianProduct(manifest.grid || {});
  const includeTimeseries = !values['no-timeseries'];

  const jobs = [];
  let runIndex = 0;
  for (const combo of combos) {
    for (const seed of seeds) {
      jobs.push({
        runIndex: runIndex++,
        sweptParams: combo,
        config: { ...baseConfig, ...combo, seed },
      });
    }
  }

  const concurrency = Math.max(
    1,
    Math.min(
      jobs.length,
      values.concurrency !== undefined
        ? parseNumberStrict('concurrency', values.concurrency, true)
        : cpus().length
    )
  );

  const outDir = resolveOutDir(values, manifest.name || 'sweep');
  log(
    values,
    `[sweep] "${manifest.name || 'unnamed'}": ${jobs.length} runs (${combos.length} params × ${seeds.length} seeds), steps=${steps}, concurrency=${concurrency}`
  );

  const t0 = performance.now();
  const buckets = Array.from({ length: concurrency }, () => []);
  jobs.forEach((j, idx) => buckets[idx % concurrency].push(j));

  const results = await Promise.all(
    buckets.map((b) => runWorkerBatch(b, { steps, sampleEvery, includeTimeseries }))
  );
  const wallClockMs = performance.now() - t0;

  const summaries = results
    .flatMap((r) => r.summaries)
    .sort((a, b) => a.runIndex - b.runIndex);
  const timeseries = results
    .flatMap((r) => r.timeseries)
    .sort((a, b) => a.runIndex - b.runIndex || a.step - b.step);
  const configErrors = results.flatMap((r) => r.configErrors);

  mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, 'config.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  const summaryPath = writeTable(outDir, 'summary', summaries, format);
  const tsPath = includeTimeseries ? writeTable(outDir, 'timeseries', timeseries, format) : null;

  const meta = buildRunMeta({
    runId: outDir.split('/').pop(),
    command: process.argv.slice(1).join(' '),
    wallClockMs,
    totalRuns: jobs.length,
    configErrors,
  });
  writeFileSync(resolve(outDir, 'run-meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');

  log(
    values,
    `[sweep] completed ${jobs.length} runs in ${wallClockMs.toFixed(1)} ms (${(wallClockMs / Math.max(1, jobs.length)).toFixed(1)} ms/run)`
  );
  log(values, `[sweep] wrote ${summaryPath}${tsPath ? ' and ' + tsPath : ''}`);
}

// ------------------------------------------------------------------ render
function collectCapturePlan(values, defaultSteps = 200) {
  const steps =
    values.steps !== undefined ? parseNumberStrict('steps', values.steps, true) : defaultSteps;
  const pngSet = new Set();

  if (values['snapshot-steps']) {
    for (const tok of values['snapshot-steps'].split(',')) {
      const trimmed = tok.trim();
      if (trimmed) pngSet.add(parseNumberStrict('snapshot-steps', trimmed, true));
    }
  }
  if (values['snapshot-every']) {
    const every = Math.max(1, parseNumberStrict('snapshot-every', values['snapshot-every'], true));
    for (let s = 0; s <= steps; s += every) pngSet.add(s);
    pngSet.add(steps);
  }
  if (!pngSet.size && !values.gif) {
    // Default evolutionary snapshots when neither --snapshot-steps nor --snapshot-every is given
    const count = 5;
    for (let i = 0; i <= count; i++) pngSet.add(Math.round((steps * i) / count));
  }

  const gifSet = new Set();
  if (values.gif) {
    const gifEvery =
      values['gif-every'] !== undefined
        ? Math.max(1, parseNumberStrict('gif-every', values['gif-every'], true))
        : steps <= 120
          ? 1
          : Math.max(1, Math.ceil(steps / 100));
    for (let s = 0; s <= steps; s += gifEvery) gifSet.add(s);
    gifSet.add(steps);
  }

  const union = new Set([...pngSet, ...gifSet]);
  const maxStep = Math.max(steps, ...(union.size ? [...union] : [steps]));
  const fps = values.fps !== undefined ? parseNumberStrict('fps', values.fps, false) : 12;

  return { steps, maxStep, pngSet, gifSet, union, fps };
}

async function cmdRender(values) {
  const plan = collectCapturePlan(values, 200);
  const patch = buildConfigPatch(values);
  const outDir = resolveOutDir(values, 'render');
  const framesDir = resolve(outDir, 'frames');
  mkdirSync(framesDir, { recursive: true });

  const pngList = [...plan.pngSet].sort((a, b) => a - b);

  if (values.browser) {
    const timeout = parseNumberStrict('timeout', values.timeout, true);
    const t0 = performance.now();
    const outFiles = [];
    let playwrightVersion = null;
    for (const s of pngList) {
      const pngPath = resolve(framesDir, `step-${String(s).padStart(4, '0')}.png`);
      const res = await runInBrowser({
        configPatch: patch,
        steps: s,
        screenshotPath: pngPath,
        timeout,
        headless: values.headless,
      });
      playwrightVersion = res.playwrightVersion;
      outFiles.push(res.screenshotPath);
    }
    const wallClockMs = performance.now() - t0;
    const meta = buildRunMeta({
      runId: outDir.split('/').pop(),
      command: process.argv.slice(1).join(' '),
      wallClockMs,
      totalRuns: pngList.length,
      playwrightVersion,
    });
    writeFileSync(resolve(outDir, 'run-meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');
    log(values, `[render:browser] wrote ${outFiles.length} PNG(s) in ${wallClockMs.toFixed(1)} ms`);
    return;
  }

  const cellSize = values['cell-size']
    ? parseNumberStrict('cell-size', values['cell-size'], true)
    : null;
  const renderedPngs = [];
  const filmstripFrames = [];
  const gifFrames = [];
  let frameW = 0;
  let frameH = 0;

  const t0 = performance.now();
  const res = await runSingle({
    configPatch: patch,
    steps: plan.maxStep,
    sampleEvery: plan.maxStep || 1,
    snapshotSteps: plan.union,
    onSnapshot: async (sim, s) => {
      const needRgba = values.filmstrip || plan.gifSet.has(s);
      const rendered = needRgba ? renderGridToRgba(sim, { cellSize }) : null;
      if (rendered) {
        frameW = rendered.width;
        frameH = rendered.height;
      }
      if (plan.pngSet.has(s)) {
        const pngPath = resolve(framesDir, `step-${String(s).padStart(4, '0')}.png`);
        const info = await renderGridToPng(sim, pngPath, { cellSize });
        renderedPngs.push(info.path);
        if (values.filmstrip && rendered) filmstripFrames.push(rendered.rgba);
      }
      if (plan.gifSet.has(s) && rendered) {
        gifFrames.push(rendered.rgba);
      }
    },
  });

  let filmstripInfo = null;
  if (values.filmstrip && filmstripFrames.length) {
    filmstripInfo = await writeFilmstripPng(
      filmstripFrames,
      frameW,
      frameH,
      resolve(outDir, 'filmstrip.png')
    );
  }
  let gifInfo = null;
  if (values.gif && gifFrames.length) {
    gifInfo = await writeAnimatedGif(
      gifFrames,
      frameW,
      frameH,
      resolve(outDir, 'evolution.gif'),
      { fps: plan.fps }
    );
  }
  const wallClockMs = performance.now() - t0;

  writeFileSync(resolve(outDir, 'config.json'), JSON.stringify(res.config, null, 2) + '\n', 'utf8');
  const meta = buildRunMeta({
    runId: outDir.split('/').pop(),
    command: process.argv.slice(1).join(' '),
    wallClockMs,
    totalRuns: 1,
    configErrors: res.configErrors,
  });
  writeFileSync(resolve(outDir, 'run-meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');

  const parts = [];
  if (renderedPngs.length) parts.push(`${renderedPngs.length} PNG(s) in ${framesDir}`);
  if (filmstripInfo) parts.push(`filmstrip.png (${filmstripInfo.frames} frames)`);
  if (gifInfo) parts.push(`evolution.gif (${gifInfo.frames} frames @ ${plan.fps} fps)`);
  log(values, `[render:node] wrote ${parts.join(', ')} (${wallClockMs.toFixed(1)} ms)`);
}

// ------------------------------------------------------------------ verify
async function cmdVerify(values) {
  const steps = values.steps !== undefined ? parseNumberStrict('steps', values.steps, true) : 100;
  const requestedModes = (values.modes || 'pid,membrane-only,pid-homeostat,dither')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  const modePatches = {
    pid: { mode: 'pid', gridWidth: 60, gridHeight: 40, seed: 42, kp: 1.2, ki: 0.03, kd: 0.35 },
    'membrane-only': {
      mode: 'membrane-only',
      gridWidth: 60,
      gridHeight: 40,
      seed: 42,
      membraneInit: 'seeded-spike',
      kCoupling: 0.09,
      resetPeriod: 8,
    },
    'pid-homeostat': {
      mode: 'pid-homeostat',
      gridWidth: 60,
      gridHeight: 40,
      seed: 42,
      membraneInit: 'seeded-spike',
      kp: 0.06,
      ki: 0.004,
      kd: 0.05,
    },
    dither: {
      mode: 'dither',
      gridWidth: 60,
      gridHeight: 40,
      seed: 42,
      ditherSource: 'gradient',
      ditherPalette: '#000000,#555555,#aaaaaa,#ffffff',
      ditherTemperature: 0.02,
      ditherUpdateRate: 0.7,
    },
  };

  const failures = [];
  const check = (name, ok, detail) => {
    const tag = ok ? 'PASS' : 'FAIL';
    log(values, `[verify] ${tag}  ${name}${detail ? ' — ' + detail : ''}`);
    if (!ok) failures.push(`${name}: ${detail}`);
  };

  const pwInfo = values.browser ? await loadPlaywright() : null;
  if (values.browser && !pwInfo) {
    throw new CliVerifyError(
      'verify --browser requested but Playwright is not installed. Run `npm i -D playwright && npx playwright install chromium`.'
    );
  }

  for (const mode of requestedModes) {
    const patch = modePatches[mode];
    if (!patch) {
      throw new CliUsageError(`Unknown mode "${mode}" in --modes`);
    }

    // 1. Determinism check (two independent runs with identical seed)
    const r1 = await runSingle({ configPatch: patch, steps, sampleEvery: steps });
    const r2 = await runSingle({ configPatch: patch, steps, sampleEvery: steps });
    const detOk =
      r1.summary.finalStateSha256 === r2.summary.finalStateSha256 &&
      r1.summary.finalContinuousSha256 === r2.summary.finalContinuousSha256;
    check(
      `determinism:${mode}`,
      detOk,
      `sha256=${r1.summary.finalStateSha256.slice(0, 12)}`
    );

    // 2. Domain invariants
    if (mode === 'membrane-only' || mode === 'pid-homeostat') {
      const cfg = r1.config;
      const V = r1.sim.grid.V;
      let inBounds = true;
      for (let i = 0; i < V.length; i++) {
        if (!Number.isFinite(V[i]) || V[i] < cfg.vMin - 1e-4 || V[i] > cfg.vMax + 1e-4) {
          inBounds = false;
          break;
        }
      }
      const cflOk = cfg.kCoupling * maxNeighborCount(cfg) <= 1.0001;
      check(`invariants:${mode}`, inBounds && cflOk, `V in [${cfg.vMin},${cfg.vMax}], CFL ok`);
    } else if (mode === 'pid') {
      const cfg = r1.config;
      const I = r1.sim.grid.integral;
      let clamped = true;
      for (let i = 0; i < I.length; i++) {
        if (!Number.isFinite(I[i]) || I[i] < cfg.integralMin - 1e-4 || I[i] > cfg.integralMax + 1e-4) {
          clamped = false;
          break;
        }
      }
      check(`invariants:${mode}`, clamped, `I in [${cfg.integralMin},${cfg.integralMax}]`);
    } else if (mode === 'dither') {
      const st = r1.sim.grid.states;
      const palLen = r1.sim.paletteSize;
      let validIdx = true;
      for (let i = 0; i < st.length; i++) {
        if (st[i] < 0 || st[i] >= palLen) {
          validIdx = false;
          break;
        }
      }
      check(`invariants:${mode}`, validIdx, `states in [0,${palLen - 1}]`);
    }

    // 3. Optional Node-vs-Playwright bit-identical parity
    if (values.browser) {
      const timeout = parseNumberStrict('timeout', values.timeout, true);
      const bRes = await runInBrowser({
        configPatch: patch,
        steps,
        timeout,
        headless: values.headless,
      });
      check(
        `browser-parity:${mode}`,
        bRes.finalStateSha256 === r1.summary.finalStateSha256,
        `node=${r1.summary.finalStateSha256.slice(0, 12)} browser=${bRes.finalStateSha256.slice(0, 12)}`
      );
    }
  }

  // 4. Performance budget check: 120x80 Moore(1) PID-CA 1,000 steps
  const perfRes = await runSingle({
    configPatch: { mode: 'pid', gridWidth: 120, gridHeight: 80, seed: 1234 },
    steps: 1000,
    sampleEvery: 1000,
  });
  const perfMs = perfRes.summary.elapsedMs;
  check('perf:120x80x1000', perfMs < 2000, `${perfMs.toFixed(1)} ms`);

  if (failures.length) {
    throw new CliVerifyError(`${failures.length} verification check(s) failed`);
  }
}

// ------------------------------------------------------------------ main
async function main() {
  let parsed;
  try {
    parsed = parseArgs({
      args: process.argv.slice(2),
      options: OPTIONS,
      allowPositionals: true,
      strict: true,
    });
  } catch (err) {
    process.stderr.write(`Argument error: ${err.message}\n`);
    process.exit(2);
  }

  const { values, positionals } = parsed;
  const subcommand = positionals[0];

  if (values.help || !subcommand) {
    printUsage();
    process.exit(0);
  }

  switch (subcommand) {
    case 'run':
      await cmdRun(values);
      break;
    case 'sweep':
      await cmdSweep(values);
      break;
    case 'render':
      await cmdRender(values);
      break;
    case 'verify':
      await cmdVerify(values);
      break;
    default:
      throw new CliUsageError(
        `Unknown subcommand "${subcommand}" (expected: run | sweep | render | verify)`
      );
  }
}

main().catch((err) => {
  process.stderr.write(`Error: ${err && err.message ? err.message : String(err)}\n`);
  process.exit(err && Number.isInteger(err.exitCode) ? err.exitCode : 1);
});
