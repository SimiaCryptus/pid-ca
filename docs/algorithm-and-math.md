# Algorithm and Mathematical Formulation: PID-Regulated Cellular Automaton

This document provides a formal, code-grounded mathematical and algorithmic specification of the **PID-Regulated Cellular Automaton (`pid-ca`)** lab, covering all four implemented dynamical modes in `ca/pid-ca/js/`:

1. **Core PID-CA (`mode: 'pid'`)** — discrete-time, discrete-state lattice where each cell runs an independent scalar PID controller regulating its local neighborhood activity toward a scalar or spatiotemporal target field $T(c, t)$.
1. **Bioelectrical Membrane (`mode: 'membrane-only'`)** — excitable-media cellular automaton with continuous membrane potential $V_t(c)$, discrete gap-junction diffusion, and a three-state voltage-gated channel state machine (`CLOSED`, `OPEN`, `REFRACTORY`).
1. **Membrane + PID Homeostat (`mode: 'pid-homeostat'`)** — hybrid coupling in which the per-cell PID controller replaces the fixed membrane leak term to regulate $V_t(c)$ toward a setpoint $V_{\text{target}}$.
1. **Dither-CA (`mode: 'dither'`)** — three-channel RGB vector PID controller where discrete cell states index a finite color palette and each cell regulates its neighborhood mean color toward a target color field $\mathbf{T}(c) \in [0, 1]^3$.

All equations, defaults, ranges, and execution orders are grounded directly in the source files under `ca/pid-ca/js/`.

---

## 1. Overview & Problem Statement

Classical cellular automata (CAs) map a cell's current neighborhood configuration to its next discrete state via a static, memoryless lookup table. In contrast, `pid-ca` formulates the local transition rule as a **closed-loop feedback controller** (or excitable membrane) carrying per-cell internal continuous memory alongside the expressed discrete state.

At each discrete timestep $t \in \mathbb{N}_0$, every cell $c = (x, y)$ on a 2D lattice $\Lambda = \{0, \dots, W-1\} \times \{0, \dots, H-1\}$:

1. **Senses** a local neighborhood aggregate from a frozen snapshot of the lattice at time $t$ (preserving locality: cells read only neighbor expressed states $s_t$ or potentials $V_t$, never neighbor controller internals or gate states).
1. **Computes** a continuous internal update (PID control signal $u_t(c)$, membrane voltage integration $V_{t+1}(c)$, or 3-channel RGB control vector $\mathbf{u}_t(c)$) and updates its internal memory buffers.
1. **Expresses** a discrete state $s_{t+1}(c)$ via a pluggable discretization / gating strategy.
1. **Commits** all next-state buffers atomically (`Grid.commit()`), enforcing synchronous global update semantics.

```mermaid
flowchart LR
  CFG["Config (js/config.js)\nSchema + Validation"] --> SIM["Simulation (js/simulation.js)\nSynchronous Step Loop"]
  GRID["Grid Buffers (js/grid.js)\ns_t, e_(t-1), I_(t-1), V_t, gate_t"] <--> SIM
  SIM -->|"mode: pid"| PID["pidStep (js/controller.js)"]
  PID --> EXPR["expressState (js/stateExpression.js)"]
  SIM -->|"mode: membrane-only\nor pid-homeostat"| MEM["membraneStep (js/membrane.js)\n(+ optional pidStep homeostat)"]
  MEM --> BIO["expressBioelectrical (js/stateExpression.js)"]
  SIM -->|"mode: dither"| DITH["3-ch RGB PID + Softmin/Nearest\n(js/simulation.js + js/dither.js)"]
  EXPR --> COMMIT["Grid.commit() + _measure()"]
  BIO --> COMMIT
  DITH --> COMMIT
  COMMIT --> REND["Renderer (js/renderer.js)\nCanvas 2D + Overlays"]
  COMMIT --> STATS["Observables (this.stats)\nactiveFraction, energy, meanV, ..."]
```

---

## 2. Notation & Parameter Reference

All parameters are declared in `SCHEMA` (`js/config.js:115-1237`) and validated by `validateConfig()` (`js/config.js:1367-1520`).

### 2.1 Grid, Topology & Domain Parameters

| Symbol             | Code Identifier           | Source Location        | Domain / Type                                            | Default                     | UI Bounds            | Interpretation                                                    |
| :----------------- | :------------------------ | :--------------------- | :------------------------------------------------------- | :-------------------------- | :------------------- | :---------------------------------------------------------------- |
| $\text{mode}$      | `mode`                    | `js/config.js:117`     | Enum (`pid`, `membrane-only`, `pid-homeostat`, `dither`) | `'pid'`                     | 4 options            | Active dynamical mechanism (structural)                           |
| $W, H$             | `gridWidth`, `gridHeight` | `js/config.js:134,144` | $\mathbb{Z}^+$                                           | `120`, `80`                 | `[8, 400]`           | Lattice dimensions ($N = W \cdot H$ cells; structural)            |
| $\partial \Lambda$ | `boundary`                | `js/config.js:154`     | Enum (`toroidal`, `fixed`, `reflective`)                 | `'toroidal'`                | 3 options            | Spatial boundary condition                                        |
| $\mathcal{N}$      | `neighborhood`            | `js/config.js:166`     | Enum (`moore`, `vonNeumann`, `custom`)                   | `'moore'`                   | 3 options            | Neighborhood geometry                                             |
| $r$                | `radius`                  | `js/config.js:178`     | $\mathbb{Z}^+$                                           | `1`                         | `[1, 6]`             | Neighborhood radius ($L_\infty$ for Moore, $L_1$ for von Neumann) |
| $M$                | `neighborhoodMask`        | `js/config.js:187`     | Binary string of length $(2r+1)^2$                       | `''` (all 1s except center) | Interactive bit grid | Custom binary link table (`js/grid.js:91`)                        |
| $\mu$              | `neighborMetric`          | `js/config.js:195`     | Enum (`count`, `sum`)                                    | `'count'`                   | 2 options            | Neighbor aggregation mode (`pid` mode only)                       |
| $\mathbf{1}_A$     | `activePredicate`         | `js/config.js:208`     | Enum (`gt0`, `nonzero`, `ge2`, `lt0`, `eqMax`, `eqMin`)  | `'gt0'`                     | 6 options            | Predicate defining an active neighbor when $\mu = \text{count}$   |
| $Z$                | `this.maxNeighbors`       | `js/simulation.js:145` | $\mathbb{Z}_{\ge 0}$                                     | $8$                         | Derived              | Neighborhood coordination number $\lvert \mathcal{N}(c) \rvert$   |

