# Publishable Research and Experiment Agenda: PID-Regulated Cellular Automaton

This document outlines a concrete, falsifiable research program that bridges the mathematical formulation in `docs/algorithm-and-math.md`, the literature gaps identified in `docs/prior-work.md`, and the headless CLI pipeline designed in `docs/cli-plan.md` toward a publishable paper.

---

## 1. Research Thesis & Target Venues

### Central Scientific Question

_When every cell in a synchronous discrete-state cellular automaton regulates its own local neighborhood via a continuous Proportional–Integral–Derivative (PID) feedback controller, how do the control gains $(K_p, K_i, K_d)$, anti-windup clamping, and state quantization govern the resulting spatiotemporal phase diagram, Lyapunov-like error minimization, self-healing morphogenesis, and parallel image halftoning?_

Classical control theory characterizes PID damping regimes for smooth single-input single-output plants, while cellular automata theory studies memoryless lookup rules. `pid-ca` exposes a clean, training-free middle ground: a **quantized, spatially coupled multi-agent feedback lattice** whose three gains continuously interpolate between oscillatory waves, self-maintaining textures, and frozen glassy states, and naturally generalize to homeostatic excitable membranes (`pid-homeostat`) and parallel RGB dithering (`dither`).

### Target Publication Venues

| Venue                                                                 | Focus & Expectations                                                                                                | Fit for `pid-ca`                                                                                                                             |
| :-------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------- |
| _**Complex Systems**_                                                 | Empirical & analytical CA phase diagrams, rule classifications, scaling laws, reproducible experiments.             | **Primary target** for the core quantized PID-CA phase diagram, mean-field stability analysis, and morphogenesis study.                      |
| _**Physical Review E**_ (Nonlinear Dynamics / Statistical Physics)    | Quantitative phase transitions, finite-size scaling, order parameters, analytical linearization / continuum limits. | Strong fit if paired with a rigorous mean-field bifurcation analysis and finite-size scaling collapse of the glassy/oscillatory transitions. |
| _**Chaos: An Interdisciplinary Journal of Nonlinear Science**_        | Coupled map lattices, spatiotemporal chaos, excitable media, spiral waves.                                          | Strong fit for a joint study of `pid` and `pid-homeostat` excitable-wave accommodation.                                                      |
| _**Journal of Open Source Software (JOSS)**_ or _**Artificial Life**_ | Software rigor + reproducible benchmarks (JOSS), or morphogenesis & self-healing without training (ALife).          | Ideal companion software paper (JOSS) once the headless CLI (`docs/cli-plan.md`) and test suite are implemented.                             |

---

## 2. Research Questions & Falsifiable Hypotheses

- **RQ1 (Phase Diagram & Damping Regimes — Gap 1):** Do the classical PID damping regimes (under-damped, critically-damped, over-damped) map onto distinct, quantitatively separable dynamical phases in the synchronous binary PID-CA?
  - **H1:** In the $(K_p, K_d)$ plane at fixed $T_0 = 4$, $K_i = 0.02$, Moore $r=1$, there exist three measurable phases separated by sharp transitions in steady-state Hamming activity $A_\infty$ and spectral periodicity: (i) an **oscillatory / under-damped phase** ($K_d / K_p < c_1$, high $A_\infty$ with narrowband spectral peak), (ii) a **complex / critically-damped phase** ($c_1 \le K_d / K_p \le c_2$, low-to-moderate $A_\infty$, persistent localized structures), and (iii) a **frozen / glassy over-damped phase** ($K_d / K_p > c_2$, $A_\infty \to 0$ with non-zero residual error $E_\infty > 0$).
  - _Confirmation:_ Distinct clusters/transitions in $(A_\infty, E_\infty, \text{dominantPeriod})$ across 20 seeds with non-overlapping 95% bootstrap CIs and consistent scaling across grid sizes.
  - _Refutation:_ Smooth, featureless crossover or dominance by trivial period-2 global blinking across all $(K_p, K_d)$.

