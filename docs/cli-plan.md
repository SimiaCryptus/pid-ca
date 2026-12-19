# Headless CLI and Automation Plan: PID-Regulated Cellular Automaton

This document specifies an actionable architecture for running `ca/pid-ca` headlessly in batch mode to collect quantitative time-series data, execute large multi-seed parameter sweeps, verify numerical parity against the browser app, and render deterministic figures/videos.

---

## 1. Architecture & Runtime Strategy

### 1.1 Browser Dependency Audit

A complete audit of `ca/pid-ca/js/` shows an unusually clean separation between simulation math and browser UI:

| File                                    | Browser Dependencies                                                                                                                                                                                     | Node.js Importable Today?                                                       | Notes                                                                                          |
| :-------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------- |
| `js/config.js`                          | None                                                                                                                                                                                                     | **Yes**                                                                         | Pure ES6; uses standard `URLSearchParams` (global in Node >= 20).                              |
| `js/grid.js`                            | None                                                                                                                                                                                                     | **Yes**                                                                         | Pure typed arrays + Mulberry32 PRNG (`createRng`) + Box-Muller (`makeGaussianSampler`).        |
| `js/controller.js`                      | None                                                                                                                                                                                                     | **Yes**                                                                         | Pure scalar PID math (`pidStep`, `clampIntegral`).                                             |
| `js/membrane.js`                        | None                                                                                                                                                                                                     | **Yes**                                                                         | Pure bioelectrical membrane transition (`membraneStep`).                                       |
| `js/stateExpression.js`                 | None                                                                                                                                                                                                     | **Yes**                                                                         | Pure discretization strategies (`expressState`, `expressBioelectrical`).                       |
| `js/presets.js`                         | None                                                                                                                                                                                                     | **Yes**                                                                         | Pure configuration objects.                                                                    |
| `js/dither.js`                          | `document.createElement('canvas')` in `sampleImageToField()` (line 191), guarded by `typeof document === 'undefined'`                                                                                    | **Yes** (solid/gradient/k-means); image sampling returns `null` without canvas  | All color math, gradient fields, and k-means palette extraction are pure JS.                   |
| `js/simulation.js`                      | `performance.now()` (global in Node >= 16); `new Image()` guarded by `typeof Image !== 'function'` (line 401); `requestAnimationFrame` / `cancelAnimationFrame` only in `play()` / `pause()` / `_tick()` | **Yes** (except `targetMode === 'text'` and `play()`)                           | `new Simulation(config)`, `reset()`, and `step()` run natively in Node.js with zero polyfills. |
| `js/raster.js`                          | `document.createElement('canvas')` in `probeContext()` (line 51) and `rasterizeTextBlock()` (line 105)                                                                                                   | Partial (`forEachLineCell`, `splitLines` pure; text rasterization needs canvas) | Only called when `targetMode === 'text'` or `stampTargetText()`.                               |
| `js/renderer.js`                        | `document.createElement('canvas')` in `Renderer` constructor (line 147)                                                                                                                                  | Helpers pure (`themeFromConfig`, `hexToRgb`); `Renderer` needs Canvas 2D        | Draws to `ImageData` and upscales via Canvas 2D.                                               |
| `js/ui.js`, `js/main.js`, `js/embed.js` | Full DOM, `window`, `location`, `Math.random()` (UI-only)                                                                                                                                                | **No** (browser UI layer)                                                       | `main.js` exposes `window.PIDCA = { config, simulation, renderer, ui }`.                       |

### 1.2 Recommended Strategy: Hybrid (Pure Node.js Engine + Playwright Verifier/Renderer)

- **Primary engine (Pure Node.js with `worker_threads`):** Directly imports `js/config.js`, `js/simulation.js`, and `js/presets.js` to run high-throughput single simulations and multi-seed parameter sweeps (thousands of runs per minute across CPU cores) with zero browser overhead. For `ditherSource: 'image'` or PNG frame export in Node, use the repo's already-installed `sharp` (`^0.35.4`) and `canvas` (`^3.2.3`) packages (see root `package.json`).
- **Secondary verifier/renderer (Playwright headless Chromium):** Used for (a) automated bit-for-bit parity checks between Node.js and `index.html` via `window.PIDCA`, (b) pixel-exact rendering of `targetMode: 'text'` (which depends on browser font shaping), and (c) high-resolution PNG/WebM figure capture of the live canvas + overlays.

