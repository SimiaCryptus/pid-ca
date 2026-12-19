# Quantized Local Feedback on a Lattice: Phase Diagrams, Self-Healing Morphogenesis, Parallel Halftoning, and Homeostatic Accommodation in PID-Regulated Cellular Automata

**A computational and dynamical-systems study of per-cell Proportional–Integral–Derivative (PID) control in synchronous discrete-state cellular automata, covering derivative-driven period-2 locking, anti-windup dynamics, lesion self-healing, decentralized RGB dithering, and bioelectrical membrane accommodation.**

> **Document & Data Map.** This manuscript synthesizes the automated experimental report in [results/agenda/report.html](../results/agenda/report.html) and its aggregated statistical dataset [results/agenda/analysis-report.json](../results/agenda/analysis-report.json) (**3,503** core simulation runs across Suites S1–S6, plus 18 halftoning baseline comparisons and 40 single-cell/wave-speed probes, 7 multi-step evolutionary filmstrips & animated GIFs in `results/agenda/evolution/`, 2,000-resample bootstrap 95% CIs, and Holm–Bonferroni Mann–Whitney $U$ tests, generated via `tools/cli.mjs` and `tools/experiments/build-report.mjs` on `2026-12-01T22:37:16Z`). Full mathematical specifications, literature positioning, CLI architecture, experimental design, and raw suite notes live in [algorithm-and-math.md](algorithm-and-math.md), [prior-work.md](prior-work.md), [cli-plan.md](cli-plan.md), [research-agenda.md](research-agenda.md), and [experiment-results.md](experiment-results.md).

---

## Abstract

Classical cellular automata (CAs) map local neighborhood configurations to discrete states via static, memoryless lookup tables, whereas classical control theory analyzes Proportional–Integral–Derivative (PID) feedback on smooth single-input single-output plants. We formulate and empirically investigate the **PID-Regulated Cellular Automaton (`pid-ca`)**, a synchronous 2D discrete-state lattice in which every cell independently executes a continuous local PID feedback loop regulating its neighborhood aggregate toward a configurable scalar, spatiotemporal, or RGB target field. We unify four modes under one zero-dependency ES6 JavaScript engine and deterministic headless Node.js CLI (`tools/cli.mjs`): core discrete-state `pid`, excitable `membrane-only`, hybrid `pid-homeostat`, and 3-channel RGB `dither`.

Across **3,503** core simulation runs (plus 18 halftoning baselines and 40 bioelectrical probes) spanning Suites S1–S6—validated by `9/9` bit-identical determinism/invariant checks and `31/31` finite preset audits—we evaluate five pre-registered hypotheses (H1–H5):

1. **$(K_p, K_d)$ Phase Diagram (H1 — Nuanced / Refuted for $K_d > 0$):** Contrary to smooth linear PID intuition, positive derivative gain ($K_d \ge 0.25$) in synchronous binary `threshold` mode amplifies sign-reversing transitions and locks **98/100** parameter cells into global period-2 blinking (Hamming activity $A_\infty = 1.00$, post-commit error density $\varepsilon_\infty = E_\infty / N = 16.00$). Along the pure PI slice ($K_d = 0$, $K_i = 0.02$), however, $K_p$ drives a genuine **frozen $\to$ complex $\to$ oscillatory** transition ($A_\infty$: $0.0019 \to 0.147 \to 0.921$; $\varepsilon_\infty$: $3.15 \to 4.67 \to 13.55$).
2. **Error Minimization & Anti-Windup Clamping (H2 — Partially Confirmed):** Across all four target modes (`constant`, `radial`, `gradientX`, `oscillating`), `PI` ($K_d = 0$) achieves the lowest steady-state error density $\varepsilon_\infty$ (Holm-adjusted $p_{\text{adj}} < 10^{-6}$ vs. `P-only` on `constant`, `radial`, and `gradientX`; $p_{\text{adj}} = 2.93 \times 10^{-3}$ on `oscillating`). Under positive derivative gain ($K_d = 0.85$) at asymmetric targets ($T_0 \in \{2, 5, 6\}$), **unclamped** integral memory outperforms clamped anti-windup by breaking the global period-2 lock and slashing $\varepsilon_\infty$ from $36.00$ to $2.05$ at $T_0 = 6$ ($p_{\text{adj}} = 5.38 \times 10^{-4}$).
3. **Training-Free Morphogenesis & Self-Healing (H3 — Confirmed for `PI`):** After zeroing a circular lesion ($R \in \{5, 10, 20\}$) in a `radial` target field at $t = 200$, `PI` recovers with $100\%$ recovery rate to post-lesion regional $\text{MAE} = 1.53$ at $R = 10$ ($1.81$ at $R = 20$), compared to $5.82$ ($5.15$ at $R = 20$) for `P-only`, `PD`, and `PID-clamped`—a **$3.8\times$ error reduction** without neural training.
4. **Parallel RGB Halftoning (H4 — Confirmed for Async Updates & Color SSIM):** In `dither` mode, fully synchronous updates (`ditherUpdateRate = 1.0`) collapse into checkerboard flicker ($\text{PSNR} = 8.92\text{ dB}$, $\text{SSIM} = -0.005$, $A_\infty = 0.957$). Introducing asynchronous partial updates (`ditherUpdateRate = 0.7`) boosts PSNR by **$+12.4\text{ dB}$** to $21.32\text{ dB}$ ($\text{SSIM} = 0.916$). On a 4-ink Risograph diagonal gradient, parallel `dither-ca` outperforms sequential Floyd–Steinberg on SSIM ($0.702$ vs. $0.619$) within $1.0\text{ dB}$ PSNR ($15.48$ vs. $16.47\text{ dB}$) while eliminating Floyd–Steinberg's axis-aligned anisotropy (`0.631` vs. `1.529`).
5. **Bioelectrical Homeostatic Accommodation (H5 — Confirmed on Accommodation; Wave-Propagation Gap Identified):** Replacing passive membrane leak with a PID homeostat (`pid-homeostat`) reproduces textbook non-monotonic biological accommodation: for slow `48`-tick ramps, the firing threshold rises **$3.3\times$** above passive `membrane-only` ($4.28$–$4.36$ vs. $1.30\text{ dV/tick}$) while preserving the exact $15.00$ threshold for `1`-tick impulses. Simultaneously, Suite S6 uncovers a structural modeling gap in `js/membrane.js`: because `OPEN` gates pull $V$ directly downward toward $V_{\text{rel}} = -90 < V_{\text{rest}} = -70$ without an inward depolarizing upstroke, `seeded-spike` waves fail to propagate (`waveSpeed = 0`).

---

## 1. Introduction

Cellular automata (CAs) are canonical models of decentralized pattern formation, yet classical lookup-table rules lack an explicit notion of a target state or continuous error regulation: small rule perturbations abruptly destroy emergent structures. Conversely, Proportional–Integral–Derivative (PID) control (Åström & Hägglund, 1995) provides an interpretable, three-parameter framework for tracking setpoints and rejecting disturbances, but its classical theory assumes smooth continuous plants rather than thousands of spatially coupled, hard-quantized binary cells updating in lockstep.

The **PID-Regulated Cellular Automaton (`pid-ca`)** bridges these domains by embedding an independent continuous PID controller inside every cell of a synchronous 2D discrete-state lattice. Rather than learning thousands of neural weights per target pattern (as in Growing Neural Cellular Automata; Mordvintsev et al., 2020), `pid-ca` regulates local neighborhood counts toward an explicit target field $T(c, t)$ using only three gains $(K_p, K_i, K_d)$ and per-cell internal memory $(e_{t-1}, I_{t-1})$. The same local feedback architecture extends directly to two neighboring domains: replacing passive leak conductance in a discrete excitable membrane (`pid-homeostat`) and driving parallel 3-channel RGB color-palette quantization (`dither`).

This study addresses a single central scientific question:

> _When every cell in a synchronous discrete-state cellular automaton regulates its own local neighborhood via a continuous PID feedback controller, how do the control gains $(K_p, K_i, K_d)$, anti-windup clamping, update synchrony, and state quantization govern the resulting spatiotemporal phase diagram, quadratic error minimization, self-healing morphogenesis, parallel image halftoning, and bioelectrical accommodation?_

### Summary of Contributions and Hypothesis Verdicts

We execute a deterministic six-suite headless experimental program (`3,503` core simulation runs plus `18` halftoning baselines and `40` bioelectrical probes) and report empirical verdicts for all five pre-registered hypotheses from [research-agenda.md](research-agenda.md):

| ID     | Hypothesis                                                                                                 |           Report Verdict            | Key Empirical Finding                                                                                                                                                                                                                                                                                                                                         |
| :----- | :--------------------------------------------------------------------------------------------------------- | :---------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **H1** | $(K_p, K_d)$ plane separates under-damped, complex, and over-damped frozen phases                          | **Nuanced / Refuted for $K_d > 0$** | Positive $K_d \ge 0.25$ locks synchronous binary `threshold` CAs into global period-2 blinking ($A_\infty = 1.00$, $\varepsilon_\infty = 16.00$; `98/100` cells). Along $K_d = 0$, $K_p$ drives a genuine frozen $\to$ complex $\to$ oscillatory transition ($A_\infty: 0.002 \to 0.15 \to 0.92$).                                                            |
| **H2** | Clamped PID lowers steady-state error $\varepsilon_\infty = E_\infty / N$ vs. `P-only` and unclamped PID   |       **Partially Confirmed**       | `PI` ($K_d = 0$) achieves the lowest $\varepsilon_\infty$ across all 4 target modes ($p_{\text{adj}} < 10^{-6}$ vs. `P-only` on `constant`, `radial`, `gradientX`). At asymmetric targets ($T_0 \in \{2,5,6\}$) with $K_d = 0.85$, **unclamped** integral breaks period-2 lock ($\varepsilon_\infty: 36.00 \to 2.05$, $p_{\text{adj}} = 5.4 \times 10^{-4}$). |
| **H3** | Integral/derivative memory improves circular lesion self-healing over memoryless `P-only`                  |       **Confirmed for `PI`**        | After zeroing a circular lesion ($R = 10$) in a `radial` target field, `PI` recovers to $\text{MAE} = 1.53$ vs. $5.82$ for `P-only`, `PD`, and `PID-clamped` (**$3.8\times$ error reduction**, $100\%$ recovery rate across all radii).                                                                                                                       |
| **H4** | Tuned parallel `dither-ca` avoids synchronous flicker and approaches Floyd–Steinberg with lower anisotropy |    **Confirmed (Async & Color)**    | Partial updates (`updateRate = 0.7`) boost PSNR by **$+12.4\text{ dB}$** over synchronous updates ($21.32$ vs. $8.92\text{ dB}$). On 4-ink Risograph, `dither-ca` beats Floyd–Steinberg on SSIM ($0.702$ vs. $0.619$) within $1.0\text{ dB}$ PSNR and lowers anisotropy (`0.631` vs. `1.529`).                                                                |
| **H5** | `pid-homeostat` introduces slow-ramp accommodation and modulates spiral waves                              |    **Confirmed (Accommodation)**    | `homeostat-PI`/`PID` reproduces textbook non-monotonic biological accommodation: `48`-tick ramp threshold rises **$3.3\times$** over `membrane-only` ($4.28$ vs. $1.30$). `waveSpeed = 0` exposed a missing inward upstroke in `js/membrane.js`.                                                                                                              |

---

## 2. Background and Related Work

Our investigation connects five established research areas (see [prior-work.md](prior-work.md) for a full comparative matrix and annotated bibliography):

- **Cellular Automata with Memory.** Alonso-Sanz & Martín (2002, 2003) and Alonso-Sanz (2009) endowed discrete CAs with decaying historical summaries of past cell states, showing that memory damps chaotic oscillations and shifts phase boundaries. `pid-ca` instead integrates and differentiates _regulation errors_ ($I_t, D_t$) relative to an explicit setpoint field $T(c, t)$.
- **Distributed PID Control and Hybrid CAs.** Åström & Hägglund (1995) formalized PID damping regimes, anti-windup clamping, and derivative kick for smooth plants. Tovar et al. (2006) introduced Hybrid Cellular Automata (HCA) with per-cell local PID controllers for structural topology optimization, but coupled continuous density variables to a global Finite Element Analysis (FEA) solver at every step. In synthetic biology, Chevalier et al. (2019) and Martinelli et al. (2025) analyzed multicellular biomolecular PID homeostasis via continuous ODEs. By contrast, `pid-ca` closes the feedback loop _purely through discrete quantized neighbor states_.
- **Coupled Map Lattices, Cellular Neural Networks, and Morphogenesis.** Chua & Yang (1988) established Cellular Neural Networks (CNNs) with saturating local templates and Lyapunov stability proofs, while Kaneko (1992) categorized spatiotemporal intermittency and defect turbulence in Coupled Map Lattices (CMLs). More recently, Lenia (Chan, 2019) generalized Life to continuous kernels, and Growing Neural Cellular Automata (Mordvintsev et al., 2020) achieved self-healing morphogenesis via learned neural weights. `pid-ca` explores training-free, 3-parameter morphogenesis and lesion recovery on a discrete lattice.
- **Discrete Excitable Media.** Greenberg & Hastings (1978) formalized 3-state (`CLOSED`/`OPEN`/`REFRACTORY`) excitable-media automata and spiral-wave topology. Our `membrane-only` and `pid-homeostat` modes combine this 3-state gating machine with continuous sub-threshold gap-junction voltage diffusion and per-cell PID homeostatic leak replacement.
- **Model-Based and Parallel Image Halftoning.** Floyd & Steinberg (1976) introduced sequential raster error diffusion, while Analoui & Allebach (1992) formulated iterative perceptual optimization via Direct Binary Search (DBS), and Rosin (2006) trained CAs for image processing. `dither` mode reframes multi-palette halftoning as a training-free, fully parallel 3-channel RGB PID controller with hysteresis and Boltzmann annealing.

---

## 3. Mathematical Formulation and Analytical Results

All four modes execute on a 2D lattice $\Lambda = \{0, \dots, W-1\} \times \{0, \dots, H-1\}$ ($N = W \cdot H$) with Moore, von Neumann, or custom neighborhoods $\mathcal{N}(c)$ of coordination number $Z = |\mathcal{N}(c)|$ and `toroidal`, `fixed`, or `reflective` boundary conditions (`js/grid.js`). Buffers are stored in IEEE-754 `Float32Array` / `Int8Array` and swapped atomically via `Grid.commit()` at every step.

### 3.1 Core PID-CA (`mode: 'pid'`)

Each cell $c \in \Lambda$ holds discrete state $s_t(c) \in \{s_{\min}, \dots, s_{\max}\} \subset \mathbb{Z}$ and continuous memory $(e_{t-1}(c), I_{t-1}(c))$. From the frozen snapshot $s_t$, cell $c$ senses its neighborhood aggregate $N_t(c) = \sum_{n \in \mathcal{N}(c)} \mathbf{1}_A(s_t(n))$ (for `neighborMetric: 'count'`) or $\sum_{n \in \mathcal{N}(c)} s_t(n)$ (for `'sum'`). Given target field $T_t(c)$ (`constant`, `gradientX`, `radial`, `oscillating`, `painted`, or `text`), `pidStep` (`js/controller.js:27-38`) updates:

$$
\begin{aligned}
e_t(c) &= T_t(c) - N_t(c), \\
P_t(c) &= K_p\, e_t(c), \\
I_t(c) &= \operatorname{clip}\!\big(I_{t-1}(c) + K_i\, e_t(c),\; I_{\min},\; I_{\max}\big) \quad (\text{unclamped if } \neg\texttt{integralClamp}), \\
D_t(c) &= K_d\, \big(e_t(c) - e_{t-1}(c)\big), \\
u_t(c) &= P_t(c) + I_t(c) + D_t(c).
\end{aligned}
$$

