# CLI & Empirical Discovery Report: PID-Regulated Cellular Automaton

> **What this report covers:** How the headless CLI (`tools/cli.mjs`) is architected, how to run single experiments and multi-seed parameter sweeps, the parameter-space map uncovered across **3,551 sweep runs** (Suites S1–S6 in [experiment-results.md](../experiment-results.md)) plus **13 targeted educational probes**, and the **7 confirmed parameter recipes** used across the phenomena catalog, reader labs, and narrated video series.

---

## 1. CLI Architecture & Quickstart

### Runtime Strategy: Hybrid (Pure Node.js Engine + Optional Playwright Bridge)

Because `ca/pid-ca/js/` cleanly separates simulation math (`config.js`, `grid.js`, `controller.js`, `membrane.js`, `dither.js`, `stateExpression.js`, `simulation.js`) from DOM/Canvas rendering (`renderer.js`, `ui.js`), `tools/cli.mjs` imports the exact same ES modules directly in Node.js—achieving **~55,000 cell-steps/ms** (120×80×1,000 steps in `1.75 s` single-threaded) with **zero modifications or regressions to the web UI**. An optional `--browser` flag (`tools/browser-bridge.mjs`) drives Playwright Chromium for browser-parity verification and pixel snapshots.

Key CLI files (already integrated in `ca/pid-ca/tools/`):

- `tools/cli.mjs` — Entry point with `run`, `sweep`, `render`, and `verify` subcommands.
- `tools/runner.mjs` — Simulation execution, observable aggregation, PNG/filmstrip/GIF rendering.
- `tools/metrics.mjs` — Hamming activity $A_t$, post-commit energy $E_t$, dominant period (FFT/autocorrelation), PSNR, SSIM, and SHA-256 state hashing.
- `tools/sweep-worker.mjs` — `worker_threads` parallel sweep executor.
- `tools/browser-bridge.mjs` — Playwright bridge for `--browser` parity and canvas rendering.

All sweep and probe outputs write to `ca/pid-ca/results/` (listed in `.gitignore` so large data dumps stay out of git).

### Quickstart Commands

```bash
# 1. Verify determinism (SHA-256), invariants, and performance across all 4 modes
node ca/pid-ca/tools/cli.mjs verify --steps 100

# 2. Run a single deterministic simulation (seed 1234, 300 steps)
node ca/pid-ca/tools/cli.mjs run \
  --mode pid --target 4 --kp 0.25 --ki 0.02 --kd 0 \
  --density 0.35 --seed 1234 --steps 300 --out ca/pid-ca/results/pi-complex

# 3. Run a built-in preset with an override (note `--flag=-value` for negative numbers)
node ca/pid-ca/tools/cli.mjs run \
  --preset "Membrane — PID homeostat" --v-target=-52 --ki 0.008 \
  --noise-amplitude 1.0 --seed 1234 --steps 200 --out ca/pid-ca/results/homeostat

# 4. Run a multi-seed parallel sweep from a JSON manifest
node ca/pid-ca/tools/cli.mjs sweep \
  --config ca/pid-ca/tools/experiments/s2a-phase-kp-kd.json \
  --out ca/pid-ca/results/s2a-check

# 5. Render evolutionary snapshots + filmstrip + animated GIF
node ca/pid-ca/tools/cli.mjs render \
  --preset "Dither-CA — Game Boy sunrise" \
  --steps 120 --snapshot-every 20 --filmstrip --gif --fps 12
```

> **Tip on negative CLI numbers:** Node's `parseArgs` treats `-6` after a space as another flag. Always pass negative values with `=`, e.g., `--integral-min=-6` or `--v-target=-52`.

### Core Flag Reference (Mapped to UI Controls)