| Criterion                         | Pure Node.js                       | Playwright Only            | **Hybrid (Recommended)**                     |
| :-------------------------------- | :--------------------------------- | :------------------------- | :------------------------------------------- |
| **Throughput (120×80, 1k steps)** | ~50–100 ms/run (multi-core)        | ~1–3 s/run (browser + IPC) | **~50–100 ms/run** for sweeps                |
| **Refactoring Effort**            | Minimal (2 small seams)            | Zero                       | **Minimal** (2 small seams)                  |
| **Text/Image/UI Parity**          | Font mismatch risk for `text` mode | 100% exact                 | **100% verified** via Playwright             |
| **Figure/Video Capture**          | Via `sharp` / `node-canvas`        | Native canvas screenshots  | **Both** (fast raw PNGs + exact UI captures) |

---

## 2. Code Decoupling & Refactoring Plan

The interactive web app (`index.html`, `js/main.js`, `js/ui.js`) stays 100% intact with zero behavioral regressions. Only three small, backwards-compatible seams are needed:

1. **Optional Canvas factory injection in `js/raster.js` and `js/dither.js`:**
   - Add an optional `createCanvas` callback parameter (defaulting to `(w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }`) in `rasterizeTextBlock()` / `probeContext()` (`js/raster.js`) and `sampleImageToField()` (`js/dither.js`). In Node.js, the CLI passes `createCanvas` from the `canvas` package, or loads rasterized image buffers via `sharp` directly into `grid.targetRGB`.
1. **Extended observables helper (`ca/pid-ca/tools/metrics.mjs`):**
   - Keep `Simulation._measure()` (`js/simulation.js:840-952`) lightweight for 60 FPS browser rendering, and implement heavier research metrics (Shannon entropy, spatial autocorrelation, Hamming activity rate, post-commit error energy $E_{t+1}$, Lyapunov/perturbation divergence, spiral-tip count, and halftone PSNR/SSIM) in a dedicated `tools/metrics.mjs` module that reads `sim.grid` buffers directly after `sim.step()`.
   - Importantly, `tools/metrics.mjs` will compute **synchronized** post-commit error energy alongside `sim.stats.energy` so analyses are not affected by the 1-step lag documented in `docs/algorithm-and-math.md` §6.
1. **Playwright automation hook in `js/main.js`:**
   - `js/main.js:71` already exposes `window.PIDCA = { config, simulation, renderer, ui }`. No invasive changes are needed; Playwright scripts can drive `window.PIDCA.config.loadJSON(...)`, `window.PIDCA.simulation.reset()`, `window.PIDCA.simulation.step()`, and read `window.PIDCA.simulation.stats` and canvas data URLs directly.

### Dependencies & `package.json` Scripts

- **Zero new runtime dependencies for Pure Node.js CLI:** Use Node.js built-in `node:util` (`parseArgs`), `node:worker_threads`, `node:fs`, `node:crypto`, and existing root dependencies (`sharp`, `canvas`).
- **Optional dev dependency for Playwright verifier:** `playwright` (installed as a devDependency or run via `npx playwright`).
- **Suggested scripts** (in root `package.json` or `ca/pid-ca/tools/`):
  - `node ca/pid-ca/tools/cli.mjs run ...`
  - `node ca/pid-ca/tools/cli.mjs sweep ...`
  - `node ca/pid-ca/tools/cli.mjs render ...`
  - `node ca/pid-ca/tools/cli.mjs verify ...`

---

## 3. CLI Specification

### 3.1 Invocation & Subcommands

```bash
node ca/pid-ca/tools/cli.mjs <subcommand> [options]
```

| Subcommand | Purpose                                                                                                                                                                                  | Engine               |
| :--------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------- |
| `run`      | Execute a single `(config, seed)` trajectory for `--steps` ticks; emit time-series + summary metrics and optional final state dump.                                                      | Node.js              |
| `sweep`    | Run a Cartesian grid, preset list, or Latin-hypercube batch defined in a JSON sweep manifest across multiple seeds using `worker_threads` (`--concurrency`).                             | Node.js              |
| `render`   | Capture deterministic PNG snapshots (at specified steps) or frame sequences from a run; uses `sharp` in Node or `--browser` (Playwright) for exact canvas + overlay rendering.           | Node.js / Playwright |
| `verify`   | Run determinism checks (same seed = identical hash), invariant checks (e.g., membrane $k_{\text{coup}} Z \le 1$, clamp bounds), and Node-vs-Playwright parity checks across all 4 modes. | Node.js + Playwright |

### 3.2 Flag Reference

Flags map 1-to-1 to the parameters in `docs/algorithm-and-math.md` §2 (`js/config.js:SCHEMA`):