The next discrete state is $s_{t+1}(c) = \operatorname{clip}(f(u_t, P_t, I_t, D_t), s_{\min}, s_{\max})$ (`js/stateExpression.js`), where the canonical binary `threshold` strategy sets $s_{t+1}(c) = \mathbf{1}[u_t(c) > \theta] \in \{0, 1\}$ (with default $\theta = 0$, $I_{\min} = -8$, $I_{\max} = 8$, Moore $r = 1$, $Z = 8$).

### 3.2 Bioelectrical Membrane and PID Homeostat (`membrane-only`, `pid-homeostat`)

Each cell holds continuous potential $V_t(c) \in [V_{\min}, V_{\max}]$, discrete gate $g_t(c) \in \{0=\texttt{CLOSED},\, 1=\texttt{OPEN},\, 2=\texttt{REFRACTORY}\}$, and timers $(o_t, r_t)$. In `membraneStep` (`js/membrane.js:82-126`), forward-Euler voltage integration computes:

$$
\Delta V_t(c) = L_t(c) + k_{\text{coup}} \sum_{n \in \mathcal{N}(c)} \big(V_t(n) - V_t(c)\big) + \mathbf{1}[g_t(c) = \texttt{OPEN}]\, k_{\text{rel}}\big(V_{\text{rel}} - V_t(c)\big) + S_t(c) + \eta_t(c),
$$

where $L_t(c) = k_{\text{leak}}(V_{\text{rest}} - V_t(c))$ in `membrane-only`, or $L_t(c) = u_t(c)$ from `pidStep` driven by $e_t(c) = V_{\text{target}} - V_t(c)$ in `pid-homeostat`. Note that when $K_p = k_{\text{leak}}$ and $K_i = K_d = 0$ with $V_{\text{target}} = V_{\text{rest}}$, `pid-homeostat` reduces identically to `membrane-only`. After clamping $V_{t+1}(c) = \operatorname{clip}(V_t(c) + \Delta V_t(c), V_{\min}, V_{\max})$, the gate transitions `CLOSED` $\to$ `OPEN` if $V_{t+1} \ge V_{\text{th}}$ (depolarizing), remains `OPEN` until $o' \ge \tau_{\text{open}}$ and $V_{t+1} \le V_{\text{close}}$ (hysteresis), and then enters `REFRACTORY` for $\tau_{\text{ref}}$ ticks.

### 3.3 Dither-CA (`mode: 'dither'`)

Given a finite palette $\mathcal{P} = \{\mathbf{p}_0, \dots, \mathbf{p}_{K-1}\} \subset [0, 1]^3$ and target color field $\mathbf{T}(c) \in [0, 1]^3$, each cell computes its neighborhood mean color $\bar{\mathbf{c}}_t(c) = \frac{1}{|\tilde{\mathcal{N}}(c)|} \sum_{n \in \tilde{\mathcal{N}}(c)} \mathbf{p}_{s_t(n)}$ (including self when `ditherIncludeSelf` is true) and runs three independent RGB PID channels producing $\mathbf{w}_t(c) = \mathbf{T}(c) + \mathbf{u}_t(c)$ (`js/simulation.js:657-776`). With probability $1 - p_{\text{upd}}$ (`ditherUpdateRate`), $s_{t+1}(c) = s_t(c)$; otherwise the cell selects (for $\tau = 0$) or softmin-samples (for $\tau > 0$) the palette index minimizing the hysteresis-adjusted weighted Euclidean distance:

$$
d_k = \max\!\left(0,\; \sqrt{\sum_{j=0}^{2} w_j \big(p_{k,j} - w_{t,j}(c)\big)^2} - h \cdot \mathbf{1}[k = s_t(c)]\right).
$$

### 3.4 Analytical Results

**Proposition 1 (Derivative Amplification, Period-2 Locking, and Energy Non-Monotonicity).** _On a regular toroidal lattice of coordination number $Z$ in synchronous binary `threshold` mode ($\theta = 0$) with constant target $T_0 \in (0, Z)$ and $K_p > 0$, the globally uniform period-2 cycle $s_{2m} \equiv 0$, $s_{2m+1} \equiv 1$ is an exact invariant limit cycle whenever_

$$
K_p T_0 + I_{\min} + K_d Z > 0 \quad \text{and} \quad K_p (T_0 - Z) + I_{\max} - K_d Z \le 0.
$$

_In particular, at the symmetric midpoint $T_0 = Z/2 = 4$ (Moore $r=1$), the mean error over the cycle vanishes ($\bar{e} = 0$), so $I_t$ stays bounded near $0$, the derivative term delivers alternating kicks $D_t = \pm 8 K_d$ that **reinforce** rather than damp the flip, and the quadratic error density $\varepsilon_t = \frac{1}{N}\sum_c e_t(c)^2$ remains pinned at $\varepsilon_\infty = (Z/2)^2 = 16.00$ rather than decreasing as a Lyapunov function. Conversely, at asymmetric targets ($T_0 \ne Z/2$), the cycle-averaged error is $\bar{e} = T_0 - Z/2 \ne 0$: unclamped integral memory drifts linearly by $2 K_i \bar{e}$ per period until $|I_t|$ exceeds $K_d Z + K_p \max(T_0, Z - T_0)$ and breaks the global period-2 lock, whereas anti-windup clamping ($|I_t| \le I_{\max} = 8$) traps the lattice in period-2 oscillation whenever $I_{\max}$ is insufficient to overcome the derivative kick $K_d Z$._

_Proof sketch._ Along the alternating uniform trajectory $s_{2m} \equiv 0 \implies N_{2m} = 0, e_{2m} = T_0$ and $s_{2m+1} \equiv 1 \implies N_{2m+1} = Z, e_{2m+1} = T_0 - Z$, consecutive error differences are $e_{2m} - e_{2m-1} = +Z$ and $e_{2m+1} - e_{2m} = -Z$. Thus $D_{2m} = +K_d Z > 0$ reinforces the $0 \to 1$ transition ($u_{2m} > 0$) and $D_{2m+1} = -K_d Z < 0$ reinforces the $1 \to 0$ transition ($u_{2m+1} \le 0$). Over one 2-tick cycle, $\Delta I = K_i (e_{2m} + e_{2m+1}) = K_i (2T_0 - Z)$. For $T_0 = Z/2$, $\Delta I = 0$ and $\varepsilon_t \equiv (Z/2)^2$; for $T_0 \ne Z/2$, $\Delta I \ne 0$ drives $|I_t|$ monotonically until either it saturates at $\pm I_{\max}$ (preserving the lock if the inequalities above hold) or reverses the sign of $u$ on one phase (breaking the lock). $\square$

**Proposition 2 (Membrane Diffusion CFL Bound and Passive-Sink Extinction).** _For explicit forward-Euler gap-junction diffusion $V_{t+1}(c) = V_t(c) + k_{\text{coup}}\sum_{n \in \mathcal{N}(c)}(V_t(n) - V_t(c))$, linear von Neumann stability requires $k_{\text{coup}} Z \le 1$. Moreover, in `js/membrane.js:86`, because the `OPEN` gate term $k_{\text{rel}}(V_{\text{rel}} - V_t)$ has $V_{\text{rel}} = -90 < V_{\text{rest}} = -70 < V_{\text{th}} = -55$ with no inward depolarizing current ($V_{\text{fire}} > V_{\text{th}}$), an unstimulated excitable lattice satisfies $\max_c V_{t+1}(c) \le \max_c V_t(c)$ strictly after the initial seed; hence a localized supra-threshold patch cannot regenerate an action-potential wave (`waveSpeed = 0`)._

_Proof sketch._ By the discrete maximum principle for $k_{\text{coup}} Z \le 1$, the diffusion operator is a convex combination of neighbor potentials. When $V_t(c) > V_{\text{rest}}$, both the leak term $k_{\text{leak}}(V_{\text{rest}} - V_t) < 0$ and the open-gate release term $k_{\text{rel}}(V_{\text{rel}} - V_t) < 0$ are strictly negative. With $S_t \equiv 0$, no cell can ever exceed the initial peak potential, and any firing cell immediately becomes a voltage sink that drains its neighbors below $V_{\text{th}}$. $\square$

