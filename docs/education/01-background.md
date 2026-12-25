# Background Knowledge: PID-Regulated Cellular Automaton

> **What this guide gives you:** The intuition, visual vocabulary, gentle mathematics, and control-panel reference needed to explore all four modes of the **PID-Regulated Cellular Automaton (`pid-ca`)** lab—without having to read the raw source code first. For the complete formal specification, see [algorithm-and-math.md](../algorithm-and-math.md).

---

## 1. Big Picture & Why It Matters

Classical cellular automata—like Conway's Game of Life—are **memoryless lookup tables**. Each cell counts its live neighbors and follows a fixed rule ("born on 3, survive on 2 or 3"). Because the rule is static and has no memory of the past, finding interesting rules usually means searching blindly through a giant discrete space of lookup tables.

**`pid-ca` replaces the lookup table with a feedback controller.** Every cell on a 2D grid runs its own tiny **PID (Proportional–Integral–Derivative) controller**—the exact same feedback mechanism used in thermostats, cruise control, and industrial robotics. Each cell looks at its neighborhood, measures how far its local activity is from a target setpoint $T$, remembers past errors, notices how fast the error is changing, and decides whether to turn on or off (or choose a color or state level).

Why is this surprising and worth exploring?

- **Local feedback creates global morphogenesis.** When thousands of tiny, independent controllers try to satisfy a local density target $T(c)$ at the same time, they interfere with one another—producing ripples, organic blobs, labyrinthine vortices, and self-healing textures that can even spell out text or grow into sculpted shapes.
- **Discrete time + binary switching flips textbook intuition.** In continuous engineering systems, adding derivative gain ($K_d$) damps oscillations. On a synchronous binary grid, however, positive $K_d$ can actually *amplify* period-2 global blinking—teaching a vivid, unforgettable lesson about discrete-time feedback and synchrony.
- **One architecture unifies four distinct domains.** Swapping the local measurement and expression rule turns the exact same grid engine into:
  1. **PID controller (`pid`)** — binary, ternary, probabilistic, or signed multi-level regulatory textures.
  1. **Bioelectrical membrane (`membrane-only`)** — an excitable-media sheet with voltage thresholds, hysteresis gates, and refractory recovery.
  1. **Membrane + PID homeostat (`pid-homeostat`)** — an excitable membrane whose passive leak is replaced by an adaptive PID controller, reproducing biological *accommodation* (adapting to slow stimuli while firing on fast ones).
  1. **Dither-CA (`dither`)** — a parallel halftoning engine where cell states are palette colors and each cell steers its neighborhood's average color toward a target gradient or image.

```mermaid
flowchart LR
  IN["Parameters & Seed\n(Kp, Ki, Kd, Target T, Topology)"] --> SENSE["1. Sense Neighborhood\nFrozen snapshot at step t"]
  SENSE --> ERR["2. Measure Error\ne_t = T - local measure"]
  ERR --> MEM["3. Update Internal Memory\nP_t, I_t (clamped), D_t -> u_t"]
  MEM --> EXPR["4. Express Discrete State\ns_(t+1) in palette / integer range"]
  EXPR --> COMMIT["5. Atomic Swap\nAll cells commit simultaneously"]
  COMMIT --> VIEW["Canvas + Overlays + Live Stats"]
  COMMIT -->|"next tick t+1"| SENSE
```

---

## 2. Prerequisites & Mental Models

You do not need a control-theory degree to enjoy this lab. Basic familiarity with averages, differences ($e_t - e_{t-1}$), and simple graphs is plenty. Four mental models make every behavior click immediately:

### Mental Model 1: The Three Knobs of a Thermostat (P, I, D)

Imagine trying to keep a room at a target temperature $T = 70^\circ\text{F}$ (or a cell trying to see $T = 4$ active neighbors out of 8):