| CLI Flag | `config.js` Key | UI Label | Default |
| :--- | :--- | :--- | :--- |
| `--mode` | `mode` | Domain / mechanism | `pid` |
| `--preset` | *(preset patch)* | Presets & sharing → Load preset | — |
| `--width`, `--height` | `gridWidth`, `gridHeight` | Grid width / Grid height | `120`, `80` |
| `--boundary` | `boundary` | Boundary condition | `toroidal` |
| `--neighborhood`, `--radius`, `--mask` | `neighborhood`, `radius`, `neighborhoodMask` | Neighbourhood / radius / Custom link table | `moore`, `1`, `''` |
| `--target-mode`, `--target` | `targetMode`, `target` | Target mode / Target T | `constant`, `4` |
| `--kp`, `--ki`, `--kd` | `kp`, `ki`, `kd` | Kp / Ki / Kd | `1`, `0.02`, `0.4` |
| `--no-integral-clamp`, `--integral-min`, `--integral-max` | `integralClamp`, `integralMin`, `integralMax` | Clamp integral / min / max | `true`, `-8`, `8` |
| `--state-min`, `--state-max`, `--expression` | `stateMin`, `stateMax`, `expression` | State min / max / Expression function | `0`, `1`, `threshold` |
| `--density`, `--seed` | `initialDensity`, `seed` | Random density / RNG seed | `0.35`, `1234` |
| `--v-target`, `--k-coupling`, `--k-release`, `--reset-period`, `--noise-amplitude` | `vTarget`, `kCoupling`, `kRelease`, `resetPeriod`, `noiseAmplitude` | Membrane parameters | `-70`, `0.08`, `0.6`, `6`, `0` |
| `--dither-palette`, `--dither-hysteresis`, `--dither-temp`, `--dither-rate` | `ditherPalette`, `ditherHysteresis`, `ditherTemperature`, `ditherUpdateRate` | Dither-CA parameters | `#000000,#ffffff`, `0.03`, `0`, `1` |

### Determinism Smoke Check (`verify --steps 100`)

Running `node ca/pid-ca/tools/cli.mjs verify --steps 100` passed **9/9 checks**: bit-identical SHA-256 hashes across repeated runs for all four modes (`pid`, `membrane-only`, `pid-homeostat`, `dither`), integral clamp invariants (`I in [-8, 8]`), voltage bounds & CFL stability (`V in [-100, 40]`), palette index bounds, and throughput (`1,747.9 ms` for 120×80×1,000 steps).

---

## 2. Exploration Design & Observables

To separate uninteresting regimes (instant freeze, full-grid period-2 blinking, or extinguished membranes) from genuinely rich educational regimes, the CLI tracks six primary quantitative signals over the steady-state tail of each run:

| Metric | Summary Field | What It Detects |
| :--- | :--- | :--- |
| **Steady Active Fraction ($\bar{\rho}_\infty$)** | `steadyActiveMean` | Whether the lattice tracks the target density $T / Z$ (e.g., $\approx 0.50$ at $T=4$, $\approx 0.438$ at $T=3.5$). |
| **Hamming Activity ($A_\infty$)** | `steadyActivityMean` | Fraction of cells changing state per tick: `< 0.02` = frozen/settled, `0.15–0.70` = complex/dynamic, `≈ 1.00` = synchronous period-2 lock. |
| **Post-Commit Error Energy ($\varepsilon_\infty$)** | `steadyPostCommitEnergyMean / N` | Mean squared error $(T - N)^2$ per cell. Hits `16.00` under $T=4$ period-2 lock (`4²`); drops to `3.1–8.1` in well-regulated spatial textures. |
| **Dominant Period** | `dominantPeriod` | Temporal periodicity of global activity: `2.0` signals period-2 blinking; `14.4` in `pid-homeostat` signals rhythmic spiking cycles. |
| **Halftoning Fidelity (PSNR / SSIM)** | `finalPsnr`, `finalSsim` | In Dither-CA, compares Gaussian-blurred rendered palette output against the continuous target color field $\mathbf{T}(c)$. |
| **State Hash (SHA-256)** | `finalStateSha256` | Verifies bit-for-bit reproducibility across runs and platforms. |

### Sweeps & Probes Executed

