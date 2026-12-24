# PID-Regulated Cellular Automaton (`pid-ca`)

A discrete-state, discrete-time cellular automaton in which every cell runs its own **local PID (Proportional–Integral–Derivative) feedback controller**—regulating its neighborhood toward a configurable scalar, spatial, or RGB target field, and unifying discrete-state pattern formation, excitable bioelectrical membranes, adaptive PID homeostats, and parallel RGB image halftoning under one zero-dependency engine.

---

## What You're Seeing (Quick Visual Guide)

- **Grid Canvas (Central Stage):** Each cell displays its discrete state according to the active domain:
  - **PID (`pid`)**: Binary charcoal (`0`) / teal (`+1`), 3-state semantic (teal = integral-memory dominant, amber = P/D drive dominant), or 13-level signed purple–blue–charcoal–teal–amber fields.
  - **Bioelectrical Membrane (`membrane-only`, `pid-homeostat`)**: Excitable gates rendered in deep navy (`CLOSED` / resting), bright white (`OPEN` / firing), and crimson (`REFRACTORY` / recovering).
  - **Dither-CA (`dither`)**: Each cell renders its chosen ink from a 2–32 color palette so that local neighborhood averages optically mix to match a target gradient or uploaded image.
- **Diagnostic Overlays (`Visuals → Display → Diagnostic overlay`):** Blend a live blue-to-orange heatmap over the grid to inspect hidden internal variables—control output $u_t$, accumulated frustration $I_t$, instantaneous error $e_t$, membrane voltage $V$, or the spatial target field $T(c)$.
- **Floating Top HUD Bar:** Left side holds playback controls (`▶ Play` / `⏸ Pause`, `⏭ Step`, `↺ Reset`, `✕ Clear`, `🎲 Reseed`, `⛶ Fullscreen`); right side shows live mode-adaptive telemetry (`step`, `steps/s`, `active`, `mean |e|`, `Σe²`, `mean I` in PID; `firing`, `refractory`, `mean V` in Membrane; `global Δ` and mean color swatches in Dither-CA) alongside the **`⚙ Settings`** button.
- **Centralized Settings Popup (`S` or `,`):** Dockable (`◧`) and searchable (`Filter settings…`) across five tabs—**Simulation** (presets, model, topology, target, PID gains, expression, membrane/dither, initialization, playback), **Tools** (painting & target-field tools, grid actions), **Visuals** (diagnostic overlays, cell/palette colors, theme), **Embed** (share link, JSON, copy-pasteable widget), and **About**.

---

## Try These First (3 Signature Recipes)

Open **`⚙ Settings`** (`S` or `,`) to load any preset from **`Simulation → Presets`** and experiment immediately:

| Recipe | Exact UI Settings | What to Watch For |
| :--- | :--- | :--- |
| **1. PI Damping Progression** | Load `Default — binary threshold`. In `Simulation → PID gains`, set `Kd (derivative)` = `0`, `Ki (integral)` = `0.02`, then sweep `Kp (proportional)` across `0.10` → `0.25` → `1.00`. | With $K_d = 0$, $K_p$ drives a clean **frozen** patchwork (`0.10`) → **complex** breathing domains (`0.25`) → lively **oscillatory** waves (`1.00`). Compare against `Kd = 0.4`, which locks binary threshold mode into period-2 global blinking. |
| **2. Self-Healing Morphogenesis** | Load `Text target field (auto-fit, multi-line)` (or `Self-healing texture`). Press `Play` to watch random noise crystallize into `PID CA`, then hold **`Shift` + drag** across the canvas to erase a scar. | Cells inside the erased wound accumulate positive integral error $I_t$ and autonomously regrow the pattern without any neural training. Switch `Visuals → Display → Diagnostic overlay` to `Integral I_t (frustration)` to see the healing drive. |
| **3. Parallel Dither-CA Halftoning** | Load `Dither-CA — Game Boy sunrise (radial)` and press `Play`. In `Simulation → Dither (colour target)`, raise `Update rate` from `0.7` to `1.0`, then return it to `0.7`. | At `Update rate = 0.7`, 4 flat colors settle into a calm, smooth radial halftone (`SSIM = 0.935`). At `1.0`, synchronous lockstep triggers violent checkerboard flicker—showing why partial async updates boost PSNR by `+12.4 dB`. |

---

## How It Works (Intuition & Core Math)

Classical cellular automata like Conway's Game of Life rely on static, memoryless lookup tables. **`pid-ca`** replaces the lookup table with a per-cell feedback loop: every cell senses its neighborhood from a frozen synchronous snapshot, compares it to a target setpoint, tracks accumulated error ($I_t$) and error change ($D_t$), and expresses the next discrete state. All cells write into shadow buffers and swap atomically via `Grid.commit()`, making every run bit-identical for a given configuration and Mulberry32 PRNG seed.