- **Proportional ($P = K_p \cdot e_t$) — "Act on the error right now."** If you have too few active neighbors ($e_t > 0$), push harder to turn on. If you have too many ($e_t < 0$), push to turn off. Higher $K_p$ makes the cell more reactive.
- **Integral ($I_t = I_{t-1} + K_i \cdot e_t$) — "Remember stubborn frustration."** If a cell has been starved of neighbors for 20 steps in a row, its integral memory $I_t$ builds up—like a patient person getting steadily more insistent. This lets cells break out of deadlocks and heal holes, though unchecked buildup (**windup**) can cause big overshoots.
- **Derivative ($D_t = K_d \cdot (e_t - e_{t-1})$) — "React to how fast things just changed."** If the error suddenly plunged from $+4$ to $-4$, the derivative delivers a sharp kick in the same direction as the change. In continuous systems this acts like a shock absorber; on a synchronous binary grid, a large kick can slam cells back and forth every single tick!

### Mental Model 2: Synchronous "Photograph" Updates

Every cell on the grid updates **simultaneously** from a frozen snapshot of step $t$. Nobody sees what its neighbor is *about* to do on step $t+1$. This strict synchronicity is why global blinking (period-2 oscillation) can lock in: if everyone is off, everyone sees too few neighbors, so everyone turns on together; on the next tick everyone sees too many neighbors, so everyone turns off together. Breaking that lock—via asymmetric targets, boundary edges, integral memory, or asynchronous partial updates (`Update rate < 1` in Dither-CA)—is where rich spatial patterns are born.

### Mental Model 3: Excitable Media & Refractoriness

In the bioelectrical membrane modes, think of each cell as a spring-loaded domino with a voltage $V$:

- **Polarized (`CLOSED`)**: Resting quietly near $V_{\text{rest}}$.
- **Firing (`OPEN`)**: Once voltage crosses $V_{\text{threshold}}$, a gate flips open and pulls voltage strongly toward $V_{\text{release}}$.
- **Refractory (`REFRACTORY`)**: After the gate closes, the cell must rest for `resetPeriod` ticks before it can fire again. This cooldown prevents waves from immediately bouncing backward.

### Mental Model 4: Optical Mixing (Dither-CA)

If you only have black and white ink (`#000000`, `#ffffff`), how do you paint 50% gray? You alternate black and white pixels so the *neighborhood average* is 50% gray. In **Dither-CA**, every cell runs a 3-channel (Red, Green, Blue) PID controller whose goal is to make the average color of its local neighborhood match a target color $\mathbf{T}(c)$.

---

## 3. Visual Vocabulary: Reading the Screen

The app uses a full-viewport interactive **stage** (grid canvas plus a compact state/overlay color legend underneath), a floating **top HUD bar** (playback buttons on the left, live telemetry and the **`⚙ Settings`** button on the right), and a dockable, searchable **`⚙ Settings` popup** (`S` or `,`) organized into five tabs: **Simulation**, **Tools**, **Visuals**, **Embed**, and **About**.

### What the Canvas Colors Mean

| Mode | Default Cell Colors | Meaning |
| :--- | :--- | :--- |
| **PID (binary)** | Dark charcoal (`#10151c`) / Teal (`#4ec9b0`) | State `0` (inactive) / State `+1` (active) |
| **PID (3-state semantic)** | Charcoal (`0`) / Teal (`1`) / Amber (`2`) | Inactive / **Integral-dominant** (frustrated/memory-held) / **P- or D-dominant** (actively driving) |
| **PID (signed levels)** | Purple (`-min`) $\to$ Blue (`-1`) $\to$ Charcoal (`0`) $\to$ Teal (`+1`) $\to$ Amber (`+max`) | Negative and positive integer states interpolated smoothly around neutral `0` |
| **Bioelectrical Membrane** | Deep navy (`#121c34`) / Bright white (`#f4f8ff`) / Crimson (`#a83838`) | Polarized (`CLOSED`) / Firing (`OPEN`) / Refractory (`REFRACTORY`) |
| **Dither-CA** | User-configured palette swatches (2–32 colors) | Each cell displays its chosen palette color directly |

### Diagnostic Overlays (`Visuals → Display → Diagnostic overlay`)

