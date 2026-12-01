/**
 * metrics.mjs — extended research observables for headless PID-CA runs
 * (see docs/cli-plan.md §2, §5.2–§5.3).
 *
 * Reads `sim.grid` buffers directly without mutating simulation state.
 */

import { createHash } from 'node:crypto';
import { targetAt, isTargetSpatiallyUniform } from '../js/config.js';
import { countActiveNeighbors, sumNeighborStates, sumNeighborColors } from '../js/grid.js';

/** Compute SHA-256 hex digest of a TypedArray's raw bytes. */
export function hashTypedArray(arr) {
  if (!arr) return null;
  const h = createHash('sha256');
  h.update(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength));
  return h.digest('hex');
}

/** Combined SHA-256 digest of the continuous internal buffers for the active mode. */
export function hashContinuousState(sim) {
  const mode = sim.config.get('mode');
  const g = sim.grid;
  const h = createHash('sha256');
  const feed = (arr) => {
    if (arr) h.update(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength));
  };
  if (mode === 'pid') {
    feed(g.prevError);
    feed(g.integral);
  } else if (mode === 'dither') {
    feed(g.prevErrorRGB);
    feed(g.integralRGB);
  } else {
    feed(g.V);
    feed(g.gate);
    feed(g.openTicks);
    feed(g.restTicks);
    if (mode === 'pid-homeostat') {
      feed(g.prevError);
      feed(g.integral);
    }
  }
  return h.digest('hex');
}

/** Single-cell Shannon entropy H(s_t) in bits over the discrete state buffer. */
export function shannonEntropy(states) {
  const counts = new Map();
  const n = states.length;
  if (!n) return 0;
  for (let i = 0; i < n; i++) {
    const s = states[i];
    counts.set(s, (counts.get(s) || 0) + 1);
  }
  let h = 0;
  for (const c of counts.values()) {
    const p = c / n;
    if (p > 0) h -= p * Math.log2(p);
  }
  return h;
}

/** Fraction of cells whose expressed state differs from `prevStates`. */
export function hammingActivity(states, prevStates) {
  if (!prevStates || prevStates.length !== states.length || !states.length) return 0;
  let diff = 0;
  for (let i = 0; i < states.length; i++) {
    if (states[i] !== prevStates[i]) diff++;
  }
  return diff / states.length;
}

/**
 * Fraction of cells whose integral accumulator is pinned at integralMin or
 * integralMax (within float32 tolerance). Returns 0 when integralClamp is off.
 */
export function integralSaturationFraction(sim) {
  const cfg = sim.config.all();
  if (!cfg.integralClamp) return 0;
  const mode = cfg.mode;
  if (mode === 'membrane-only') return 0;

  const eps = 1e-5;
  const lo = cfg.integralMin + eps;
  const hi = cfg.integralMax - eps;

  if (mode === 'dither') {
    const I = sim.grid.integralRGB;
    if (!I || !I.length) return 0;
    let sat = 0;
    for (let i = 0; i < I.length; i++) {
      if (I[i] <= lo || I[i] >= hi) sat++;
    }
    return sat / I.length;
  }

  const I = sim.grid.integral;
  if (!I.length) return 0;
  let sat = 0;
  for (let i = 0; i < I.length; i++) {
    if (I[i] <= lo || I[i] >= hi) sat++;
  }
  return sat / I.length;
}

/**
 * Synchronized post-commit quadratic error energy Σ_c (T_t(c) - N_t(c))^2
 * evaluated directly on the current `sim.grid.states` (avoiding the 1-step lag
 * in `sim.stats.energy`). Returns 0 for membrane modes.
 */