### 2.2 Target Field Parameters (`mode: 'pid'`)

| Symbol           | Code Identifier   | Source Location    | Domain / Type                                                              | Default      | UI Bounds   | Interpretation                                                    |
| :--------------- | :---------------- | :----------------- | :------------------------------------------------------------------------- | :----------- | :---------- | :---------------------------------------------------------------- |
| —                | `targetMode`      | `js/config.js:227` | Enum (`constant`, `gradientX`, `radial`, `oscillating`, `painted`, `text`) | `'constant'` | 6 options   | Target field generator $T(c, t)$                                  |
| $T_0$            | `target`          | `js/config.js:243` | $\mathbb{R}$                                                               | `4`          | `[0, 24]`   | Base scalar target (and background value for painted/text fields) |
| $A_T$            | `targetAmplitude` | `js/config.js:253` | $\mathbb{R}$                                                               | `2`          | `[-8, 8]`   | Spatial/temporal modulation amplitude                             |
| $P_T$            | `targetPeriod`    | `js/config.js:266` | $\mathbb{Z}^+$                                                             | `160`        | `[2, 2000]` | Temporal oscillation period (steps)                               |
| $T_{\text{ink}}$ | `textFieldValue`  | `js/config.js:297` | $\mathbb{R}$                                                               | `6`          | `[-24, 24]` | Target value written inside rasterized text glyphs                |
| —                | `textFieldFit`    | `js/config.js:286` | $\mathbb{R}^+$ (%)                                                         | `80`         | `[5, 100]`  | Max fraction of grid width/height occupied by auto-fitted text    |

### 2.3 PID Controller & State Expression Parameters

| Symbol                 | Code Identifier              | Source Location        | Domain / Type                                                                   | Default       | UI Bounds             | Interpretation                                                                        |
| :--------------------- | :--------------------------- | :--------------------- | :------------------------------------------------------------------------------ | :------------ | :-------------------- | :------------------------------------------------------------------------------------ |
| $K_p$                  | `kp`                         | `js/config.js:373`     | $\mathbb{R}$                                                                    | `1`           | `[-4, 4]`             | Proportional gain                                                                     |
| $K_i$                  | `ki`                         | `js/config.js:382`     | $\mathbb{R}$                                                                    | `0.02`        | `[-1, 1]`             | Integral gain                                                                         |
| $K_d$                  | `kd`                         | `js/config.js:391`     | $\mathbb{R}$                                                                    | `0.4`         | `[-4, 4]`             | Derivative gain                                                                       |
| —                      | `integralClamp`              | `js/config.js:400`     | Boolean                                                                         | `true`        | `true`/`false`        | Enable anti-windup clamping on $I_t$                                                  |
| $I_{\min}, I_{\max}$   | `integralMin`, `integralMax` | `js/config.js:406,416` | $\mathbb{R}$, $I_{\min} < I_{\max}$                                             | `-8`, `8`     | `[-50, 0]`, `[0, 50]` | Lower and upper integral accumulator bounds                                           |
| $s_{\min}, s_{\max}$   | `stateMin`, `stateMax`       | `js/config.js:428,438` | $\mathbb{Z}$, $s_{\min} \le 0 < s_{\max}$                                       | `0`, `1`      | `[-16, 0]`, `[1, 16]` | Expressed integer state interval $[s_{\min}, s_{\max}]$                               |
| $f$                    | `expression`                 | `js/config.js:447`     | Enum (`threshold`, `quantize`, `semantic`, `probabilistic`, `signed`, `levels`) | `'threshold'` | 6 options             | Discretization strategy $u_t \mapsto s_{t+1}$                                         |
| $\theta$               | `theta`                      | `js/config.js:462`     | $\mathbb{R}$                                                                    | `0`           | `[-10, 10]`           | Threshold / dead-zone / offset parameter                                              |
| $a, b$                 | `bandA`, `bandB`             | `js/config.js:472,482` | $\mathbb{R}$, $a < b$                                                           | `-0.5`, `0.5` | `[-10, 10]`           | Ternary quantization band edges                                                       |
| $\beta$                | `sigmoidScale`               | `js/config.js:493`     | $\mathbb{R}^+$                                                                  | `1`           | `[0.1, 10]`           | Logistic steepness for probabilistic expression                                       |
| $\gamma$               | `levelGain`                  | `js/config.js:503`     | $\mathbb{R}^+$                                                                  | `1`           | `[0.05, 8]`           | Linear quantization gain for `levels` expression                                      |
| $\rho_0$               | `initialDensity`             | `js/config.js:531`     | $[0, 1]$                                                                        | `0.35`        | `[0, 1]`              | Initial non-zero cell probability (`random` / `center`)                               |
| $\text{seed}$          | `seed`                       | `js/config.js:542`     | $\mathbb{Z}_{\ge 0}$                                                            | `1234`        | `[0, 999999]`         | Deterministic Mulberry32 PRNG seed                                                    |
| $\sigma_{\text{init}}$ | `perturbSigma`               | `js/config.js:562`     | $\mathbb{R}_{\ge 0}$                                                            | `0.1`         | `[0, 5]`              | Std. dev. of initial controller-memory Gaussian noise when `perturbInit === 'normal'` |

