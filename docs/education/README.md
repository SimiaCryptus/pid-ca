# Educational Exploration: PID-Regulated Cellular Automaton

> **What you will discover:** How giving every cell on a 2D grid its own tiny **PID (Proportional–Integral–Derivative) feedback controller** unifies four rich computational worlds—damping & frustration textures, programmable self-healing morphogenesis, excitable bioelectrical membranes with biological accommodation, and parallel color dithering.

---

## Reading Order & Curriculum

Start with the background guide, inspect the empirically confirmed recipes and phenomena, run the hands-on labs in your browser, and watch the narrated walkthrough episodes side by side.

| Step | Document | What's Inside |
| :--- | :--- | :--- |
| **1** | [01-background.md](./01-background.md) | Intuition, mental models, visual vocabulary, gentle math, code-vs.-prose caveats, full control-panel guide, and verified further reading. |
| **2** | [02-cli-and-discovery.md](./02-cli-and-discovery.md) | Headless CLI architecture (`tools/cli.mjs`), parameter-space map from 3,551+ runs, and the 7 confirmed parameter recipes (`R1–R7`). |
| **3** | [03-phenomena-catalog.md](./03-phenomena-catalog.md) | Detailed visual, quantitative, and mechanistic profiles of 7 confirmed phenomena (`P1–P7`), plus how the regimes connect. |
| **4** | [04-ui-experiments.md](./04-ui-experiments.md) | 7 self-guided **Predict → Observe → Explain → Go Further** interactive browser labs, open-ended challenges, and troubleshooting tips. |
| **5** | [05-series-plan.md](./05-series-plan.md) | Storyboard and technical harness plan for the 5-episode narrated Playwright video and screenshot walkthrough series. |

*Looking for the formal academic analysis?* See the companion research documents in `../`: [algorithm-and-math.md](../algorithm-and-math.md), [prior-work.md](../prior-work.md), [cli-plan.md](../cli-plan.md), [research-agenda.md](../research-agenda.md), [experiment-results.md](../experiment-results.md), and [paper.md](../paper.md).

---

## Quickstart: Interactive App & Headless CLI

### Launch the Interactive Web UI

```bash
cd ca/pid-ca && python3 -m http.server 8080
# Open http://localhost:8080/index.html
```

### Run the Headless CLI (`tools/cli.mjs`)

```bash
# Verify determinism, invariants, and performance across all 4 modes
node ca/pid-ca/tools/cli.mjs verify --steps 100

# Reproduce a confirmed phenomenon (e.g., P1 complex PI regime, seed 1234)
node ca/pid-ca/tools/cli.mjs run \
  --mode pid --target 4 --kp 0.25 --ki 0.02 --kd 0 \
  --density 0.35 --seed 1234 --steps 300 --out ca/pid-ca/results/pi-complex
```

---

## Narrated Video & Screenshot Walkthrough Series

Browse the complete multi-episode hub at **[demo/series/index.html](../../demo/series/index.html)** *(serve `ca/pid-ca/` over local HTTP—e.g. `http://localhost:8080/demo/series/index.html`—so browsers load WebVTT subtitle tracks cleanly)*.

| # | Episode Walkthrough | Duration | Summary |
| :--- | :--- | :--- | :--- |
| **1** | [Episode 1 — PID-CA Overview & Damping Regimes](../../demo/series/01-pid-damping-regimes/index.html) | `76.8 s` | Per-cell PID feedback loop, live status readouts, under-damped ripples, critically-damped blobs, and I-field frustration vortices. |
| **2** | [Episode 2 — Programmable Morphogenesis & Target Fields](../../demo/series/02-morphogenesis-and-targets/index.html) | `61.4 s` | Radial morphogenesis, auto-fitted multi-line text targets (`PID CA` $\to$ `MATH`), and interactive shift-drag self-healing scars. |
| **3** | [Episode 3 — Expression Regimes, Custom Topologies & Signed States](../../demo/series/03-custom-topologies-and-signed-states/index.html) | `58.5 s` | 3-state semantic term-dominance coloring, chess-knight custom link masks, and 13-level signed fields (`-6 … +6`). |
| **4** | [Episode 4 — Bioelectrical Membrane & Excitable Waves](../../demo/series/04-bioelectrical-membrane/index.html) | `68.6 s` | Excitable spiking fronts, interactive stimulus pulses, clamped pacemaker rings, and adaptive PID-homeostat voltage clusters. |
| **5** | [Episode 5 — Dither-CA, Colour Palettes & Embedding](../../demo/series/05-dither-ca-and-sharing/index.html) | `94.7 s` | Self-organizing 3-channel RGB dithering with Game Boy and PICO-8 palettes, target overlays, JSON export, and zero-build widget embedding. |

To re-record the full narrated series locally:

```bash
cd ca/pid-ca/e2e && npm run demo:series
```