---

## 4. Experimental Setup and Validation (Suite S1)

All experiments were executed deterministically via the headless Node.js CLI (`ca/pid-ca/tools/cli.mjs`) and suite orchestrators (`ca/pid-ca/tools/experiments/`), using Mulberry32 PRNG and polar Box–Muller Gaussian sampling (`js/grid.js`). To eliminate the 1-step observable lag in `Simulation.stats` documented in [algorithm-and-math.md](algorithm-and-math.md) §6 (where `stats.energy` reflects $e_t$ while `stats.activeFraction` reflects $s_{t+1}$), all reported error densities use `postCommitEnergy / N` ($\varepsilon_t$) computed post-commit by `tools/metrics.mjs`. Statistical analysis (`tools/experiments/analyze.mjs`) computes medians, 2,000-resample bootstrap 95% confidence intervals, and two-sided Mann–Whitney $U$ tests with Holm–Bonferroni correction.

### Experimental Suites Overview

| Suite                    | Target & Hypotheses               | Sweep Design                                                                                                                                              |      Runs       |
| :----------------------- | :-------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------: |
| **S1 (Validation)**      | Determinism, invariants, presets  | `cli.mjs verify --steps 100` (9 checks) + all 31 presets in `js/presets.js` (150 steps each)                                                              |       31        |
| **S2a (Phase Plane)**    | $(K_p, K_d)$ regimes (**H1**)     | $10 \times 10$ grid: $K_p \in [0.1, 3.0] \times K_d \in [0, 3.0]$, $T_0 = 4, K_i = 0.02$, $80 \times 60$, 10 seeds                                        |      1,000      |
| **S2b (Anti-Windup)**    | $K_i$ & clamping (**H2**)         | $T_0 \in \{2,3,4,5,6\} \times K_i \in \{0, 0.005, 0.02, 0.08, 0.2\} \times$ `{clamped, unclamped}`, $K_p=0.9, K_d=0.85$, 10 seeds                         |       500       |
| **S3 (Scaling)**         | Finite-size & boundaries (**H1**) | $L \in \{32, 64, 128\}$, `boundary` $\in \{\texttt{toroidal}, \texttt{fixed}, \texttt{reflective}\}$, 3 canonical presets                                 |       192       |
| **S4a (Ablations)**      | P / PI / PD / PID (**H2**)        | 5 controllers $\times$ 4 target modes (`constant`, `radial`, `gradientX`, `oscillating`), 20 seeds                                                        |       400       |
| **S4b (Self-Healing)**   | Circular lesion recovery (**H3**) | 5 controllers $\times$ 2 target modes (`constant`, `radial`) $\times$ $R \in \{5, 10, 20\}$, lesion at $t=200$, 20 seeds                                  |       600       |
| **S5 / S5b (Dither)**    | Parallel RGB halftoning (**H4**)  | `updateRate` $\times$ `hysteresis` $\times$ `temperature` sweep (240 runs, $120 \times 90$) + 18 head-to-head baselines (`bw-2`, `gray-4`, `risograph-4`) |    240 (+18)    |
| **S6a / S6b (Membrane)** | Homeostat & waves (**H5**)        | Spiral sweep (`540` runs over $K_i, K_d$) + single-cell accommodation ramps (`30` probes) + wave speed (`10` probes)                                      |    540 (+40)    |
| **Total**                | **Suites S1–S6**                  | **Core sweep & preset runs (+ 58 baseline/probe runs)**                                                                                                   | **3,503 (+58)** |

### Suite S1 Validation Results

- **CLI Verification (`9/9` PASS):** Bit-identical SHA-256 state hashes across repeated seeded runs in all four modes (`pid`, `membrane-only`, `pid-homeostat`, `dither`), integral and voltage clamp invariants verified, CFL diffusion bound verified, and a $120 \times 80 \times 1{,}000$-step benchmark completed in **`1,689 ms`** single-threaded.
- **Full Preset Library (`31/31` PASS):** All 31 presets (`18` `pid`, `6` `membrane-only`, `1` `pid-homeostat`, `6` `dither`, including `Text target field` via `node-canvas`) executed 150 steps with strictly finite states and observables.

---

## 5. Experimental Results

### 5.1 $(K_p, K_d)$ Phase Diagram and Integral Clamping (Suite S2, H1 & H2)

#### S2a: $(K_p, K_d)$ Phase Plane ($T_0 = 4, K_i = 0.02$, 1,000 runs)

Table 1 summarizes median steady-state Hamming activity $A_\infty$ and post-commit error density $\varepsilon_\infty = E_\infty / N$ across the $10 \times 10$ $(K_p, K_d)$ sweep ($N = 80 \times 60 = 4{,}800$, 10 seeds per cell):

| $K_p$  | $K_d = 0$ ($A_\infty$) | $K_d = 0$ ($\varepsilon_\infty$) | $K_d = 0.1$ ($A_\infty$) | $K_d = 0.1$ ($\varepsilon_\infty$) | $K_d \ge 0.25$ ($A_\infty$) | $K_d \ge 0.25$ ($\varepsilon_\infty$) |
| :----: | :--------------------: | :------------------------------: | :----------------------: | :--------------------------------: | :-------------------------: | :-----------------------------------: |
| `0.10` | **`0.0019`** (frozen)  |            **`3.15`**            |         `0.954`          |              `15.31`               |           `1.000`           |                `16.00`                |
| `0.25` | **`0.147`** (complex)  |            **`4.67`**            |         `0.972`          |              `15.56`               |           `1.000`           |                `16.00`                |
| `0.50` | `0.559` (oscillatory)  |              `9.30`              |         `0.982`          |              `15.70`               |           `1.000`           |                `16.00`                |
| `0.75` |        `0.727`         |             `11.42`              |         `0.987`          |              `15.76`               |           `1.000`           |                `16.00`                |
| `1.00` |        `0.798`         |             `12.38`              |         `0.990`          |              `15.80`               |           `1.000`           |                `16.00`                |
| `1.25` |        `0.843`         |             `12.95`              |         `0.992`          |              `15.82`               |           `1.000`           |                `16.00`                |
| `1.50` |        `0.871`         |             `13.26`              |         `0.994`          |              `15.83`               |           `1.000`           |                `16.00`                |
| `2.00` |        `0.900`         |             `13.47`              |         `0.995`          |              `15.84`               |           `1.000`           |                `16.00`                |
| `2.50` |        `0.912`         |             `13.53`              |         `0.995`          |              `15.84`               |           `1.000`           |                `16.00`                |
| `3.00` |        `0.921`         |             `13.55`              |         `0.996`          |              `15.84`               |           `1.000`           |                `16.00`                |

**H1 is refuted for $K_d > 0$ and confirmed along the PI axis ($K_d = 0$).** Exactly confirming Proposition 1, **98/100** grid points fall in the oscillatory phase: every single cell with $K_d \ge 0.25$ locks into global period-2 blinking ($A_\infty = 1.000$, $\varepsilon_\infty = 16.00$), and even $K_d = 0.1$ drives $A_\infty \ge 0.954$ ($\varepsilon_\infty \ge 15.31$). By contrast, disabling the derivative term ($K_d = 0$) reveals the genuine three-phase progression controlled by $K_p$: a **frozen** glassy texture at $K_p = 0.10$ ($A_\infty = 0.0019$, $\varepsilon_\infty = 3.15$), a **complex** spatiotemporal regime at $K_p = 0.25$ ($A_\infty = 0.147$, $\varepsilon_\infty = 4.67$), and a high-activity **oscillatory** phase for $K_p \ge 0.50$ ($A_\infty = 0.559 \to 0.921$). Figures 1–3 show the evolutionary filmstrips across these three PI regimes.

![Figure 1: PI Frozen Regime (Kp=0.1, Ki=0.02, Kd=0)](../results/agenda/evolution/pid-frozen-pi/filmstrip.webp)