### 2.4 Bioelectrical Membrane Parameters (`mode: 'membrane-only' | 'pid-homeostat'`)

| Symbol               | Code Identifier  | Source Location        | Domain / Type                            | Default          | UI Bounds                 | Interpretation                                             |
| :------------------- | :--------------- | :--------------------- | :--------------------------------------- | :--------------- | :------------------------ | :--------------------------------------------------------- |
| $V_{\text{rest}}$    | `vRest`          | `js/config.js:587`     | $\mathbb{R}$ (mV-like)                   | `-70`            | `[-100, 20]`              | Resting potential / leak target                            |
| $V_{\text{th}}$      | `vThreshold`     | `js/config.js:597`     | $\mathbb{R}$                             | `-55`            | `[-100, 40]`              | Gate trigger threshold                                     |
| $V_{\text{close}}$   | `vClose`         | `js/config.js:607`     | $\mathbb{R}$                             | `-60`            | `[-120, 40]`              | Hysteresis close threshold                                 |
| $V_{\text{rel}}$     | `vRelease`       | `js/config.js:618`     | $\mathbb{R}$                             | `-90`            | `[-150, 40]`              | Open-gate reversal/release target                          |
| $V_{\min}, V_{\max}$ | `vMin`, `vMax`   | `js/config.js:628,638` | $\mathbb{R}$                             | `-100`, `40`     | `[-200, 0]`, `[-40, 120]` | Hard clamp bounds on $V_t(c)$                              |
| $k_{\text{leak}}$    | `kLeak`          | `js/config.js:648`     | $[0, 1]$                                 | `0.05`           | `[0, 1]`                  | Per-tick relaxation rate toward $V_{\text{rest}}$          |
| $k_{\text{coup}}$    | `kCoupling`      | `js/config.js:659`     | $[0, 1/Z]$                               | `0.08`           | `[0, 1]`                  | Per-neighbor gap-junction diffusion coefficient            |
| $k_{\text{rel}}$     | `kRelease`       | `js/config.js:670`     | $[0, 1]$                                 | `0.6`            | `[0, 1]`                  | Per-tick release rate toward $V_{\text{rel}}$ while `OPEN` |
| —                    | `polarity`       | `js/config.js:681`     | Enum (`depolarizing`, `hyperpolarizing`) | `'depolarizing'` | 2 options                 | Comparator sign convention                                 |
| —                    | `closeMode`      | `js/config.js:693`     | Enum (`hysteresis`, `timed`)             | `'hysteresis'`   | 2 options                 | Gate closing criterion                                     |
| $\tau_{\text{open}}$ | `minOpenTicks`   | `js/config.js:702`     | $\mathbb{Z}_{\ge 0}$                     | `1`              | `[0, 60]`                 | Minimum open duration (ticks)                              |
| $\tau_{\text{ref}}$  | `resetPeriod`    | `js/config.js:712`     | $\mathbb{Z}_{\ge 0}$                     | `6`              | `[0, 200]`                | Refractory duration (ticks); `0` disables refractoriness   |
| $V_{\text{target}}$  | `vTarget`        | `js/config.js:723`     | $\mathbb{R}$                             | `-70`            | `[-120, 40]`              | PID homeostat setpoint (`pid-homeostat` mode)              |
| $\sigma_V$           | `noiseAmplitude` | `js/config.js:734`     | $\mathbb{R}_{\ge 0}$                     | `0`              | `[0, 5]`                  | Per-tick Gaussian noise amplitude added to $\Delta V$      |

### 2.5 Dither-CA Parameters (`mode: 'dither'`)

| Symbol           | Code Identifier     | Source Location    | Domain / Type                      | Default           | UI Bounds      | Interpretation                                                               |
| :--------------- | :------------------ | :----------------- | :--------------------------------- | :---------------- | :------------- | :--------------------------------------------------------------------------- |
| $\mathcal{P}$    | `ditherPalette`     | `js/config.js:830` | List of $K \in [2, 32]$ hex colors | `#000000,#ffffff` | 2–32 swatches  | Expressible palette colors $\mathbf{p}_k \in [0, 1]^3$                       |
| $\mathbf{w}$     | `ditherMetric`      | `js/config.js:840` | Enum (`rgb`, `perceptual`)         | `'rgb'`           | 2 options      | Distance weights: $(1,1,1)$ vs. $(0.897, 1.761, 0.342)$ (`js/dither.js:118`) |
| —                | `ditherIncludeSelf` | `js/config.js:848` | Boolean                            | `true`            | `true`/`false` | Include cell $c$'s own color in its neighborhood mean                        |
| $h$              | `ditherHysteresis`  | `js/config.js:855` | $[0, 0.5]$                         | `0.03`            | `[0, 0.5]`     | Distance bonus subtracted for staying in current state $s_t(c)$              |
| $\tau$           | `ditherTemperature` | `js/config.js:865` | $[0, 0.5]$                         | `0`               | `[0, 0.5]`     | Softmin sampling temperature (`0` = deterministic argmin)                    |
| $p_{\text{upd}}$ | `ditherUpdateRate`  | `js/config.js:875` | $[0.01, 1]$                        | `1`               | `[0.01, 1]`    | Per-cell state-update probability per tick                                   |

---

## 3. Mathematical Formulation

### 3.1 Lattice, Neighborhoods & Boundary Conditions

Let $\Lambda = \{0, \dots, W-1\} \times \{0, \dots, H-1\}$ be a finite 2D grid with $N = W \cdot H$ cells. For a radius $r \in \{1, \dots, 6\}$, the offset set $\Delta \subset \{-r, \dots, r\}^2 \setminus \{(0, 0)\}$ is generated by `neighborOffsets()` (`js/grid.js:131-153`):

