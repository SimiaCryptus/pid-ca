#!/usr/bin/env node
/* global console, process */
/**
 * analyze.mjs — Statistical analysis of all research-agenda suites (S1–S6).
 * Computes medians, 95% bootstrap CIs (B=2000), Mann-Whitney U tests with
 * Holm-Bonferroni correction, and outputs a structured JSON report.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRng } from '../../js/grid.js';

const ROOT = resolve(process.cwd(), 'ca/pid-ca/results/agenda');

function readJsonl(path) {
  return readFileSync(path, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function median(arr) {
  if (!arr.length) return NaN;
  const s = arr.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m]);
}

function mean(arr) {
  if (!arr.length) return NaN;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function bootstrapCI(arr, statFn = median, B = 2000, seed = 999) {
  if (!arr.length) return { est: NaN, lo: NaN, hi: NaN };
  const rng = createRng(seed);
  const n = arr.length;
  const est = statFn(arr);
  const samples = new Float64Array(B);
  const buf = new Array(n);
  for (let b = 0; b < B; b++) {
    for (let i = 0; i < n; i++) buf[i] = arr[Math.floor(rng() * n)];
    samples[b] = statFn(buf);
  }
  samples.sort();
  return {
    est,
    lo: samples[Math.floor(0.025 * B)],
    hi: samples[Math.floor(0.975 * B)],
  };
}

function erfc(x) {
  // Abramowitz & Stegun 7.1.26 approximation
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t *
                                  (1.48851587 +
                                    t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? ans : 2 - ans;
}

/** Two-sided Mann-Whitney U test (normal approximation with tie correction). */
function mannWhitneyU(x, y) {
  const n1 = x.length;
  const n2 = y.length;
  if (!n1 || !n2) return { U: NaN, z: NaN, p: 1 };
  const combined = [];
  for (const v of x) combined.push({ v, g: 1 });
  for (const v of y) combined.push({ v, g: 2 });
  combined.sort((a, b) => a.v - b.v);

  let r1 = 0;
  let tieSum = 0;
  let i = 0;
  while (i < combined.length) {
    let j = i;
    while (j < combined.length && combined[j].v === combined[i].v) j++;
    const avgRank = 0.5 * (i + 1 + j);
    const t = j - i;
    if (t > 1) tieSum += t * t * t - t;
    for (let k = i; k < j; k++) {
      if (combined[k].g === 1) r1 += avgRank;
    }
    i = j;
  }
  const u1 = r1 - (n1 * (n1 + 1)) / 2;
  const u2 = n1 * n2 - u1;
  const U = Math.min(u1, u2);
  const N = n1 + n2;
  const mu = (n1 * n2) / 2;
  const sigma = Math.sqrt(((n1 * n2) / 12) * (N + 1 - tieSum / (N * (N - 1))));
  if (sigma < 1e-12) return { U, z: 0, p: 1 };
  const z = (U - mu) / sigma;
  const p = Math.min(1, erfc(Math.abs(z) / Math.SQRT2));
  return { U, z, p };
}

function holmBonferroni(tests) {
  const indexed = tests.map((t, idx) => ({ ...t, idx }));
  indexed.sort((a, b) => a.p - b.p);
  const m = indexed.length;
  let prevAdj = 0;
  for (let i = 0; i < m; i++) {
    const adj = Math.min(1, Math.max(prevAdj, indexed[i].p * (m - i)));
    indexed[i].pAdj = adj;
    prevAdj = adj;
  }
  indexed.sort((a, b) => a.idx - b.idx);
  return indexed;
}

function r4(v) {
  return Number.isFinite(v) ? Math.round(v * 10000) / 10000 : null;
}