| CLI Flag                                                                    | Config Key (`js/config.js`)                                                  | Default               | Description                                                                        |
| :-------------------------------------------------------------------------- | :--------------------------------------------------------------------------- | :-------------------- | :--------------------------------------------------------------------------------- |
| `--preset <name>`                                                           | _(from `js/presets.js`)_                                                     | none                  | Base preset name (case-insensitive substring match)                                |
| `--config <path>`                                                           | _(JSON override file)_                                                       | none                  | Path to JSON config patch (applied over preset)                                    |
| `--mode <enum>`                                                             | `mode`                                                                       | `'pid'`               | `pid` \| `membrane-only` \| `pid-homeostat` \| `dither`                            |
| `--width <int>`, `--height <int>`                                           | `gridWidth`, `gridHeight`                                                    | `120`, `80`           | Lattice dimensions $W, H \in [8, 400]$                                             |
| `--boundary <enum>`                                                         | `boundary`                                                                   | `'toroidal'`          | `toroidal` \| `fixed` \| `reflective`                                              |
| `--neighborhood <enum>`                                                     | `neighborhood`                                                               | `'moore'`             | `moore` \| `vonNeumann` \| `custom`                                                |
| `--radius <int>`                                                            | `radius`                                                                     | `1`                   | Neighborhood radius $r \in [1, 6]$                                                 |
| `--mask <bits>`                                                             | `neighborhoodMask`                                                           | `''`                  | Binary link string of length $(2r+1)^2$                                            |
| `--neighbor-metric <enum>`                                                  | `neighborMetric`                                                             | `'count'`             | `count` \| `sum`                                                                   |
| `--active-predicate <enum>`                                                 | `activePredicate`                                                            | `'gt0'`               | `gt0` \| `nonzero` \| `ge2` \| `lt0` \| `eqMax` \| `eqMin`                         |
| `--target-mode <enum>`                                                      | `targetMode`                                                                 | `'constant'`          | `constant` \| `gradientX` \| `radial` \| `oscillating` \| `painted` \| `text`      |
| `--target <float>`                                                          | `target`                                                                     | `4`                   | Base target $T_0$                                                                  |
| `--target-amplitude <float>`                                                | `targetAmplitude`                                                            | `2`                   | Modulation amplitude $A_T$                                                         |
| `--target-period <int>`                                                     | `targetPeriod`                                                               | `160`                 | Oscillation period $P_T$                                                           |
| `--kp <float>`, `--ki <float>`, `--kd <float>`                              | `kp`, `ki`, `kd`                                                             | `1`, `0.02`, `0.4`    | PID gains $K_p, K_i, K_d$                                                          |
| `--no-integral-clamp`                                                       | `integralClamp`                                                              | `true`                | Disable anti-windup clamping                                                       |
| `--integral-min <float>`, `--integral-max <float>`                          | `integralMin`, `integralMax`                                                 | `-8`, `8`             | Integral bounds $I_{\min}, I_{\max}$                                               |
| `--state-min <int>`, `--state-max <int>`                                    | `stateMin`, `stateMax`                                                       | `0`, `1`              | Signed state interval $[s_{\min}, s_{\max}]$                                       |
| `--expression <enum>`                                                       | `expression`                                                                 | `'threshold'`         | `threshold` \| `quantize` \| `semantic` \| `probabilistic` \| `signed` \| `levels` |
| `--theta <float>`                                                           | `theta`                                                                      | `0`                   | Threshold / dead-zone $\theta$                                                     |
| `--band-a <float>`, `--band-b <float>`                                      | `bandA`, `bandB`                                                             | `-0.5`, `0.5`         | Ternary quantization edges $a < b$                                                 |
| `--sigmoid-scale <float>`                                                   | `sigmoidScale`                                                               | `1`                   | Probabilistic steepness $\beta$                                                    |
| `--level-gain <float>`                                                      | `levelGain`                                                                  | `1`                   | Signed levels gain $\gamma$                                                        |
| `--init <enum>`                                                             | `initialCondition` / `membraneInit` / `ditherInit`                           | mode default          | Initial condition selector                                                         |
| `--density <float>`                                                         | `initialDensity`                                                             | `0.35`                | Initial random density $\rho_0$                                                    |
| `--perturb-init <enum>`, `--perturb-sigma <float>`                          | `perturbInit`, `perturbSigma`                                                | `'none'`, `0.1`       | Initial controller-memory Gaussian noise                                           |
| `--k-leak`, `--k-coupling`, `--k-release`                                   | `kLeak`, `kCoupling`, `kRelease`                                             | `0.05`, `0.08`, `0.6` | Membrane rate constants                                                            |
| `--min-open-ticks`, `--reset-period`                                        | `minOpenTicks`, `resetPeriod`                                                | `1`, `6`              | Membrane timing parameters                                                         |
| `--v-target`, `--noise-amplitude`                                           | `vTarget`, `noiseAmplitude`                                                  | `-70`, `0`            | Homeostat setpoint and voltage noise $\sigma_V$                                    |
| `--dither-palette`, `--dither-hysteresis`, `--dither-temp`, `--dither-rate` | `ditherPalette`, `ditherHysteresis`, `ditherTemperature`, `ditherUpdateRate` | see §2.5              | Dither-CA parameters                                                               |
| `--seed <int>`                                                              | `seed`                                                                       | `1234`                | Mulberry32 PRNG seed                                                               |
| `--steps <int>`                                                             | _(CLI)_                                                                      | `500`                 | Number of synchronous steps to execute                                             |
| `--sample-every <int>`                                                      | _(CLI)_                                                                      | `1`                   | Emit a time-series row every $k$ steps                                             |
| `--out <dir>`                                                               | _(CLI)_                                                                      | `./results/<run-id>`  | Output directory                                                                   |
| `--format <enum>`                                                           | _(CLI)_                                                                      | `'jsonl'`             | `jsonl` \| `csv` \| `json`                                                         |
| `--concurrency <int>`                                                       | _(CLI)_                                                                      | `os.cpus().length`    | Worker thread count for `sweep`                                                    |
| `--headless` / `--browser`                                                  | _(CLI)_                                                                      | `true` / `false`      | Use headless Chromium via Playwright (`render` / `verify`)                         |
| `--timeout <ms>`                                                            | _(CLI)_                                                                      | `30000`               | Per-run timeout for Playwright commands                                            |
| `--quiet`                                                                   | _(CLI)_                                                                      | `false`               | Suppress progress logs on stderr                                                   |