- **Moore:** $\Delta = \{(\delta x, \delta y) \neq (0, 0) : \max(|\delta x|, |\delta y|) \le r\}$, with $|\Delta| = (2r+1)^2 - 1$.
- **von Neumann:** $\Delta = \{(\delta x, \delta y) \neq (0, 0) : |\delta x| + |\delta y| \le r\}$, with $|\Delta| = 2r(r+1)$.
- **Custom:** $\Delta = \{(\delta x, \delta y) \neq (0, 0) : M_{(\delta y + r)(2r+1) + (\delta x + r)} = 1\}$, where $M$ is normalized via `normalizeMask()` (`js/grid.js:91-120`) with the center bit forced to `0`.

For a cell $c = (x, y)$ and offset $(\delta x, \delta y) \in \Delta$, the neighbor coordinate $(n_x, n_y)$ is resolved according to `boundary`:

- **Toroidal (`toroidal`):** $n_x = (x + \delta x) \bmod W$, $n_y = (y + \delta y) \bmod H$ (`wrapIndex`, `js/grid.js:50`).
- **Reflective (`reflective`):** mirrored with period $2L - 2$ (for $L > 1$): $p = ((v \bmod (2L-2)) + (2L-2)) \bmod (2L-2)$, mapped to $p$ if $p < L$ else $2L - 2 - p$ (`reflectIndex`, `js/grid.js:54`).
- **Fixed (`fixed`):** offsets falling outside $[0, W-1] \times [0, H-1]$ are omitted from the sum. For `pid` mode this acts as a permanently inactive ($0$) exterior; for `membrane` modes it acts as a zero-flux (Neumann) sealed edge; for `dither` mode it reduces the denominator count of the local color mean.

### 3.2 Core PID-CA Dynamics (`mode: 'pid'`)

#### State Space

Each cell $c \in \Lambda$ carries a triple $(s_t(c), e_{t-1}(c), I_{t-1}(c)) \in \mathcal{S} \times \mathbb{R} \times \mathbb{R}$, where $\mathcal{S} = \{s_{\min}, \dots, s_{\max}\} \subset \mathbb{Z}$ with $s_{\min} \le 0 < s_{\max}$, stored in `Int8Array` (`states`) and `Float32Array` (`prevError`, `integral`).

#### Neighborhood Measure and Target Field

From the frozen snapshot $s_t$, cell $c$ computes its local measure $N_t(c)$ (`Simulation._neighborMeasure`, `js/simulation.js:156-160`):

$$
N_t(c) = \begin{cases}
\displaystyle\sum_{n \in \mathcal{N}(c)} \mathbf{1}_A\big(s_t(n)\big) & \text{if } \texttt{neighborMetric} = \texttt{'count'}, \\[10pt]
\displaystyle\sum_{n \in \mathcal{N}(c)} s_t(n) & \text{if } \texttt{neighborMetric} = \texttt{'sum'},
\end{cases}
$$

where $\mathbf{1}_A$ is the indicator for `activePredicate` (`makeActivePredicate`, `js/grid.js:160-183`): `gt0` ($s > 0$), `nonzero` ($s \neq 0$), `ge2` ($s \ge 2$), `lt0` ($s < 0$), `eqMax` ($s = s_{\max}$), or `eqMin` ($s = s_{\min}$).

The target $T_t(c)$ is evaluated by `targetAt()` (`js/config.js:1523-1550`) or read from `grid.targetField`:

$$
T_t(c) = \begin{cases}
T_0 & \texttt{constant}, \\
T_0 + A_T \left(\frac{2x}{\max(1, W-1)} - 1\right) & \texttt{gradientX}, \\
T_0 + A_T \left(1 - 2\frac{\sqrt{(x - c_x)^2 + (y - c_y)^2}}{\sqrt{c_x^2 + c_y^2}}\right) & \texttt{radial}, \\
T_0 + A_T \sin\!\left(\frac{2\pi t}{\max(2, P_T)}\right) & \texttt{oscillating}, \\
\texttt{targetField}[c] & \texttt{painted} \text{ or } \texttt{text},
\end{cases}
$$

where $c_x = (W-1)/2$, $c_y = (H-1)/2$.

#### Per-Cell PID Recurrence

The instantaneous error and PID terms (`pidStep`, `js/controller.js:27-38`) are:

$$
\begin{aligned}
e_t(c) &= T_t(c) - N_t(c), \\
P_t(c) &= K_p \, e_t(c), \\
I_t(c) &= \operatorname{clip}\!\big(I_{t-1}(c) + K_i \, e_t(c),\; I_{\min},\; I_{\max}\big) \quad (\text{unclamped if } \neg\texttt{integralClamp}), \\
D_t(c) &= K_d \, \big(e_t(c) - e_{t-1}(c)\big), \\
u_t(c) &= P_t(c) + I_t(c) + D_t(c).
\end{aligned}
$$

Note that in `pidStep`, $K_i$ is folded into the accumulator ($I_t = I_{t-1} + K_i e_t$) rather than multiplying an unweighted sum; changing $K_i$ live therefore affects future increments without rescaling already-accumulated memory.

#### State Expression Functions

The next discrete state is $s_{t+1}(c) = \operatorname{clip}\!\big(f(u_t, P_t, I_t, D_t),\; s_{\min},\; s_{\max}\big)$ (`expressState`, `js/stateExpression.js:113-122`), where $f$ is one of six strategies:

