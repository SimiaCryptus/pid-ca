# Phenomena Catalog: PID-Regulated Cellular Automaton

> **What this catalog is:** Seven empirically confirmed phenomena spanning all four modes of `pid-ca`—from baseline PI damping and the surprising synchronous derivative lock to integral vortices, self-healing morphogenesis, non-local topologies, adaptive excitable membranes, and parallel color dithering. Every profile links what you see on screen to its exact CLI recipe in [02-cli-and-discovery.md](./02-cli-and-discovery.md) and its underlying math in [01-background.md](./01-background.md).

---

## 1. Phenomena Overview Matrix

| ID & Name | Regime Category | Key Parameter Setting | Visual Signature | Core Concept Illustrated | Hands-On Lab & Video |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **P1: PI Damping Progression** | Phase transition (frozen $\to$ complex $\to$ oscillatory) | `Kd = 0, Ki = 0.02, T = 4`; sweep `Kp = 0.10 / 0.25 / 1.00` | Static patchwork $\to$ boiling organic domains $\to$ lively waves | Proportional gain vs. integral memory (`01-background.md §4.1`) | [Lab 1](./04-ui-experiments.md#experiment-1-mapping-the-pi-damping-progression) · [Ep 1](./05-series-plan.md#episode-1-pid-ca-overview--damping-regimes) |
| **P2: Synchronous Derivative Lock (and Breaking It)** | Instructive failure mode / symmetry breaking | `Default` (`T=4, Kd=0.4`) vs. `T=3.5, Ki=0.12, Kd=0.35` | Whole-grid period-2 flashing vs. intricate erupting wave domains | Discrete-time derivative kick & synchronous lock (`01-background.md §2, §4.6`) | [Lab 2](./04-ui-experiments.md#experiment-2-breaking-the-synchronous-derivative-lock) · [Ep 1](./05-series-plan.md#episode-1-pid-ca-overview--damping-regimes) |
| **P3: Integral Frustration Vortices** | Pattern-forming / memory-dominated | Preset `Frustration vortices (I-field)` (`T=3.5, Ki=0.18`) | Blue/amber glowing labyrinth with persistent vortex cores | Integral windup, anti-windup clamping & frustration (`01-background.md §3, §4.1`) | [Lab 3](./04-ui-experiments.md#experiment-3-exposing-hidden-frustration-in-the-i-field) · [Ep 1](./05-series-plan.md#episode-1-pid-ca-overview--damping-regimes) |
| **P4: Programmable Morphogenesis & Self-Healing** | Spatial target tracking / homeostatic repair | `targetMode = radial` or `text`; `Kd = 0` vs. `Kd = 0.5`; shift-drag scar | Dense sculpted core, crisp living text (`PID CA`), rapid scar regrowth | Spatially varying setpoint $T(c)$ & integral repair (`01-background.md §4.1`) | [Lab 4](./04-ui-experiments.md#experiment-4-programmable-morphogenesis--self-healing-scars) · [Ep 2](./05-series-plan.md#episode-2-programmable-morphogenesis--target-fields) |
| **P5: Non-Local Topologies & Signed Multi-Level Fields** | Topological / multi-state emergence | `Custom link table — knight moves` & `Signed level field (−6 … +6)` | Interleaved checkerboard sub-lattices; smooth 13-tone bipolar reliefs | Custom convolution masks & signed neighbor sums (`01-background.md §4.1`) | [Lab 5](./04-ui-experiments.md#experiment-5-chess-knight-topologies--signed-multi-level-fields) · [Ep 3](./05-series-plan.md#episode-3-expression-regimes-custom-topologies--signed-states) |
| **P6: Excitable Membrane & PID-Homeostat Accommodation** | Excitable / adaptive rhythmic clusters | `mode = pid-homeostat`, `vTarget = -52, Ki = 0.008, noise = 1.0` | White firing fronts, crimson refractory wakes, rhythmic voltage rings | Hysteresis gates, refractoriness & integral accommodation (`01-background.md §4.2`) | [Lab 6](./04-ui-experiments.md#experiment-6-excitable-membranes--adaptive-pid-homeostasis) · [Ep 4](./05-series-plan.md#episode-4-bioelectrical-membrane--excitable-waves) |
| **P7: Parallel Halftoning & the Synchronous Flicker Trap** | Parallel optimization vs. discrete instability | `Dither-CA — Game Boy sunrise`, `Update rate = 0.7` vs. `1.0` | Crisp 4-green geometric dither vs. shimmering checkerboard flicker | 3-channel RGB PID & asynchronous desynchronization (`01-background.md §4.3`) | [Lab 7](./04-ui-experiments.md#experiment-7-dither-ca-halftoning--the-asynchronous-update-trick) · [Ep 5](./05-series-plan.md#episode-5-dither-ca-colour-palettes--embedding) |

---

## 2. Detailed Phenomenon Profiles

### P1: PI Damping Progression (Frozen $\to$ Complex $\to$ Oscillatory)

- **What You See:** Starting from 35% random teal speckles on a dark 120×80 grid, setting $K_d = 0$ and sweeping $K_p$ reveals three unmistakable regimes within 5 seconds:
  - At **$K_p = 0.10$**, the speckles quickly knit into a calm, nearly motionless maze-like patchwork that freezes within ~40 steps.
  - At **$K_p = 0.25$**, the lattice enters a rich "edge-of-chaos" complex regime where organic teal domains slowly breathe, split, and trade territory.
  - At **$K_p = 1.00$**, activity surges into fast, rippling oscillatory waves sweeping continuously across the torus.
- **Exact Parameter Recipe (`R1`):** `mode = pid`, `gridWidth = 120`, `gridHeight = 80`, `boundary = toroidal`, `neighborhood = moore`, `radius = 1`, `targetMode = constant`, `target = 4`, `ki = 0.02`, `kd = 0`, `integralClamp = true`, `integralMin = -8`, `integralMax = 8`, `expression = threshold`, `theta = 0`, `initialCondition = random`, `initialDensity = 0.35`, `seed = 1234`, with `kp ∈ {0.10, 0.25, 1.00}`.

  ```bash
  node ca/pid-ca/tools/cli.mjs run --mode pid --target 4 --kp 0.25 --ki 0.02 --kd 0 --density 0.35 --seed 1234 --steps 300
  ```

- **Quantitative Signature:** At `seed = 1234` (300 steps), active density tracks the exact target ($\bar{\rho}_\infty \approx 0.500 = 4/8$) across all three settings, while Hamming activity $A_\infty$ and error energy $\varepsilon_\infty$ climb monotonically:
  - $K_p = 0.10$: $A_\infty = 0.0076$ (frozen), $\varepsilon_\infty = 3.24$
  - $K_p = 0.25$: $A_\infty = 0.3799$ (complex), $\varepsilon_\infty = 7.33$
  - $K_p = 1.00$: $A_\infty = 0.8618$ (oscillatory), $\varepsilon_\infty = 13.30$
- **Why It Happens:** With $K_d = 0$, each cell balances immediate proportional drive $K_p e_t$ against slow integral memory $I_t$. When $K_p$ is small, $I_t$ dominates and locks cells into low-error local equilibria. As $K_p$ grows, immediate single-step reactions overpower stored memory, causing neighboring cells to overshoot each other's target in waves.
- **Nearby Regimes & Sensitivity:** Adding even a modest positive derivative gain (`Kd >= 0.10`) immediately destroys this smooth progression and drags the lattice into **P2** (global period-2 lock).

---

### P2: Synchronous Derivative Lock (and How to Break It)

- **What You See:** Load `Default — binary threshold` (`T = 4, Kp = 1, Ki = 0.02, Kd = 0.4`) and press Play. Within seconds, the entire grid locks into a harsh, strobing **period-2 global blink** where nearly every cell flips `0 ↔ 1` on every single tick and `mean |e|` pins at `4.000`. Now shift `Target T` to `3.5` and raise `Ki` to `0.12` (with `Kp = 0.8, Kd = 0.35, Integral min/max = ±6`): the strobing shatters, and expanding geometric wave domains and labyrinthine textures erupt across the lattice.
- **Exact Parameter Recipe (`R2`):**
  - *Locked:* Preset `Default — binary threshold`, `seed = 1234`.
  - *Unlocked:* `mode = pid`, `target = 3.5`, `kp = 0.8`, `ki = 0.12`, `kd = 0.35`, `integralMin = -6`, `integralMax = 6`, `initialDensity = 0.35`, `seed = 1234`.

  ```bash
  node ca/pid-ca/tools/cli.mjs run --mode pid --target 3.5 --kp 0.8 --ki 0.12 --kd 0.35 --integral-min=-6 --integral-max 6 --density 0.35 --seed 1234 --steps 300
  ```

- **Quantitative Signature:**
  - *Locked (`Default`):* $A_\infty = 1.0000$ (100% of cells flip every tick), $\varepsilon_\infty = 16.00$ ($= 4^2$), `dominantPeriod = 2.01`.
  - *Unlocked (`T = 3.5, Ki = 0.12`):* $\bar{\rho}_\infty = 0.4389$ (matching $3.5/8 = 0.4375$), $A_\infty = 0.6223$, $\varepsilon_\infty = 10.34$.
- **Why It Happens:** On a synchronous binary grid, when all cells flip $0 \to 1$, every cell's error jumps from $+4$ to $-4$, creating a massive discrete derivative $e_t - e_{t-1} = -8$. Multiplying by positive $K_d$ fires a huge negative kick that guarantees all cells flip right back to $0$ on the next step—the exact opposite of continuous-time damping! Shifting $T$ away from the midpoint $4$ (e.g., to `3.5`) gives the period-2 cycle a **non-zero average error** ($\bar{e} = -0.5$ per tick), allowing $I_t$ to ramp up and break the synchronized lock.
- **Nearby Regimes & Sensitivity:** Two other ways to break the lock (confirmed in Suite S2b & S3): switch `Boundary condition` to `Fixed (dead border)` to seed symmetry-breaking defects at the edges, or uncheck `Clamp integral (anti-windup)` at asymmetric targets ($T_0 \in \{2, 5, 6\}$), which drops $\varepsilon_\infty$ from `36.0` down to `2.05–3.13`.

---

### P3: Integral Frustration Vortices

- **What You See:** With `Frustration vortices (I-field)` loaded, the diagnostic `Integral I_t` overlay paints the grid in glowing cobalt blue (negative accumulated error—too crowded) and hot amber (positive accumulated error—too sparse). Over 50–150 steps, competing patches twist into a frozen-in-place labyrinth of alternating blue/amber stripes with pinned vortex defects where the stripes meet.
- **Exact Parameter Recipe (`R3`):** Preset `Frustration vortices (I-field)` (`target = 3.5`, `kp = 0.5`, `ki = 0.18`, `kd = 0.25`, `integralClamp = true`, `integralMin = -6`, `integralMax = 6`, `overlay = integral`, `overlayScale = 6`, `initialDensity = 0.3`, `seed = 1234`).

  ```bash
  node ca/pid-ca/tools/cli.mjs run --preset "Frustration vortices (I-field)" --seed 1234 --steps 300
  ```

- **Quantitative Signature:** $\bar{\rho}_\infty = 0.4747$, $A_\infty = 0.0071$ (nearly static settled labyrinth), $\varepsilon_\infty = 3.12$ (one of the lowest error energies achieved in binary PID-CA).
- **Why It Happens:** A fractional target $T = 3.5$ is **impossible** for any individual cell to hit exactly because integer neighbor counts can only be `3` or `4`! Every cell therefore carries a permanent residual error of at least $\pm 0.5$. With strong $K_i = 0.18$, each cell's integral $I_t$ winds up until it hits the anti-windup clamp ($\pm 6$), locking cells into frustrated blue/amber bands that average to $3.5$ spatially even though no single cell is satisfied.
- **Nearby Regimes & Sensitivity:** Switch `Expression function` to `Ternary semantic (dominant term)` (`stateMax = 2`) to watch the exact hand-off between amber P/D-driven transient clusters and teal integral-dominated labyrinths (featured in Episode 3).

---

### P4: Programmable Morphogenesis & Self-Healing

- **What You See:** Instead of a flat constant target, `Target mode` sculpts $T(c)$ across the canvas:
  - In **Radial mode** (`target = 4, targetAmplitude = 3`), the center demands 7 active neighbors while the rim demands 1, so a central block blossoms into a dense, multi-lobed core surrounded by a sparse halo.
  - In **Text mode** (`targetMode = text`, `textFieldText = "PID\nCA"`, `textFieldValue = 6`, background `target = 2`), random static self-organizes in ~60 steps to spell crisp, living letterforms—and editing the text live makes the automaton dissolve old letters and grow the new ones.
  - In **Self-healing mode**, shift-dragging a scar across the texture clears a gaping hole, and local PID feedback rapidly regrows the missing pattern from the surrounding intact tissue.
- **Exact Parameter Recipe (`R4`):** Preset `Programmable morphogenesis (radial T)` (`140×100, targetMode = radial, target = 4, targetAmplitude = 3, kp = 1, ki = 0.03, initialCondition = center, initialDensity = 0.7, seed = 1234`), comparing `kd = 0.5` vs. `kd = 0` (PI).

  ```bash
  node ca/pid-ca/tools/cli.mjs run --preset "Programmable morphogenesis (radial T)" --kd 0 --seed 1234 --steps 300
  ```

- **Quantitative Signature:** Setting `Kd = 0` (PI) cuts steady radial error energy nearly in half ($\varepsilon_\infty = 8.05$ vs. `13.54` at `Kd = 0.5`) and drops background flicker ($A_\infty = 0.3951$ vs. `0.8063`). In Suite S4b's circular lesion test ($R = 10$ zeroed at $t = 200$), `PI` heals the wound to **post-lesion MAE = `1.53`** versus **`5.82`** for `P-only`, `PD`, and `PID-clamped`—a **3.8× error reduction** with 100% recovery across all tested radii.
- **Why It Happens:** Inside a newly erased scar, cells suddenly see $N_t = 0$, creating a large positive error $e_t = T(c) > 0$. Integral memory $I_t$ accumulates inside the wound and pushes cells back above threshold $\theta = 0$, regenerating the local density dictated by $T(c)$ without any central blueprint.
- **Nearby Regimes & Sensitivity:** Setting $K_i = 0$ (`P-only` or `PD`) degrades self-healing dramatically (`postMAE = 5.82` in radial lesions), proving that integral memory is the engine of robust repair.

---

### P5: Non-Local Topologies & Signed Multi-Level Fields

- **What You See:** Two dramatic generalizations of the PID-CA lattice:
  - **Knight-move link table:** Connecting each cell only to its 8 chess-knight offsets (`(±1, ±2)`, `(±2, ±1)`) weaves crisp, non-local interleaved checkerboard sub-lattices that evolve independently on offset parities before colliding.
  - **Signed level field (`-6 … +6`):** Switching `Neighbour measure` to `Signed sum of neighbour states` with `target = 0` and `expression = levels` turns the binary grid into a smooth, 13-tone sculptural relief where purple/blue negative domains and teal/amber positive domains balance each other in zero-sum equilibrium.
- **Exact Parameter Recipe (`R5`):** Presets `Custom link table — knight moves` (`neighborhood = custom, radius = 2, neighborhoodMask = 0101010001000001000101010, target = 3`) and `Signed level field (−6 … +6)` (`neighborMetric = sum, target = 0, stateMin = -6, stateMax = 6, expression = levels, levelGain = 0.9`), `seed = 1234`.

  ```bash
  node ca/pid-ca/tools/cli.mjs run --preset "Custom link table — knight moves" --seed 1234 --steps 300
  ```

- **Quantitative Signature:** Knight moves stabilize at $\bar{\rho}_\infty = 0.4565, A_\infty = 0.7097, \varepsilon_\infty = 13.90$ (higher density than $3/8 = 0.375$ due to non-local parity coupling). Signed levels maintain symmetric zero-mean balance ($\bar{\rho}_\infty = 0.4950$ positive fraction) with broad multi-level activity ($A_\infty = 0.9889$; $\varepsilon_\infty = 2066.63$ reflects the wider signed-sum scale $[-48, +48]$).
- **Why It Happens:** The PID equation $e_t = T - N_t(c)$ is completely agnostic to *which* neighbors are wired into $N_t(c)$ and *how many* discrete levels $u_t$ maps onto. Changing the link mask changes the spatial Fourier modes that feedback amplifies; widening $[s_{\min}, s_{\max}]$ turns hard binary switching into quasi-continuous field dynamics.
- **Nearby Regimes & Sensitivity:** Try the `Custom link table — anisotropic cross` preset (only horizontal links enabled) to see how breaking rotational symmetry collapses 2D blobs into purely 1D horizontal bands.

---

### P6: Excitable Membrane & PID-Homeostat Accommodation

- **What You See:** In bioelectrical membrane mode, cells sit in deep navy (`CLOSED`), flash brilliant white when firing (`OPEN`), and trail crimson recovery wakes (`REFRACTORY`). In `pid-homeostat` mode with the `voltage` overlay enabled and `V_target = -52` (just above `V_threshold = -55`), noisy rest organizes within 50 steps into warm/cool adaptive voltage patches and vivid, self-sustaining multi-ring spiking clusters pulsing with a ~14-tick rhythm.
- **Exact Parameter Recipe (`R6`):** Start from preset `Membrane — PID homeostat (accommodation)` and set `boundary = toroidal`, `vTarget = -52`, `ki = 0.008`, `integralMin = -12`, `integralMax = 12`, `kCoupling = 0.05`, `kRelease = 0.65`, `resetPeriod = 12`, `membraneInit = noisy-rest`, `membraneJitter = 22`, `noiseAmplitude = 1.0`, `overlay = voltage`, `seed = 1234`.

  ```bash
  node ca/pid-ca/tools/cli.mjs run --preset "Membrane — PID homeostat" --boundary toroidal --v-target=-52 --ki 0.008 --integral-min=-12 --integral-max 12 --k-coupling 0.05 --k-release 0.65 --reset-period 12 --noise-amplitude 1.0 --seed 1234 --steps 200
  ```

- **Quantitative Signature:** Sustained excitable activity (`steadyActiveMean = 0.1336`, `steadyActivityMean = 0.2015`, `dominantPeriod = 14.43` ticks). In single-cell ramp testing (Suite S6b), `homeostat-PID` exhibits textbook **biological accommodation**: a fast 1-tick stimulus fires at threshold `15.00` (identical to passive `membrane-only`), whereas a slow 48-tick ramp requires **`4.28`** vs. **`1.30`** for passive `membrane-only`—a **3.3× rise in firing threshold**.
- **Why It Happens:** Replacing passive leak $k_{\text{leak}}(V_{\text{rest}} - V)$ with a PID controller gives the membrane **integral adaptation**: slow voltage drifts are steadily counteracted by $I_t$ before $V$ can reach $V_{\text{threshold}}$, while fast shocks slip past the slow integrator and trigger a spike. Once a spike fires, the `REFRACTORY` cooldown (`resetPeriod = 12`) enforces a rhythmic recovery period.
- **Nearby Regimes & Sensitivity:** Lower `resetPeriod` to `0` and shrink the hysteresis gap (`vClose = -55.5`, `kRelease = 0.06`, `minOpenTicks = 0` — preset `Membrane — chatter`) to observe the deliberate **chatter failure mode** where gates buzz uncontrollably at the threshold boundary.

---

### P7: Dither-CA Parallel Halftoning & the Synchronous Flicker Trap

- **What You See:** Load `Dither-CA — Game Boy sunrise (radial)`. Starting from four flat posterized green rings (`nearest` init), the 4-color palette rapidly breaks into fine stippled transitional halos and settles within ~100 steps into a crisp, motionless geometric dither approximating the smooth radial glow. Now drag `Update rate` from `0.7` up to `1.0` (fully synchronous): the calm halftoned image erupts into shimmering period-2 checkerboard flicker, and tonal fidelity visibly degrades.
- **Exact Parameter Recipe (`R7`):** Preset `Dither-CA — Game Boy sunrise (radial)` (`160×144, ditherPalette = #0f380f,#306230,#8bac0f,#9bbc0f, ditherMetric = perceptual, ditherHysteresis = 0.04, ditherUpdateRate = 0.7, seed = 1234`), contrasted with `ditherUpdateRate = 1.0`.

  ```bash
  node ca/pid-ca/tools/cli.mjs run --preset "Dither-CA — Game Boy sunrise" --seed 1234 --steps 150
  ```

- **Quantitative Signature:**
  - *Asynchronous (`rate = 0.7`):* settles completely ($A_\infty = 0.0006$), `PSNR = 13.98 dB`, **`SSIM = 0.935`** (on the 4-gray diagonal gradient in Suite S5, `rate = 0.7` hits `PSNR = 21.32 dB, SSIM = 0.916`; on 4-ink Risograph, Dither-CA beats Floyd–Steinberg on SSIM: `0.702` vs. `0.619`).
  - *Synchronous (`rate = 1.0`):* remains permanently restless ($A_\infty = 0.3899$, `dominantPeriod = 2`), dropping to `PSNR = 13.45 dB, SSIM = 0.876` (and collapsing to `PSNR = 8.9 dB, SSIM ≈ 0` on 4-gray gradients).
- **Why It Happens:** Each pixel tries to correct its neighborhood's color error. When 100% of pixels update simultaneously (`rate = 1.0`), a dark patch's neighbors all switch to bright at the exact same tick—overshooting the target and forcing everyone back to dark on the next tick. Updating only 70% of cells per tick breaks that symmetry, allowing neighboring pixels to negotiate a static spatial average.
- **Nearby Regimes & Sensitivity:** Raise `Temperature` slightly (`0.01–0.08`) to add simulated-annealing shimmer that escapes local grid artifacts; switch to `Dither-CA — PICO-8 rainbow, radius 2` to see 16 colors mixing over a 5×5 neighborhood.

---

## 3. Unified Picture: How the Regimes Connect

All seven phenomena are governed by one unifying tension: **local feedback regulation versus synchronous discrete-time overshoot**.

```mermaid
flowchart TD
  SYNC["Synchronous Binary Feedback\n(T = 4, Kd > 0)"] -->|"Amplifies e_t - e_(t-1)"| P2["P2: Period-2 Global Lock\n(A = 1.00, eps = 16.0)"]
  SYNC -->|"Set Kd = 0 (PI control)"| P1["P1: PI Damping Progression\nFrozen -> Complex -> Oscillatory"]
  P2 -->|"Shift T = 3.5 + raise Ki"| P3["P3: Integral Frustration Vortices\n(Blue/Amber I-Field Labyrinth)"]
  P1 -->|"Make T(c) spatial (radial/text)"| P4["P4: Morphogenesis & Self-Healing\n(3.8x better lesion repair with PI)"]
  P1 -->|"Custom link mask / Signed sum"| P5["P5: Knight Lattices & Signed Fields"]
  P3 -->|"Replace leak in excitable membrane"| P6["P6: Bioelectrical Homeostat\n(3.3x ramp accommodation)"]
  P2 -->|"3-ch RGB + async updateRate < 1"| P7["P7: Dither-CA Halftoning\n(SSIM = 0.935 vs. sync flicker)"]
```

### Three "Aha!" Takeaways

1. **Discrete synchrony flips control intuition.** Both the PID derivative lock (**P2**) and Dither-CA's synchronous flicker (**P7**) stem from the same root cause: simultaneous updates cause neighbors to over-correct in lockstep. Breaking synchrony—via $K_d = 0$, asymmetric targets, fixed boundaries, or asynchronous partial updates—unlocks rich spatial self-organization.
1. **Integral memory is the secret to resilience.** Without $I_t$, cells react only to the present moment; with $I_t$, they remember frustration (**P3**), heal physical wounds 3.8× better (**P4**), and adapt to slow voltage ramps like living neurons (**P6**).
1. **One local feedback loop spans four scientific worlds.** Control theory, morphogenesis, excitable bioelectricity, and digital halftoning all emerge from the exact same per-cell error-correction architecture.