You can blend a semi-transparent heatmap on top of the cells to inspect the hidden internal state (negative values glow **blue** `#4682ff`, zero is dark `#101218`, positive values glow **orange** `#ff7828`):

- **`Control output u_t`**: The raw continuous drive before discretization.
- **`Integral I_t (frustration)`**: Reveals persistent accumulated error—bright blue/orange patches show where cells are stuck unable to meet their target.
- **`Error e_t`**: Instantaneous mismatch $T - N_t(c)$ at each cell.
- **`Membrane potential V`**: Continuous voltage field centered around resting potential.
- **`Target field T(c) / colour target image`**: Shows the spatial setpoint or target picture the automaton is trying to match.

### Live HUD Telemetry Readouts

In the top-right HUD bar, the live telemetry adapts to the active mode:

- **PID mode**: `step`, `steps/s`, `active` (% of active cells), `mean |e|` (average absolute error per cell), `Σe²` (total squared error energy), `mean I` (average integral memory).
- **Membrane modes**: `step`, `steps/s`, `firing` (% `OPEN`), `refractory` (% `REFRACTORY`), `mean V`, plus `mean I` in `pid-homeostat`.
- **Dither-CA**: `step`, `steps/s`, `mean |e|`, `Σe²`, `mean I`, `global Δ` (Euclidean distance between whole-grid average color and target average color), plus `grid mean` and `target mean` color swatches.

### Visual Cues to Watch For

- **Global flashing / flickering**: Synchronous period-2 lock (`mean |e|` stays high and constant, e.g., `4.000` at $T=4$).
- **Frozen patchwork**: `active` and `mean |e|` stop changing within ~30 steps; cells have settled into a static local balance.
- **Labyrinthine stripes & boiling borders**: Healthy feedback competition—`mean |e|` drops well below the initial value while `active` stabilizes near $T / Z$ (for example, $3.5 / 8 \approx 43.8\%$).
- **Sharp text or radial silhouettes**: Spatial target tracking working—dense active regions match high-$T$ glyphs or cores while low-$T$ backgrounds stay sparse.

---

## 4. How It Works Under the Hood (Gentle Math)

All four modes run inside a single synchronous step loop in `Simulation.step()` (`js/simulation.js`).

### 4.1 Core PID-CA (`mode: 'pid'`)

Each cell $c = (x, y)$ on a $W \times H$ grid holds three numbers: its visible integer state $s_t(c) \in [s_{\min}, s_{\max}]$, its previous error $e_{t-1}(c)$, and its integral memory $I_{t-1}(c)$.

1. **Measure the neighborhood** from the frozen step-$t$ snapshot:

$$
N_t(c) = \begin{cases}
\displaystyle\sum_{n \in \mathcal{N}(c)} \mathbf{1}_A\big(s_t(n)\big) & (\texttt{count mode: active neighbors}), \\[8pt]
\displaystyle\sum_{n \in \mathcal{N}(c)} s_t(n) & (\texttt{sum mode: signed neighbor sum}).
\end{cases}
$$

   For a standard radius-1 Moore neighborhood, $|\mathcal{N}(c)| = 8$; for von Neumann radius 1, it is $4$; for a custom link table, it is the number of enabled bits in the $(2r+1)\times(2r+1)$ mask.

1. **Compute the PID control signal** (`pidStep` in `js/controller.js`):

$$
\begin{aligned}
e_t(c) &= T_t(c) - N_t(c), \\
P_t(c) &= K_p \, e_t(c), \\
I_t(c) &= \operatorname{clip}\!\big(I_{t-1}(c) + K_i \, e_t(c),\; I_{\min},\; I_{\max}\big), \\
D_t(c) &= K_d \, \big(e_t(c) - e_{t-1}(c)\big), \\
u_t(c) &= P_t(c) + I_t(c) + D_t(c).
\end{aligned}
$$

   *(Notice that $K_i$ is multiplied inside the accumulator update, so changing $K_i$ live only changes future increments without rescaling already-stored memory.)*