### 1. Core PID-CA (`mode: 'pid'`)

Each cell $c$ measures its neighborhood aggregate $N_t(c)$ (active-neighbor count or signed sum over $\mathcal{N}(c)$) against target $T_t(c)$ and computes its continuous control signal (`js/controller.js`):

$$
\begin{aligned}
e_t(c) &= T_t(c) - N_t(c), \\
I_t(c) &= \operatorname{clip}\!\big(I_{t-1}(c) + K_i\, e_t(c),\; I_{\min},\; I_{\max}\big), \\
u_t(c) &= K_p\, e_t(c) + I_t(c) + K_d\, \big(e_t(c) - e_{t-1}(c)\big).
\end{aligned}
$$

A pluggable state-expression rule (`js/stateExpression.js`) then maps $u_t(c)$ to a discrete integer state $s_{t+1}(c) \in [s_{\min}, s_{\max}]$ via `threshold`, `quantize`, `semantic`, `probabilistic`, `signed`, or multi-level `levels`.

### 2. Bioelectrical Membrane & PID Homeostat (`membrane-only`, `pid-homeostat`)

Each cell integrates a continuous voltage $V_t(c)$ with gap-junction diffusion and a 3-state gate (`CLOSED` → `OPEN` → `REFRACTORY`, `js/membrane.js`):

$$
\Delta V_t(c) = L_t(c) + k_{\text{coup}} \sum_{n \in \mathcal{N}(c)} \big(V_t(n) - V_t(c)\big) + \mathbf{1}[g_t(c) = \texttt{OPEN}]\, k_{\text{rel}}\big(V_{\text{rel}} - V_t(c)\big) + S_t(c) + \eta_t(c),
$$

where $L_t(c) = k_{\text{leak}}(V_{\text{rest}} - V_t(c))$ in passive `membrane-only` mode, or $L_t(c) = u_t(c)$ from a per-cell PID tracking $e_t = V_{\text{target}} - V_t(c)$ in `pid-homeostat` mode.

### 3. Parallel RGB Halftoning (`mode: 'dither'`)

Each cell runs three independent RGB PID channels comparing its neighborhood mean color $\bar{\mathbf{c}}_t(c)$ to target $\mathbf{T}(c) \in [0, 1]^3$, forming $\mathbf{w}_t(c) = \mathbf{T}(c) + \mathbf{u}_t(c)$ and choosing (with probability `ditherUpdateRate`) the palette color $\mathbf{p}_k$ minimizing hysteresis-adjusted perceptual distance:

$$
d_k = \max\!\left(0,\; \sqrt{\sum_{j=0}^{2} w_j \big(p_{k,j} - w_{t,j}(c)\big)^2} - h \cdot \mathbf{1}[k = s_t(c)]\right).
$$

For an intuitive walkthrough and control-by-control decoder, read [docs/education/01-background.md](./docs/education/01-background.md). For complete equations, code-to-theory mapping, and numerical stability bounds, see [docs/algorithm-and-math.md](./docs/algorithm-and-math.md).

---

## Working Results & Key Findings

A deterministic six-suite empirical study (**3,503** core simulation runs, **18** halftoning baselines, **40** bioelectrical probes, `9/9` bit-identical CLI verification checks, and `31/31` preset audits) evaluated five pre-registered hypotheses in [docs/paper.md](./docs/paper.md) and [results/agenda/report.html](./results/agenda/report.html):