1. **Binary threshold (`threshold`):** $f(u) = \mathbf{1}[u > \theta] \in \{0, 1\}$.
1. **Ternary quantization (`quantize`):** $f(u) = 0$ if $u < a$, $1$ if $a \le u < b$, $2$ if $u \ge b$ (with $a < b$).
1. **Ternary semantic (`semantic`):** if $u \le \theta$, $f = 0$; else $f = 1$ if $|I_t| \ge |P_t|$ and $|I_t| \ge |D_t|$, otherwise $f = 2$.
1. **Probabilistic sigmoid (`probabilistic`):** let $p = \sigma(\beta(u - \theta)) = (1 + e^{-\beta(u-\theta)})^{-1}$, and draw $r_1 \sim U(0, 1)$. If $r_1 \ge p$, $f = 0$. Otherwise, if $s_{\max} > 1$, draw $r_2 \sim U(0, 1)$ and return $s_{\max}$ if $r_2 < p$, else $1$. (For $s_{\max} = 1$, $s_{t+1} \sim \operatorname{Bernoulli}(p)$; for $s_{\max} > 1$, $P(0)=1-p$, $P(1)=p(1-p)$, $P(s_{\max})=p^2$.)
1. **Signed saturating (`signed`):** with dead-zone $\delta = |\theta|$, $f(u) = s_{\max}$ if $u > \delta$, $s_{\min}$ if $u < -\delta$, and $0$ otherwise.
1. **Signed levels (`levels`):** $f(u) = \operatorname{round}\!\big(\gamma(u - \theta)\big)$, then clamped to $[s_{\min}, s_{\max}]$.

### 3.3 Bioelectrical Membrane Dynamics (`mode: 'membrane-only' | 'pid-homeostat'`)

Each cell carries continuous potential $V_t(c) \in [V_{\min}, V_{\max}]$, discrete gate state $g_t(c) \in \{0=\texttt{CLOSED},\, 1=\texttt{OPEN},\, 2=\texttt{REFRACTORY}\}$, and integer timers $o_t(c)$ (`openTicks`) and $r_t(c)$ (`restTicks`).

#### Step 1: Voltage Integration (`membraneStep`, `js/membrane.js:82-92`)

$$
\Delta V_t(c) = L_t(c) + k_{\text{coup}} \sum_{n \in \mathcal{N}(c)} \big(V_t(n) - V_t(c)\big) + \mathbf{1}[g_t(c) = \texttt{OPEN}]\, k_{\text{rel}}\big(V_{\text{rel}} - V_t(c)\big) + S_t(c) + \eta_t(c),
$$

where $\eta_t(c) \sim \mathcal{N}(0, \sigma_V^2)$ (zero when $\sigma_V = 0$), $S_t(c)$ is the painted stimulus (`grid.stimulus`), and the leak/homeostat term is:

$$
L_t(c) = \begin{cases}
k_{\text{leak}}\big(V_{\text{rest}} - V_t(c)\big) & \text{if } \texttt{mode} = \texttt{'membrane-only'}, \\
u_t(c) \text{ from } \texttt{pidStep}\big(e_{t-1}(c), I_{t-1}(c), V_{\text{target}} - V_t(c)\big) & \text{if } \texttt{mode} = \texttt{'pid-homeostat'}.
\end{cases}
$$

For unclamped cells, $V_{t+1}(c) = \operatorname{clip}(V_t(c) + \Delta V_t(c), V_{\min}, V_{\max})$; for clamped cells (`grid.clamped[c] === 1`), $V_{t+1}(c) = \operatorname{clip}(V_{\text{clamp}}(c), V_{\min}, V_{\max})$.

#### Step 2: Gate State Machine (`membraneStep`, `js/membrane.js:94-126`)

Evaluated against the **newly integrated** voltage $V_{t+1}(c)$ (creating a load-bearing 1-tick conduction delay):

- From `CLOSED` ($g_t = 0$): if comparator trips ($V_{t+1} \ge V_{\text{th}}$ for `depolarizing`, or $V_{t+1} \le V_{\text{th}}$ for `hyperpolarizing`), transition to `OPEN` with $o_{t+1} = 0, r_{t+1} = 0$; else remain `CLOSED`.
- From `OPEN` ($g_t = 1$): let $o' = o_t + 1$. Close if $o' \ge \tau_{\text{open}}$ **and** either `closeMode === 'timed'` or voltage has retreated ($V_{t+1} \le V_{\text{close}}$ for depolarizing, $V_{t+1} \ge V_{\text{close}}$ for hyperpolarizing). Upon closing, set $o_{t+1} = 0$ and transition to `REFRACTORY` with $r_{t+1} = \tau_{\text{ref}}$ if $\tau_{\text{ref}} > 0$, else immediately to `CLOSED` with $r_{t+1} = 0$. Otherwise remain `OPEN` with $o_{t+1} = o'$.
- From `REFRACTORY` ($g_t = 2$): let $r' = r_t - 1$. If $r' \le 0$, transition to `CLOSED` with $r_{t+1} = 0$; else remain `REFRACTORY` with $r_{t+1} = r'$.

The displayed discrete state is $s_{t+1}(c) = g_{t+1}(c) \in \{0, 1, 2\}$ (`expressBioelectrical`, `js/stateExpression.js:101-103`).

### 3.4 Dither-CA Dynamics (`mode: 'dither'`)

Let $\mathcal{P} = \{\mathbf{p}_0, \dots, \mathbf{p}_{K-1}\} \subset [0, 1]^3$ be the color palette ($2 \le K \le 32$). Each cell holds state $s_t(c) \in \{0, \dots, K-1\}$, target color $\mathbf{T}(c) \in [0, 1]^3$, and 3-channel PID memory $\mathbf{e}_{t-1}(c), \mathbf{I}_{t-1}(c) \in \mathbb{R}^3$.

In `Simulation._stepDither()` (`js/simulation.js:657-776`), let $\tilde{\mathcal{N}}(c) = \mathcal{N}(c) \cup \{c\}$ if `ditherIncludeSelf` else $\mathcal{N}(c)$. Each cell computes the neighborhood mean color and per-channel PID control vector for $j \in \{R, G, B\}$:

$$
\begin{aligned}
\bar{\mathbf{c}}_t(c) &= \frac{1}{|\tilde{\mathcal{N}}(c)|} \sum_{n \in \tilde{\mathcal{N}}(c)} \mathbf{p}_{s_t(n)}, \\
e_{t,j}(c) &= T_j(c) - \bar{c}_{t,j}(c), \\
I_{t,j}(c) &= \operatorname{clip}\!\big(I_{t-1,j}(c) + K_i\, e_{t,j}(c),\; I_{\min},\; I_{\max}\big), \\
u_{t,j}(c) &= K_p\, e_{t,j}(c) + I_{t,j}(c) + K_d\big(e_{t,j}(c) - e_{t-1,j}(c)\big), \\
\mathbf{w}_t(c) &= \mathbf{T}(c) + \mathbf{u}_t(c).
\end{aligned}
$$

Note that the PID memory buffers (`prevErrorRGB`, `integralRGB`) update unconditionally on every tick. For state expression, with probability $1 - p_{\text{upd}}$ (when $p_{\text{upd}} < 1$), $s_{t+1}(c) = s_t(c)$. Otherwise, compute the hysteresis-adjusted weighted Euclidean distance to each palette entry $k \in \{0, \dots, K-1\}$:

$$
d_k = \max\!\left(0,\; \sqrt{\sum_{j=0}^{2} w_j \big(p_{k,j} - w_{t,j}(c)\big)^2} - h \cdot \mathbf{1}[k = s_t(c)]\right).
$$

If $\tau = 0$, $s_{t+1}(c) = \arg\min_k d_k$ (ties broken by lowest index). If $\tau > 0$, $s_{t+1}(c)$ is sampled from the Boltzmann/softmin distribution:

$$
P\big(s_{t+1}(c) = k\big) = \frac{\exp\!\big(-(d_k - d_{\min})/\tau\big)}{\sum_{m=0}^{K-1} \exp\!\big(-(d_m - d_{\min})/\tau\big)}, \qquad d_{\min} = \min_m d_m.
$$

### 3.5 Initial Conditions & Observables

#### Initialization

- **`pid` mode (`populate`, `js/grid.js:469-519` & `_seedControllerState`, `js/simulation.js:213-238`):** populates `states` (`random`, `center`, `singleCell`, `stripes`, `empty`), then sets $e_{-1}(c) = e_0(c)$ and $I_{-1}(c) = 0$ so that $D_0(c) = 0$. When `perturbInit === 'normal'`, adds independent $\mathcal{N}(0, \sigma_{\text{init}}^2)$ perturbations to both $e_{-1}(c)$ and $I_{-1}(c)$.
- **Membrane modes (`populateMembrane`, `js/grid.js:521-557` & `_seedMembraneState`, `js/simulation.js:243-260`):** initializes $V_0 = V_{\text{rest}}$ everywhere (`uniform-rest`, `painted`), or adds $\mathcal{N}(0, \sigma_{\text{jitter}}^2)$ (`noisy-rest`), or places a square supra-threshold patch of half-width $\max(1, \operatorname{round}(\min(W,H)/40))$ at the center (`seeded-spike`), or clamps the center cell to `clampVoltage` (`pacemaker`). In `pid-homeostat`, seeds $e_{-1}(c) = V_{\text{target}} - V_0(c)$.
- **`dither` mode (`_populateDither`, `_seedDitherState`, `js/simulation.js:273-333`):** initializes states as `random`, `nearest` (weighted squared RGB distance to $\mathbf{T}(c)$), or `first` (all `0`), then seeds $\mathbf{e}_{-1}(c) = \mathbf{e}_0(c)$ and $\mathbf{I}_{-1}(c) = \mathbf{0}$.

#### Currently Computed Observables (`Simulation._measure()`, `js/simulation.js:840-952`)

- **PID mode:**
  - `activeFraction`: $\rho_t = \frac{1}{N} \sum_c \mathbf{1}_A(s_t(c))$
  - `meanAbsError`: $\text{MAE} = \frac{1}{N} \sum_c |e(c)|$
  - `energy`: $E = \sum_c e(c)^2$ (implicit quadratic error functional)
  - `meanIntegral`: $\bar{I} = \frac{1}{N} \sum_c I(c)$
- **Membrane modes:** `firingFraction` ($g=1$), `refractoryFraction` ($g=2$), `meanV` ($\frac{1}{N}\sum_c V(c)$), `meanIntegral`.
- **Dither mode:** `activeFraction` ($s \neq 0$), `meanAbsError` ($\frac{1}{3N}\sum_{c,j}|e_j(c)|$), `energy` ($\sum_{c,j} e_j(c)^2$), `meanIntegral`, `gridMean` ($\frac{1}{N}\sum_c \mathbf{p}_{s(c)}$), `targetMean` ($\frac{1}{N}\sum_c \mathbf{T}(c)$), and `globalDelta` ($\|\text{gridMean} - \text{targetMean}\|_2$).

---

## 4. Algorithmic Specification

### 4.1 Initialization (`Simulation.reset()`, `js/simulation.js:163-191`)

```text
ALGORITHM Reset(config):
  1. If grid.width != cfg.gridWidth or grid.height != cfg.gridHeight:
       grid.resize(cfg.gridWidth, cfg.gridHeight)
  2. _refreshDerived():
       offsets     <- neighborOffsets(cfg.neighborhood, cfg.radius, cfg.neighborhoodMask)
       isActive    <- makeActivePredicate(cfg.activePredicate, cfg)
       paletteRGB  <- paletteToFloats(parsePalette(cfg.ditherPalette))
  3. rng      <- createRng(cfg.seed)          // Mulberry32
     gaussian <- makeGaussianSampler(rng)     // Polar Box-Muller
  4. grid.clearControllerState()
  5. If cfg.targetMode == 'text': renderTextField()
     Else: ensureTargetField()
  6. Branch on cfg.mode:
       'pid'           -> populate(grid, cfg, rng); _seedControllerState()
       'dither'        -> grid.ensureColorBuffers(); _refreshDitherTarget();
                          _populateDither(cfg); _seedDitherState()
       'membrane-only' | 'pid-homeostat'
                       -> populateMembrane(grid, cfg, rng); _seedMembraneState()
  7. time <- 0; _accumulator <- 0; _measure(); emit('reset')
```