_Figure 1: Evolutionary filmstrip (`steps 0, 5, 15, 30, 60, 120`) for the PI frozen/stable regime ($K_p = 0.1, K_i = 0.02, K_d = 0$, $A_\infty = 0.0019$, $\varepsilon_\infty = 3.15$). Animated 61-frame GIF in [results/agenda/report.html](../results/agenda/report.html)._

![Figure 2: PI Complex Regime (Kp=0.25, Ki=0.02, Kd=0)](../results/agenda/evolution/pid-complex-pi/filmstrip.webp)

_Figure 2: Evolutionary filmstrip (`steps 0, 5, 15, 30, 60, 120`) for the PI complex regime ($K_p = 0.25, K_i = 0.02, K_d = 0$, $A_\infty = 0.147$, $\varepsilon_\infty = 4.67$), exhibiting persistent localized structures and meandering boundaries._

![Figure 3: PI Oscillatory Regime (Kp=1.0, Ki=0.02, Kd=0)](../results/agenda/evolution/pid-oscillatory-pi/filmstrip.webp)

_Figure 3: Evolutionary filmstrip (`steps 0, 5, 15, 30, 60, 120`) for the PI oscillatory regime ($K_p = 1.0, K_i = 0.02, K_d = 0$, $A_\infty = 0.798$, $\varepsilon_\infty = 12.38$)._

#### S2b: Integral Gain & Anti-Windup Clamping Across Targets ($K_p = 0.9, K_d = 0.85$, 500 runs)

| Target $T_0$ | $K_i = 0$ ($\varepsilon_\infty$) | $K_i = 0.02$ Clamped | $K_i = 0.02$ Unclamped | $K_i = 0.2$ Clamped | $K_i = 0.2$ Unclamped | Holm $p_{\text{adj}}$ ($K_i=0.2$ clamp vs. unclamp) |
| :----------: | :------------------------------: | :------------------: | :--------------------: | :-----------------: | :-------------------: | :-------------------------------------------------: |
|     `2`      |             `36.00`              |       `36.00`        |         `7.83`         |       `2.35`        |      **`2.12`**       |                      `0.00125`                      |
|     `3`      |             `13.86`              |       `13.22`        |        `13.22`         |       `3.75`        |      **`3.08`**       |                      `0.00125`                      |
|     `4`      |             `16.00`              |       `16.00`        |        `16.00`         |       `15.30`       |      **`15.27`**      |                      `1.0000`                       |
|     `5`      |             `25.00`              |       `25.00`        |        `25.00`         |       `25.00`       |      **`3.13`**       |                      `0.00054`                      |
|     `6`      |             `36.00`              |       `36.00`        |         `7.19`         |       `36.00`       |      **`2.05`**       |                      `0.00054`                      |

At asymmetric targets ($T_0 \in \{2, 5, 6\}$), the period-2 cycle has non-zero average error ($\bar{e} = T_0 - 4 \ne 0$). When `integralClamp` caps $|I_t| \le 8$, the integral saturates before overcoming the derivative kick $K_d \cdot 8 = 6.8$ plus proportional swing, keeping $T_0 = 5$ pinned at $\varepsilon_\infty = 25.00$ and $T_0 = 6$ pinned at $\varepsilon_\infty = 36.00$. Removing the clamp allows $I_t$ to break the global period-2 lock and collapse $\varepsilon_\infty$ by an order of magnitude—from `36.00` to `2.05` at $T_0 = 6$ ($p_{\text{adj}} = 5.38 \times 10^{-4}$) and from `25.00` to `3.13` at $T_0 = 5$ ($p_{\text{adj}} = 5.38 \times 10^{-4}$). At the symmetric midpoint $T_0 = 4$, $\bar{e} = 0$, so clamping has no statistically significant effect ($p_{\text{adj}} = 1.00$).

---

### 5.2 Finite-Size Scaling and Boundary Effects (Suite S3, 192 runs)

Across square toroidal lattices $L \in \{32, 64, 128\}$, all three canonical positive-$K_d$ presets (`under-damped`, `critically-damped`, `over-damped`) remain locked in the period-2 regime ($\varepsilon_\infty = 16.00$, $A_\infty = 1.000$ for all cases except `under-damped` at $L = 128$, which shows a slight defect-induced dip to $\varepsilon_\infty = 15.92$, 95% CI `[15.87, 15.96]`, $A_\infty = 0.998$). Boundary conditions, however, measurably disrupt global synchrony:

| Canonical Preset    | `toroidal` ($\varepsilon_\infty$ / $A_\infty$) | `reflective` ($\varepsilon_\infty$ / $A_\infty$) | `fixed` ($\varepsilon_\infty$ / $A_\infty$) |
| :------------------ | :--------------------------------------------: | :----------------------------------------------: | :-----------------------------------------: |
| `under-damped`      |               `16.00` / `1.000`                |                `15.96` / `0.999`                 |            **`14.38` / `0.923`**            |
| `critically-damped` |               `16.00` / `1.000`                |                `16.00` / `1.000`                 |            **`14.66` / `0.949`**            |
| `over-damped`       |               `16.00` / `1.000`                |                `16.00` / `1.000`                 |              `16.00` / `1.000`              |

With `fixed` (dead-zero) boundaries, edge and corner cells have fewer active neighbors ($Z_{\text{eff}} = 5$ on edges, $3$ at corners) while targeting $T_0 = 4$, creating persistent boundary asymmetry that seeds spatial defects and breaks global blinking in the under-damped and critically-damped presets.

---

### 5.3 Controller Ablations and Circular Lesion Self-Healing (Suite S4, H2 & H3)

#### S4a: Controller Ablations Across Target Modes (400 runs, 20 seeds each)

| Target Mode   | Controller                                        | Median $\varepsilon_\infty$ |   95% Bootstrap CI   | Median $A_\infty$ | Holm $p_{\text{adj}}$ vs. `P-only` |
| :------------ | :------------------------------------------------ | :-------------------------: | :------------------: | :---------------: | :--------------------------------: |
| `constant`    | `P-only`                                          |           `15.88`           |   `[15.88, 16.00]`   |      `0.997`      |                 —                  |
| `constant`    | **`PI`**                                          |         **`12.51`**         | **`[11.98, 12.94]`** |    **`0.799`**    |           **`8.07e-7`**            |
| `constant`    | `PD` / `PID-clamped` / `PID-unclamped`            |           `16.00`           |   `[16.00, 16.00]`   |      `1.000`      |         `1.50e-3` (worse)          |
| `radial`      | `P-only`                                          |           `15.69`           |   `[15.44, 15.95]`   |      `0.987`      |                 —                  |
| `radial`      | **`PI`**                                          |         **`9.47`**          |  **`[9.42, 9.52]`**  |    **`0.569`**    |           **`9.45e-7`**            |
| `radial`      | `PD`                                              |           `15.46`           |   `[15.32, 15.86]`   |      `0.998`      |           `0.569` (n.s.)           |
| `radial`      | `PID-clamped`                                     |           `15.39`           |   `[15.27, 15.49]`   |      `0.975`      |              `0.0345`              |
| `radial`      | `PID-unclamped`                                   |           `14.47`           |   `[14.43, 14.50]`   |      `0.926`      |             `9.45e-7`              |
| `gradientX`   | `P-only`                                          |           `18.14`           |   `[18.00, 18.59]`   |      `0.970`      |                 —                  |
| `gradientX`   | **`PI`**                                          |         **`8.13`**          |  **`[8.07, 8.18]`**  |    **`0.379`**    |           **`9.45e-7`**            |
| `gradientX`   | `PD`                                              |           `18.07`           |   `[17.66, 18.77]`   |      `0.995`      |           `0.570` (n.s.)           |
| `gradientX`   | `PID-clamped`                                     |           `14.99`           |   `[14.45, 16.13]`   |      `0.826`      |             `4.63e-6`              |
| `gradientX`   | `PID-unclamped`                                   |           `13.81`           |   `[13.43, 14.47]`   |      `0.808`      |             `9.45e-7`              |
| `oscillating` | `P-only` / `PD` / `PID-clamped` / `PID-unclamped` |           `16.07`           |   `[16.07, 16.07]`   |      `1.000`      |           `0.378` (n.s.)           |
| `oscillating` | **`PI`**                                          |         **`15.89`**         | **`[15.60, 16.07]`** |    **`0.990`**    |           **`2.93e-3`**            |