1. **Suite S2a (`s2a-phase-kp-kd.json`, 1,000 runs):** $10 \times 10$ grid over $K_p \in [0.1, 3.0]$ and $K_d \in [0, 3.0]$ ($T=4, K_i=0.02$, 10 seeds each).
1. **Suite S2b (`s2b-ki-clamp-target.json`, 500 runs):** $K_i \in \{0, 0.02, 0.2\}$, clamped vs. unclamped, across $T_0 \in \{2, 3, 4, 5, 6\}$.
1. **Suites S3 & S4 (1,192 runs):** Finite-size/boundary comparison (`toroidal` vs. `fixed`), controller ablations (`P`, `PI`, `PD`, `PID`), and circular lesion self-healing ($R \in \{10, 20\}$).
1. **Suite S5 (`s5-dither-sweep.json`, 240+ runs):** Dither-CA sweep over `ditherUpdateRate`, `ditherHysteresis`, `ditherTemperature`, plus head-to-head comparison against Floyd–Steinberg.
1. **Suite S6 (`s6a-membrane-homeostat.json` & `s6b-accommodation-speed.json`, 580 runs):** Excitable membrane dynamics and single-cell ramp accommodation curves.
1. **Educational Finalist Probes (13 targeted runs at `seed = 1234`, `steps = 150–300`):** Confirming exact UI-reachable parameter recipes and contrasting pairs for `03-phenomena-catalog.md` and `04-ui-experiments.md`.

---

## 3. Parameter Space Map

The single biggest empirical discovery from Suite S2a is that **synchronous binary `threshold` PID-CA behaves very differently along $K_d = 0$ versus $K_d > 0$**:

```text
  Kd (Derivative Gain)
  ▲
  │  Kd >= 0.25   ┌────────────────────────────────────────────────────────┐
  │               │  SYNCHRONOUS PERIOD-2 LOCK (at T = 4, toroidal)        │
  │               │  A_inf ≈ 1.00, eps_inf = 16.00 (global blinking)       │
  │               │  Break lock via: T = 3.5 + high Ki, unclamped I,       │
  │               │  or fixed boundaries                                   │
  │  Kd = 0.10    ├────────────────────────────────────────────────────────┤
  │               │  Near-locked oscillation (A_inf = 0.95 - 1.00)         │
  │  Kd = 0.00    ├──────────────┬───────────────────┬─────────────────────┤
  │  (PI control) │  FROZEN      │  COMPLEX TEXTURES │  OSCILLATORY WAVES  │
  │               │  A_inf <0.01 │  A_inf = 0.15-0.4 │  A_inf = 0.56-0.92  │
  └───────────────┴──────────────┴───────────────────┴─────────────────────► Kp
                0.10           0.25                0.50                   3.00
```

| Domain | Primary Control Axis | Boring / Failure Extreme | Rich Educational Sweet Spot |
| :--- | :--- | :--- | :--- |
| **Core PID (`T=4`)** | $(K_p, K_d)$ | $K_d \ge 0.25$ locks into global period-2 blink ($\varepsilon_\infty = 16.00$) | $K_d = 0$: $K_p = 0.10$ (frozen) $\to$ $0.25$ (complex) $\to$ $1.00$ (oscillatory) |
| **Core PID (`T=3.5`)** | $K_i$ & `integralClamp` | $K_i = 0$ stays noisy/locked | $K_i = 0.12\text{–}0.18$ breaks lock into boiling labyrinths and I-field vortices ($\varepsilon_\infty = 3.12$) |
| **Spatial Targets** | `targetMode` + $K_d$ | High $K_d$ adds background flicker ($\varepsilon_\infty = 13.54$) | PI (`Kd = 0`) cuts radial error nearly in half ($\varepsilon_\infty = 8.05$) and heals $R=10$ lesions 3.8× better |
| **Membrane / Homeostat** | $V_{\text{rest}}$ / $V_{\text{target}}$ & $K_i$ | Passive `vRest = -70` extinguishes `seeded-spike` | Active `vTarget = -52, Ki = 0.008, noise = 1.0` produces rhythmic clusters (`period = 14.43`) and 3.3× ramp accommodation |
| **Dither-CA** | `ditherUpdateRate` | `1.0` (synchronous) causes checkerboard flicker (`A = 0.39`, `PSNR = 8.9 dB` on 4-gray) | `0.5–0.7` (asynchronous) settles cleanly (`A = 0.0006`, `SSIM = 0.935` on Game Boy sunrise) |