### 4.2 Single Timestep (`Simulation.step()`, `js/simulation.js:584-838`)

All three update kernels use **explicit forward-Euler** (for membrane voltage) or **discrete-time difference equations** (for PID) with strict double buffering:

```text
ALGORITHM StepPid(grid, cfg, t):
  uniformT <- targetAt(cfg, 0, 0, t) if targetMode in {'constant', 'oscillating'} else null
  painted  <- grid.targetField if targetMode in {'painted', 'text'} else null
  For y = 0 .. H-1, x = 0 .. W-1:
    idx <- y * W + x
    N   <- sumNeighborStates(...) if sumMode else countActiveNeighbors(...)
    T   <- painted[idx] if painted else (uniformT if uniformT != null else targetAt(cfg, x, y, t))
    e   <- T - N
    (p, i, d, u) <- pidStep(prevError[idx], integral[idx], e, cfg)
    nextStates[idx]    <- expressState(cfg.expression, u, p, i, d, cfg, rng)
    nextPrevError[idx] <- e
    nextIntegral[idx]  <- i
    uBuf[idx] <- u; eBuf[idx] <- e
  grid.commit()        // O(1) pointer swap of current and next buffers
```

```text
ALGORITHM StepMembrane(grid, cfg):
  For y = 0 .. H-1, x = 0 .. W-1:
    idx <- y * W + x
    neighborSum <- sumNeighborVoltageDelta(grid, V, x, y, offsets, boundary)
    noise       <- gaussian() * cfg.noiseAmplitude if cfg.noiseAmplitude > 0 else 0
    If mode == 'pid-homeostat':
      e <- cfg.vTarget - V[idx]
      (p, i, d, u) <- pidStep(prevError[idx], integral[idx], e, cfg)
      leak <- u; nextPrevError[idx] <- e; nextIntegral[idx] <- i
    Else:
      leak <- null   // membraneStep uses kLeak * (vRest - V)
    out <- membraneStep({V, gate, openTicks, restTicks, neighborSum, stimulus, noise, leak, clamp}, cfg)
    Write out.{V, gate, openTicks, restTicks} to next* buffers
    nextStates[idx] <- expressBioelectrical(out.V, out.gate)
    If cfg.stimulusMode == 'pulse' and stimulus[idx] != 0: stimulus[idx] <- 0
  grid.commit()
```

In `Simulation._tick()` (`js/simulation.js:994-1011`), continuous playback accumulates frame delta $\Delta t = \min(0.25, \Delta t_{\text{wall}})$ into `_accumulator += dt * stepsPerSecond` and executes up to `maxStepsPerFrame` synchronous calls to `step()` per animation frame.

---

## 5. Complexity & Numerical Properties

### 5.1 Time and Space Complexity

Let $N = W \cdot H$ be the cell count, $Z = |\Delta|$ be the neighborhood size ($Z \le (2r+1)^2 - 1 \le 168$ for $r \le 6$), and $K = |\mathcal{P}| \le 32$ be the Dither-CA palette size.

| Operation                      | Time Complexity                               | Space Complexity                            | Source                     |
| :----------------------------- | :-------------------------------------------- | :------------------------------------------ | :------------------------- |
| `step()` (`pid`, `membrane-*`) | $\mathcal{O}(N \cdot Z)$                      | $\mathcal{O}(N)$                            | `js/simulation.js:594,781` |
| `step()` (`dither`)            | $\mathcal{O}(N \cdot (Z + K))$                | $\mathcal{O}(N)$                            | `js/simulation.js:657`     |
| `Grid.commit()`                | $\mathcal{O}(1)$ (pointer swaps)              | $\mathcal{O}(1)$                            | `js/grid.js:389`           |
| `_measure()`                   | $\mathcal{O}(N)$                              | $\mathcal{O}(1)$                            | `js/simulation.js:840`     |
| `Grid.resize(W, H)`            | $\mathcal{O}(N)$                              | $54N$ bytes base ($+84N$ bytes in `dither`) | `js/grid.js:298-357`       |
| `quantizePalette()` (k-means)  | $\mathcal{O}(\min(N, 4096) \cdot K \cdot 16)$ | $\mathcal{O}(\min(N, 4096))$                | `js/dither.js:236`         |
| `Renderer.draw()`              | $\mathcal{O}(N)$ (`ImageData` + upscale)      | $\mathcal{O}(N)$                            | `js/renderer.js`           |

At the default $120 \times 80$ grid ($N = 9{,}600$, Moore $r=1$, $Z=8$), each step evaluates $\approx 7.68 \times 10^4$ neighbor lookups and uses $\approx 0.52\text{ MB}$ of typed-array memory (or $\approx 1.32\text{ MB}$ in `dither` mode), with zero per-cell heap allocations in hot loops (`_out`, `_mIn`, `_mOut`, `_colorAcc`, `_want`, `_distScratch` are pre-allocated on `Simulation`).

### 5.2 Numerical Stability Conditions

1. **PID anti-windup:** Without `integralClamp`, a cell with persistent non-zero error $e_t$ experiences unbounded linear drift $|I_t| \to \infty$, permanently pinning the cell at a saturation state. Enabling `integralClamp` bounds $I_t \in [I_{\min}, I_{\max}]$.
1. **Membrane diffusion CFL condition:** For explicit forward-Euler discrete diffusion $V_{t+1}(c) = V_t(c) + k_{\text{coup}} \sum_{n \in \mathcal{N}(c)} (V_t(n) - V_t(c))$, linear von Neumann stability requires $k_{\text{coup}} \cdot Z \le 1$ (and for strict monotonicity without checkerboard oscillation on a bipartite graph, $k_{\text{coup}} \cdot Z \le 1/2$). `validateConfig()` (`js/config.js:1485-1488`) enforces $k_{\text{coup}} \cdot Z \le 1$ (subject to the rounding edge case noted in §6).
1. **Membrane potential ordering:** `validateConfig()` (`js/config.js:1489-1517`) enforces $V_{\min} \le V_{\text{rel}} < V_{\text{close}} < V_{\text{th}} \le V_{\max}$ for `depolarizing` polarity (reversed for `hyperpolarizing`), preventing malformed hysteresis bands.
1. **Dither softmin stability:** `Simulation._stepDither()` (`js/simulation.js:758`) subtracts $d_{\min} = \text{bestD}$ inside $\exp(-(d_k - d_{\min})/\tau)$, preventing floating-point underflow as $\tau \to 0^+$.