function main() {
  const report = {};

  // ---- S1
  const s1 = JSON.parse(readFileSync(resolve(ROOT, 's1-presets.json'), 'utf8'));
  report.s1 = {
    totalPresets: s1.length,
    allFinite: s1.every((r) => r.finite),
    byMode: s1.reduce((acc, r) => {
      acc[r.mode] = (acc[r.mode] || 0) + 1;
      return acc;
    }, {}),
  };

  // ---- S2a: (Kp, Kd) Phase diagram
  const s2a = readJsonl(resolve(ROOT, 's2a/summary.jsonl'));
  const kps = [...new Set(s2a.map((r) => r.kp))].sort((a, b) => a - b);
  const kds = [...new Set(s2a.map((r) => r.kd))].sort((a, b) => a - b);
  const phaseGrid = [];
  let nOsc = 0;
  let nComplex = 0;
  let nFrozen = 0;
  for (const kp of kps) {
    for (const kd of kds) {
      const cell = s2a.filter((r) => r.kp === kp && r.kd === kd);
      const act = median(cell.map((r) => r.steadyActivityMean));
      const epc = median(cell.map((r) => r.steadyPostCommitEnergyMean / 4800));
      const activeM = median(cell.map((r) => r.steadyActiveMean));
      const convFrac = mean(cell.map((r) => (r.converged ? 1 : 0)));
      let phase = 'complex';
      if (act < 0.02 || convFrac >= 0.5) {
        phase = 'frozen';
        nFrozen++;
      } else if (act > 0.35) {
        phase = 'oscillatory';
        nOsc++;
      } else {
        nComplex++;
      }
      phaseGrid.push({
        kp,
        kd,
        ratio: r4(kd / kp),
        activityMed: r4(act),
        energyPerCellMed: r4(epc),
        activeMeanMed: r4(activeM),
        convFrac: r4(convFrac),
        phase,
      });
    }
  }
  const bestEnergyCell = phaseGrid.slice().sort((a, b) => a.energyPerCellMed - b.energyPerCellMed)[0];
  report.s2a = {
    totalRuns: s2a.length,
    kps,
    kds,
    phaseCounts: { oscillatory: nOsc, complex: nComplex, frozen: nFrozen },
    bestEnergyCell,
    phaseGrid,
  };

  // ---- S2b: Ki x Clamp x Target
  const s2b = readJsonl(resolve(ROOT, 's2b/summary.jsonl'));
  const targets = [...new Set(s2b.map((r) => r.target))].sort((a, b) => a - b);
  const s2bSummary = [];
  const s2bTests = [];
  for (const T of targets) {
    const pOnly = s2b
      .filter((r) => r.target === T && r.ki === 0 && r.integralClamp === true)
      .map((r) => r.steadyPostCommitEnergyMean / 4800);
    const pidClamp = s2b
      .filter((r) => r.target === T && r.ki === 0.02 && r.integralClamp === true)
      .map((r) => r.steadyPostCommitEnergyMean / 4800);
    const pidUnclamp = s2b
      .filter((r) => r.target === T && r.ki === 0.02 && r.integralClamp === false)
      .map((r) => r.steadyPostCommitEnergyMean / 4800);
    const pidHighKiClamp = s2b
      .filter((r) => r.target === T && r.ki === 0.2 && r.integralClamp === true)
      .map((r) => r.steadyPostCommitEnergyMean / 4800);
    const pidHighKiUnclamp = s2b
      .filter((r) => r.target === T && r.ki === 0.2 && r.integralClamp === false)
      .map((r) => r.steadyPostCommitEnergyMean / 4800);

    const mwVsP = mannWhitneyU(pidClamp, pOnly);
    const mwClampVsUnclamp = mannWhitneyU(pidHighKiClamp, pidHighKiUnclamp);
    s2bTests.push({ label: `T=${T}:PID(0.02) vs Ki=0`, p: mwVsP.p });
    s2bTests.push({ label: `T=${T}:Ki=0.2 clamp vs unclamp`, p: mwClampVsUnclamp.p });

    s2bSummary.push({
      target: T,
      ki0_epc: r4(median(pOnly)),
      ki002_clamp_epc: r4(median(pidClamp)),
      ki002_unclamp_epc: r4(median(pidUnclamp)),
      ki02_clamp_epc: r4(median(pidHighKiClamp)),
      ki02_unclamp_epc: r4(median(pidHighKiUnclamp)),
    });
  }
  report.s2b = { totalRuns: s2b.length, byTarget: s2bSummary, tests: holmBonferroni(s2bTests) };

  // ---- S3: Scaling & Topology
  const s3 = JSON.parse(readFileSync(resolve(ROOT, 's3-scaling.json'), 'utf8'));
  const s3Size = [];
  for (const reg of ['under-damped', 'critically-damped', 'over-damped']) {
    for (const L of [32, 64, 128]) {
      const sub = s3.filter((r) => r.experiment === 'size' && r.regime === reg && r.L === L);
      const epcCI = bootstrapCI(sub.map((r) => r.energyPerCell));
      const actCI = bootstrapCI(sub.map((r) => r.activity));
      s3Size.push({
        regime: reg,
        L,
        energyPerCell: r4(epcCI.est),
        energyCI: [r4(epcCI.lo), r4(epcCI.hi)],
        activity: r4(actCI.est),
      });
    }
  }
  const s3Boundary = [];
  for (const reg of ['under-damped', 'critically-damped', 'over-damped']) {
    for (const b of ['toroidal', 'fixed', 'reflective']) {
      const sub = s3.filter((r) => r.experiment === 'boundary' && r.regime === reg && r.boundary === b);
      s3Boundary.push({
        regime: reg,
        boundary: b,
        energyPerCell: r4(median(sub.map((r) => r.energyPerCell))),
        activity: r4(median(sub.map((r) => r.activity))),
      });
    }
  }
  report.s3 = { totalRuns: s3.length, sizeScaling: s3Size, boundaryComparison: s3Boundary };

  // ---- S4a: Ablation
  const s4a = JSON.parse(readFileSync(resolve(ROOT, 's4a-ablation.json'), 'utf8'));
  const ctrls = ['P-only', 'PI', 'PD', 'PID-clamped', 'PID-unclamped'];
  const tModes = ['constant', 'radial', 'gradientX', 'oscillating'];
  const s4aTable = [];
  const s4aTests = [];
  for (const tm of tModes) {
    const base = s4a.filter((r) => r.targetMode === tm && r.controller === 'P-only').map((r) => r.energyPerCell);
    for (const c of ctrls) {
      const sub = s4a.filter((r) => r.targetMode === tm && r.controller === c);
      const epc = sub.map((r) => r.energyPerCell);
      const ci = bootstrapCI(epc);
      if (c !== 'P-only') {
        s4aTests.push({ label: `${tm}:${c} vs P-only`, p: mannWhitneyU(epc, base).p });
      }
      s4aTable.push({
        targetMode: tm,
        controller: c,
        energyPerCell: r4(ci.est),
        ci95: [r4(ci.lo), r4(ci.hi)],
        activity: r4(median(sub.map((r) => r.activity))),
      });
    }
  }
  report.s4a = { totalRuns: s4a.length, table: s4aTable, testsVsP: holmBonferroni(s4aTests) };

  // ---- S4b: Lesion recovery
  const s4b = JSON.parse(readFileSync(resolve(ROOT, 's4b-lesion.json'), 'utf8'));
  const s4bTable = [];
  for (const tm of ['constant', 'radial']) {
    for (const R of [5, 10, 20]) {
      for (const c of ctrls) {
        const sub = s4b.filter((r) => r.targetMode === tm && r.radius === R && r.controller === c);
        s4bTable.push({
          targetMode: tm,
          radius: R,
          controller: c,
          preMAE: r4(median(sub.map((r) => r.preMAE))),
          postMAE: r4(median(sub.map((r) => r.postMAE))),
          tauHalfMed: r4(median(sub.map((r) => r.tauHalf))),
          recoveredFrac: r4(mean(sub.map((r) => (r.recoveredHalf ? 1 : 0)))),
        });
      }
    }
  }
  report.s4b = { totalRuns: s4b.length, table: s4bTable };

  // ---- S5: Dither sweep + baselines
  const s5 = readJsonl(resolve(ROOT, 's5/summary.jsonl'));
  const s5b = JSON.parse(readFileSync(resolve(ROOT, 's5b-baselines.json'), 'utf8'));
  const s5Grouped = [];
  for (const h of [0, 0.02, 0.05, 0.1]) {
    for (const r of [0.3, 0.5, 0.7, 1.0]) {
      for (const t of [0, 0.01, 0.05]) {
        const sub = s5.filter(
          (x) => x.ditherHysteresis === h && x.ditherUpdateRate === r && x.ditherTemperature === t
        );
        if (!sub.length) continue;
        s5Grouped.push({
          hysteresis: h,
          updateRate: r,
          temperature: t,
          psnrMed: r4(median(sub.map((x) => x.finalPsnr))),
          ssimMed: r4(median(sub.map((x) => x.finalSsim))),
          activityMed: r4(median(sub.map((x) => x.steadyActivityMean))),
        });
      }
    }
  }
  s5Grouped.sort((a, b) => b.psnrMed - a.psnrMed);
  report.s5 = {
    totalRuns: s5.length,
    top5: s5Grouped.slice(0, 5),
    bottom3: s5Grouped.slice(-3),
    baselines: s5b.map((x) => ({
      ...x,
      psnr: r4(x.psnr),
      ssim: r4(x.ssim),
      globalDelta: r4(x.globalDelta),
      anisotropy: r4(x.anisotropy),
    })),
  };

  // ---- S6a & S6b: Membrane & Homeostat
  const s6a = readJsonl(resolve(ROOT, 's6a/summary.jsonl'));
  const s6b = JSON.parse(readFileSync(resolve(ROOT, 's6b-accommodation-speed.json'), 'utf8'));
  const s6aByKiKd = [];
  for (const ki of [0, 0.002, 0.008]) {
    for (const kd of [0, 0.05, 0.15]) {
      const sub = s6a.filter((r) => r.ki === ki && r.kd === kd && r.kCoupling === 0.1 && r.resetPeriod === 10);
      const fCI = bootstrapCI(sub.map((r) => r.steadyActiveMean));
      s6aByKiKd.push({
        ki,
        kd,
        firingMeanMed: r4(fCI.est),
        ci95: [r4(fCI.lo), r4(fCI.hi)],
        activityMed: r4(median(sub.map((r) => r.steadyActivityMean))),
      });
    }
  }
  report.s6 = {
    totalRuns: s6a.length,
    spiralByKiKd: s6aByKiKd,
    accommodation: s6b.accommodation,
    waveSpeed: s6b.waveSpeed.map((x) => ({ ...x, waveSpeedCellsPerTick: r4(x.waveSpeedCellsPerTick) })),
  };

  const outPath = resolve(ROOT, 'analysis-report.json');
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n');
  console.log(`Wrote ${outPath}`);
}

main();