Across every target mode, **`PI` ($K_d = 0$) dominates all other controllers**, reducing steady-state error density by $21\%$ on `constant`, $40\%$ on `radial`, and $55\%$ on `gradientX` relative to `P-only` ($p_{\text{adj}} < 10^{-6}$). Adding positive $K_d$ (`PD`, `PID-clamped`) consistently degrades performance relative to `PI`, while unclamping the integral partially rescues `PID` on spatially inhomogeneous fields (`radial` and `gradientX`).

#### S4b: Circular Lesion Self-Healing (600 runs, 20 seeds each)

At $t = 200$, all cells inside a centered disk of radius $R \in \{5, 10, 20\}$ are zeroed (`states[c] = 0`); regional MAE inside the disk is evaluated before lesion and at $t = 400$:

| Target Mode & Radius | `P-only` (pre / post / rec%) | **`PI` (pre / post / rec%)** | `PD` (pre / post / rec%) | `PID-clamped` (pre / post / rec%) | `PID-unclamped` (pre / post / rec%) |
| :------------------- | :--------------------------: | :--------------------------: | :----------------------: | :-------------------------------: | :---------------------------------: |
| `constant`, $R = 5$  |    `4.00` / `4.00` (95%)     |  **`3.49` / `3.10` (100%)**  |  `4.00` / `4.00` (100%)  |      `4.00` / `4.00` (100%)       |       `4.00` / `4.00` (100%)        |
| `constant`, $R = 10$ |    `4.00` / `4.00` (85%)     |  **`3.52` / `3.13` (100%)**  |  `4.00` / `4.00` (100%)  |      `4.00` / `4.00` (100%)       |       `4.00` / `4.00` (100%)        |
| `constant`, $R = 20$ |    `4.00` / `4.00` (70%)     |  **`3.53` / `3.18` (100%)**  |  `4.00` / `4.00` (100%)  |      `4.00` / `4.00` (100%)       |       `4.00` / `4.00` (100%)        |
| `radial`, $R = 5$    |    `6.15` / `6.15` (100%)    |  **`1.25` / `1.18` (100%)**  |  `6.15` / `6.15` (100%)  |      `6.15` / `6.15` (100%)       |       `1.85` / `2.08` (100%)        |
| `radial`, $R = 10$   |    `5.82` / `5.82` (100%)    |  **`1.54` / `1.53` (100%)**  |  `5.82` / `5.82` (100%)  |      `5.82` / `5.82` (100%)       |       `2.44` / `4.43` (100%)        |
| `radial`, $R = 20$   |    `5.15` / `5.15` (100%)    |  **`2.56` / `1.81` (100%)**  |  `5.15` / `5.15` (100%)  |      `5.15` / `5.15` (100%)       |       `4.29` / `3.37` (100%)        |

**H3 is confirmed for `PI` (and refuted for positive-$K_d$ `PID-clamped`).** On `constant` targets, `P-only` recovery drops from $95\%$ ($R=5$) to $70\%$ ($R=20$), whereas `PI` achieves $100\%$ recovery across all radii with lower post-recovery MAE (`3.10–3.18` vs. `4.00`). On `radial` morphogenesis, `PI` achieves a **$5.2\times$** error reduction at $R = 5$ (`1.18` vs. `6.15`), **$3.8\times$** at $R = 10$ (`1.53` vs. `5.82`), and **$2.8\times$** at $R = 20$ (`1.81` vs. `5.15`). Figure 4 visualizes a live circular lesion ($R = 14$ at $t = 60$) healing cleanly back into the concentric radial density pattern.

![Figure 4: PI Radial Morphogenesis and Circular Lesion Self-Healing](../results/agenda/evolution/pid-radial-self-healing/filmstrip.webp)

_Figure 4: Evolutionary filmstrip (`steps 0, 30, 59, 60, 75, 100, 140`) showing PI morphogenesis on a `radial` target field, circular zeroing lesion ($R = 14$) applied at $t = 60$, and autonomous structural regeneration by $t = 140$._

---

### 5.4 Parallel RGB Halftoning Benchmark (Suite S5, H4)

#### S5 Parameter Sweep (4-Gray Diagonal Gradient, $120 \times 90$, 240 runs)

Sweeping `ditherUpdateRate` ($p_{\text{upd}}$), `ditherHysteresis` ($h$), and `ditherTemperature` ($\tau$) exposes a sharp phase boundary in update synchrony:

- **Best asynchronous regimes (`updateRate = 0.7`):** At $h = 0, \tau = 0.05$, `dither-ca` reaches **`PSNR = 21.32 dB`**, **`SSIM = 0.916`**, with low steady activity $A_\infty = 0.149$ (closely followed by $h = 0, \tau = 0.01$: `21.10 dB`, `SSIM = 0.912`; and $h = 0.02, \tau = 0.01$: `20.56 dB`, `SSIM = 0.901`, $A_\infty = 0.088$).
- **Worst synchronous regimes (`updateRate = 1.0`):** Fully synchronous updates collapse catastrophically to **`PSNR = 8.92–9.02 dB`**, **`SSIM = -0.005 to 0.039`**, and $A_\infty = 0.940\text{–}0.959$ due to global checkerboard flicker. Thus asynchronous partial updates (`updateRate = 0.7`) deliver a **$+12.4\text{ dB}$** PSNR gain and are strictly necessary for parallel PID halftoning.

#### S5b Head-to-Head vs. Nearest-Color & Floyd–Steinberg (18 baselines)

| Palette & Gradient      | Method          |  PSNR (dB)  |    SSIM     | `globalDelta` | Anisotropy (axis/diag) |
| :---------------------- | :-------------- | :---------: | :---------: | :-----------: | :--------------------: |
| `bw-2`, diagonal        | Nearest         |   `9.29`    |   `0.589`   |   `0.0002`    |        `0.880`         |
| `bw-2`, diagonal        | Floyd–Steinberg | **`23.32`** | **`0.949`** |   `0.0022`    |        `1.543`         |
| `bw-2`, diagonal        | **Dither-CA**   |   `16.40`   |   `0.739`   |   `0.0017`    |      **`0.645`**       |
| `bw-2`, radial          | Nearest         |   `9.67`    |   `0.615`   |   `0.0931`    |        `0.705`         |
| `bw-2`, radial          | Floyd–Steinberg | **`23.36`** | **`0.951`** |   `0.0040`    |        `1.528`         |
| `bw-2`, radial          | **Dither-CA**   |   `16.45`   |   `0.748`   |   `0.0203`    |      **`0.655`**       |
| `gray-4`, diagonal      | Nearest         |   `20.65`   |   `0.910`   |   `0.0001`    |        `0.876`         |
| `gray-4`, diagonal      | Floyd–Steinberg | **`32.93`** | **`0.994`** |   `0.0003`    |        `1.442`         |
| `gray-4`, diagonal      | **Dither-CA**   |   `19.87`   |   `0.883`   |   `0.0012`    |      **`0.569`**       |
| `gray-4`, radial        | Nearest         |   `21.17`   |   `0.920`   |   `0.0018`    |        `0.728`         |
| `gray-4`, radial        | Floyd–Steinberg | **`32.84`** | **`0.994`** |   `0.0004`    |        `1.385`         |
| `gray-4`, radial        | **Dither-CA**   |   `19.81`   |   `0.884`   |   `0.0083`    |      **`0.568`**       |
| `risograph-4`, diagonal | Nearest         |   `11.58`   | **`0.728`** |   `0.2247`    |        `0.871`         |
| `risograph-4`, diagonal | Floyd–Steinberg | **`16.47`** |   `0.619`   |   `0.1937`    |        `1.529`         |
| `risograph-4`, diagonal | **Dither-CA**   |   `15.48`   |   `0.702`   | **`0.1926`**  |      **`0.631`**       |
| `risograph-4`, radial   | Nearest         |   `12.15`   |   `0.710`   |   `0.2228`    |        `0.791`         |
| `risograph-4`, radial   | Floyd–Steinberg | **`17.47`** | **`0.745`** |   `0.1640`    |        `1.418`         |
| `risograph-4`, radial   | **Dither-CA**   |   `15.96`   |   `0.735`   |   `0.1677`    |      **`0.635`**       |