1. **Express the next discrete state** (`expressState` in `js/stateExpression.js`):
   - **Binary threshold (`threshold`)**: $s_{t+1} = 1$ if $u_t > \theta$, else $0$.
   - **Ternary quantisation (`quantize`)**: $0$ if $u_t < a$, $1$ if $a \le u_t < b$, $2$ if $u_t \ge b$.
   - **Ternary semantic (`semantic`)**: $0$ if $u_t \le \theta$; otherwise $1$ if $|I_t| \ge \max(|P_t|, |D_t|)$, else $2$.
   - **Probabilistic (`probabilistic`)**: flips on with logistic probability $p = \big(1 + e^{-\beta(u_t - \theta)}\big)^{-1}$ using the seeded PRNG.
   - **Signed saturating (`signed`)**: $s_{\max}$ if $u_t > |\theta|$, $s_{\min}$ if $u_t < -|\theta|$, else $0$.
   - **Signed levels (`levels`)**: $\operatorname{clip}\!\big(\operatorname{round}(\gamma (u_t - \theta)),\; s_{\min},\; s_{\max}\big)$.

### 4.2 Bioelectrical Membrane & PID Homeostat

In `membrane-only` and `pid-homeostat`, each cell integrates a continuous voltage $V_t(c)$ (`membraneStep` in `js/membrane.js`):

$$
\Delta V_t(c) = L_t(c) + k_{\text{coup}} \sum_{n \in \mathcal{N}(c)} \big(V_t(n) - V_t(c)\big) + \mathbf{1}[g_t = \texttt{OPEN}]\, k_{\text{rel}}\big(V_{\text{rel}} - V_t(c)\big) + S_t(c) + \eta_t(c),
$$

where $L_t(c) = k_{\text{leak}}(V_{\text{rest}} - V_t(c))$ in `membrane-only`, or $L_t(c) = u_t(c)$ from a per-cell PID tracking $e_t = V_{\text{target}} - V_t(c)$ in `pid-homeostat`. After clamping $V_{t+1}$ to $[V_{\min}, V_{\max}]$, the gate state machine (`CLOSED` $\to$ `OPEN` $\to$ `REFRACTORY` $\to$ `CLOSED`) advances against the **new** voltage $V_{t+1}$, creating a 1-tick conduction delay.

### 4.3 Dither-CA (`mode: 'dither'`)

Each cell runs three parallel PID controllers—one each for Red, Green, and Blue—comparing its neighborhood's mean color $\bar{\mathbf{c}}_t(c)$ against the local target color $\mathbf{T}(c) \in [0, 1]^3$. The cell computes a desired color $\mathbf{w}_t(c) = \mathbf{T}(c) + \mathbf{u}_t(c)$ and picks the palette color $\mathbf{p}_k$ minimizing the hysteresis-adjusted distance:

$$
d_k = \max\!\left(0,\; \sqrt{\sum_{j \in \{R,G,B\}} w_j \big(p_{k,j} - w_{t,j}(c)\big)^2} - h \cdot \mathbf{1}[k = s_t(c)]\right).
$$

When `Temperature` $\tau > 0$, the cell samples stochastically with probability $\propto \exp(-(d_k - d_{\min})/\tau)$; when `Update rate` $p_{\text{upd}} < 1$, only a random fraction $p_{\text{upd}}$ of cells update their expressed state each tick (while PID memory still updates every tick), preventing synchronous flicker.

### 4.4 Boundaries, Seeding & Determinism

- **Boundary conditions:** `toroidal` (wraps around edges), `fixed` (missing neighbors outside the border act as inactive `0` in PID, zero-flux in membrane, or excluded from the average in Dither-CA), and `reflective` (mirrors across the border).
- **Determinism:** Every random draw—initial state, probabilistic expression, Dither-CA update mask, and membrane noise—uses a seeded **Mulberry32** PRNG (`createRng(cfg.seed)` in `js/grid.js`). Same configuration + same seed = bit-identical run every time.
- **Initial derivative seeding:** On reset, `prevError` is initialized to $e_0(c)$ so the very first step has $D_0(c) = 0$ (preventing a spurious startup spike).

### 4.5 Concept-to-Code Map

