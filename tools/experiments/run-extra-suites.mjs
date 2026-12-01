#!/usr/bin/env node
/* global console, performance, process */
/**
 * run-extra-suites.mjs — executes S1 (all presets), S3 (finite-size & topology
 * scaling), S4 (controller ablations + circular lesion self-healing), S5b
 * (Floyd-Steinberg & nearest-color halftoning baselines), and S6b (membrane
 * accommodation curve & wave-speed verification).
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Config, targetAt } from '../../js/config.js';
import { Simulation } from '../../js/simulation.js';
import { PRESETS } from '../../js/presets.js';
import { countActiveNeighbors } from '../../js/grid.js';
import { nearestPaletteIndex, COLOR_WEIGHTS } from '../../js/dither.js';
import { runSingle } from '../runner.mjs';
import { ditherQualityMetrics } from '../metrics.mjs';

const OUT_ROOT = resolve(process.cwd(), 'ca/pid-ca/results/agenda');
mkdirSync(OUT_ROOT, { recursive: true });

// ------------------------------------------------------------------ S1b: All presets
async function runS1Presets() {
  const results = [];
  for (const p of PRESETS) {
    const patch = { ...p.config, seed: 42 };
    if (patch.targetMode === 'text') {
      // use smaller grid for fast preset check
      patch.gridWidth = 80;
      patch.gridHeight = 50;
    }
    const r = await runSingle({ configPatch: patch, steps: 150, sampleEvery: 50 });
    const finite =
      Number.isFinite(r.summary.finalActiveFraction) &&
      Number.isFinite(r.summary.finalPostCommitEnergy);
    results.push({
      name: p.name,
      mode: r.config.mode,
      finite,
      finalActiveFraction: r.summary.finalActiveFraction,
      finalPostCommitEnergy: r.summary.finalPostCommitEnergy,
      sha256: r.summary.finalStateSha256.slice(0, 12),
      elapsedMs: Math.round(r.summary.elapsedMs * 10) / 10,
    });
  }
  writeFileSync(resolve(OUT_ROOT, 's1-presets.json'), JSON.stringify(results, null, 2) + '\n');
  const ok = results.filter((r) => r.finite).length;
  console.log(`[S1] Presets validated: ${ok}/${results.length} finite`);
}

// ------------------------------------------------------------------ S3: Scaling & Topology
async function runS3Scaling() {
  const regimes = [
    { label: 'under-damped', kp: 2.4, ki: 0.01, kd: 0.05 },
    { label: 'critically-damped', kp: 0.9, ki: 0.015, kd: 0.85 },
    { label: 'over-damped', kp: 0.35, ki: 0.005, kd: 2.2 },
  ];
  const sizes = [32, 64, 128];
  const seeds = [301, 302, 303, 304, 305, 306, 307, 308];
  const rows = [];

  for (const reg of regimes) {
    for (const L of sizes) {
      for (const seed of seeds) {
        const r = await runSingle({
          configPatch: {
            mode: 'pid',
            gridWidth: L,
            gridHeight: L,
            boundary: 'toroidal',
            neighborhood: 'moore',
            radius: 1,
            target: 4,
            kp: reg.kp,
            ki: reg.ki,
            kd: reg.kd,
            seed,
          },
          steps: 400,
          sampleEvery: 20,
        });
        rows.push({
          experiment: 'size',
          regime: reg.label,
          L,
          boundary: 'toroidal',
          neighborhood: 'moore',
          seed,
          energyPerCell: r.summary.steadyPostCommitEnergyMean / (L * L),
          activity: r.summary.steadyActivityMean,
          activeMean: r.summary.steadyActiveMean,
          converged: r.summary.converged,
        });
      }
    }
    // Boundary comparison at L=64
    for (const boundary of ['toroidal', 'fixed', 'reflective']) {
      for (const seed of seeds) {
        const r = await runSingle({
          configPatch: {
            mode: 'pid',
            gridWidth: 64,
            gridHeight: 64,
            boundary,
            neighborhood: 'moore',
            radius: 1,
            target: 4,
            kp: reg.kp,
            ki: reg.ki,
            kd: reg.kd,
            seed,
          },
          steps: 400,
          sampleEvery: 20,
        });
        rows.push({
          experiment: 'boundary',
          regime: reg.label,
          L: 64,
          boundary,
          neighborhood: 'moore',
          seed,
          energyPerCell: r.summary.steadyPostCommitEnergyMean / (64 * 64),
          activity: r.summary.steadyActivityMean,
          activeMean: r.summary.steadyActiveMean,
          converged: r.summary.converged,
        });
      }
    }
    // vonNeumann r=1 (T=2) vs Moore r=1 (T=4) at L=64
    for (const [nb, T] of [
      ['moore', 4],
      ['vonNeumann', 2],
    ]) {
      for (const seed of seeds) {
        const r = await runSingle({
          configPatch: {
            mode: 'pid',
            gridWidth: 64,
            gridHeight: 64,
            boundary: 'toroidal',
            neighborhood: nb,
            radius: 1,
            target: T,
            kp: reg.kp,
            ki: reg.ki,
            kd: reg.kd,
            seed,
          },
          steps: 400,
          sampleEvery: 20,
        });
        rows.push({
          experiment: 'neighborhood',
          regime: reg.label,
          L: 64,
          boundary: 'toroidal',
          neighborhood: nb,
          seed,
          energyPerCell: r.summary.steadyPostCommitEnergyMean / (64 * 64),
          activity: r.summary.steadyActivityMean,
          activeMean: r.summary.steadyActiveMean,
          converged: r.summary.converged,
        });
      }
    }
  }
  writeFileSync(resolve(OUT_ROOT, 's3-scaling.json'), JSON.stringify(rows, null, 2) + '\n');
  console.log(`[S3] Scaling & topology complete: ${rows.length} runs`);
}

// ------------------------------------------------------------------ S4: Ablations & Self-Healing
async function runS4AblationAndLesion() {
  const controllers = [
    { name: 'P-only', kp: 0.9, ki: 0, kd: 0, integralClamp: true },
    { name: 'PI', kp: 0.9, ki: 0.02, kd: 0, integralClamp: true },
    { name: 'PD', kp: 0.9, ki: 0, kd: 0.85, integralClamp: true },
    { name: 'PID-clamped', kp: 0.9, ki: 0.02, kd: 0.85, integralClamp: true },
    { name: 'PID-unclamped', kp: 0.9, ki: 0.02, kd: 0.85, integralClamp: false },
  ];
  const targetModes = ['constant', 'radial', 'gradientX', 'oscillating'];
  const seeds = Array.from({ length: 20 }, (_, i) => 401 + i);

  // S4a: Target tracking ablations
  const ablationRows = [];
  for (const ctrl of controllers) {
    for (const targetMode of targetModes) {
      for (const seed of seeds) {
        const r = await runSingle({
          configPatch: {
            mode: 'pid',
            gridWidth: 80,
            gridHeight: 60,
            boundary: 'toroidal',
            neighborhood: 'moore',
            radius: 1,
            targetMode,
            target: 4,
            targetAmplitude: 2,
            targetPeriod: 80,
            kp: ctrl.kp,
            ki: ctrl.ki,
            kd: ctrl.kd,
            integralClamp: ctrl.integralClamp,
            seed,
          },
          steps: 400,
          sampleEvery: 10,
        });
        ablationRows.push({
          controller: ctrl.name,
          targetMode,
          seed,
          energyPerCell: r.summary.steadyPostCommitEnergyMean / (80 * 60),
          activity: r.summary.steadyActivityMean,
          activeMean: r.summary.steadyActiveMean,
          converged: r.summary.converged,
        });
      }
    }
  }
  writeFileSync(resolve(OUT_ROOT, 's4a-ablation.json'), JSON.stringify(ablationRows, null, 2) + '\n');
  console.log(`[S4a] Ablation complete: ${ablationRows.length} runs`);

  // S4b: Circular lesion self-healing (zero a disk of radius R at t=200)
  const radii = [5, 10, 20];
  const lesionRows = [];
  for (const ctrl of controllers) {
    for (const targetMode of ['constant', 'radial']) {
      for (const R of radii) {
        for (const seed of seeds) {
          const cfg = new Config({
            mode: 'pid',
            gridWidth: 80,
            gridHeight: 60,
            boundary: 'toroidal',
            neighborhood: 'moore',
            radius: 1,
            targetMode,
            target: 4,
            targetAmplitude: 2.5,
            kp: ctrl.kp,
            ki: ctrl.ki,
            kd: ctrl.kd,
            integralClamp: ctrl.integralClamp,
            seed,
          });
          const sim = new Simulation(cfg);
          const g = sim.grid;
          const cx = g.width >> 1;
          const cy = g.height >> 1;
          const disk = [];
          for (let y = 0; y < g.height; y++) {
            for (let x = 0; x < g.width; x++) {
              if ((x - cx) ** 2 + (y - cy) ** 2 <= R * R) disk.push([x, y, y * g.width + x]);
            }
          }

          const regionalMAE = () => {
            let sum = 0;
            const c = cfg.all();
            for (const [x, y] of disk) {
              const n = countActiveNeighbors(g, g.states, x, y, sim.offsets, c.boundary, sim.isActive);
              const T = targetAt(c, x, y, sim.time);
              sum += Math.abs(T - n);
            }
            return sum / disk.length;
          };

          for (let t = 0; t < 200; t++) sim.step();
          const preMAE = regionalMAE();

          // Apply circular lesion (zero states inside disk; keep controller memory as live intervention)
          for (const [, , idx] of disk) g.states[idx] = 0;
          const lesionMAE = regionalMAE();
          const halfTarget = preMAE + 0.5 * Math.max(0, lesionMAE - preMAE);
          let tauHalf = null;

          for (let dt = 1; dt <= 200; dt++) {
            sim.step();
            const m = regionalMAE();
            if (tauHalf === null && m <= halfTarget) tauHalf = dt;
          }
          const postMAE = regionalMAE();
          lesionRows.push({
            controller: ctrl.name,
            targetMode,
            radius: R,
            seed,
            preMAE,
            lesionMAE,
            postMAE,
            tauHalf: tauHalf === null ? 200 : tauHalf,
            recoveredHalf: tauHalf !== null,
          });
        }
      }
    }
  }
  writeFileSync(resolve(OUT_ROOT, 's4b-lesion.json'), JSON.stringify(lesionRows, null, 2) + '\n');
  console.log(`[S4b] Lesion recovery complete: ${lesionRows.length} runs`);
}

// ------------------------------------------------------------------ S5b: Halftoning baselines
function computeAnisotropy(states, pal, w, h) {
  // Measure ratio of axis-aligned (dx=1 or dy=1) vs diagonal (dx=1,dy=1) gradient energy
  // Lower |ratio - 1| indicates more isotropic texture (less directional worming)
  const lum = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const s = states[i] * 3;
    lum[i] = 0.2126 * pal[s] + 0.7152 * pal[s + 1] + 0.0722 * pal[s + 2];
  }
  let eAxis = 0;
  let eDiag = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const c = lum[y * w + x];
      const dh = lum[y * w + (x + 1)] - c;
      const dv = lum[(y + 1) * w + x] - c;
      const d1 = lum[(y + 1) * w + (x + 1)] - c;
      const d2 = lum[(y + 1) * w + (x - 1)] - c;
      eAxis += 0.5 * (dh * dh + dv * dv);
      eDiag += 0.5 * (d1 * d1 + d2 * d2);
      n++;
    }
  }
  const axis = eAxis / n;
  const diag = eDiag / n;
  return diag > 1e-12 ? axis / diag : 1;
}

async function runS5Baselines() {
  const palettes = [
    { name: 'bw-2', hex: '#000000,#ffffff' },
    { name: 'gray-4', hex: '#000000,#555555,#aaaaaa,#ffffff' },
    { name: 'risograph-4', hex: '#f4efe6,#ff6f61,#0078bf,#ffe800' },
  ];
  const gradients = ['diagonal', 'radial'];
  const rows = [];

  for (const palSpec of palettes) {
    for (const grad of gradients) {
      const baseCfg = {
        mode: 'dither',
        gridWidth: 120,
        gridHeight: 90,
        boundary: 'fixed',
        neighborhood: 'moore',
        radius: 1,
        ditherSource: 'gradient',
        ditherColorA: palSpec.name === 'risograph-4' ? '#2b1055' : '#000000',
        ditherColorB: palSpec.name === 'risograph-4' ? '#f9c74f' : '#ffffff',
        ditherGradient: grad,
        ditherPalette: palSpec.hex,
        ditherMetric: 'perceptual',
        ditherIncludeSelf: true,
        ditherInit: 'random',
        kp: 1.0,
        ki: 0.04,
        kd: 0.2,
        ditherHysteresis: 0.02,
        ditherUpdateRate: 0.5,
        ditherTemperature: 0.01,
        seed: 501,
      };

      // 1. Nearest-color baseline
      const cfgN = new Config({ ...baseCfg, ditherInit: 'nearest' });
      const simN = new Simulation(cfgN);
      const qN = ditherQualityMetrics(simN);
      rows.push({
        method: 'nearest',
        palette: palSpec.name,
        gradient: grad,
        psnr: qN.psnr,
        ssim: qN.ssim,
        globalDelta: simN.stats.globalDelta,
        anisotropy: computeAnisotropy(simN.grid.states, simN.paletteRGB, 120, 90),
      });

      // 2. Floyd-Steinberg error diffusion baseline (evaluated with identical neighborhood metric)
      const cfgFS = new Config({ ...baseCfg, ditherInit: 'first' });
      const simFS = new Simulation(cfgFS);
      const w = simFS.grid.width;
      const h = simFS.grid.height;
      const buf = new Float32Array(simFS.grid.targetRGB);
      const pal = simFS.paletteRGB;
      const K = simFS.paletteSize;
      const weights = COLOR_WEIGHTS.perceptual;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          const j = idx * 3;
          const best = nearestPaletteIndex(pal, K, buf[j], buf[j + 1], buf[j + 2], weights);
          simFS.grid.states[idx] = best;
          const er = buf[j] - pal[best * 3];
          const eg = buf[j + 1] - pal[best * 3 + 1];
          const eb = buf[j + 2] - pal[best * 3 + 2];
          const push = (nx, ny, f) => {
            if (nx < 0 || nx >= w || ny < 0 || ny >= h) return;
            const k = (ny * w + nx) * 3;
            buf[k] += er * f;
            buf[k + 1] += eg * f;
            buf[k + 2] += eb * f;
          };
          push(x + 1, y, 7 / 16);
          push(x - 1, y + 1, 3 / 16);
          push(x, y + 1, 5 / 16);
          push(x + 1, y + 1, 1 / 16);
        }
      }
      simFS._measure();
      const qFS = ditherQualityMetrics(simFS);
      rows.push({
        method: 'floyd-steinberg',
        palette: palSpec.name,
        gradient: grad,
        psnr: qFS.psnr,
        ssim: qFS.ssim,
        globalDelta: simFS.stats.globalDelta,
        anisotropy: computeAnisotropy(simFS.grid.states, simFS.paletteRGB, 120, 90),
      });

      // 3. Dither-CA (averaged over 5 seeds)
      let psnrSum = 0;
      let ssimSum = 0;
      let deltaSum = 0;
      let anisoSum = 0;
      for (let s = 501; s <= 505; s++) {
        const rD = await runSingle({ configPatch: { ...baseCfg, seed: s }, steps: 200, sampleEvery: 200 });
        psnrSum += rD.summary.finalPsnr;
        ssimSum += rD.summary.finalSsim;
        deltaSum += rD.sim.stats.globalDelta;
        anisoSum += computeAnisotropy(rD.sim.grid.states, rD.sim.paletteRGB, 120, 90);
      }
      rows.push({
        method: 'dither-ca',
        palette: palSpec.name,
        gradient: grad,
        psnr: psnrSum / 5,
        ssim: ssimSum / 5,
        globalDelta: deltaSum / 5,
        anisotropy: anisoSum / 5,
      });
    }
  }
  writeFileSync(resolve(OUT_ROOT, 's5b-baselines.json'), JSON.stringify(rows, null, 2) + '\n');
  console.log(`[S5b] Halftoning baselines complete: ${rows.length} rows`);
}

// ------------------------------------------------------------------ S6b: Accommodation curve & wave speed
async function runS6AccommodationAndSpeed() {
  // 1. Single-cell accommodation curve: find min peak stimulus to trigger firing for ramp durations
  const ramps = [1, 3, 6, 12, 24, 48];
  const models = [
    { name: 'membrane-only', mode: 'membrane-only', kLeak: 0.06 },
    { name: 'homeostat-P', mode: 'pid-homeostat', kp: 0.06, ki: 0, kd: 0 },
    { name: 'homeostat-PI', mode: 'pid-homeostat', kp: 0.06, ki: 0.008, kd: 0 },
    { name: 'homeostat-PD', mode: 'pid-homeostat', kp: 0.06, ki: 0, kd: 0.15 },
    { name: 'homeostat-PID', mode: 'pid-homeostat', kp: 0.06, ki: 0.008, kd: 0.15 },
  ];
  const accommRows = [];
  for (const m of models) {
    for (const ramp of ramps) {
      // Binary search for threshold stimulus amplitude in [0, 60]
      let lo = 0;
      let hi = 60;
      for (let it = 0; it < 22; it++) {
        const mid = (lo + hi) / 2;
        const cfg = new Config({
          mode: m.mode,
          gridWidth: 8,
          gridHeight: 8,
          kLeak: m.kLeak ?? 0.06,
          kp: m.kp ?? 0.06,
          ki: m.ki ?? 0,
          kd: m.kd ?? 0,
          kCoupling: 0,
          vRest: -70,
          vTarget: -70,
          vThreshold: -55,
          vClose: -60,
          vRelease: -90,
          membraneInit: 'uniform-rest',
          stimulusMode: 'pulse',
        });
        const sim = new Simulation(cfg);
        let fired = false;
        for (let t = 1; t <= ramp + 5; t++) {
          if (t <= ramp) {
            sim.paintStimulus(4, 4, (mid * t) / ramp);
          }
          sim.step();
          if (sim.grid.gate[sim.grid.index(4, 4)] === 1) {
            fired = true;
            break;
          }
        }
        if (fired) hi = mid;
        else lo = mid;
      }
      accommRows.push({ model: m.name, rampTicks: ramp, thresholdStimulus: Math.round(hi * 1000) / 1000 });
    }
  }

  // 2. Wave propagation speed vs kCoupling (annular wave from center)
  const speedRows = [];
  for (const kCoup of [0.06, 0.08, 0.09, 0.1, 0.11]) {
    for (const m of [
      { name: 'membrane-only', mode: 'membrane-only', kLeak: 0.05 },
      { name: 'pid-homeostat', mode: 'pid-homeostat', kp: 0.05, ki: 0.004, kd: 0.05 },
    ]) {
      const cfg = new Config({
        mode: m.mode,
        gridWidth: 100,
        gridHeight: 100,
        boundary: 'fixed',
        neighborhood: 'moore',
        radius: 1,
        vRest: -70,
        vTarget: -70,
        vThreshold: -55,
        vClose: -60,
        vRelease: -90,
        kLeak: m.kLeak ?? 0.05,
        kp: m.kp ?? 0.05,
        ki: m.ki ?? 0,
        kd: m.kd ?? 0,
        kCoupling: kCoup,
        kRelease: 0.6,
        minOpenTicks: 2,
        resetPeriod: 8,
        membraneInit: 'seeded-spike',
      });
      const sim = new Simulation(cfg);
      const cy = 50;
      let t10 = null;
      let t35 = null;
      for (let t = 1; t <= 200; t++) {
        sim.step();
        if (t10 === null && sim.grid.gate[sim.grid.index(60, cy)] === 1) t10 = t;
        if (t35 === null && sim.grid.gate[sim.grid.index(85, cy)] === 1) t35 = t;
      }
      const speed = t10 !== null && t35 !== null && t35 > t10 ? 25 / (t35 - t10) : 0;
      speedRows.push({ model: m.name, kCoupling: kCoup, t10, t35, waveSpeedCellsPerTick: speed });
    }
  }

  writeFileSync(
    resolve(OUT_ROOT, 's6b-accommodation-speed.json'),
    JSON.stringify({ accommodation: accommRows, waveSpeed: speedRows }, null, 2) + '\n'
  );
  console.log(`[S6b] Accommodation (${accommRows.length}) & wave speed (${speedRows.length}) complete`);
}

async function main() {
  const t0 = performance.now();
  await runS1Presets();
  await runS3Scaling();
  await runS4AblationAndLesion();
  await runS5Baselines();
  await runS6AccommodationAndSpeed();
  console.log(`[extra-suites] all done in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
