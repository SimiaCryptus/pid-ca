# Prior and Related Work: PID-Regulated Cellular Automaton

## 1. Executive Positioning

The **PID-Regulated Cellular Automaton (`pid-ca`)** sits at the intersection of **cellular automata with internal memory**, **distributed feedback control**, **coupled map lattices / cellular neural networks**, **discrete excitable media**, and **iterative parallel halftoning**. Rather than defining cell transitions via static lookup tables (as in classical totalistic CAs), `pid-ca` embeds a continuous per-cell Proportional-Integral-Derivative (PID) feedback loop inside a synchronous discrete-state lattice. Its closest relatives in the literature are **Cellular Automata with Memory** (Alonso-Sanz), **Hybrid Cellular Automata (HCA) with local PID control** for structural topology optimization (Tovar et al.), **Cellular Neural Networks** (Chua & Yang), **Coupled Map Lattices** (Kaneko), **Greenberg–Hastings excitable-media automata** (for the bioelectrical membrane mode), and **model-based / cellular halftoning** (for Dither-CA).

---

## 2. Foundational Literature

1. **Alonso-Sanz, R., & Martín, M. (2002).** _Two-Dimensional Cellular Automata with Memory._ International Journal of Modern Physics C, 13(1), 49–65. DOI: `10.1142/S0129183102002973`. (See also Alonso-Sanz & Martín, _Complex Systems_, 2003, DOI: `10.25088/ComplexSystems.14.2.99`, and Alonso-Sanz, _Cellular Automata with Memory_, Old City Publishing, 2009, ISBN: `978-2914610803`.)
   - **Core result:** Endows classical CA cells with a decaying historical summary (mode or weighted average) of their own past states while leaving the transition rule unchanged. Memory damps chaotic oscillations, stabilizes structures, and shifts dynamical phase boundaries.
   - **Connection to `pid-ca`:** `pid-ca` also augments discrete cells with continuous local memory, but instead of averaging past _expressed states_, it integrates past _regulation errors_ ($I_t$) and differentiates consecutive errors ($D_t$) relative to an explicit setpoint $T(c, t)$.

1. **Åström, K. J., & Hägglund, T. (1995).** _PID Controllers: Theory, Design, and Tuning_ (2nd ed.). Instrument Society of America (ISA). ISBN: `978-1556175169`.
   - **Core result:** Comprehensive theory of proportional-integral-derivative feedback, including integral windup, anti-windup clamping, derivative kick, and damping regimes (under-damped, critically-damped, over-damped).
   - **Connection to `pid-ca`:** Directly supplies the control law (`js/controller.js:pidStep`), anti-windup clamping (`clampIntegral`), and the behavioral vocabulary (`under-damped ripples`, `critically-damped blobs`, `over-damped glassy creep`) used in `idea.md` and `js/presets.js`. Notably, classical PID theory analyzes linear or smooth SISO plants, whereas `pid-ca` couples $N$ nonlinear quantized plants (discontinuous threshold/quantize operators) across a 2D lattice.

1. **Chua, L. O., & Yang, L. (1988).** _Cellular Neural Networks: Theory._ IEEE Transactions on Circuits and Systems, 35(10), 1257–1272. DOI: `10.1109/31.7600`.
   - **Core result:** Introduces locally connected 2D arrays of continuous-state analog cells governed by template-based feedback and feedforward convolutions passed through a saturating piecewise-linear output nonlinearity, with Lyapunov stability proofs for symmetric templates.
   - **Connection to `pid-ca`:** Structurally analogous to `pid-ca` with `levels` or `signed` expression and custom neighborhood masks (`neighborhoodMask`). However, CNNs are first-order continuous-time ODEs without an explicit integral-error accumulator or discrete-time derivative term.

1. **Kaneko, K. (1992).** _Overview of Coupled Map Lattices._ Chaos, 2(3), 279–282. DOI: `10.1063/1.165869`.
   - **Core result:** Establishes discrete-time, discrete-space, continuous-state lattices exhibiting spatiotemporal intermittency, frozen random patterns, traveling waves, and defect turbulence.
   - **Connection to `pid-ca`:** `pid-ca` is a hybrid between a CA and a CML: internal states $(e_{t-1}, I_{t-1})$ or $V_t$ evolve on a continuous coupled lattice, while inter-cell coupling in `pid` and `dither` modes passes through a hard discrete quantizer $s_t \in \mathcal{S}$.