| Concept / Equation | Source File | Symbol / Function |
| :--- | :--- | :--- |
| Parameter schema, bounds & defaults | `js/config.js` | `SCHEMA`, `validateConfig()`, `targetAt()` |
| Lattice buffers, neighborhoods, Mulberry32 PRNG | `js/grid.js` | `Grid`, `neighborOffsets()`, `createRng()` |
| Per-cell PID recurrence & anti-windup clamp | `js/controller.js` | `pidStep()`, `clampIntegral()` |
| Discretization / state expression strategies | `js/stateExpression.js` | `STRATEGIES`, `expressState()`, `expressBioelectrical()` |
| Bioelectrical membrane voltage & gate machine | `js/membrane.js` | `membraneStep()`, `comparatorTrips()`, `closeCondition()` |
| Dither-CA color weights, gradients & k-means | `js/dither.js` | `COLOR_WEIGHTS`, `fillGradientField()`, `quantizePalette()` |
| Synchronous step loop & observables | `js/simulation.js` | `Simulation.step()`, `_stepPid()`, `_stepDither()`, `_stepMembrane()` |
| Canvas rendering & diagnostic heat overlays | `js/renderer.js` | `Renderer.draw()` |
| Schema-driven UI panel, toolbar & painting | `js/ui.js` | `UI`, `_buildToolbar()`, `_buildStatus()` |

### 4.6 Code vs. Prose Discrepancies (Important Caveats)

Inspecting the actual code reveals four subtle differences from early design notes (`idea.md`, `bioelectrical.md`, `presets.md`):

1. **Early design specs (`idea.md`, `bioelectrical.md`) predate the unified four-mode engine.** The live app has grown far beyond the original `idea.md` PID core: it also includes signed state ranges (`stateMin < 0`), custom binary link tables (`neighborhoodMask`), painted and auto-fitted text target fields, both bioelectrical membrane modes, and Dither-CA. (The refreshed [README.md](../../README.md) and [algorithm-and-math.md](../algorithm-and-math.md) reflect all four modes.)
1. **Positive $K_d$ amplifies synchronous blinking in binary `threshold` mode.** Early prose (`idea.md`, `presets.md`) frames high $K_d$ as smoothly damping oscillations ("critically-damped blobs", "over-damped glassy creep"). Empirically (confirmed in [02-cli-and-discovery.md](./02-cli-and-discovery.md)), on a synchronous binary threshold grid with $T = 4$, positive $K_d \ge 0.25$ actually *reinforces* period-2 global flashing because a sign-flipping error jump ($+4 \to -4$) produces a huge derivative kick ($e_t - e_{t-1} = -8$). True frozen $\to$ complex $\to$ oscillatory damping progression appears cleanly along **$K_d = 0$** (PI control) or when asymmetric targets ($T = 3.5$) and strong integral gain ($K_i \ge 0.12$) break the period-2 lock.
1. **Passive `seeded-spike` waves do not self-propagate in `membrane.js`.** In `js/membrane.js:86`, an `OPEN` gate pulls voltage *downward* toward $V_{\text{rel}} = -90$ without an initial inward depolarizing spike phase. As a result, a passive resting sheet (`vRest = -70 < vThreshold = -55`) cannot sustain a self-propagating wave from a single seeded spike alone; sustained excitable wave patterns require `vRest` (or `vTarget`) near/above threshold, continuous noise, or a clamped pacemaker.
1. **Synchronous Dither-CA (`Update rate = 1`) flickers violently.** Setting `Update rate` below `1` (e.g., `0.5–0.7`) is essential for smooth halftoning; at `1.0`, neighboring pixels overshoot each other in lockstep.

---

## 5. Control Panel Decoded (`⚙ Settings` Popup)

Open **`⚙ Settings`** (`S` or `,`; click `◧` to dock it to the right side or use `Filter settings…` to jump straight to any parameter). Every control below is generated directly from `SCHEMA` in `js/config.js` and grouped into collapsible sections inside the **Simulation**, **Tools**, **Visuals**, and **Embed** tabs.