---

## 4. Confirmed Parameter Recipes

Every recipe below was run with `tools/cli.mjs`, uses values strictly within UI slider bounds/steps, and unfolds clearly within 3–15 seconds of live browser playback.

| Recipe ID & Phenomenon | Exact Parameters & Seed | Reproducible CLI Command | Key Observed Metrics (`seed = 1234`) | UI Status & Time to Emerge |
| :--- | :--- | :--- | :--- | :--- |
| **R1: PI Damping Progression** (`P1`) | `mode=pid`, `target=4`, `ki=0.02`, `kd=0`, `density=0.35`, `seed=1234`, comparing `kp = 0.10 / 0.25 / 1.00` | `node ca/pid-ca/tools/cli.mjs run --mode pid --target 4 --kp 0.25 --ki 0.02 --kd 0 --density 0.35 --seed 1234 --steps 300` | `Kp=0.10`: $A_\infty=0.0076, \varepsilon_\infty=3.24$; `Kp=0.25`: $A_\infty=0.3799, \varepsilon_\infty=7.33$; `Kp=1.00`: $A_\infty=0.8618, \varepsilon_\infty=13.30$ | Reachable; ~3–8 s |
| **R2: Synchronous Derivative Lock & Escape** (`P2`) | **Locked:** Preset `Default — binary threshold` (`T=4, Kp=1, Ki=0.02, Kd=0.4`). **Unlocked:** `T=3.5, Kp=0.8, Ki=0.12, Kd=0.35, I∈[-6,6]`, `seed=1234` | `node ca/pid-ca/tools/cli.mjs run --mode pid --target 3.5 --kp 0.8 --ki 0.12 --kd 0.35 --integral-min=-6 --integral-max 6 --density 0.35 --seed 1234 --steps 300` | **Locked:** $A_\infty=1.000, \varepsilon_\infty=16.00$; **Unlocked:** $\bar{\rho}_\infty=0.4389, A_\infty=0.6223, \varepsilon_\infty=10.34$ | Reachable; ~2–6 s |
| **R3: Integral Frustration Vortices** (`P3`) | Preset `Frustration vortices (I-field)` (`T=3.5, Kp=0.5, Ki=0.18, Kd=0.25, I∈[-6,6], overlay=integral`), `seed=1234` | `node ca/pid-ca/tools/cli.mjs run --preset "Frustration vortices (I-field)" --seed 1234 --steps 300` | $\bar{\rho}_\infty=0.4747, A_\infty=0.0071, \varepsilon_\infty=3.12$, SHA `c6ff82dfc4` | Reachable (1-click preset); ~5–10 s |
| **R4: Programmable Morphogenesis & Self-Healing** (`P4`) | Preset `Programmable morphogenesis (radial T)` (`140×100, T=4, A_T=3, Kp=1, Ki=0.03`), comparing `Kd=0.5` vs `Kd=0`, `seed=1234` | `node ca/pid-ca/tools/cli.mjs run --preset "Programmable morphogenesis (radial T)" --kd 0 --seed 1234 --steps 300` | `Kd=0.5`: $A_\infty=0.8063, \varepsilon_\infty=13.54$; `Kd=0` (PI): $A_\infty=0.3951, \varepsilon_\infty=8.05$ (and $1.53$ post-lesion MAE vs. $5.82$) | Reachable; ~5–12 s |
| **R5: Non-Local Knight Moves & Signed Levels** (`P5`) | Presets `Custom link table — knight moves` (`r=2, 8 links, T=3`) and `Signed level field (−6 … +6)` (`sum, T=0, levels`), `seed=1234` | `node ca/pid-ca/tools/cli.mjs run --preset "Custom link table — knight moves" --seed 1234 --steps 300` | Knight: $\bar{\rho}_\infty=0.4565, A_\infty=0.7097, \varepsilon_\infty=13.90$; Signed: $A_\infty=0.9889, \varepsilon_\infty=2066.63$ | Reachable (1-click presets); ~4–10 s |
| **R6: Adaptive PID-Homeostat Membrane** (`P6`) | Preset `Membrane — PID homeostat (accommodation)` + `boundary=toroidal, vTarget=-52, ki=0.008, I∈[-12,12], kCoupling=0.05, kRelease=0.65, resetPeriod=12, noiseAmplitude=1.0`, `seed=1234` | `node ca/pid-ca/tools/cli.mjs run --preset "Membrane — PID homeostat" --boundary toroidal --v-target=-52 --ki 0.008 --integral-min=-12 --integral-max 12 --k-coupling 0.05 --k-release 0.65 --reset-period 12 --noise-amplitude 1.0 --seed 1234 --steps 200` | Active fraction `0.1336`, $A_\infty=0.2015$, `dominantPeriod = 14.43` ticks (plus 3.3× ramp accommodation in S6b) | Reachable; ~3–8 s |
| **R7: Dither-CA Asynchronous Halftoning vs. Flicker** (`P7`) | Preset `Dither-CA — Game Boy sunrise (radial)` (`160×144, 4 greens, perceptual`), comparing `ditherUpdateRate = 0.7` vs `1.0`, `seed=1234` | `node ca/pid-ca/tools/cli.mjs run --preset "Dither-CA — Game Boy sunrise" --seed 1234 --steps 150` | `rate=0.7`: $A_\infty=0.0006, \text{PSNR}=13.98\text{ dB}, \text{SSIM}=0.935$; `rate=1.0`: $A_\infty=0.3899, \text{period}=2, \text{SSIM}=0.876$ | Reachable (1-click preset); ~3–7 s |