- **H1 — $(K_p, K_d)$ Phase Diagram (Nuanced / Refuted for $K_d > 0$):** Contrary to smooth linear PID intuition, positive derivative gain ($K_d \ge 0.25$) in synchronous binary `threshold` mode amplifies sign-reversing jumps and locks `98/100` phase-plane cells into global period-2 blinking ($A_\infty = 1.00$, $\varepsilon_\infty = 16.00$). Disabling $K_d$ ($K_d = 0$, $K_i = 0.02$) reveals the genuine **frozen → complex → oscillatory** transition driven by $K_p$ ($A_\infty: 0.0019 \to 0.147 \to 0.921$).
- **H2 — Error Minimization & Anti-Windup (Partially Confirmed):** Pure `PI` ($K_d = 0$) achieves the lowest steady-state error density $\varepsilon_\infty$ across all four target modes (`constant`, `radial`, `gradientX`, `oscillating`; $p_{\text{adj}} < 10^{-6}$ vs. `P-only` on the first three). Under positive $K_d$ at asymmetric targets ($T_0 \in \{2, 5, 6\}$), **unclamped** integral memory breaks the period-2 lock and slashes $\varepsilon_\infty$ from `36.00` to `2.05` at $T_0 = 6$.
- **H3 — Training-Free Self-Healing (Confirmed for `PI`):** After zeroing a circular lesion ($R \in \{5, 10, 20\}$) in a `radial` target field at $t = 200$, `PI` recovers with `100%` recovery rate to regional $\text{MAE} = 1.53$ at $R = 10$ vs. `5.82` for `P-only`, `PD`, and `PID-clamped` (**3.8× error reduction** without neural weights).
- **H4 — Parallel RGB Halftoning (Confirmed for Async Updates & Color SSIM):** Partial asynchronous updates (`ditherUpdateRate = 0.7`) boost PSNR by **`+12.4 dB`** over synchronous updates (`21.32` vs. `8.92 dB`). On a 4-ink Risograph diagonal gradient, parallel `dither-ca` beats sequential Floyd–Steinberg on SSIM (`0.702` vs. `0.619`) within `1.0 dB` PSNR while eliminating scanline anisotropy (`0.631` vs. `1.529`).
- **H5 — Bioelectrical Homeostatic Accommodation (Confirmed on Accommodation; Wave Gap Identified):** `pid-homeostat` reproduces non-monotonic biological accommodation, raising slow `48`-tick ramp thresholds **3.3×** above passive `membrane-only` (`4.28` vs. `1.30 dV/tick`) while preserving the `15.00` impulse threshold. Simultaneously, Suite S6 uncovered why `seeded-spike` waves do not self-propagate in `js/membrane.js` (`waveSpeed = 0`: `OPEN` gates pull $V$ directly downward toward $V_{\text{rel}} = -90$ with no inward depolarizing upstroke).

![Six-frame evolutionary filmstrip of the PI complex regime showing persistent localized teal structures and meandering boundaries at Kp=0.25, Ki=0.02, Kd=0](./results/agenda/evolution/pid-complex-pi/filmstrip.webp)

*PI complex regime (`Kp = 0.25, Ki = 0.02, Kd = 0`, steps `0–120`): disabling positive derivative kick reveals persistent localized structures ($A_\infty = 0.147$, $\varepsilon_\infty = 4.67$).*

![Seven-frame evolutionary filmstrip showing PI radial morphogenesis, a circular zeroing lesion at step 60, and autonomous self-healing back to the concentric pattern by step 140](./results/agenda/evolution/pid-radial-self-healing/filmstrip.webp)

*Training-free lesion self-healing (`PI` on a `radial` target field): a circular zeroing lesion ($R = 14$) inflicted at $t = 60$ autonomously regenerates by $t = 140$ (`3.8×` lower residual MAE than `P-only`).*

Read the full manuscript in [docs/paper.md](./docs/paper.md), browse interactive charts and GIFs in [results/agenda/report.html](./results/agenda/report.html), or inspect the aggregated statistical dataset in [results/agenda/analysis-report.json](./results/agenda/analysis-report.json).

---

## Documentation & Exploration Map

### Curated Guides, Technical Specs & Results

| Layer | Document / Artifact | What It Covers |
| :--- | :--- | :--- |
| **Layer 1 — Education** | [docs/education/README.md](./docs/education/README.md) | Educational hub linking guides, CLI quickstart, and demo episodes |
| **Layer 1 — Education** | [docs/education/01-background.md](./docs/education/01-background.md) | Intuition, mental models, gentle math, visual & `.exp-settings-popup` control decoder |
| **Layer 1 — Education** | [docs/education/02-cli-and-discovery.md](./docs/education/02-cli-and-discovery.md) | Empirical CLI sweeps and confirmed parameter recipes |
| **Layer 1 — Education** | [docs/education/03-phenomena-catalog.md](./docs/education/03-phenomena-catalog.md) | Field guide to 7 confirmed regimes and failure modes with recipes & metrics |
| **Layer 1 — Education** | [docs/education/04-ui-experiments.md](./docs/education/04-ui-experiments.md) | 7 guided Predict → Observe → Explain browser labs |
| **Layer 1 — Education** | [docs/education/05-series-plan.md](./docs/education/05-series-plan.md) | 5-episode narrated walkthrough curriculum |
| **Layer 1 — Demos** | [demo/series/index.html](./demo/series/index.html) | Multi-episode narrated Playwright video walkthrough & screenshot hub |
| **Layer 2 — Technical** | [docs/algorithm-and-math.md](./docs/algorithm-and-math.md) | Formal math, symbol/parameter table, update pseudocode, code-to-theory mapping |
| **Layer 2 — Technical** | [docs/prior-work.md](./docs/prior-work.md) | Verified literature review, comparative matrix, and novelty positioning |
| **Layer 2 — Technical** | [docs/cli-plan.md](./docs/cli-plan.md) | Deterministic headless Node.js CLI architecture and parameter schema |
| **Layer 2 — Reference** | [Mathematical Glossary](../../glossary/index.html) | Site-wide terminology dictionary across dynamical systems, control, and CAs |
| **Layer 3 — Research** | [docs/paper.md](./docs/paper.md) | Synthesized research manuscript (H1–H5 verdicts, proofs, tables, figures) |
| **Layer 3 — Research** | [docs/research-agenda.md](./docs/research-agenda.md) | Pre-registered hypotheses, experimental suite designs, and metrics |
| **Layer 3 — Research** | [docs/experiment-results.md](./docs/experiment-results.md) | Raw suite notes and intermediate experimental breakdown |
| **Layer 3 — Results** | [results/agenda/report.html](./results/agenda/report.html) | Self-contained HTML experimental report with figures and GIFs ([JSON data](./results/agenda/analysis-report.json)) |