### Simulation → Model & Grid Topology

| UI Label | Code Name | Default & Range | What Turning It Up / Down Does |
| :--- | :--- | :--- | :--- |
| **Domain / mechanism** | `mode` | `pid` (`pid`, `membrane-only`, `pid-homeostat`, `dither`) | Switches the governing physics (resets the grid). |
| **Grid width / Grid height** | `gridWidth`, `gridHeight` | `120 × 80` (`8–400`) | Lattice resolution; larger grids show richer macro-patterns at lower FPS. |
| **Boundary condition** | `boundary` | `toroidal` (`toroidal`, `fixed`, `reflective`) | `fixed` creates a dead border that breaks global symmetry and seeds defects. |
| **Neighbourhood** | `neighborhood` | `moore` (`moore`, `vonNeumann`, `custom`) | Chooses 8-neighbor box, 4-neighbor diamond, or an editable binary link grid. |
| **Neighbourhood radius** | `radius` | `1` (`1–6`) | Wider radius smooths patterns and scales the maximum neighbor count $Z$. |
| **Neighbour measure** | `neighborMetric` | `count` (`count`, `sum`) | Counts active neighbors (`count`) or sums signed integer states (`sum`). |
| **"Active" predicate** | `activePredicate` | `gt0` (`gt0`, `nonzero`, `ge2`, `lt0`, `eqMax`, `eqMin`) | Defines which states count as active in `count` mode. |

### Simulation → Target & PID Gains

| UI Label | Code Name | Default & Range | What Turning It Up / Down Does |
| :--- | :--- | :--- | :--- |
| **Target mode** | `targetMode` | `constant` (`constant`, `gradientX`, `radial`, `oscillating`, `painted`, `text`) | Chooses whether $T$ is uniform, spatially sculpted, time-breathing, painted, or text-rasterized. |
| **Target T (active neighbours)** | `target` | `4` (`0–24`, step `0.05`) | Desired neighbor count. Fractional values like `3.5` create healthy frustration and prevent static lock. |
| **Target amplitude / period** | `targetAmplitude`, `targetPeriod` | `2` (`-8..8`) / `160` (`2..2000`) | Strength of spatial/temporal variation and oscillation period in steps. |
| **Kp (proportional)** | `kp` | `1` (`-4..4`, step `0.01`) | Immediate reaction strength. Higher $K_p$ drives faster switching and waves; low $K_p$ freezes textures. |
| **Ki (integral)** | `ki` | `0.02` (`-1..1`, step `0.002`) | Memory buildup rate. Higher $K_i$ breaks deadlocks, drives vortices, and speeds up self-healing. |
| **Kd (derivative)** | `kd` | `0.4` (`-4..4`, step `0.01`) | Sensitivity to error *change*. At `0` gives clean PI textures; positive values strongly amplify binary period-2 flipping. |
| **Clamp integral (anti-windup)** | `integralClamp` | `true` (`bool`) | Caps $I_t$ to `[Integral min, Integral max]` (default `-8..8`). Unclamping lets memory overcome strong $K_d$ locks. |

### Simulation → State Expression & Initialisation

| UI Label | Code Name | Default & Range | What Turning It Up / Down Does |
| :--- | :--- | :--- | :--- |
| **State min / State max** | `stateMin`, `stateMax` | `0`, `1` (`-16..0`, `1..16`) | Expressed integer range; negative `stateMin` enables bipolar/signed domains. |
| **Expression function** | `expression` | `threshold` (6 strategies) | Maps continuous $u_t$ to discrete state (binary, ternary, semantic, probabilistic, signed, or multi-level). |
| **Threshold θ** | `theta` | `0` (`-10..10`) | Switching threshold (or dead-zone half-width in `signed` mode). |
| **Initial condition / density / RNG seed** | `initialCondition`, `initialDensity`, `seed` | `random`, `0.35`, `1234` | Starting pattern, initial fill fraction, and deterministic seed (`0–999999`). |

### Simulation → Bioelectrical Membrane & Dither-CA Highlights