export function postCommitEnergy(sim) {
  const cfg = sim.config.all();
  const mode = cfg.mode;
  const g = sim.grid;

  if (mode === 'pid') {
    const st = g.states;
    const offsets = sim.offsets;
    const isActive = sim.isActive;
    const sumMode = sim.sumMode;
    const boundary = cfg.boundary;
    const t = sim.time;
    const uniformTarget = isTargetSpatiallyUniform(cfg) ? targetAt(cfg, 0, 0, t) : null;
    const painted = cfg.targetMode === 'painted' || cfg.targetMode === 'text' ? g.targetField : null;
    let sumSq = 0;
    for (let y = 0; y < g.height; y++) {
      const row = y * g.width;
      for (let x = 0; x < g.width; x++) {
        const idx = row + x;
        const n = sumMode
          ? sumNeighborStates(g, st, x, y, offsets, boundary)
          : countActiveNeighbors(g, st, x, y, offsets, boundary, isActive);
        const T = painted
          ? painted[idx]
          : uniformTarget !== null
            ? uniformTarget
            : targetAt(cfg, x, y, t);
        const e = T - n;
        sumSq += e * e;
      }
    }
    return sumSq;
  }

  if (mode === 'dither') {
    const st = g.states;
    const pal = sim.paletteRGB;
    const T = g.targetRGB;
    const offsets = sim.offsets;
    const boundary = cfg.boundary;
    const includeSelf = cfg.ditherIncludeSelf;
    const acc = new Float32Array(3);
    let sumSq = 0;
    for (let y = 0; y < g.height; y++) {
      const row = y * g.width;
      for (let x = 0; x < g.width; x++) {
        const idx = row + x;
        const j = idx * 3;
        acc[0] = acc[1] = acc[2] = 0;
        let count = sumNeighborColors(g, st, pal, x, y, offsets, boundary, acc);
        if (includeSelf) {
          const s = st[idx] * 3;
          acc[0] += pal[s];
          acc[1] += pal[s + 1];
          acc[2] += pal[s + 2];
          count++;
        }
        const inv = count ? 1 / count : 0;
        for (let c = 0; c < 3; c++) {
          const e = T[j + c] - acc[c] * inv;
          sumSq += e * e;
        }
      }
    }
    return sumSq;
  }

  return 0;
}

/**
 * Compute low-pass (neighborhood-mean) PSNR (dB) and global luminance SSIM
 * between the expressed dither pattern and `grid.targetRGB`.
 */
export function ditherQualityMetrics(sim) {
  const cfg = sim.config.all();
  if (cfg.mode !== 'dither') return { psnr: null, ssim: null };

  const g = sim.grid;
  const st = g.states;
  const pal = sim.paletteRGB;
  const T = g.targetRGB;
  const offsets = sim.offsets;
  const boundary = cfg.boundary;
  const includeSelf = cfg.ditherIncludeSelf;
  const acc = new Float32Array(3);

  let mseSum = 0;
  let sumX = 0;
  let sumY = 0;
  let sumXX = 0;
  let sumYY = 0;
  let sumXY = 0;

  for (let y = 0; y < g.height; y++) {
    const row = y * g.width;
    for (let x = 0; x < g.width; x++) {
      const idx = row + x;
      const j = idx * 3;
      acc[0] = acc[1] = acc[2] = 0;
      let count = sumNeighborColors(g, st, pal, x, y, offsets, boundary, acc);
      if (includeSelf) {
        const s = st[idx] * 3;
        acc[0] += pal[s];
        acc[1] += pal[s + 1];
        acc[2] += pal[s + 2];
        count++;
      }
      const inv = count ? 1 / count : 0;
      const mr = acc[0] * inv;
      const mg = acc[1] * inv;
      const mb = acc[2] * inv;
      const tr = T[j];
      const tg = T[j + 1];
      const tb = T[j + 2];

      const dr = mr - tr;
      const dg = mg - tg;
      const db = mb - tb;
      mseSum += dr * dr + dg * dg + db * db;

      const lx = 0.2126 * mr + 0.7152 * mg + 0.0722 * mb;
      const ly = 0.2126 * tr + 0.7152 * tg + 0.0722 * tb;
      sumX += lx;
      sumY += ly;
      sumXX += lx * lx;
      sumYY += ly * ly;
      sumXY += lx * ly;
    }
  }

  const mse = mseSum / (g.size * 3);
  const psnr = mse <= 1e-12 ? 120 : -10 * Math.log10(mse);

  const n = g.size;
  const muX = sumX / n;
  const muY = sumY / n;
  const varX = Math.max(0, sumXX / n - muX * muX);
  const varY = Math.max(0, sumYY / n - muY * muY);
  const covXY = sumXY / n - muX * muY;
  const c1 = 0.01 * 0.01;
  const c2 = 0.03 * 0.03;
  const ssim =
    ((2 * muX * muY + c1) * (2 * covXY + c2)) /
    ((muX * muX + muY * muY + c1) * (varX + varY + c2));

  return { psnr, ssim };
}

/**
 * Estimate dominant oscillation period (in steps) from a regularly sampled
 * series via direct DFT peak magnitude over k = 1 .. floor(M/2).
 * Returns null if the signal is constant or too short.
 */