### Preserved Historical & Author Design Notes

The root directory preserves four original design scratchpads for provenance. They are **not** user-facing documentation—where the live engine evolved beyond them (see [docs/algorithm-and-math.md](./docs/algorithm-and-math.md) and [docs/education/01-background.md](./docs/education/01-background.md) §4.6), the curated docs above are authoritative:

| File | Provenance & Status |
| :--- | :--- |
| [idea.md](./idea.md) | Original PID-CA architecture and module specification (pre-membrane, pre-Dither-CA; superseded by `docs/algorithm-and-math.md`). |
| [bioelectrical.md](./bioelectrical.md) | Early domain specification for the simplified bioelectrical membrane extension (superseded by `docs/algorithm-and-math.md` and Suite S6 findings in `docs/paper.md`). |
| [presets.md](./presets.md) | Raw exported JSON snapshot of an early von Neumann radius-3 preset configuration. |
| [notes.md](./notes.md) | Early 5-item UI feature checklist (all items now implemented in the live app). |

### Source Module Map

| File | Role |
| :--- | :--- |
| `js/config.js` | Parameter schema (`SCHEMA`, `GROUPS`), defaults, validation, JSON/hash serialization |
| `js/grid.js` | State & controller buffers, neighborhoods (`moore`, `vonNeumann`, `custom`), boundaries, Mulberry32 PRNG |
| `js/controller.js` | Pure PID step `(e_(t-1), I_(t-1), e_t, gains) -> (P, I, D, u)` with anti-windup clamping |
| `js/stateExpression.js` | Pluggable `u_t -> state` strategies (`threshold`, `quantize`, `semantic`, `probabilistic`, `signed`, `levels`) |
| `js/membrane.js` | Excitable bioelectrical membrane voltage integration and 3-state gate machine |
| `js/dither.js` | RGB perceptual color weights, gradients, palette parsing, and k-means quantization |
| `js/simulation.js` | Synchronous step loop across all four modes, double buffering, playback, and observables |
| `js/renderer.js` | Canvas rendering of discrete states and optional `u_t` / `I_t` / `e_t` / `V` / `T(c)` overlays |
| `js/ui.js`, `js/presets.js`, `js/embed.js`, `js/main.js` | Schema-driven `.exp-settings-popup` UI, 31 presets, standalone embed generator, and frame loop |

---

## Running Locally & Headless CLI

### Browser App

No build step or bundler is required, but native ES modules require an HTTP origin (do not open `index.html` over `file://`):

```bash
cd Math/experiments/pid-ca
python3 -m http.server 8080
# Open http://localhost:8080/index.html
```

**Keyboard & Pointer Shortcuts:** `Space` play/pause · `.` step one tick · `R` reset · `C` clear · `S` or `,` toggle `⚙ Settings` · `H` toggle clean HUD · `Click/Drag` paint · `Shift+Drag` or right-click erase · `Alt+Click` paint negative state (when signed) · double-click any slider to reset its default.

### Deterministic Headless CLI

Run verification checks, single trajectories, or multi-core parameter sweeps directly in Node.js (see [docs/cli-plan.md](./docs/cli-plan.md) for full flags):

```bash
cd Math/experiments/pid-ca

# Run all 9 determinism, invariant, and performance checks
node tools/cli.mjs verify --steps 100

# Run a single seeded preset and emit JSON metrics
node tools/cli.mjs run --preset "Frustration vortices (I-field)" --steps 200 --seed 1234

# Inspect available subcommands and flags
node tools/cli.mjs --help
```