- **RQ2 (Implicit Energy Minimization & Integral Windup — Gap 1):** Does the quadratic neighbor-count error $E_t = \sum_c (T - N_t(c))^2$ actually behave as a Lyapunov functional (as conjectured in `idea.md` §2), and what is the quantitative role of $K_i$ and anti-windup clamping?
  - **H2:** Because synchronous updates cause simultaneous overshooting, $E_t$ is **non-monotonic** in the under-damped regime, but **monotonically decreasing on average** (lower steady-state $E_\infty / N$) in the critically-damped regime when $K_i > 0$ with anti-windup clamping (`integralClamp: true`) compared to both pure proportional control ($K_i = K_d = 0$) and unclamped integral control (`integralClamp: false`).
  - _Confirmation:_ Statistically significant reduction (Mann–Whitney $U$, $p < 0.01$ after Holm–Bonferroni correction) in steady-state `postCommitEnergy / N` for clamped PID vs. P-only and unclamped PID across $T_0 \in \{2, 3, 4, 5, 6\}$.
  - _Refutation:_ P-only or unclamped PID achieves equal or lower `postCommitEnergy / N`.

- **RQ3 (Self-Healing & Training-Free Morphogenesis — Gap 2):** Does integral + derivative memory measurably improve damage recovery and spatial target tracking ($T(c)$) relative to memoryless ($K_i = K_d = 0$) regulation?
  - **H3:** After zeroing a circular lesion of radius $R$ in a converged texture (`radial` or `gradientX` target field), a PID controller ($K_i > 0, K_d > 0$) recovers local target density within $5\%$ error faster and with lower steady-state spatial error than a memoryless P-only baseline ($K_i = K_d = 0$).
  - _Confirmation:_ Shorter recovery half-life $\tau_{1/2}$ and lower post-recovery regional MAE across 20 seeds and lesion radii $R \in \{5, 10, 20\}$.
  - _Refutation:_ No significant recovery advantage over $K_i = K_d = 0$, or lesion leaves permanent integral-windup scars.

- **RQ4 (Parallel PID Halftoning vs. Classical Baselines — Gap 3):** Can `dither` mode's decentralized 3-channel PID controller match or approach classical sequential error diffusion (Floyd–Steinberg) in perceptual fidelity while operating purely in parallel?
  - **H4:** With tuned hysteresis ($h \in [0.02, 0.06]$) and partial update rate ($p_{\text{upd}} \in [0.3, 0.7]$) to suppress synchronous flicker, `dither` mode achieves lower low-pass perceptual MSE (and higher SSIM) than nearest-color quantization and approaches Floyd–Steinberg within $1\text{–}2\text{ dB}$ PSNR on standard gradients and test images, while exhibiting isotropic (blue-noise-like) radial power spectra free of Floyd–Steinberg's directional worm artifacts.
  - _Confirmation:_ Quantitative PSNR, SSIM, and radially averaged power spectral density (RAPSD) anisotropy index lower than Floyd–Steinberg across 10 test images / gradients.
  - _Refutation:_ Persistent limit-cycle flicker prevents convergence or yields PSNR > 4 dB worse than Floyd–Steinberg.

- **RQ5 (Bioelectrical PID Homeostat Accommodation — Gap 4):** How does replacing passive leak conductance with a PID homeostat (`pid-homeostat`) alter excitable-wave propagation and spiral-wave stability?
  - **H5:** Adding integral accommodation ($K_i > 0$) and derivative rate sensitivity ($K_d > 0$) in `pid-homeostat` shifts the minimum coupling $k_{\text{coup}}$ required for wave propagation upward for slow stimuli while preserving fast-front conduction, and reduces spiral-wave firing frequency compared to `membrane-only` at matched resting relaxation rate ($K_p = k_{\text{leak}}$).
  - _Confirmation:_ Measurable shift in the excitation threshold vs. stimulus rise-time curve (accommodation curve) and lower steady-state `firingFraction` in spiral regimes.
  - _Refutation:_ Wave speed and excitation threshold depend solely on $K_p$ with negligible effect from $K_i, K_d$.