### 3.3 Sweep Manifest Schema (`sweep.json`)

```json
{
  "name": "pid-phase-diagram-kp-kd",
  "baseConfig": {
    "mode": "pid",
    "gridWidth": 120,
    "gridHeight": 80,
    "boundary": "toroidal",
    "neighborhood": "moore",
    "radius": 1,
    "target": 4,
    "ki": 0.02,
    "expression": "threshold",
    "theta": 0
  },
  "steps": 1000,
  "sampleEvery": 10,
  "seeds": [101, 102, 103, 104, 105],
  "grid": {
    "kp": [0.1, 0.3, 0.5, 0.8, 1.0, 1.5, 2.0, 2.5, 3.0],
    "kd": [0.0, 0.1, 0.25, 0.5, 1.0, 1.5, 2.0, 3.0]
  },
  "metrics": ["core", "entropy", "activity", "postCommitEnergy"]
}
```

### 3.4 Standard Exit Codes

| Code | Meaning                                                                   |
| :--- | :------------------------------------------------------------------------ |
| `0`  | Success (all runs / verifications passed)                                 |
| `1`  | Runtime or I/O error                                                      |
| `2`  | Invalid CLI arguments or config validation failure (strict mode)          |
| `3`  | Verification / parity / invariant assertion failure (`verify` subcommand) |

---

## 4. Determinism, Reproducibility & Observability

1. **PRNG & Zero `Math.random()`:** `js/grid.js` already uses deterministic Mulberry32 (`createRng(seed)`) and polar Box-Muller (`makeGaussianSampler(rng)`). The CLI never calls `Math.random()`.
1. **Wall-Clock Independence:** The CLI calls `sim.step()` in a tight synchronous `for` loop, completely bypassing `requestAnimationFrame` and `stepsPerSecond` frame-delta accumulation (`_tick()`).
1. **Bit-Identical State Hashing:** At the end of each run (and optionally at checkpoints), compute a SHA-256 digest of `grid.states` (plus `grid.integral` / `grid.V` for continuous state verification) to enable instant regression and Node-vs-Playwright parity checks.
1. **Run Manifest (`run-meta.json`):** Every `run` and `sweep` writes a provenance manifest:

```json
{
  "runId": "20261201T170500Z-pid-phase",
  "gitSha": "<commit-sha>",
  "gitDirty": false,
  "nodeVersion": "v22.x.x",
  "playwrightVersion": "1.x.x",
  "timestamp": "2026-12-01T17:05:00Z",
  "command": "node ca/pid-ca/tools/cli.mjs sweep ...",
  "wallClockMs": 14230,
  "totalRuns": 360,
  "configErrors": []
}
```

---

## 5. Data Output Schema

### 5.1 Directory Layout