1. **Greenberg, J. M., & Hastings, S. P. (1978).** _Spatial Patterns for Discrete Models of Diffusion in Excitable Media._ SIAM Journal on Applied Mathematics, 34(3), 515–523. DOI: `10.1137/0134040`.
   - **Core result:** Formalizes three-state discrete excitable media (quiescent, excited, refractory) and proves topological winding-number conditions for persistent spiral waves / reentry.
   - **Connection to `pid-ca`:** Directly underpins the three-state display mapping (`CLOSED` / `OPEN` / `REFRACTORY`) and spiral-wave / pacemaker validation targets in `bioelectrical.md` and `js/membrane.js`, extended here with continuous sub-threshold voltage diffusion $V_t$ and an optional PID homeostat (`pid-homeostat`).

1. **Analoui, M., & Allebach, J. P. (1992).** _Model-Based Halftoning Using Direct Binary Search._ Proc. SPIE 1666, Human Vision, Visual Processing, and Digital Display III. DOI: `10.1117/12.135959`. (Alongside Floyd, R. W., & Steinberg, L., 1976, _An Adaptive Algorithm for Spatial Greyscale_, Proc. SID, 17(2), 75–77 — foundational sequential error diffusion.)
   - **Core result:** Direct Binary Search (DBS) iteratively minimizes perceptual squared error between a filtered discrete halftone and a continuous target image via local pixel toggles/swaps; Floyd–Steinberg diffuses quantization error sequentially along a raster scan.
   - **Connection to `pid-ca`:** `mode: 'dither'` (`js/dither.js`, `Simulation._stepDither`) reframes halftoning as a **fully parallel, decentralized 3-channel RGB PID regulation problem** on a finite palette, replacing sequential scanlines with local integral/derivative error accumulation and optional Boltzmann annealing ($\tau > 0$).

---

## 3. Closely Related Models & Recent Work

1. **Hybrid Cellular Automata (HCA) with Local PID Control for Topology Optimization** — Tovar, A., Patel, N. M., Niebur, G. L., Sen, M., & Renaud, J. E. (2006). _Topology Optimization Using a Hybrid Cellular Automaton Method With Local Control Rules._ ASME Journal of Mechanical Design, 128(6), 1205–1216. DOI: `10.1115/1.2336251`.
   - **Overlap:** Uses an explicit per-cell discrete-time PID controller on a 2D/3D lattice to drive a local field variable (strain energy density) toward a setpoint $S^*$.
   - **Key difference:** HCA couples the CA to a global Finite Element Analysis (FEA) solver at every iteration and updates **continuous** material density variables $x_i \in [0, 1]$ rather than a self-contained discrete-state CA driven solely by neighbor states.

1. **Growing Neural Cellular Automata (NCA)** — Mordvintsev, A., Randazzo, E., Niklasson, E., & Levin, M. (2020). _Growing Neural Cellular Automata._ Distill. DOI: `10.23915/distill.00023`.
   - **Overlap:** Explores self-organizing morphogenesis and self-healing (damage recovery) on a 2D grid with continuous internal cell channels and local neighborhood sensing.
   - **Key difference:** NCAs learn thousands of neural-network weights via backpropagation through time to grow a specific target image, whereas `pid-ca` uses an interpretable, training-free 3-parameter PID control law ($K_p, K_i, K_d$) with an explicit target field $T(c, t)$ (e.g., `radial`, `painted`, `text`, or `dither` image targets).

1. **Lenia (Continuous Cellular Automata)** — Chan, B. W.-C. (2019). _Lenia: Biology of Artificial Life._ Complex Systems, 28(3), 251–286. DOI: `10.25088/ComplexSystems.28.3.251`.
   - **Overlap:** Generalizes outer-totalistic CAs using smooth convolution kernels, continuous growth functions, and tunable dynamical regimes (solitons, waves, gliders).
   - **Key difference:** Lenia is first-order (memoryless beyond current continuous state $A_t$) and uses radial ring kernels; `pid-ca` keeps discrete expressed states $\mathcal{S}$ while adding second-order temporal dynamics via integral and derivative error memory.

1. **Multicellular & Biomolecular PID Control** — Chevalier, M., Gómez-Schiavon, M., Ng, A. H., & El-Samad, H. (2019), _Design and Analysis of a Proportional-Integral-Derivative Controller with Biological Molecules_, Cell Systems, 9(4), 338–353; and Martinelli, V., Fiore, D., Salzano, D., & di Bernardo, M. (2025), _Multicellular PID Control for Robust Regulation of Biological Processes_, Journal of the Royal Society Interface.
   - **Overlap:** Investigates decentralized, multicellular PID feedback for robust homeostasis and adaptation in biological cell populations.
   - **Key difference:** Models biochemical reaction kinetics (ODEs / stochastic agent populations) rather than synchronous discrete-state lattice automata, though `pid-homeostat` mode in `pid-ca` explores an analogous homeostatic accommodation mechanism in excitable membranes.