---

## 3. Experimental Program (CLI-Driven Studies)

All suites execute via `node ca/pid-ca/tools/cli.mjs sweep` (`docs/cli-plan.md`).

| Suite                                  | Purpose                                                         | Independent Variables & Sweep Ranges                                                                                                                                                                                                         | Fixed Controls                                                                              | Seeds | Dependent Metrics                                                                                          | Compute Budget                  |
| :------------------------------------- | :-------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------ | :---- | :--------------------------------------------------------------------------------------------------------- | :------------------------------ |
| **S1: Validation & Sanity**            | Reproduce analytical & `bioelectrical.md` §9 checks             | All 28 presets in `js/presets.js`; isolated membrane pulse; 2-cell conduction delay                                                                                                                                                          | Default grid per preset; `steps = 500`                                                      | 3     | Bit-identical SHA-256 parity (Node vs. Playwright), clamp invariants, wave speed monotonicity              | ~100 runs (< 10 s)              |
| **S2: PID Phase Diagram**              | Map $(K_p, K_d)$ and $(K_i, T_0)$ regimes (H1, H2)              | Grid 1: $K_p \in [0.1, 3.0]$ (15 pts) $\times$ $K_d \in [0, 3.0]$ (15 pts); Grid 2: $K_i \in \{0, 0.005, 0.02, 0.08, 0.2\}$ $\times$ `integralClamp` $\in \{\text{true}, \text{false}\}$                                                     | `mode: 'pid'`, $120 \times 80$, toroidal, Moore $r=1$, $T_0=4$, `threshold`, `steps = 1000` | 20    | `steadyActivityMean`, `postCommitEnergy / N`, `dominantPeriod`, `shannonEntropy`, `integralSaturationFrac` | ~4,700 runs (~4 min on 8 cores) |
| **S3: Finite-Size & Topology Scaling** | Test finite-size effects and neighborhood generality (H1)       | $W = H \in \{32, 64, 128, 256\}$; `neighborhood` $\in \{\text{moore}, \text{vonNeumann}\}$, $r \in \{1, 2, 3\}$; `boundary` $\in \{\text{toroidal}, \text{fixed}, \text{reflective}\}$                                                       | 6 representative $(K_p, K_i, K_d)$ points from S2; `steps = 1500`                           | 15    | Phase boundary shift, $E_\infty / N$ scaling with $N$, boundary excess error                               | ~1,620 runs (~3 min)            |
| **S4: Ablation & Self-Healing**        | Test PID vs. P / PI / PD ablations and lesion recovery (H2, H3) | Controller $\in \{\text{P}, \text{PI}, \text{PD}, \text{PID}, \text{PID-unclamped}\}$; lesion radius $R \in \{5, 10, 20\}$ applied at $t = 300$; `targetMode` $\in \{\text{constant}, \text{radial}, \text{gradientX}, \text{oscillating}\}$ | $120 \times 80$, `steps = 1000`                                                             | 20    | Recovery half-life $\tau_{1/2}$, post-recovery regional MAE, tracking phase lag on `oscillating` $T$       | ~1,200 runs (~1.5 min)          |
| **S5: Dither-CA Halftoning Benchmark** | Benchmark parallel PID dithering vs. Floyd–Steinberg & DBS (H4) | `ditherHysteresis` $\in \{0, 0.02, 0.05, 0.1\}$, `ditherUpdateRate` $\in \{0.3, 0.5, 0.7, 1.0\}$, `ditherTemperature` $\in \{0, 0.01, 0.05\}$; 4 palettes (2, 4, 8, 16 colors)                                                               | $160 \times 120$, Moore $r=1, 2$, `steps = 300`                                             | 10    | `psnr`, `ssim`, `globalDelta`, `hammingActivity`, RAPSD anisotropy, runtime                                | ~1,920 runs (~5 min)            |
| **S6: Membrane & PID-Homeostat**       | Compare `membrane-only` vs. `pid-homeostat` (H5)                | $k_{\text{coup}} \in [0.02, 0.12]$ (11 pts), `resetPeriod` $\in \{0, 4, 8, 12\}$, $K_i \in \{0, 0.002, 0.008\}$, $K_d \in \{0, 0.05, 0.15\}$; stimulus ramp rates                                                                            | $140 \times 100$, fixed/toroidal, `steps = 600`                                             | 10    | Wave speed $v$, firing fraction, spiral survival time, accommodation threshold                             | ~1,500 runs (~2 min)            |

