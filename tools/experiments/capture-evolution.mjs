#!/usr/bin/env node
/* global console, performance, process */
/**
 * capture-evolution.mjs — captures multi-step evolutionary PNG snapshots,
 * horizontal filmstrips (filmstrip.png), and animated GIFs (evolution.gif)
 * for key dynamical regimes across all PID-CA domains.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Config } from '../../js/config.js';
import { Simulation } from '../../js/simulation.js';
import {
  resolvePreset,
  runSingle,
  renderGridToRgba,
  renderGridToPng,
  writeAnimatedGif,
  writeFilmstripPng,
  writeTable,
} from '../runner.mjs';
import { sampleMetricsRow } from '../metrics.mjs';

const OUT_ROOT = resolve(process.cwd(), 'ca/pid-ca/results/agenda/evolution');
mkdirSync(OUT_ROOT, { recursive: true });

const REGIMES = [
  {
    id: 'pid-frozen-pi',
    label: 'PI frozen/stable regime (Kp=0.1, Ki=0.02, Kd=0)',
    config: {
      mode: 'pid',
      gridWidth: 80,
      gridHeight: 60,
      cellSize: 4,
      boundary: 'toroidal',
      neighborhood: 'moore',
      radius: 1,
      target: 4,
      kp: 0.1,
      ki: 0.02,
      kd: 0,
      seed: 42,
    },
    steps: 120,
    snapshotSteps: [0, 5, 15, 30, 60, 120],
    gifEvery: 2,
    fps: 12,
  },
  {
    id: 'pid-complex-pi',
    label: 'PI complex regime (Kp=0.25, Ki=0.02, Kd=0)',
    config: {
      mode: 'pid',
      gridWidth: 80,
      gridHeight: 60,
      cellSize: 4,
      boundary: 'toroidal',
      neighborhood: 'moore',
      radius: 1,
      target: 4,
      kp: 0.25,
      ki: 0.02,
      kd: 0,
      seed: 42,
    },
    steps: 120,
    snapshotSteps: [0, 5, 15, 30, 60, 120],
    gifEvery: 2,
    fps: 12,
  },
  {
    id: 'pid-oscillatory-pi',
    label: 'PI oscillatory regime (Kp=1.0, Ki=0.02, Kd=0)',
    config: {
      mode: 'pid',
      gridWidth: 80,
      gridHeight: 60,
      cellSize: 4,
      boundary: 'toroidal',
      neighborhood: 'moore',
      radius: 1,
      target: 4,
      kp: 1.0,
      ki: 0.02,
      kd: 0,
      seed: 42,
    },
    steps: 120,
    snapshotSteps: [0, 5, 15, 30, 60, 120],
    gifEvery: 2,
    fps: 12,
  },
  {
    id: 'dither-gameboy',
    label: 'Dither-CA Game Boy sunrise (updateRate=0.7)',
    preset: 'Dither-CA — Game Boy sunrise',
    config: { gridWidth: 100, gridHeight: 90, cellSize: 3, seed: 7, ditherInit: 'random' },
    steps: 120,
    snapshotSteps: [0, 5, 15, 30, 60, 120],
    gifEvery: 2,
    fps: 12,
  },
  {
    id: 'dither-risograph',
    label: 'Dither-CA Risograph 4-ink gradient (updateRate=0.7)',
    config: {
      mode: 'dither',
      gridWidth: 100,
      gridHeight: 75,
      cellSize: 3,
      boundary: 'fixed',
      neighborhood: 'moore',
      radius: 1,
      ditherSource: 'gradient',
      ditherColorA: '#2b1055',
      ditherColorB: '#f9c74f',
      ditherGradient: 'diagonal',
      ditherPalette: '#f4efe6,#ff6f61,#0078bf,#ffe800',
      ditherMetric: 'perceptual',
      ditherIncludeSelf: true,
      ditherHysteresis: 0.02,
      ditherTemperature: 0.01,
      ditherUpdateRate: 0.7,
      ditherInit: 'random',
      kp: 1.0,
      ki: 0.04,
      kd: 0.2,
      seed: 501,
    },
    steps: 120,
    snapshotSteps: [0, 5, 15, 30, 60, 120],
    gifEvery: 2,
    fps: 12,
  },
  {
    id: 'membrane-pacemaker',
    label: 'Membrane pacemaker train (voltage overlay)',
    preset: 'Membrane — pacemaker train',
    config: { gridWidth: 80, gridHeight: 60, cellSize: 4, overlay: 'voltage', seed: 42 },
    steps: 100,
    snapshotSteps: [0, 10, 25, 50, 75, 100],
    gifEvery: 2,
    fps: 12,
  },
];

async function captureStandardRegime(spec) {
  const dir = resolve(OUT_ROOT, spec.id);
  const framesDir = resolve(dir, 'frames');
  mkdirSync(framesDir, { recursive: true });

  const base = spec.preset ? resolvePreset(spec.preset).config : {};
  const patch = { ...base, ...spec.config };
  const pngSet = new Set(spec.snapshotSteps);
  const gifSet = new Set();
  for (let s = 0; s <= spec.steps; s += spec.gifEvery) gifSet.add(s);
  gifSet.add(spec.steps);
  const union = new Set([...pngSet, ...gifSet]);

  const filmFrames = [];
  const gifFrames = [];
  let w = 0;
  let h = 0;

  const res = await runSingle({
    configPatch: patch,
    steps: spec.steps,
    sampleEvery: 5,
    snapshotSteps: union,
    onSnapshot: async (sim, s) => {
      const rendered = renderGridToRgba(sim);
      w = rendered.width;
      h = rendered.height;
      if (pngSet.has(s)) {
        await renderGridToPng(sim, resolve(framesDir, `step-${String(s).padStart(4, '0')}.png`));
        filmFrames.push(rendered.rgba);
      }
      if (gifSet.has(s)) gifFrames.push(rendered.rgba);
    },
  });

  const film = await writeFilmstripPng(filmFrames, w, h, resolve(dir, 'filmstrip.png'));
  const gif = await writeAnimatedGif(gifFrames, w, h, resolve(dir, 'evolution.gif'), {
    fps: spec.fps,
  });
  writeTable(dir, 'timeseries', res.rows, 'jsonl');
  writeTable(dir, 'summary', [res.summary], 'jsonl');

  return {
    id: spec.id,
    label: spec.label,
    snapshots: spec.snapshotSteps,
    filmstrip: `${film.width}x${film.height}`,
    gifFrames: gif.frames,
    fps: spec.fps,
  };
}

/** Special capture: PI radial morphogenesis with a circular lesion zeroed at step 60. */
async function captureRadialSelfHealing() {
  const id = 'pid-radial-self-healing';
  const dir = resolve(OUT_ROOT, id);
  const framesDir = resolve(dir, 'frames');
  mkdirSync(framesDir, { recursive: true });

  const cfg = new Config({
    mode: 'pid',
    gridWidth: 80,
    gridHeight: 60,
    cellSize: 4,
    boundary: 'toroidal',
    neighborhood: 'moore',
    radius: 1,
    targetMode: 'radial',
    target: 4,
    targetAmplitude: 2.5,
    kp: 0.9,
    ki: 0.02,
    kd: 0,
    seed: 401,
  });
  const sim = new Simulation(cfg);
  const g = sim.grid;
  const cx = g.width >> 1;
  const cy = g.height >> 1;
  const R = 14;
  const steps = 140;
  const lesionStep = 60;
  const snapshotSteps = [0, 30, 59, 60, 75, 100, 140];
  const pngSet = new Set(snapshotSteps);

  const filmFrames = [];
  const gifFrames = [];
  const rows = [];
  const prevStates = new Int8Array(g.size);
  let w = 0;
  let h = 0;

  const capture = async (s) => {
    const rendered = renderGridToRgba(sim);
    w = rendered.width;
    h = rendered.height;
    if (pngSet.has(s)) {
      await renderGridToPng(sim, resolve(framesDir, `step-${String(s).padStart(4, '0')}.png`));
      filmFrames.push(rendered.rgba);
    }
    if (s % 2 === 0 || s === lesionStep || s === lesionStep - 1) gifFrames.push(rendered.rgba);
  };

  rows.push(sampleMetricsRow(sim, { seed: 401, prevStates: null }));
  await capture(0);

  for (let s = 1; s <= steps; s++) {
    prevStates.set(g.states);
    if (s === lesionStep) {
      for (let y = 0; y < g.height; y++) {
        for (let x = 0; x < g.width; x++) {
          if ((x - cx) ** 2 + (y - cy) ** 2 <= R * R) g.states[y * g.width + x] = 0;
        }
      }
      // Capture immediately after lesion before next step
      await capture(s);
      rows.push(sampleMetricsRow(sim, { seed: 401, prevStates }));
      continue;
    }
    sim.step();
    if (s % 5 === 0 || s === steps) rows.push(sampleMetricsRow(sim, { seed: 401, prevStates }));
    if (pngSet.has(s) || s % 2 === 0 || s === lesionStep - 1) await capture(s);
  }

  const film = await writeFilmstripPng(filmFrames, w, h, resolve(dir, 'filmstrip.png'));
  const gif = await writeAnimatedGif(gifFrames, w, h, resolve(dir, 'evolution.gif'), { fps: 12 });
  writeTable(dir, 'timeseries', rows, 'jsonl');

  return {
    id,
    label: 'PI radial morphogenesis + circular lesion at t=60 (R=14)',
    snapshots: snapshotSteps,
    filmstrip: `${film.width}x${film.height}`,
    gifFrames: gif.frames,
    fps: 12,
  };
}

async function main() {
  const t0 = performance.now();
  const manifest = [];
  for (const spec of REGIMES) {
    const info = await captureStandardRegime(spec);
    manifest.push(info);
    console.log(
      `[capture] ${info.id}: ${info.snapshots.length} PNGs, filmstrip ${info.filmstrip}, GIF ${info.gifFrames} frames`
    );
  }
  const heal = await captureRadialSelfHealing();
  manifest.push(heal);
  console.log(
    `[capture] ${heal.id}: ${heal.snapshots.length} PNGs, filmstrip ${heal.filmstrip}, GIF ${heal.gifFrames} frames`
  );
  writeFileSync(resolve(OUT_ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`[capture] all 7 evolutionary captures done in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