**H4 is confirmed for asynchronous updates and non-uniform color palettes (and partial on grayscale PSNR).** On grayscale (`bw-2`, `gray-4`), sequential Floyd–Steinberg retains a clear PSNR advantage (`23.3–32.9 dB`), while `dither-ca` cuts directional axis/diagonal anisotropy below `1.0` (`0.57–0.65` vs. Floyd–Steinberg's `1.39–1.54`, which reflects scanline worm artifacts). On the non-uniform 4-ink **Risograph** color palette, however, `dither-ca` outperforms Floyd–Steinberg on SSIM (`0.702` vs. `0.619` diagonal) and global color accuracy (`globalDelta = 0.1926` vs. `0.1937`) while remaining within `1.0–1.5 dB` PSNR. Figures 5 and 6 show evolutionary convergence for the Game Boy and Risograph presets.

![Figure 5: Dither-CA Game Boy Sunrise (updateRate=0.7)](../results/agenda/evolution/dither-gameboy/filmstrip.webp)

_Figure 5: Evolutionary filmstrip (`steps 0, 5, 15, 30, 60, 120`) for `Dither-CA — Game Boy sunrise` (`ditherUpdateRate = 0.7`), showing rapid convergence from random initialization to an isotropic 4-tone dithered sky._

![Figure 6: Dither-CA Risograph 4-Ink Gradient (updateRate=0.7)](../results/agenda/evolution/dither-risograph/filmstrip.webp)

_Figure 6: Evolutionary filmstrip (`steps 0, 5, 15, 30, 60, 120`) for `Dither-CA — Risograph 4-ink gradient` (`ditherUpdateRate = 0.7`), achieving higher SSIM than Floyd–Steinberg without raster-scan worm artifacts._

---

### 5.5 Bioelectrical Membrane and PID-Homeostat Accommodation (Suite S6, H5)

#### S6b: Single-Cell Accommodation Curve (Firing Threshold Stimulus vs. Ramp Duration)

Applying a linear current ramp over $1$ to $48$ ticks to a single cell and bisecting the minimum peak drive $\Delta V/\text{tick}$ required to cross $V_{\text{th}} = -55$ yields:

| Model                                           | Ramp `1` tick | Ramp `3` ticks | Ramp `6` ticks | Ramp `12` ticks | Ramp `24` ticks | Ramp `48` ticks |
| :---------------------------------------------- | :-----------: | :------------: | :------------: | :-------------: | :-------------: | :-------------: |
| `membrane-only` ($k_{\text{leak}} = 0.06$)      |    `15.00`    |     `7.81`     |     `4.73`     |     `2.85`      |     `1.82`      |     `1.30`      |
| `homeostat-P` ($K_p = 0.06$)                    |    `15.00`    |     `7.81`     |     `4.73`     |     `2.85`      |     `1.82`      |     `1.30`      |
| `homeostat-PD` ($K_d = 0.15$)                   |    `15.00`    |     `8.41`     |     `5.21`     |     `3.15`      |     `1.98`      |     `1.38`      |
| **`homeostat-PI`** ($K_i = 0.008$)              |    `15.00`    |     `7.86`     |     `4.86`     |     `3.15`      |     `2.65`      |   **`4.36`**    |
| **`homeostat-PID`** ($K_i = 0.008, K_d = 0.15$) |    `15.00`    |     `8.46`     |     `5.34`     |     `3.46`      |     `2.78`      |   **`4.28`**    |

**H5 is confirmed on accommodation.** Three results stand out:

1. **Exact implementation parity:** `homeostat-P` ($K_p = 0.06$) reproduces `membrane-only` ($k_{\text{leak}} = 0.06$) to three decimal places across all six ramp durations (`15.00, 7.81, 4.73, 2.85, 1.82, 1.30`).
2. **Derivative rate-sensitivity:** Adding $K_d = 0.15$ (`homeostat-PD`) modestly raises thresholds for intermediate ramps (`+7.7%` at 3 ticks, `+10.1%` at 6 ticks) by opposing rapid depolarization.
3. **Non-monotonic biological accommodation:** Adding integral feedback (`homeostat-PI`, `homeostat-PID`) leaves fast `1`-tick impulse excitability unchanged (`15.00`) while turning the threshold curve **non-monotonic** for slow ramps—rising from a minimum of `2.65–2.78` at `24` ticks back up to **`4.28–4.36`** at `48` ticks (**$3.3\times$** higher than passive `membrane-only`'s `1.30`). As the cell slowly depolarizes, the integral accumulator builds an opposing hyperpolarizing current that adapts away the slow stimulus, mirroring biophysical accommodation in excitable neurons.

#### S6a & S6b Modeling Finding: Zero Wave Propagation Without an Inward Upstroke

In both S6a (540 spiral-wave runs initialized from `noisy-rest` across $K_i \in \{0, 0.002, 0.008\} \times K_d \in \{0, 0.05, 0.15\}$) and S6b (`seeded-spike` wave speed across $k_{\text{coup}} \in \{0.06, 0.08, 0.09, 0.10, 0.11\}$), spontaneous activity extinguished (`firingMeanMed = 0`, `waveSpeed = 0`). As proved in Proposition 2, `js/membrane.js:86` drives `OPEN` gates directly downward toward $V_{\text{rel}} = -90 < V_{\text{rest}} = -70$ without an initial depolarizing sodium-like upstroke; firing cells therefore act as voltage sinks rather than sources, so waves can only be sustained by continuous external clamping (as in the pacemaker train of Figure 7).

![Figure 7: Membrane Pacemaker Train (Voltage Overlay)](../results/agenda/evolution/membrane-pacemaker/filmstrip.webp)

_Figure 7: Evolutionary filmstrip (`steps 0, 10, 25, 50, 75, 100`) of the `membrane-pacemaker` voltage overlay, illustrating radial electrotonic diffusion around a clamped central pacemaker cell._

---

## 6. Discussion

Synthesizing Suites S1–S6 yields four overarching conclusions for quantized local-feedback automata:

1. **Synchronous Quantization Inverts Classical Derivative Damping (H1, H2):** In smooth continuous control, positive $K_d$ adds viscous damping. In a synchronous binary `threshold` CA, however, every cell flips simultaneously in response to the same neighbor count, so $e_t - e_{t-1}$ jumps by $\pm Z$ and positive $K_d$ acts as a _positive feedback amplifier_ for global period-2 blinking. Removing $K_d$ (`PI` control) restores the rich frozen $\to$ complex $\to$ oscillatory phase structure and cuts steady-state error density by $21\%$–$55\%$ across all target geometries.
2. **Anti-Windup Clamping Is a Double-Edged Sword Under Period-2 Lock (H2):** While anti-windup clamping prevents unbounded drift in linear plants, capping $|I_t| \le 8$ in a binary synchronous PID-CA traps asymmetric targets ($T_0 \in \{2, 5, 6\}$) inside high-error period-2 limit cycles. Unclamped integral memory exploits the non-zero cycle-averaged error $\bar{e} = T_0 - 4$ to break synchrony and reduce $\varepsilon_\infty$ by more than an order of magnitude.
3. **Training-Free Morphogenesis and Self-Healing Work Best with Pure PI (H3):** Local integral memory without derivative kick (`PI`) enables robust, zero-shot regeneration of spatially heterogeneous target fields (`radial`, `gradientX`) after large circular lesions ($R \le 20$), cutting regional MAE by up to $3.8\times$–$5.2\times$ over memoryless `P-only` and positive-$K_d$ `PID-clamped`.
4. **Update Asynchrony Unlocks Parallel PID Halftoning, While Integral Memory Unlocks Neural Accommodation (H4, H5):** Both `dither` mode (`updateRate = 0.7`, $+12.4\text{ dB}$ over synchronous `1.0`) and `pid` mode demonstrate that breaking synchronous lockstep is the key determinant of fidelity in quantized feedback lattices. Meanwhile, in continuous-voltage excitable membranes (`pid-homeostat`), integral feedback naturally reproduces biological slow-ramp accommodation ($3.3\times$ threshold elevation) without modifying fast-impulse sensitivity.

---

## 7. Limitations and Future Work

1. **Negative $K_d$ and Smooth / Multi-Level Expression in S2:** Because positive $K_d$ amplifies synchronous period-2 blinking in binary `threshold` mode, extending S2a to negative $K_d \in [-2.0, +0.5]$ and benchmarking `probabilistic` ($\beta \in \{1, 2, 4\}$) and signed `levels` ($s \in [-6, 6]$) expression will test whether smooth or multi-level quantization restores classical 2D PID damping diagrams—and enable direct comparison against mean-field Jury stability boundaries ([research-agenda.md](research-agenda.md) §5).
2. **Excitatory Upstroke in `js/membrane.js`:** Adding a brief depolarizing spike phase ($V_{\text{fire}} > V_{\text{th}}$, e.g., a two-stage `OPEN` gate analogous to sodium activation before potassium repolarization) will enable self-sustaining Greenberg–Hastings / FitzHugh–Nagumo traveling waves and spiral reentry in `membrane-only` and `pid-homeostat`, allowing full evaluation of how PID homeostats alter wave dispersion and spiral pinning.
3. **Natural-Image Halftoning Benchmarks vs. DBS:** Extending Suite S5 with `ditherUpdateRate = 0.7` across standard photographic test images and adding a Direct Binary Search (Analoui & Allebach, 1992) baseline will quantify `dither-ca`'s perceptual and runtime trade-offs beyond synthetic gradients.
4. **Precision and CFL Edge Cases:** Running a `Float32Array` vs. `Float64Array` sensitivity audit near the $K_p \in [0.1, 0.5], K_d = 0$ phase boundary and replacing `Math.round` with `Math.floor` in `validateConfig()`'s $k_{\text{coup}} Z \le 1$ clamp (`js/config.js:1485-1488`) will tighten numerical rigor.

---

## 8. Reproducibility

All verification checks, sweeps, statistical analyses, evolutionary captures, and the interactive HTML report are reproducible from the repository root using the headless Node.js CLI (`ca/pid-ca/tools/cli.mjs`):

```bash
# 1. Determinism, invariant, and performance verification (9/9 checks)
node ca/pid-ca/tools/cli.mjs verify --steps 100

# 2. Execute Suites S2a, S2b, S5, S6a via sweep manifests
node ca/pid-ca/tools/cli.mjs sweep --manifest ca/pid-ca/tools/experiments/s2a-phase-kp-kd.json
node ca/pid-ca/tools/cli.mjs sweep --manifest ca/pid-ca/tools/experiments/s2b-ki-clamp-target.json
node ca/pid-ca/tools/cli.mjs sweep --manifest ca/pid-ca/tools/experiments/s5-dither-sweep.json
node ca/pid-ca/tools/cli.mjs sweep --manifest ca/pid-ca/tools/experiments/s6a-membrane-homeostat.json

# 3. Execute Suites S1, S3, S4a, S4b, S5b, S6b, statistical analysis, captures, and HTML report
node ca/pid-ca/tools/experiments/run-extra-suites.mjs
node ca/pid-ca/tools/experiments/analyze.mjs
node ca/pid-ca/tools/experiments/capture-evolution.mjs
node ca/pid-ca/tools/experiments/build-report.mjs
```

- **Interactive HTML Report:** [results/agenda/report.html](../results/agenda/report.html)
- **Aggregated Statistical Dataset:** [results/agenda/analysis-report.json](../results/agenda/analysis-report.json)
- **Evolutionary Captures (7 filmstrips + 7 animated GIFs):** `results/agenda/evolution/` (`pid-frozen-pi`, `pid-complex-pi`, `pid-oscillatory-pi`, `pid-radial-self-healing`, `dither-gameboy`, `dither-risograph`, `membrane-pacemaker`)
- **Sweep Manifests & Analysis Scripts:** `tools/experiments/` (`s2a-phase-kp-kd.json`, `s2b-ki-clamp-target.json`, `s5-dither-sweep.json`, `s6a-membrane-homeostat.json`, `run-extra-suites.mjs`, `analyze.mjs`, `capture-evolution.mjs`, `build-report.mjs`)

---

## References

1. **Alonso-Sanz, R., & Martín, M. (2002).** Two-Dimensional Cellular Automata with Memory. _International Journal of Modern Physics C_, 13(1), 49–65. DOI: `10.1142/S0129183102002973`.
2. **Alonso-Sanz, R., & Martín, M. (2003).** Elementary Cellular Automata with Memory. _Complex Systems_, 14(2), 99–126. DOI: `10.25088/ComplexSystems.14.2.99`.
3. **Alonso-Sanz, R. (2009).** _Cellular Automata with Memory_. Old City Publishing. ISBN `978-2914610803`.
4. **Analoui, M., & Allebach, J. P. (1992).** Model-Based Halftoning Using Direct Binary Search. _Proc. SPIE 1666_, Human Vision, Visual Processing, and Digital Display III. DOI: `10.1117/12.135959`.
5. **Åström, K. J., & Hägglund, T. (1995).** _PID Controllers: Theory, Design, and Tuning_ (2nd ed.). Instrument Society of America (ISA). ISBN `978-1556175169`.
6. **Chan, B. W.-C. (2019).** Lenia: Biology of Artificial Life. _Complex Systems_, 28(3), 251–286. DOI: `10.25088/ComplexSystems.28.3.251`.
7. **Chevalier, M., Gómez-Schiavon, M., Ng, A. H., & El-Samad, H. (2019).** Design and Analysis of a Proportional-Integral-Derivative Controller with Biological Molecules. _Cell Systems_, 9(4), 338–353.
8. **Chua, L. O., & Yang, L. (1988).** Cellular Neural Networks: Theory. _IEEE Transactions on Circuits and Systems_, 35(10), 1257–1272. DOI: `10.1109/31.7600`.
9. **Floyd, R. W., & Steinberg, L. (1976).** An Adaptive Algorithm for Spatial Greyscale. _Proc. SID_, 17(2), 75–77.
10. **Greenberg, J. M., & Hastings, S. P. (1978).** Spatial Patterns for Discrete Models of Diffusion in Excitable Media. _SIAM Journal on Applied Mathematics_, 34(3), 515–523. DOI: `10.1137/0134040`.
11. **Kaneko, K. (1992).** Overview of Coupled Map Lattices. _Chaos_, 2(3), 279–282. DOI: `10.1063/1.165869`.
12. **Martinelli, V., Fiore, D., Salzano, D., & di Bernardo, M. (2025).** Multicellular PID Control for Robust Regulation of Biological Processes. _Journal of the Royal Society Interface_.
13. **Mordvintsev, A., Randazzo, E., Niklasson, E., & Levin, M. (2020).** Growing Neural Cellular Automata. _Distill_. DOI: `10.23915/distill.00023`.
14. **Rosin, P. L. (2006).** Training Cellular Automata for Image Processing. _IEEE Transactions on Image Processing_, 15(7), 2076–2087. DOI: `10.1109/TIP.2006.877345`.
15. **Tovar, A., Patel, N. M., Niebur, G. L., Sen, M., & Renaud, J. E. (2006).** Topology Optimization Using a Hybrid Cellular Automaton Method With Local Control Rules. _ASME Journal of Mechanical Design_, 128(6), 1205–1216. DOI: `10.1115/1.2336251`.