---

## 4. Metrics, Statistical Analysis & Figure Plan

### Quantitative Metrics & Order Parameters

In addition to `Simulation.stats`, `tools/metrics.mjs` (`docs/cli-plan.md` §2) computes:

1. **Synchronized Quadratic Error Density:** $\varepsilon_t = \frac{1}{N} \sum_{c} (T_t(c) - N_t(c))^2$ evaluated post-commit on $s_t$.
1. **Hamming Activity Rate:** $A_t = \frac{1}{N} \sum_{c} \mathbf{1}[s_t(c) \neq s_{t-1}(c)]$ (primary order parameter separating frozen $A_\infty = 0$ from active/oscillatory phases).
1. **Temporal Spectral Periodicity:** Dominant frequency $f^*$ and spectral entropy of the detrended $\rho_t$ time series over the steady-state window $[t_{\text{burn}}, t_{\max}]$ via FFT.
1. **Spatial Correlation Length $\xi$ & Shannon Entropy $H(s_t)$:** Extracted from the radially averaged 2D autocorrelation of $s_t$.
1. **Damage-Induced Divergence (Lyapunov-like proxy):** Hamming distance $D(t)$ between two twin lattices differing by a single flipped cell at $t = t_{\text{burn}}$.
1. **Halftoning Quality (`dither`):** Low-pass Gaussian-filtered PSNR, SSIM, and radially averaged power spectral density (RAPSD) anisotropy vs. Floyd–Steinberg and Direct Binary Search baselines implemented in a small reference script.

### Statistical Methodology

- **Uncertainty quantification:** Report medians and 95% bias-corrected accelerated (BCa) bootstrap confidence intervals ($B = 2{,}000$ resamples) across the $10\text{–}20$ independent PRNG seeds per parameter cell.
- **Hypothesis testing:** Use non-parametric Mann–Whitney $U$ / Kruskal–Wallis tests for ablation comparisons (S4, S5, S6) with Holm–Bonferroni multiple-comparison correction ($\alpha = 0.01$).
- **Scaling fits:** Fit power laws (e.g., $\tau_{1/2}(R)$ or finite-size transition width vs. $L^{-1/\nu}$) via log-log OLS with residual diagnostics and Kolmogorov–Smirnov goodness-of-fit checks.

### Planned Figures & Tables

| Artifact     | Content                                                                                                                                             | Data Source (CLI Command)                       |
| :----------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------- |
| **Figure 1** | System schematic & 4-mode overview (`pid`, `membrane-only`, `pid-homeostat`, `dither`) with representative canvas snapshots.                        | `cli.mjs render --browser` on canonical presets |
| **Figure 2** | 2D phase diagrams of $A_\infty$ and $\varepsilon_\infty$ over $(K_p, K_d)$ with representative space-time slices and integral-frustration heatmaps. | Suite S2 (`sweep.json`) + `cli.mjs render`      |
| **Figure 3** | Finite-size scaling collapse across $L \in \{32, 64, 128, 256\}$ and ablation boxplots (P vs. PI vs. PD vs. clamped/unclamped PID).                 | Suites S3 & S4                                  |
| **Figure 4** | Self-healing lesion recovery curves $\text{MAE}(t)$ and morphogenesis tracking of `radial` and `oscillating` target fields.                         | Suite S4                                        |
| **Figure 5** | Dither-CA vs. Floyd–Steinberg & nearest-color: visual crops, PSNR/SSIM trade-off curves, and 2D radial power spectra.                               | Suite S5 + `cli.mjs render`                     |
| **Figure 6** | `pid-homeostat` vs. `membrane-only`: accommodation threshold vs. stimulus rise rate and spiral-wave dispersion curves.                              | Suite S6                                        |
| **Table 1**  | Comparative summary of PID-CA vs. prior CA/CML/HCA/halftoning models (derived from `docs/prior-work.md` §5) and quantitative ablation summary.      | Suites S4 & S5                                  |