export function estimateDominantPeriod(values, sampleEvery = 1) {
  const m = values.length;
  if (m < 4) return null;
  let mean = 0;
  for (let i = 0; i < m; i++) mean += values[i];
  mean /= m;

  let energy = 0;
  const centered = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    const v = values[i] - mean;
    centered[i] = v;
    energy += v * v;
  }
  if (energy < 1e-12) return null;

  const half = Math.floor(m / 2);
  let bestK = 0;
  let bestMag = 0;
  const twoPiOverM = (2 * Math.PI) / m;
  for (let k = 1; k <= half; k++) {
    let re = 0;
    let im = 0;
    const w = twoPiOverM * k;
    for (let n = 0; n < m; n++) {
      const angle = w * n;
      re += centered[n] * Math.cos(angle);
      im -= centered[n] * Math.sin(angle);
    }
    const mag = re * re + im * im;
    if (mag > bestMag) {
      bestMag = mag;
      bestK = k;
    }
  }
  if (!bestK) return null;
  return (m * sampleEvery) / bestK;
}

/**
 * Sample a full time-series row conforming to docs/cli-plan.md §5.2.
 */
export function sampleMetricsRow(sim, { runIndex = 0, seed = 0, prevStates = null } = {}) {
  const mode = sim.config.get('mode');
  const s = sim.stats;
  const isMem = mode === 'membrane-only' || mode === 'pid-homeostat';
  const isDither = mode === 'dither';
  const dq = isDither ? ditherQualityMetrics(sim) : { psnr: null, ssim: null };

  return {
    runIndex,
    seed,
    step: s.step,
    activeFraction: s.activeFraction,
    meanAbsError: s.meanAbsError,
    energy: s.energy,
    postCommitEnergy: postCommitEnergy(sim),
    meanIntegral: s.meanIntegral,
    integralSaturationFrac: integralSaturationFraction(sim),
    hammingActivity: hammingActivity(sim.grid.states, prevStates),
    shannonEntropy: shannonEntropy(sim.grid.states),
    firingFraction: isMem ? s.firingFraction : null,
    refractoryFraction: isMem ? s.refractoryFraction : null,
    meanV: isMem ? s.meanV : null,
    globalDelta: isDither ? s.globalDelta : null,
    psnr: dq.psnr,
    ssim: dq.ssim,
  };
}

/**
 * Compute per-run summary row conforming to docs/cli-plan.md §5.3.
 */
export function summarizeRun(
  sim,
  rows,
  { runIndex = 0, seed = 0, steps = 0, sampleEvery = 1, elapsedMs = 0, sweptParams = {}, zeroStreak = 0 } = {}
) {
  const burnIdx = Math.floor(rows.length / 2);
  const steady = rows.slice(burnIdx);
  const m = steady.length || 1;

  let activeMean = 0;
  let energyMean = 0;
  let postEnergyMean = 0;
  let activityMean = 0;
  const activeSeries = [];

  for (const r of steady) {
    activeMean += r.activeFraction;
    energyMean += r.energy;
    postEnergyMean += r.postCommitEnergy;
    activityMean += r.hammingActivity;
    activeSeries.push(r.activeFraction);
  }
  activeMean /= m;
  energyMean /= m;
  postEnergyMean /= m;
  activityMean /= m;

  let activeVar = 0;
  for (const r of steady) {
    const d = r.activeFraction - activeMean;
    activeVar += d * d;
  }
  const steadyActiveStd = Math.sqrt(activeVar / m);
  const last = rows[rows.length - 1] || null;

  return {
    runIndex,
    seed,
    steps,
    ...sweptParams,
    steadyActiveMean: activeMean,
    steadyActiveStd,
    steadyEnergyMean: energyMean,
    steadyPostCommitEnergyMean: postEnergyMean,
    steadyActivityMean: activityMean,
    dominantPeriod: estimateDominantPeriod(activeSeries, sampleEvery),
    converged: zeroStreak >= 20,
    finalActiveFraction: last ? last.activeFraction : sim.stats.activeFraction,
    finalPostCommitEnergy: last ? last.postCommitEnergy : postCommitEnergy(sim),
    finalPsnr: last ? last.psnr : null,
    finalSsim: last ? last.ssim : null,
    finalStateSha256: hashTypedArray(sim.grid.states),
    finalContinuousSha256: hashContinuousState(sim),
    elapsedMs,
  };
}