### 5.3 Precision & Determinism

- **Floating-point precision:** All per-cell continuous buffers (`prevError`, `integral`, `u`, `error`, `V`, `targetField`, `targetRGB`, `prevErrorRGB`, `integralRGB`, `uRGB`, `errorRGB`) are stored as IEEE-754 **32-bit `Float32Array`**, while intermediate arithmetic inside `pidStep`, `membraneStep`, and `_stepDither` executes in JavaScript's 64-bit `number` (IEEE-754 `float64`) and rounds to `float32` upon storing into typed arrays. Any external re-implementation seeking bit-for-bit parity must replicate `Math.fround()` truncation at buffer write-back.
- **PRNG & Determinism:** All simulation randomness uses a deterministic 32-bit **Mulberry32** generator (`createRng(seed)`, `js/grid.js:13-22`) and a polar **Box-Muller** Gaussian sampler (`makeGaussianSampler(rng)`, `js/grid.js:28-48`). `Math.random()` is never called inside the simulation engine (it appears only in `js/ui.js` for UI-only actions). Because cells are iterated in deterministic row-major order `(y, x)` and buffers swap atomically, all four modes — including `probabilistic`, `ditherTemperature > 0`, `ditherUpdateRate < 1`, and `noiseAmplitude > 0` — are **bit-identical** for a fixed `(config, seed)` on the same JS engine, _except_ when `targetMode === 'text'` (whose rasterization depends on host OS/browser font rendering) or `ditherSource === 'image'` with asynchronous image loading.

---

## 6. Implementation Notes & Discrepancies

The following discrepancies between the design documents (`README.md`, `idea.md`, `bioelectrical.md`) and the actual implemented code were identified during inspection:

1. **Undocumented Dither-CA domain:** Neither `README.md` nor `idea.md` mentions `mode: 'dither'` (`js/dither.js`, `Simulation._stepDither`), though it is a full fourth mode wired into `index.html`, `js/config.js`, `js/simulation.js`, `js/renderer.js`, and `js/presets.js`.
1. **Generalized signed state space vs. 2/3-state spec:** `idea.md` §4 specifies exactly 2-state `{0, 1}` and 3-state `{0, 1, 2}` models via `stateCardinality`. The code (`js/config.js:428-446`) replaces this with arbitrary signed integer intervals `[stateMin, stateMax]` ($\subseteq [-16, 16]$), adding `signed` and `levels` expression strategies, `neighborMetric: 'sum'`, and `neighborhood: 'custom'`. Legacy `stateCardinality` is still accepted and coerced in `validateConfig()` (`js/config.js:1370-1377`) and still used by several entries in `js/presets.js` and `presets.md`.
1. **Entry point filename:** `idea.md` §6 refers to `paper.html`; the actual entry point is `index.html`.
1. **Probabilistic expression for `stateMax > 1`:** `idea.md` §3.4 specifies binary $\sigma(u_t)$ activation. In `js/stateExpression.js:55-60`, when `stateMax > 1`, `STRATEGIES.probabilistic` draws a second uniform variate to emit `stateMax` with probability $p^2$ and `1` with probability $p(1-p)$, never emitting intermediate states $2, \dots, s_{\max}-1$.
1. **Asynchronous update in `dither` mode:** `idea.md` §8 and §12 list asynchronous updates as an explicit non-goal, yet `ditherUpdateRate < 1` (`js/simulation.js:737-740`) skips state updates with probability $1 - p_{\text{upd}}$ while still updating the cell's RGB PID memory buffers (`prevErrorRGB`, `integralRGB`) every tick.
1. **Observable lag in `this.stats`:** In `Simulation.step()` (`js/simulation.js:584-593`), `_stepPid` writes `eBuf[idx] = e_t` (computed from $s_t$), calls `g.commit()` (advancing `g.states` to $s_{t+1}$), increments `this.time` to $t+1$, and then calls `_measure()`. Consequently, at reported step $t+1$, `stats.activeFraction` reflects $s_{t+1}$ while `stats.energy` and `stats.meanAbsError` reflect $e_t$ (the error of $s_t$ that drove the transition to $s_{t+1}$). The same 1-step offset applies to `errorRGB` in `_measureDither()`.
1. **Rounding edge case in membrane diffusion clamp:** In `validateConfig()` (`js/config.js:1485-1488`), clamping `kCoupling` uses `Math.round((1 / maxN) * 1000) / 1000` instead of `Math.floor`. For certain custom masks (e.g., $Z = 6$), `0.167 * 6 = 1.002 > 1`, slightly violating the strict $k_{\text{coup}} Z \le 1$ bound.
1. **Determinism note on `noiseAmplitude`:** `js/config.js:743` warns that `noiseAmplitude > 0` "breaks the bit-identical determinism guarantee (§9)", mirroring `bioelectrical.md` §9; however, because `this.gaussian` is driven by the seeded Mulberry32 PRNG (`js/simulation.js:169-170`), noisy runs remain deterministic for a fixed `seed`.
1. **Fixed-boundary corner/edge asymmetry in `pid` mode:** With `boundary: 'fixed'`, border cells have fewer neighbors (e.g., 3 at corners and 5 on edges for Moore $r=1$) yet compare against the same scalar target $T_0$, creating systematic positive error and integral windup along boundaries.