---

## 5. Theoretical & Analytical Extensions

To elevate the paper beyond purely empirical sweeps, three tractable analytical derivations directly complement the experiments:

1. **Mean-Field Linearized Stability Analysis (Smooth Sigmoid Limit):** Replace the hard threshold `threshold` with `probabilistic` $\sigma(\beta(u_t - \theta))$ and take the spatially homogeneous mean-field expectation $\bar{\rho}_t = \mathbb{E}[s_t(c)]$, yielding a 3D discrete-time dynamical system in $(\bar{\rho}_t, \bar{e}_{t-1}, \bar{I}_{t-1})$. Computing the $3 \times 3$ Jacobian at the fixed point $\bar{\rho}^* = T_0 / Z$ and applying the **Jury stability criterion** yields closed-form analytical phase boundaries in $(K_p, K_i, K_d, \beta)$ predicting the onset of period-2 flip bifurcations and Neimark–Sacker oscillations — directly testable against Suite S2!
1. **Counterexample & Sufficient Conditions for Energy Descent:** Construct an explicit 1D/2D synchronous counterexample proving that $E_t = \sum_c e_t(c)^2$ is _not_ a strict Lyapunov function for synchronous binary PID-CA (e.g., uniform all-0 state with $T_0 = 4$ flips to all-1 on the next tick, increasing $e$ from $+4$ to $-4$ or oscillating), and derive a bound on the asynchronous update fraction $p_{\text{upd}}$ (as in `ditherUpdateRate`) required for expected descent.
1. **Exact Discrete Dispersion Bound for `membrane-only`:** Derive the exact 1D conduction speed $v(k_{\text{coup}}, V_{\text{th}}, V_{\text{rest}})$ from the 1-tick gate-delay recurrence in `js/membrane.js:78-137`, and confirm the exact stability bound $k_{\text{coup}} Z \le 1$ (fixing the `Math.round` vs. `Math.floor` rounding bug noted in `docs/algorithm-and-math.md` §6).

---

## 6. Paper Blueprint

### Working Title Candidates

1. _PID-Regulated Cellular Automata: Phase Diagrams, Self-Healing Morphogenesis, and Parallel Halftoning via Local Feedback Control_
1. _Quantized Local Feedback on a Lattice: Emergent Dynamical Regimes of PID-Controlled Cellular Automata_
1. _From Control Loops to Excitable Media and Dithering: A Unified Study of Per-Cell PID Cellular Automata_

### Draft Abstract Pitch

> Classical cellular automata rely on static, memoryless lookup tables whose global behavior is notoriously brittle to small rule changes. We formulate and analyze the **PID-Regulated Cellular Automaton (PID-CA)**, a synchronous discrete-state lattice in which every cell independently executes a local Proportional–Integral–Derivative controller regulating its neighborhood activity toward a configurable target field. Combining mean-field Jury stability analysis with large-scale headless simulations, we map the $(K_p, K_i, K_d)$ phase diagram into distinct oscillatory, complex, and frozen glassy regimes, and test the conjecture that local error-squared behaves as an implicit Lyapunov functional. We show that clamped integral and derivative memory significantly accelerate damage recovery and spatial target tracking over memoryless proportional baselines. Finally, we demonstrate that the same per-cell PID architecture extends cleanly to two distinct domains: homeostatic accommodation in discrete excitable membranes and training-free, fully parallel RGB image halftoning whose isotropic spectra avoid classical error-diffusion artifacts.

### Section-by-Section Outline