| UI Label | Code Name | Default & Range | What Turning It Up / Down Does |
| :--- | :--- | :--- | :--- |
| **V_rest / V_threshold / V_close / V_release** | `vRest`, `vThreshold`, `vClose`, `vRelease` | `-70`, `-55`, `-60`, `-90` | Voltage landmarks controlling rest, firing trigger, hysteresis closing, and open-gate target. |
| **k_leak / k_coupling / k_release** | `kLeak`, `kCoupling`, `kRelease` | `0.05`, `0.08`, `0.6` | Relaxation to rest, gap-junction diffusion speed (keep $k_{\text{coup}}\cdot Z \le 1$), and open-gate drive. |
| **minOpenTicks / resetPeriod** | `minOpenTicks`, `resetPeriod` | `1` (`0..60`), `6` (`0..200`) | Pulse width while `OPEN` and refractory cooldown ticks (`0` allows immediate re-firing/chatter). |
| **V_target (homeostat setpoint)** | `vTarget` | `-70` (`-120..40`) | Voltage setpoint regulated by the PID controller in `pid-homeostat` mode. |
| **Palette (expressible states)** | `ditherPalette` | `#000000,#ffffff` (2–32 colors) | Available ink colors in Dither-CA. |
| **Hysteresis / Temperature / Update rate** | `ditherHysteresis`, `ditherTemperature`, `ditherUpdateRate` | `0.03`, `0`, `1` | Stability bonus for keeping current color, softmin annealing noise, and asynchronous update fraction (`< 1` eliminates flicker). |

---

## 6. Further Reading & Accessible Resources

For definitions of dynamical-systems, control-theory, and cellular-automata terms used throughout this guide, browse the [Mathematical Glossary](../../../../glossary/index.html).

1. **Karl J. Åström & Richard M. Murray, *Feedback Systems: An Introduction for Scientists and Engineers*** — [http://fbsbook.org](http://fbsbook.org)
   Open-access classic textbook; Chapter 11 gives an intuitive, crystal-clear introduction to PID control, integral windup, and derivative action.
1. **Daniel Shiffman, *The Nature of Code*, Chapter 7: Cellular Automata** — [https://natureofcode.com/cellular-automata/](https://natureofcode.com/cellular-automata/)
   Friendly, interactive visual introduction to 1D and 2D cellular automata, neighborhoods, and synchronous grid updates.
1. **Alexander Mordvintsev, Ettore Randazzo, Eyvind Niklasson & Michael Levin, "Growing Neural Cellular Automata" (*Distill*, 2020)** — [https://distill.pub/2020/growing-ca/](https://distill.pub/2020/growing-ca/)
   Interactive essay exploring how local cellular rules with internal state achieve programmable morphogenesis and self-healing after damage.
1. **J. M. Greenberg & S. P. Hastings, "Spatial Patterns for Discrete Models of Diffusion in Excitable Media" (*SIAM J. Appl. Math.*, 1978)** — [https://epubs.siam.org/doi/10.1137/0134040](https://epubs.siam.org/doi/10.1137/0134040)
   The foundational discrete excitable-media automaton (`resting` $\to$ `excited` $\to$ `refractory`) behind wave propagation and spiral reentry.
1. **Eugene M. Izhikevich & Richard FitzHugh, "FitzHugh–Nagumo model" (*Scholarpedia*)** — [https://www.scholarpedia.org/article/FitzHugh-Nagumo_model](https://www.scholarpedia.org/article/FitzHugh-Nagumo_model)
   Accessible overview of voltage-threshold excitability, refractory recovery, and biological accommodation in nerve membranes.
1. **Robert W. Floyd & Louis Steinberg, "An Adaptive Algorithm for Spatial Greyscale" (*Proc. SID*, 1976) — Overview & Pseudocode** — [https://en.wikipedia.org/wiki/Floyd%E2%80%93Steinberg_dithering](https://en.wikipedia.org/wiki/Floyd%E2%80%93Steinberg_dithering)
   Explains classical serial error-diffusion halftoning, the baseline that parallel, local-feedback Dither-CA is designed to contrast with.