---

## 5. Rejected Candidates, Numerical Artifacts & Caveats

Empirical CLI testing caught four traps that look tempting on paper but fail or mislead in live demonstrations:

1. **Unmodified `Under-damped` / `Critically-damped` / `Over-damped` presets at $T = 4$:** On a toroidal grid at symmetric $T = 4$, all three presets have $K_d > 0$ and lock into global period-2 flashing ($\varepsilon_\infty = 16.00, A_\infty \approx 1.00$). To show genuine visual contrast in damping, either set **$K_d = 0$** (Recipe `R1`) or shift to an asymmetric target **$T = 3.5$** with stronger $K_i$ (`0.12–0.18`, as in Episode 1 and Recipe `R2`).
1. **Passive `Membrane — single propagating wavefront` (`vRest = -70, vThreshold = -55`):** Because `js/membrane.js` pulls open gates directly toward $V_{\text{rel}} = -90$ without an inward depolarizing spike, a passive `seeded-spike` extinguishes (`waveSpeed = 0`). Use the active parameters in Recipe `R6` (or the pacemaker/excitable settings in Episode 4) for vivid sustained waves.
1. **Synchronous `Dither-CA — monochrome gradient` (`ditherUpdateRate = 1`):** Default synchronous updating triggers global period-2 checkerboard flicker (`PSNR` drops by `12.4 dB` on 4-gray gradients). Always lower `Update rate` to `0.5–0.7` for clean halftoning—unless intentionally demonstrating the synchronous flicker failure mode (`P7`).
1. **CFL instability in Membrane mode ($k_{\text{coup}} \cdot Z > 1$):** For Moore radius 1 ($Z = 8$), pushing `k_coupling` above `0.125` violates explicit diffusion stability and causes voltage checkerboard blow-up clamped against `[vMin, vMax]`. Keep `k_coupling <= 0.11`.