1. **Introduction:** Motivation (bridging control theory and CAs), summary of contributions, link to interactive browser lab and reproducible CLI.
1. **Related Work:** CA with memory (Alonso-Sanz), HCA topology optimization (Tovar et al.), CNNs/CMLs, Neural CA/Lenia, Greenberg–Hastings excitable media, and DBS/Floyd–Steinberg halftoning (`docs/prior-work.md`).
1. **Model & Mathematical Formulation:** Formal definitions of `pid`, `membrane-only`, `pid-homeostat`, and `dither` modes, expression strategies, and determinism (`docs/algorithm-and-math.md`).
1. **Analytical Results:** Mean-field Jury stability boundaries for the sigmoid limit, synchronous energy non-monotonicity proof, and membrane stability/dispersion bounds.
1. **Experimental Setup:** Headless Node.js + Playwright verification architecture (`docs/cli-plan.md`), observables, sweep grids (S1–S6), and statistical protocol.
1. **Results:** Phase diagrams (S2), finite-size scaling (S3), ablations & self-healing (S4), parallel PID halftoning benchmark (S5), and bioelectrical homeostat accommodation (S6).
1. **Discussion, Limitations & Future Work:** Synchronous overshoot vs. asynchronous damping, float32 precision, spatially varying gains, 3D/graph topologies, and continuous-time limits.
1. **Reproducibility Statement:** Exact git commit, CLI commands, sweep manifests, and seed lists to regenerate every figure and table.

---

## 7. Threats to Validity, Risks & Execution Roadmap

### Key Risks & Mitigations

| Risk                                            | Impact                                                                                                                         | Concrete Mitigation                                                                                                                                                                                                       |
| :---------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Scope dilution across 4 modes**               | Trying to give equal depth to `pid`, `membrane`, and `dither` in one paper may read as unfocused.                              | Anchor the main paper on core `pid` (theory + phase diagram + self-healing) and frame `pid-homeostat` and `dither` either as concise "Domain Extensions" case studies or split `dither` into a dedicated follow-up paper. |
| **Synchronous period-2 checkerboard artifacts** | Simultaneous binary updates can lock into trivial period-2 blinking that obscures genuine control regimes.                     | Measure period-2 power explicitly in `dominantPeriod`, include `probabilistic` and `levels` expression comparisons, and test asynchronous `ditherUpdateRate < 1` as a control.                                            |
| **Observable 1-step lag in `Simulation.stats`** | Plotting `sim.stats.energy` against `sim.stats.activeFraction` silently mixes $t-1$ and $t$ (`docs/algorithm-and-math.md` §6). | Always use `postCommitEnergy` from `tools/metrics.mjs` for all paper figures and tables.                                                                                                                                  |
| **Float32 truncation sensitivity**              | Subtle differences between `Float32Array` buffers and analytical `float64` predictions near bifurcation boundaries.            | Run a sensitivity check comparing `Float32Array` vs. `Float64Array` on critical points in S2.                                                                                                                             |

### Phased Execution Roadmap

1. **Phase 1 — CLI & Validation (Weeks 1–2):** Implement `ca/pid-ca/tools/cli.mjs` and `metrics.mjs`, fix the `Math.floor` membrane coupling clamp edge case, run Suite S1 (Node-vs-Playwright bit-identical parity).
1. **Phase 2 — Pilot Sweeps & Theory (Weeks 3–4):** Run coarse S2/S4/S5/S6 pilots to refine sweep grids and burn-in windows; complete the mean-field Jury stability derivation and verify analytical boundaries against pilot phase diagrams.
1. **Phase 3 — Full Experimental Suites (Weeks 5–6):** Execute full multi-seed sweeps S2–S6, compute bootstrap CIs and hypothesis tests, and implement Floyd–Steinberg / DBS baselines for S5.
1. **Phase 4 — Figures, Writing & Reproducibility Package (Weeks 7–8):** Generate publication figures via `cli.mjs render` + plotting scripts, draft manuscript following §6 blueprint, archive sweep manifests and scripts for full reproducibility.