```text
ca/pid-ca/results/                 # Git-ignored (add `ca/pid-ca/results/` to .gitignore)
  <run-id>/
    run-meta.json                  # Provenance, git SHA, versions, timing
    config.json                    # Resolved full config (or sweep manifest)
    summary.jsonl                  # One JSON row per (parameter point, seed)
    timeseries.jsonl               # Sampled per-step rows (or per-run gzipped files)
    frames/                        # Optional PNG snapshots (step-0000.webp, ...)
```

### 5.2 Time-Series Row Schema (`timeseries.jsonl` / `.csv`)

| Field                                           | Type  | Description                                                                                           |
| :---------------------------------------------- | :---- | :---------------------------------------------------------------------------------------------------- |
| `runIndex`                                      | int   | Run identifier within a sweep (`0` for single `run`)                                                  |
| `seed`                                          | int   | PRNG seed                                                                                             |
| `step`                                          | int   | Timestep $t$                                                                                          |
| `activeFraction`                                | float | $\rho_t = \frac{1}{N}\sum \mathbf{1}_A(s_t)$ (or firing fraction in membrane mode)                    |
| `meanAbsError`                                  | float | Mean absolute error reported by `_measure()`                                                          |
| `energy`                                        | float | Pre-commit quadratic error $\sum e_{t-1}^2$ from `_measure()`                                         |
| `postCommitEnergy`                              | float | Synchronized quadratic error $\sum (T_t(c) - N_t(c))^2$ computed on $s_t$                             |
| `meanIntegral`                                  | float | Spatial mean $\frac{1}{N}\sum I_t(c)$                                                                 |
| `integralSaturationFrac`                        | float | Fraction of cells with $I_t(c) \in \{I_{\min}, I_{\max}\}$                                            |
| `hammingActivity`                               | float | Fraction of cells whose expressed state changed: $\frac{1}{N}\sum \mathbf{1}[s_t(c) \neq s_{t-1}(c)]$ |
| `shannonEntropy`                                | float | Single-cell state distribution entropy $H(s_t)$ (bits)                                                |
| `firingFraction`, `refractoryFraction`, `meanV` | float | Membrane-mode observables (`null` in `pid` / `dither`)                                                |
| `globalDelta`, `psnr`, `ssim`                   | float | Dither-mode color accuracy metrics (`null` in `pid` / `membrane`)                                     |

### 5.3 Summary Row Schema (`summary.jsonl` / `.csv`)

One row per `(config, seed)` containing the swept parameter values plus steady-state aggregates over the final window $[t_{\text{burn}}, t_{\max}]$: `steadyActiveMean`, `steadyActiveStd`, `steadyEnergyMean`, `steadyActivityMean`, `dominantPeriod` (via autocorrelation / FFT of $\rho_t$), `converged` (boolean: `hammingActivity === 0` for last 20 steps), `finalStateSha256`, and `elapsedMs`.

---

## 6. Implementation & Verification Checklist

### Phased Build Steps

1. **Phase A (MVP Single-Run CLI):** Implement `ca/pid-ca/tools/cli.mjs` (`run` subcommand) and `ca/pid-ca/tools/metrics.mjs` directly importing `js/config.js`, `js/simulation.js`, and `js/presets.js`.
1. **Phase B (Parallel Sweep Runner):** Add `sweep` subcommand using `node:worker_threads` with streaming JSONL/CSV writers and `run-meta.json` provenance.
1. **Phase C (Rendering & Playwright Parity):** Add optional canvas injection seams in `js/raster.js` / `js/dither.js`, implement `render` (`sharp` + `--browser` Playwright mode) and `verify` (Node-vs-Browser SHA-256 state parity).

### Smoke Tests & Assertions

```bash
# 1. Determinism check: two runs with identical seed must produce identical finalStateSha256
node ca/pid-ca/tools/cli.mjs run --preset "Under-damped ripples" --seed 42 --steps 200 --out /tmp/r1
node ca/pid-ca/tools/cli.mjs run --preset "Under-damped ripples" --seed 42 --steps 200 --out /tmp/r2
# Assert: summary.jsonl finalStateSha256 in /tmp/r1 === /tmp/r2

# 2. All-mode smoke test + Node-vs-Playwright parity
node ca/pid-ca/tools/cli.mjs verify --modes pid,membrane-only,pid-homeostat,dither --steps 100
# Assert: exit code 0; state SHA-256 matches browser window.PIDCA.simulation.grid.states bit-for-bit

# 3. Performance budget check
# Assert: 120x80 Moore(1) PID-CA completes 1,000 steps in < 250 ms single-threaded in Node.js
```