1. **Cellular Neural Networks / CA for Image Halftoning** — e.g., cellular-network halftoning templates (DOI: `10.22937/IJCSNS.2023.23.4.11`) and trained CAs for image processing (Rosin, 2006, _Training Cellular Automata for Image Processing_, IEEE Trans. Image Processing, DOI: `10.1109/TIP.2006.877345`).
   - **Overlap:** Uses parallel local lattice updates for halftoning / image filtering.
   - **Key difference:** Prior CNN halftoning relies on fixed analog templates or supervised rule training; `pid-ca`'s `dither` mode uses a general-purpose, training-free multi-channel PID controller over arbitrary user palettes ($K \in [2, 32]$).

---

## 4. Comparable Software, Benchmarks & Interactive Labs

| Software / Lab                                            | Language / Runtime           | Core Model Class                                                   | Headless / Batch                          | GPU / Acceleration             | Relation to `pid-ca`                                                                                                                                                                      |
| :-------------------------------------------------------- | :--------------------------- | :----------------------------------------------------------------- | :---------------------------------------- | :----------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Golly** (Trevorrow & Rokicki)                           | C++ / Python & Lua scripting | Discrete lookup-table CAs (Life, Brian's Brain, Generations)       | Yes (`bgolly` CLI)                        | HashLife quadtree acceleration | Gold standard for memoryless discrete CAs; cannot natively represent per-cell float32 PID memory $(e_{t-1}, I_{t-1})$ without custom scripts.                                             |
| **CellPyLib** (Antunes, 2021, JOSS `10.21105/joss.03608`) | Python / NumPy               | 1D/2D discrete & continuous CAs, entropy/complexity tools          | Yes (Python API)                          | CPU (NumPy)                    | Provides built-in information-theoretic metrics (Shannon entropy, mutual information) that `pid-ca` currently lacks, but has no built-in PID controller or bioelectrical membrane domain. |
| **Lenia** (Chan, 2019)                                    | Python / WebGL / JAX         | Continuous-space, continuous-state kernel CAs                      | Yes (Python/JAX)                          | GPU / FFT                      | High-throughput GPU exploration and rich species taxonomy; lacks discrete quantized feedback and PID error-integral dynamics.                                                             |
| **Neural CA / Distill** (Mordvintsev et al., 2020)        | TensorFlow / WebGL           | Differentiable neural CAs for morphogenesis                        | Yes (Python/TF)                           | GPU                            | Interactive browser demo + training notebooks; requires gradient optimization per target whereas `pid-ca` is zero-shot via $T(c)$.                                                        |
| **`pid-ca` (this lab)**                                   | Pure ES6 JS + HTML5 Canvas   | Per-cell PID CA, excitable membrane + PID homeostat, RGB Dither-CA | Planned (pure JS core already Node-ready) | CPU (typed arrays)             | Unique unified sandbox combining control-theoretic CA, bioelectrical homeostatic excitable media, and parallel PID dithering with zero build dependencies.                                |

---

## 5. Comparative Matrix

| Axis                            | Classical CA / Golly | CA with Memory (Alonso-Sanz)           | Hybrid CA + PID (Tovar et al., 2006)  | Cellular Neural Networks (Chua & Yang, 1988) | Greenberg–Hastings (1978)               | **`pid-ca` (This Lab)**                                                                                        |
| :------------------------------ | :------------------- | :------------------------------------- | :------------------------------------ | :------------------------------------------- | :-------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| **Expressed State Space**       | Finite discrete      | Finite discrete                        | Continuous density $[0,1]$            | Continuous saturated $[-1,1]$                | 3-state discrete                        | Signed discrete $[s_{\min}, s_{\max}]$, 3-state gate, or $K$-palette RGB                                       |
| **Internal Cell Memory**        | None                 | Decaying state history                 | Integral & derivative of strain error | 1st-order capacitor state $x_{ij}(t)$        | Refractory timer                        | Continuous $(e_{t-1}, I_{t-1})$ or $(V, \text{gate}, o, r)$ or 3-ch RGB PID                                    |
| **Governing Rule**              | Static lookup table  | Lookup table on memory-filtered states | Local PID + global FEA solve          | Local linear template ODE + saturation       | Threshold excitation + refractory cycle | Purely local PID feedback + pluggable expression / membrane / softmin                                          |
| **Explicit Setpoint Field**     | No                   | No                                     | Yes (scalar strain target $S^*$)      | Bias current $I$                             | No                                      | Yes: constant, gradient, radial, oscillating, painted, text, RGB image                                         |
| **Update Semantics**            | Synchronous          | Synchronous                            | Iterative synchronous                 | Continuous-time ODE                          | Synchronous                             | Synchronous (plus optional stochastic `ditherUpdateRate`)                                                      |
| **Lyapunov / Stability Theory** | None general         | Empirical / mean-field                 | Empirical convergence to FEA optimum  | Proven for symmetric templates               | Topological spiral invariants           | **Open:** quadratic error $E = \sum e^2$ is _not_ monotonically decreasing under quantized synchronous updates |

---

## 6. Novelty, Gaps & Open Questions

### What Is Well-Established

- Three-state excitable media with diffusion and refractoriness (`membrane-only` mode) reproduce classic Greenberg–Hastings / FitzHugh–Nagumo wave phenomena (annular waves, annihilation, spirals, pacemakers).
- Local PID control on a grid coupled to an external solver (Tovar et al.'s HCA) is established in mechanical topology optimization.
- Memory in CAs (Alonso-Sanz) is known to stabilize dynamics and alter phase diagrams.

### What Appears Novel or Underexplored

1. **Self-Contained Quantized PID-CA Phase Diagram:** Unlike Tovar et al.'s continuous-density FEA-coupled HCA, `pid-ca` closes the PID loop _purely through discrete quantized neighbor states_ ($N_t(c)$). The interaction between hard quantization ($u_t \mapsto s_{t+1}$), synchronous global updates, integral windup/clamping, and derivative anticipation has not been systematically characterized as a dynamical system in the $(K_p, K_i, K_d, T)$ parameter space.
1. **Non-Monotonicity of the Implicit Energy $E_t = \sum_c e_t(c)^2$:** `idea.md` §2 conjectures that $\sum_c e_t(c)^2$ behaves as a Lyapunov-like energy the system tends to minimize. Because all cells act simultaneously on the same neighbor counts (a classic synchronous-update "game of chicken" / overshoot effect), proportional and integral feedback can _increase_ $E_t$ into limit cycles, period-2 checkerboards, or spatiotemporal chaos. Characterizing when $E_t$ decreases vs. oscillates is an open analytical and empirical question.
1. **Membrane + PID Homeostat (`pid-homeostat`):** Replacing passive leak conductance with a per-cell PID controller introduces simultaneous integral accommodation and derivative rate-sensitivity into a discrete excitable lattice; its effect on spiral-wave stability, dispersion relations, and conduction block is underexplored.
1. **Parallel Decentralized PID Halftoning (`dither` mode):** Framing multi-color palette dithering as a parallel 3-channel PID CA with hysteresis and Boltzmann temperature bridges error-diffusion halftoning and coupled dynamical systems. Quantitative comparison of its spectral quality (blue-noise characteristics, SSIM/PSNR) and convergence speed against Floyd–Steinberg and Direct Binary Search has not been done.

### Research Gaps Feeding `docs/research-agenda.md`

- **Gap 1:** No formal stability/bifurcation analysis or empirical phase diagram exists for self-contained discrete-state PID-CAs across $(K_p, K_i, K_d, T)$.
- **Gap 2:** No quantitative test of the self-healing and morphogenesis (tracking spatially/temporally varying $T(c,t)$) claims against memoryless ($K_i = K_d = 0$) or pure-proportional baselines.
- **Gap 3:** No benchmark comparing `dither` mode's parallel PID halftoning against classical error diffusion (Floyd–Steinberg) or iterative optimization (DBS) on standard perceptual and spectral metrics.
- **Gap 4:** No characterization of how PID homeostatic adaptation (`pid-homeostat`) alters excitable-wave dispersion, refractory dynamics, and spiral-wave pinning compared to fixed-leak `membrane-only`.

---

## 7. Annotated Bibliography

1. **Alonso-Sanz, R., & Martín, M. (2002).** _Two-Dimensional Cellular Automata with Memory._ International Journal of Modern Physics C, 13(1), 49–65. [https://doi.org/10.1142/S0129183102002973](https://doi.org/10.1142/S0129183102002973) — Foundational study of adding per-cell historical memory to 2D cellular automata.
1. **Alonso-Sanz, R., & Martín, M. (2003).** _Elementary Cellular Automata with Memory._ Complex Systems, 14(2), 99–126. [https://doi.org/10.25088/ComplexSystems.14.2.99](https://doi.org/10.25088/ComplexSystems.14.2.99) — Systematic classification of how memory alters 1D CA dynamics and phase behavior.
1. **Alonso-Sanz, R. (2009).** _Cellular Automata with Memory._ Old City Publishing. ISBN: `978-2914610803`. — Comprehensive monograph on state-memory cellular automata.
1. **Analoui, M., & Allebach, J. P. (1992).** _Model-Based Halftoning Using Direct Binary Search._ Proc. SPIE 1666. [https://doi.org/10.1117/12.135959](https://doi.org/10.1117/12.135959) — Benchmark iterative halftoning algorithm minimizing local perceptual error, providing a direct baseline for `dither` mode.
1. **Antunes, L. M. (2021).** _CellPyLib: A Python Library for working with Cellular Automata._ Journal of Open Source Software, 6(67), 3608. [https://doi.org/10.21105/joss.03608](https://doi.org/10.21105/joss.03608) — Open-source CA library demonstrating standard information-theoretic observables (entropy, mutual information) relevant to quantitative CA analysis.
1. **Åström, K. J., & Hägglund, T. (1995).** _PID Controllers: Theory, Design, and Tuning_ (2nd ed.). ISA. ISBN: `978-1556175169`. — Standard control-theory reference defining PID gains, anti-windup clamping, and damping regimes.
1. **Chan, B. W.-C. (2019).** _Lenia: Biology of Artificial Life._ Complex Systems, 28(3), 251–286. [https://doi.org/10.25088/ComplexSystems.28.3.251](https://doi.org/10.25088/ComplexSystems.28.3.251) — Continuous-state generalization of Life illustrating modern morphogenesis and phase-mapping methodology in CA research.
1. **Chua, L. O., & Yang, L. (1988).** _Cellular Neural Networks: Theory._ IEEE Transactions on Circuits and Systems, 35(10), 1257–1272. [https://doi.org/10.1109/31.7600](https://doi.org/10.1109/31.7600) — Establishes locally connected continuous-state lattice dynamics with saturation nonlinearities and Lyapunov stability analysis.
1. **Greenberg, J. M., & Hastings, S. P. (1978).** _Spatial Patterns for Discrete Models of Diffusion in Excitable Media._ SIAM Journal on Applied Mathematics, 34(3), 515–523. [https://doi.org/10.1137/0134040](https://doi.org/10.1137/0134040) — Classic discrete excitable-media model underlying `pid-ca`'s three-state bioelectrical membrane domain.
1. **Kaneko, K. (1992).** _Overview of Coupled Map Lattices._ Chaos, 2(3), 279–282. [https://doi.org/10.1063/1.165869](https://doi.org/10.1063/1.165869) — Canonical framework for discrete-time, continuous-state spatial lattices and their spatiotemporal regimes.
1. **Martinelli, V., Fiore, D., Salzano, D., & di Bernardo, M. (2025).** _Multicellular PID Control for Robust Regulation of Biological Processes._ Journal of the Royal Society Interface. (Referenced via NIH/PMC; exact DOI not verified in search output.) — Recent synthetic-biology formulation of decentralized multicellular PID homeostasis, conceptually adjacent to `pid-homeostat`.
1. **Mordvintsev, A., Randazzo, E., Niklasson, E., & Levin, M. (2020).** _Growing Neural Cellular Automata._ Distill. [https://doi.org/10.23915/distill.00023](https://doi.org/10.23915/distill.00023) — Landmark work on self-healing morphogenesis in cellular automata, serving as the conceptual contrast to training-free PID morphogenesis.
1. **Rosin, P. L. (2006).** _Training Cellular Automata for Image Processing._ IEEE Transactions on Image Processing, 15(7), 2076–2087. [https://doi.org/10.1109/TIP.2006.877345](https://doi.org/10.1109/TIP.2006.877345) — Demonstrates CA-based image processing via learned local rules, contrasting with `dither` mode's analytical PID formulation.
1. **Tovar, A., Patel, N. M., Niebur, G. L., Sen, M., & Renaud, J. E. (2006).** _Topology Optimization Using a Hybrid Cellular Automaton Method With Local Control Rules._ ASME Journal of Mechanical Design, 128(6), 1205–1216. [https://doi.org/10.1115/1.2336251](https://doi.org/10.1115/1.2336251) — Closest direct prior use of per-cell PID controllers inside a cellular automaton lattice, differing by its continuous states and global FEA coupling.
